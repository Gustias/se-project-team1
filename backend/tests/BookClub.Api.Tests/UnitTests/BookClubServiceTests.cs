
using BookClub.Api.Data;
using BookClub.Api.DTOs;
using BookClub.Api.Exceptions;
using BookClub.Api.Models;
using BookClub.Api.Services;
using Microsoft.EntityFrameworkCore;

namespace BookClub.Api.Tests;

public class BookClubServiceTests
{
    private static AppDbContext CreateContext()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;

        return new AppDbContext(options);
    }

    private static async Task SeedAsync(AppDbContext context)
    {
        context.Users.AddRange(
            new User { Id = 1, UserName = "owner" },
            new User { Id = 2, UserName = "other" });

        context.Books.Add(new Book
        {
            Id = 10,
            ExternalId = "OL27448W",
            Title = "Dune",
            Author = "Frank Herbert"
        });

        await context.SaveChangesAsync();
    }

    private static CreateBookClubDto CreateRequest(
        string name = "Sci-Fi Readers",
        int bookId = 10)
    {
        return new CreateBookClubDto
        {
            Name = name,
            BookId = bookId
        };
    }

    [Fact]
    public async Task CreateAsync_ValidRequest_CreatesClubAndOwnerMembership()
    {
        using var context = CreateContext();
        await SeedAsync(context);

        var service = new BookClubService(context);

        var result = await service.CreateAsync(
            1,
            CreateRequest("  Sci-Fi Readers  "));

        Assert.Equal("Sci-Fi Readers", result.Name);
        Assert.Equal(10, result.BookId);
        Assert.Equal("Dune", result.BookTitle);
        Assert.Equal(1, result.CreatedByUserId);
        Assert.Equal(1, result.MemberCount);

        var club = Assert.Single(context.BookClubs);
        var membership = Assert.Single(context.ClubMemberships);

        Assert.Equal(result.Id, club.Id);
        Assert.Equal(club.Id, membership.BookClubId);
        Assert.Equal(1, membership.UserId);
    }

    [Fact]
    public async Task CreateAsync_MissingBook_ThrowsBookNotFoundException()
    {
        using var context = CreateContext();
        await SeedAsync(context);

        var service = new BookClubService(context);

        await Assert.ThrowsAsync<BookNotFoundException>(() =>
            service.CreateAsync(
                1,
                CreateRequest(bookId: 999)));

        Assert.Empty(context.BookClubs);
        Assert.Empty(context.ClubMemberships);
    }

    [Theory]
    [InlineData("")]
    [InlineData("  ")]
    [InlineData("AB")]
    public async Task CreateAsync_InvalidName_ThrowsException(
        string name)
    {
        using var context = CreateContext();
        await SeedAsync(context);

        var service = new BookClubService(context);

        await Assert.ThrowsAsync<InvalidBookClubNameException>(() =>
            service.CreateAsync(
                1,
                CreateRequest(name)));

        Assert.Empty(context.BookClubs);
    }

    [Fact]
    public async Task CreateAsync_TooLongName_ThrowsException()
    {
        using var context = CreateContext();
        await SeedAsync(context);

        var service = new BookClubService(context);

        await Assert.ThrowsAsync<InvalidBookClubNameException>(() =>
            service.CreateAsync(
                1,
                CreateRequest(new string('A', 121))));
    }

    [Fact]
    public async Task GetAsync_Owner_CanRetrieveClub()
    {
        using var context = CreateContext();
        await SeedAsync(context);

        var service = new BookClubService(context);
        var created = await service.CreateAsync(
            1,
            CreateRequest());

        var result = await service.GetAsync(created.Id, 1);

        Assert.NotNull(result);
        Assert.Equal(created.Id, result.Id);
        Assert.Equal("Sci-Fi Readers", result.Name);
        Assert.Equal(1, result.MemberCount);
    }

    [Fact]
    public async Task GetAsync_NonMember_ReturnsNull()
    {
        using var context = CreateContext();
        await SeedAsync(context);

        var service = new BookClubService(context);
        var created = await service.CreateAsync(
            1,
            CreateRequest());

        var result = await service.GetAsync(created.Id, 2);

        Assert.Null(result);
    }

    [Fact]
    public async Task GetAsync_MissingClub_ReturnsNull()
    {
        using var context = CreateContext();
        await SeedAsync(context);

        var service = new BookClubService(context);

        var result = await service.GetAsync(999, 1);

        Assert.Null(result);
    }

    [Fact]
    public async Task GetMineAsync_ReturnsOnlyMembershipClubs()
    {
        using var context = CreateContext();
        await SeedAsync(context);

        var service = new BookClubService(context);

        var first = await service.CreateAsync(
            1,
            CreateRequest("First Club"));

        await service.CreateAsync(
            2,
            CreateRequest("Second Club"));

        var result = await service.GetMineAsync(1);

        var club = Assert.Single(result);
        Assert.Equal(first.Id, club.Id);
        Assert.Equal("First Club", club.Name);
    }

    [Fact]
    public async Task GetMineAsync_NoMemberships_ReturnsEmptyList()
    {
        using var context = CreateContext();
        await SeedAsync(context);

        var service = new BookClubService(context);

        await service.CreateAsync(1, CreateRequest());

        var result = await service.GetMineAsync(2);

        Assert.Empty(result);
    }
}
