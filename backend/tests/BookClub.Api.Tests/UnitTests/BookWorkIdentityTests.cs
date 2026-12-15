using BookClub.Api.Data;
using BookClub.Api.Data.Repositories;
using BookClub.Api.DTOs;
using BookClub.Api.Models;
using BookClub.Api.Services;
using Microsoft.EntityFrameworkCore;

namespace BookClub.Api.Tests;

public class BookWorkIdentityTests
{
    private static AppDbContext CreateContext()
    {
        return new AppDbContext(new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options);
    }

    [Theory]
    [InlineData("/works/OL123W", "OL123W")]
    [InlineData("OL123W", "/works/OL123W")]
    [InlineData("works/OL123W", "OL123W")]
    public async Task CreateBook_ReusesExistingWorkAlias(
        string existingId,
        string requestedId)
    {
        using var db = CreateContext();
        db.Books.Add(new Book { ExternalId = existingId, Title = "Dune" });
        await db.SaveChangesAsync();

        var result = await new BookService(db).CreateAsync(
            requestedId, null, null, "Dune", null);

        Assert.False(result.Created);
        Assert.Equal(Assert.Single(db.Books).Id, result.Book.Id);
    }

    [Fact]
    public async Task CreateBook_NewWorkUsesCanonicalId()
    {
        using var db = CreateContext();
        var result = await new BookService(db).CreateAsync(
            "/works/OL123W", null, null, "Dune", null);

        Assert.True(result.Created);
        Assert.Equal("OL123W", result.Book.ExternalId);
    }

    [Theory]
    [InlineData("/works/OL123W", "OL123W", 40, ReadingStatus.Reading, 40)]
    [InlineData("OL123W", "/works/OL123W", 50, ReadingStatus.Reading, 50)]
    [InlineData("OL123W", "works/OL123W", 0, ReadingStatus.Read, 100)]
    [InlineData("OL123W", "OL999W", 100, ReadingStatus.Read, 0)]
    public async Task Discussion_UsesProgressForSameWorkOnly(
        string clubWork,
        string libraryWork,
        int progress,
        ReadingStatus status,
        int expected)
    {
        using var db = CreateContext();
        db.Users.Add(new User { Id = 1, UserName = "reader" });
        db.Books.AddRange(
            new Book { Id = 1, ExternalId = clubWork, Title = "Club book" },
            new Book { Id = 2, ExternalId = libraryWork, Title = "Library book" });
        db.ReadingProgresses.Add(new ReadingProgress
        {
            UserId = 1,
            BookId = 2,
            Progress = progress,
            Status = status
        });
        await db.SaveChangesAsync();

        var club = await new BookClubService(db).CreateAsync(
            1, new CreateBookClubDto { Name = "Readers", BookId = 1 });
        var service = new BookClubDiscussionService(db);
        await service.CreateAsync(club.Id, 1, "Protected text", 50);

        var page = await service.GetAsync(club.Id, 1);

        Assert.NotNull(page);
        Assert.Equal(expected, page.ViewerProgressPercent);
        var editor = new ReadingProgressService(
            db, new OwnedEntityRepository<ReadingProgress>(db));
        var entry = await editor.GetByWorkAsync(clubWork, 1);
        if (expected == 0)
        {
            Assert.Null(entry);
        }
        else
        {
            Assert.NotNull(entry);
            Assert.Equal(2, entry.BookId);
        }

        var comment = Assert.Single(page.Items);
        Assert.Equal(expected < 50, comment.IsSpoilerHidden);
        Assert.Equal(expected < 50 ? null : "Protected text", comment.Content);
    }
}
