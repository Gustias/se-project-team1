using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using BookClub.Api.DTOs;

namespace BookClub.Api.Tests.IntegrationTests;

[Trait("Category", "Integration")]
public class StabilityAuditApiTests : IClassFixture<ApiFactory>
{
    private readonly ApiFactory _factory;

    public StabilityAuditApiTests(ApiFactory factory)
    {
        _factory = factory;
    }

    private record IdOnly(int Id);

    [Fact]
    public async Task CreateProgress_WhenPagesExceedTotal_Returns400()
    {
        var api = new ApiTestClient(_factory);
        await api.RegisterAndLoginAsync();
        var bookId = await api.CreateBookAsync();

        using var rejected = await api.PostAsync("/api/reading-progress", new
        {
            bookId,
            progress = 100,
            status = 0,
            totalPages = 200,
            pagesRead = 201
        });
        Assert.Equal(HttpStatusCode.BadRequest, rejected.StatusCode);

        var library = await api.Http.GetFromJsonAsync<List<ReadingListItemDto>>("/api/reading-progress");
        Assert.NotNull(library);
        Assert.DoesNotContain(library, item => item.BookId == bookId);
    }

    [Theory]
    [InlineData(201, null)]
    [InlineData(null, 49)]
    public async Task UpdateProgress_WhenPagesExceedEffectiveTotal_PreservesEntry(
        int? pagesRead, int? totalPages)
    {
        var api = new ApiTestClient(_factory);
        await api.RegisterAndLoginAsync();
        var bookId = await api.CreateBookAsync();
        using var created = await api.PostAsync("/api/reading-progress", new
        {
            bookId,
            progress = 25,
            status = 0,
            pagesRead = 50,
            totalPages = 200
        });
        created.EnsureSuccessStatusCode();
        var entry = await created.Content.ReadFromJsonAsync<IdOnly>();
        Assert.NotNull(entry);

        using var rejected = await api.PutAsync($"/api/reading-progress/{entry.Id}", new
        {
            progress = 25,
            status = 0,
            pagesRead,
            totalPages
        });
        Assert.Equal(HttpStatusCode.BadRequest, rejected.StatusCode);

        var actual = await api.Http.GetFromJsonAsync<GetReadingProgressDto>(
            $"/api/reading-progress/{entry.Id}");
        Assert.NotNull(actual);
        Assert.Equal(50, actual.PagesRead);
        Assert.Equal(200, actual.TotalPages);
    }

    [Theory]
    [InlineData("/api/users/search?q=reader")]
    [InlineData("/api/users/1")]
    public async Task Profiles_AnonymousRequest_Returns401(string path)
    {
        var api = new ApiTestClient(_factory);
        using var response = await api.Http.GetAsync(path);
        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task Profile_PrivateClub_IsVisibleOnlyToMembers()
    {
        var owner = new ApiTestClient(_factory);
        var ownerId = await owner.RegisterAndLoginAsync();
        var bookId = await owner.CreateBookAsync();
        using var publicClubResponse = await owner.PostAsync("/api/book-clubs", new
        {
            name = "Public audit club",
            bookId,
            isPublic = true
        });
        publicClubResponse.EnsureSuccessStatusCode();
        var publicClub = await publicClubResponse.Content.ReadFromJsonAsync<IdOnly>();
        Assert.NotNull(publicClub);
        using var privateClubResponse = await owner.PostAsync("/api/book-clubs", new
        {
            name = "Private audit club",
            bookId,
            isPublic = false
        });
        privateClubResponse.EnsureSuccessStatusCode();
        var privateClub = await privateClubResponse.Content.ReadFromJsonAsync<IdOnly>();
        Assert.NotNull(privateClub);

        var viewer = new ApiTestClient(_factory);
        await viewer.RegisterAndLoginAsync();
        var profile = await viewer.Http.GetFromJsonAsync<UserProfileDto>($"/api/users/{ownerId}");
        Assert.NotNull(profile);
        Assert.Contains(profile.Clubs, club => club.Id == publicClub.Id);
        Assert.DoesNotContain(profile.Clubs, club => club.Id == privateClub.Id);

        using var invitationResponse = await owner.PostAsync($"/api/book-clubs/{privateClub.Id}/invitations");
        invitationResponse.EnsureSuccessStatusCode();
        var invitation = await invitationResponse.Content.ReadFromJsonAsync<CreatedBookClubInvitationDto>();
        Assert.NotNull(invitation);
        using var accepted = await viewer.PostAsync("/api/book-clubs/invitations/accept", new { invitation.Token });
        accepted.EnsureSuccessStatusCode();

        profile = await viewer.Http.GetFromJsonAsync<UserProfileDto>($"/api/users/{ownerId}");
        Assert.NotNull(profile);
        Assert.Contains(profile.Clubs, club => club.Id == privateClub.Id && club.IsMember);
    }

    [Fact]
    public async Task ProfileSearch_DoesNotExposeAccountEmailField()
    {
        var api = new ApiTestClient(_factory);
        var userName = $"reader-{Guid.NewGuid():N}";
        var email = $"{Guid.NewGuid():N}@example.com";
        const string password = "Test-Passw0rd!";
        using var registered = await api.PostAsync("/api/auth/register", new { userName, email, password });
        registered.EnsureSuccessStatusCode();
        using var login = await api.PostAsync("/api/auth/login", new { email, password });
        login.EnsureSuccessStatusCode();

        using var search = await api.Http.GetAsync($"/api/users/search?q={userName}");
        search.EnsureSuccessStatusCode();
        using var document = JsonDocument.Parse(await search.Content.ReadAsStringAsync());
        var result = Assert.Single(document.RootElement.EnumerateArray());
        Assert.Equal(userName, result.GetProperty("userName").GetString());
        Assert.False(result.TryGetProperty("email", out _));
        Assert.DoesNotContain(email, result.GetRawText());
    }
}
