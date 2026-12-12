using BookClub.Api.Data;
using BookClub.Api.DTOs;
using BookClub.Api.Exceptions;
using BookClub.Api.Models;
using BookClub.Api.Services;
using Microsoft.EntityFrameworkCore;

namespace BookClub.Api.Tests;

public class BookClubServiceTests
{
    private static async Task<AppDbContext> CreateContextAsync()
    {
        var db = new AppDbContext(new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString()).Options);
        db.Users.AddRange(new User { Id = 1, UserName = "owner" }, new User { Id = 2, UserName = "member" });
        db.Books.Add(new Book { Id = 1, ExternalId = "/works/OL1W", Title = "Dune", Author = "Frank Herbert" });
        await db.SaveChangesAsync();
        return db;
    }

    private static Task<GetBookClubDto> CreateAsync(BookClubService service, string name = "Dune Fans") =>
        service.CreateAsync(1, new CreateBookClubDto { Name = name, BookId = 1 });

    [Fact]
    public async Task Create_TrimsNameAndAddsOwnerMembership()
    {
        using var db = await CreateContextAsync();
        var club = await CreateAsync(new BookClubService(db), "  Dune Fans  ");
        Assert.Equal("Dune Fans", club.Name);
        Assert.Equal(1, club.CreatedByUserId);
        Assert.Equal(1, club.MemberCount);
        Assert.Equal("Dune", club.BookTitle);
        var membership = Assert.Single(db.ClubMemberships);
        Assert.Equal(club.Id, membership.BookClubId);
        Assert.Equal(1, membership.UserId);
    }

    [Theory]
    [InlineData("")]
    [InlineData("  ")]
    [InlineData("ab")]
    public async Task Create_InvalidName_Throws(string name)
    {
        using var db = await CreateContextAsync();
        await Assert.ThrowsAsync<InvalidBookClubNameException>(() => CreateAsync(new BookClubService(db), name));
        Assert.Empty(db.BookClubs);
    }

    [Fact]
    public async Task Create_LongName_Throws()
    {
        using var db = await CreateContextAsync();
        await Assert.ThrowsAsync<InvalidBookClubNameException>(() => CreateAsync(new BookClubService(db), new string('a', 121)));
    }

    [Fact]
    public async Task Create_MissingBook_Throws()
    {
        using var db = await CreateContextAsync();
        await Assert.ThrowsAsync<BookNotFoundException>(() => new BookClubService(db).CreateAsync(1, new CreateBookClubDto { Name = "Readers", BookId = 999 }));
    }

    [Fact]
    public async Task Get_OnlyMembersCanRead()
    {
        using var db = await CreateContextAsync();
        var service = new BookClubService(db);
        var club = await CreateAsync(service);
        Assert.NotNull(await service.GetAsync(club.Id, 1));
        Assert.Null(await service.GetAsync(club.Id, 2));
        Assert.Null(await service.GetAsync(999, 1));
        Assert.Empty(await service.GetMineAsync(2));
        Assert.Equal(club.Id, Assert.Single(await service.GetMineAsync(1)).Id);
    }

    [Fact]
    public async Task JoinAndLeave_UpdateMembershipAndCount_Idempotently()
    {
        using var db = await CreateContextAsync();
        var service = new BookClubService(db);
        var club = await CreateAsync(service);
        Assert.Equal(2, (await service.JoinAsync(club.Id, 2))!.MemberCount);
        Assert.Equal(2, (await service.JoinAsync(club.Id, 2))!.MemberCount);
        Assert.Equal(2, await db.ClubMemberships.CountAsync());
        Assert.Equal(club.Id, Assert.Single(await service.GetMineAsync(2)).Id);
        Assert.True(await service.LeaveAsync(club.Id, 2));
        Assert.True(await service.LeaveAsync(club.Id, 2));
        Assert.Null(await service.GetAsync(club.Id, 2));
        Assert.Empty(await service.GetMineAsync(2));
        Assert.Equal(1, (await service.GetAsync(club.Id, 1))!.MemberCount);
    }

    [Fact]
    public async Task Leave_Owner_ThrowsAndPreservesMembership()
    {
        using var db = await CreateContextAsync();
        var service = new BookClubService(db);
        var club = await CreateAsync(service);
        await Assert.ThrowsAsync<BookClubOwnerCannotLeaveException>(() => service.LeaveAsync(club.Id, 1));
        Assert.Single(db.ClubMemberships);
    }

    [Fact]
    public async Task Membership_MissingClub_ReturnsMissing()
    {
        using var db = await CreateContextAsync();
        var service = new BookClubService(db);
        Assert.Null(await service.JoinAsync(999, 2));
        Assert.False(await service.LeaveAsync(999, 2));
    }

    [Theory]
    [InlineData("DUNE")]
    [InlineData("frank herbert")]
    [InlineData("fans")]
    public async Task Discover_SearchesNameTitleAndAuthor(string search)
    {
        using var db = await CreateContextAsync();
        var service = new BookClubService(db);
        var club = await CreateAsync(service);
        var result = await service.DiscoverAsync(2, new DiscoverBookClubsQueryDto { Search = search });
        var item = Assert.Single(result.Items);
        Assert.Equal(club.Id, item.Id);
        Assert.False(item.IsMember);
    }

    [Fact]
    public async Task Discover_PopularAndPagination_ReturnCorrectResults()
    {
        using var db = await CreateContextAsync();
        var service = new BookClubService(db);
        var first = await CreateAsync(service, "First club");
        var second = await CreateAsync(service, "Second club");
        await service.JoinAsync(first.Id, 2);
        var page = await service.DiscoverAsync(2, new DiscoverBookClubsQueryDto { Sort = "popular", Page = 1, PageSize = 1 });
        Assert.Equal(2, page.TotalCount);
        Assert.True(page.HasNextPage);
        Assert.Equal(first.Id, Assert.Single(page.Items).Id);
        Assert.True(page.Items[0].IsMember);
        var next = await service.DiscoverAsync(2, new DiscoverBookClubsQueryDto { Sort = "popular", Page = 2, PageSize = 1 });
        Assert.Equal(second.Id, Assert.Single(next.Items).Id);
        Assert.False(next.HasNextPage);
        Assert.True(next.HasPreviousPage);
        var empty = await service.DiscoverAsync(2, new DiscoverBookClubsQueryDto { Search = "no-match" });
        Assert.Empty(empty.Items);
        Assert.Equal(0, empty.TotalCount);
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task Create_PersistsClubVisibility(bool isPublic)
    {
        using var db = await CreateContextAsync();
        var service = new BookClubService(db);

        var club = await service.CreateAsync(1, new CreateBookClubDto
        {
            Name = "Dune Readers",
            BookId = 1,
            IsPublic = isPublic
        });

        Assert.Equal(isPublic, club.IsPublic);
        Assert.Equal(isPublic, Assert.Single(db.BookClubs).IsPublic);

        var fetched = await service.GetAsync(club.Id, 1);

        Assert.NotNull(fetched);
        Assert.Equal(isPublic, fetched.IsPublic);
    }

    [Fact]
    public async Task Discover_ExcludesPrivateClubs()
    {
        using var db = await CreateContextAsync();
        var service = new BookClubService(db);

        var publicClub = await CreateAsync(service, "Public Readers");

        await service.CreateAsync(1, new CreateBookClubDto
        {
            Name = "Private Readers",
            BookId = 1,
            IsPublic = false
        });

        var result = await service.DiscoverAsync(
            2,
            new DiscoverBookClubsQueryDto());

        Assert.Equal(1, result.TotalCount);
        Assert.Equal(publicClub.Id, Assert.Single(result.Items).Id);
    }

    [Fact]
    public async Task PrivateClub_NonMemberCannotAccessJoinOrLeave()
    {
        using var db = await CreateContextAsync();
        var service = new BookClubService(db);

        var club = await service.CreateAsync(1, new CreateBookClubDto
        {
            Name = "Private Readers",
            BookId = 1,
            IsPublic = false
        });

        Assert.Null(await service.GetAsync(club.Id, 2));
        Assert.Null(await service.JoinAsync(club.Id, 2));
        Assert.False(await service.LeaveAsync(club.Id, 2));
        Assert.Empty(await service.GetMineAsync(2));

        Assert.Single(db.ClubMemberships);
    }

    [Fact]
    public async Task PrivateClub_OwnerCanAccessClub()
    {
        using var db = await CreateContextAsync();
        var service = new BookClubService(db);

        var club = await service.CreateAsync(1, new CreateBookClubDto
        {
            Name = "Private Readers",
            BookId = 1,
            IsPublic = false
        });

        var fetched = await service.GetAsync(club.Id, 1);
        var mine = await service.GetMineAsync(1);

        Assert.NotNull(fetched);
        Assert.False(fetched.IsPublic);
        Assert.Equal(club.Id, Assert.Single(mine).Id);
    }
}
