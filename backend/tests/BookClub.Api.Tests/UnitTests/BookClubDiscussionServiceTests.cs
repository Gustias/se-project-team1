using BookClub.Api.Data;
using BookClub.Api.DTOs;
using BookClub.Api.Exceptions;
using BookClub.Api.Models;
using BookClub.Api.Services;
using Microsoft.EntityFrameworkCore;

namespace BookClub.Api.Tests;

public class BookClubDiscussionServiceTests
{
    private static async Task<AppDbContext> CreateContextAsync()
    {
        var db = new AppDbContext(new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString()).Options);

        db.Users.AddRange(
            new User { Id = 1, UserName = "owner" },
            new User { Id = 2, UserName = "reader" },
            new User { Id = 3, UserName = "outsider" });
        db.Books.AddRange(
            new Book { Id = 1, ExternalId = "/works/OL1W", Title = "Dune" },
            new Book { Id = 2, ExternalId = "OL1W", Title = "Dune" },
            new Book { Id = 3, ExternalId = "OL2W", Title = "Other book" });
        await db.SaveChangesAsync();
        return db;
    }

    private static async Task<int> CreateClubAsync(AppDbContext db)
    {
        var clubs = new BookClubService(db);
        var club = await clubs.CreateAsync(1, new CreateBookClubDto
        {
            Name = "Dune Readers",
            BookId = 1
        });
        await clubs.JoinAsync(club.Id, 2);
        return club.Id;
    }

    [Fact]
    public async Task Create_TrimsContentAndPersistsAuthorAndThreshold()
    {
        using var db = await CreateContextAsync();
        var clubId = await CreateClubAsync(db);
        var service = new BookClubDiscussionService(db);

        var id = await service.CreateAsync(clubId, 2, "  A great chapter.  ", 25);

        var comment = Assert.Single(await db.BookClubDiscussionComments.ToListAsync());
        Assert.Equal(id, (int?)comment.Id);
        Assert.Equal(clubId, comment.BookClubId);
        Assert.Equal(2, comment.AuthorUserId);
        Assert.Equal("A great chapter.", comment.Content);
        Assert.Equal(25, comment.RequiredProgressPercent);
    }

    [Theory]
    [InlineData("", 0)]
    [InlineData("   ", 0)]
    [InlineData("Comment", -1)]
    [InlineData("Comment", 101)]
    public async Task Create_InvalidInput_Throws(string content, int threshold)
    {
        using var db = await CreateContextAsync();
        var clubId = await CreateClubAsync(db);
        var service = new BookClubDiscussionService(db);

        await Assert.ThrowsAsync<InvalidDiscussionCommentException>(() =>
            service.CreateAsync(clubId, 1, content, threshold));
        Assert.Empty(db.BookClubDiscussionComments);
    }

    [Fact]
    public async Task Create_EnforcesContentLength()
    {
        using var db = await CreateContextAsync();
        var clubId = await CreateClubAsync(db);
        var service = new BookClubDiscussionService(db);

        await Assert.ThrowsAsync<InvalidDiscussionCommentException>(() =>
            service.CreateAsync(clubId, 1, new string('a', 4001), 0));
        Assert.NotNull(await service.CreateAsync(clubId, 1, new string('a', 4000), 0));
        Assert.Single(db.BookClubDiscussionComments);
    }

    [Fact]
    public async Task NonMemberAndMissingClub_CannotReadOrWrite()
    {
        using var db = await CreateContextAsync();
        var clubId = await CreateClubAsync(db);
        var service = new BookClubDiscussionService(db);

        Assert.Null(await service.CreateAsync(clubId, 3, "Denied", 0));
        Assert.Null(await service.GetAsync(clubId, 3));
        Assert.Null(await service.CreateAsync(999, 1, "Denied", 0));
        Assert.Null(await service.GetAsync(999, 1));
        Assert.Empty(db.BookClubDiscussionComments);
    }

    [Theory]
    [InlineData(0, 0, false)]
    [InlineData(49, 50, true)]
    [InlineData(50, 50, false)]
    [InlineData(99, 100, true)]
    [InlineData(100, 100, false)]
    public async Task Get_FiltersContentAtExactProgressBoundary(
        int progress, int threshold, bool hidden)
    {
        using var db = await CreateContextAsync();
        var clubId = await CreateClubAsync(db);
        var service = new BookClubDiscussionService(db);
        db.ReadingProgresses.Add(new ReadingProgress
        {
            UserId = 2,
            BookId = 2,
            Status = ReadingStatus.Reading,
            Progress = progress
        });
        await db.SaveChangesAsync();
        await service.CreateAsync(clubId, 1, "Protected text", threshold);

        var result = await service.GetAsync(clubId, 2);

        Assert.NotNull(result);
        Assert.Equal(progress, result.ViewerProgressPercent);
        var comment = Assert.Single(result.Items);
        Assert.Equal(hidden, comment.IsSpoilerHidden);
        Assert.Equal(hidden ? null : "Protected text", comment.Content);
        Assert.Equal("owner", comment.AuthorUserName);
    }

    [Fact]
    public async Task Get_IgnoresOtherBooksAndOtherUsersProgress()
    {
        using var db = await CreateContextAsync();
        var clubId = await CreateClubAsync(db);
        var service = new BookClubDiscussionService(db);
        db.ReadingProgresses.AddRange(
            new ReadingProgress { UserId = 2, BookId = 3, Status = ReadingStatus.Read, Progress = 100 },
            new ReadingProgress { UserId = 1, BookId = 1, Status = ReadingStatus.Read, Progress = 100 });
        await db.SaveChangesAsync();
        await service.CreateAsync(clubId, 1, "Secret", 1);
        await service.CreateAsync(clubId, 1, "General", 0);

        var result = await service.GetAsync(clubId, 2);

        Assert.NotNull(result);
        Assert.Equal(0, result.ViewerProgressPercent);
        Assert.Null(Assert.Single(result.Items.Where(c => c.IsSpoilerHidden)).Content);
        Assert.Equal("General", Assert.Single(result.Items.Where(c => !c.IsSpoilerHidden)).Content);
    }

    [Fact]
    public async Task Get_ReadStatusUnlocksEndingEvenWithoutRecordedPages()
    {
        using var db = await CreateContextAsync();
        var clubId = await CreateClubAsync(db);
        var service = new BookClubDiscussionService(db);
        db.ReadingProgresses.Add(new ReadingProgress
        {
            UserId = 2,
            BookId = 2,
            Status = ReadingStatus.Read,
            Progress = 0
        });
        await db.SaveChangesAsync();
        await service.CreateAsync(clubId, 1, "Ending", 100);

        var result = await service.GetAsync(clubId, 2);

        Assert.NotNull(result);
        Assert.Equal(100, result.ViewerProgressPercent);
        Assert.Equal("Ending", Assert.Single(result.Items).Content);
    }

    [Theory]
    [InlineData(0, 20)]
    [InlineData(100001, 20)]
    [InlineData(1, 0)]
    [InlineData(1, 51)]
    public async Task Get_InvalidPagination_Throws(int page, int pageSize)
    {
        using var db = await CreateContextAsync();
        var clubId = await CreateClubAsync(db);
        var service = new BookClubDiscussionService(db);

        await Assert.ThrowsAsync<InvalidDiscussionCommentException>(() =>
            service.GetAsync(clubId, 1, page, pageSize));
    }
}
