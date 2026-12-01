
using System.Net;
using System.Net.Http.Json;
using BookClub.Api.Data;
using BookClub.Api.DTOs;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace BookClub.Api.Tests.IntegrationTests;

[Trait("Category", "Integration")]
public class BookClubsApiTests : IClassFixture<ApiFactory>
{
    private readonly ApiFactory _factory;
    private readonly ApiTestClient _api;

    public BookClubsApiTests(ApiFactory factory)
    {
        _factory = factory;
        _api = new ApiTestClient(factory);
    }

    [Fact]
    public async Task Create_ValidRequest_CreatesClubAndMembership()
    {
        var userId = await _api.RegisterAndLoginAsync();
        var bookId = await _api.CreateBookAsync();

        using var response = await _api.PostAsync(
            "/api/book-clubs",
            new { name = "Sci-Fi Readers", bookId });

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        Assert.NotNull(response.Headers.Location);

        var club = await response.Content
            .ReadFromJsonAsync<GetBookClubDto>();

        Assert.NotNull(club);
        Assert.Equal("Sci-Fi Readers", club.Name);
        Assert.Equal(bookId, club.BookId);
        Assert.Equal("Dune", club.BookTitle);
        Assert.Equal(userId, club.CreatedByUserId);
        Assert.Equal(1, club.MemberCount);

        using var scope = _factory.Services.CreateScope();
        var db = scope.ServiceProvider
            .GetRequiredService<AppDbContext>();

        var membership = await db.ClubMemberships
            .AsNoTracking()
            .SingleAsync(m => m.BookClubId == club.Id);

        Assert.Equal(userId, membership.UserId);
    }

    [Fact]
    public async Task Create_ThenGet_ReturnsSameClub()
    {
        await _api.RegisterAndLoginAsync();
        var bookId = await _api.CreateBookAsync();

        using var created = await _api.PostAsync(
            "/api/book-clubs",
            new { name = "Fantasy Readers", bookId });

        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        Assert.NotNull(created.Headers.Location);

        var club = await created.Content
            .ReadFromJsonAsync<GetBookClubDto>();

        Assert.NotNull(club);

        using var response = await _api.Http.GetAsync(
            created.Headers.Location);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var fetched = await response.Content
            .ReadFromJsonAsync<GetBookClubDto>();

        Assert.NotNull(fetched);
        Assert.Equal(club.Id, fetched.Id);
        Assert.Equal("Fantasy Readers", fetched.Name);
    }

    [Fact]
    public async Task Create_WhenNotLoggedIn_Returns401()
    {
        using var response = await _api.PostAsync(
            "/api/book-clubs",
            new { name = "Test Club", bookId = 1 });

        Assert.Equal(
            HttpStatusCode.Unauthorized,
            response.StatusCode);
    }

    [Fact]
    public async Task Create_MissingBook_Returns404()
    {
        await _api.RegisterAndLoginAsync();

        using var response = await _api.PostAsync(
            "/api/book-clubs",
            new { name = "Test Club", bookId = 999999999 });

        Assert.Equal(
            HttpStatusCode.NotFound,
            response.StatusCode);
    }

    [Theory]
    [InlineData("")]
    [InlineData("AB")]
    [InlineData("   ")]
    public async Task Create_InvalidName_Returns400(string name)
    {
        await _api.RegisterAndLoginAsync();
        var bookId = await _api.CreateBookAsync();

        using var response = await _api.PostAsync(
            "/api/book-clubs",
            new { name, bookId });

        Assert.Equal(
            HttpStatusCode.BadRequest,
            response.StatusCode);
    }

    [Fact]
    public async Task Create_CannotSpoofCreatorId()
    {
        var userId = await _api.RegisterAndLoginAsync();
        var bookId = await _api.CreateBookAsync();

        var otherApi = new ApiTestClient(_factory);
        var otherUserId = await otherApi.RegisterAndLoginAsync();

        using var response = await _api.PostAsync(
            "/api/book-clubs",
            new
            {
                name = "Secure Club",
                bookId,
                createdByUserId = otherUserId
            });

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);

        var club = await response.Content
            .ReadFromJsonAsync<GetBookClubDto>();

        Assert.NotNull(club);
        Assert.Equal(userId, club.CreatedByUserId);
        Assert.NotEqual(otherUserId, club.CreatedByUserId);
    }

    [Fact]
    public async Task GetMine_ReturnsOnlyOwnClubs()
    {
        var ownerId = await _api.RegisterAndLoginAsync();
        var bookId = await _api.CreateBookAsync();

        using var created = await _api.PostAsync(
            "/api/book-clubs",
            new { name = "Owner Club", bookId });

        Assert.Equal(HttpStatusCode.Created, created.StatusCode);

        var club = await created.Content
            .ReadFromJsonAsync<GetBookClubDto>();

        Assert.NotNull(club);

        var otherApi = new ApiTestClient(_factory);
        var otherUserId = await otherApi.RegisterAndLoginAsync();

        var ownerClubs = await _api.Http
            .GetFromJsonAsync<List<GetBookClubDto>>(
                "/api/book-clubs/mine");

        var otherClubs = await otherApi.Http
            .GetFromJsonAsync<List<GetBookClubDto>>(
                "/api/book-clubs/mine");

        Assert.NotNull(ownerClubs);
        Assert.NotNull(otherClubs);

        Assert.Contains(ownerClubs, c => c.Id == club.Id);
        Assert.DoesNotContain(otherClubs, c => c.Id == club.Id);

        Assert.NotEqual(ownerId, otherUserId);
    }

    [Fact]
    public async Task Get_WhenNonMember_Returns404()
    {
        await _api.RegisterAndLoginAsync();
        var bookId = await _api.CreateBookAsync();

        using var created = await _api.PostAsync(
            "/api/book-clubs",
            new { name = "Members Club", bookId });

        Assert.Equal(HttpStatusCode.Created, created.StatusCode);

        var club = await created.Content
            .ReadFromJsonAsync<GetBookClubDto>();

        Assert.NotNull(club);

        var otherApi = new ApiTestClient(_factory);
        await otherApi.RegisterAndLoginAsync();

        using var response = await otherApi.Http.GetAsync(
            $"/api/book-clubs/{club.Id}");

        Assert.Equal(
            HttpStatusCode.NotFound,
            response.StatusCode);
    }

    [Fact]
    public async Task Get_WhenNotLoggedIn_Returns401()
    {
        using var response = await _api.Http.GetAsync(
            "/api/book-clubs/1");

        Assert.Equal(
            HttpStatusCode.Unauthorized,
            response.StatusCode);
    }

    [Fact]
    public async Task GetMine_WhenNotLoggedIn_Returns401()
    {
        using var response = await _api.Http.GetAsync(
            "/api/book-clubs/mine");

        Assert.Equal(
            HttpStatusCode.Unauthorized,
            response.StatusCode);
    }
}
