using System.Net;
using System.Net.Http.Json;

namespace BookClub.Api.Tests.IntegrationTests;

[Trait("Category", "Integration")]
public class BookClubsApiTests : IClassFixture<ApiFactory>
{
    private const string Url = "/api/book-clubs";
    private readonly ApiFactory _factory;
    public BookClubsApiTests(ApiFactory factory) => _factory = factory;
    private record Club(
        int Id,
        string Name,
        int BookId,
        string BookTitle,
        int CreatedByUserId,
        int MemberCount,
        bool IsMember,
        bool IsPublic);
    private record Page(List<Club> Items, int TotalCount, int TotalPages, bool HasNextPage, bool HasPreviousPage);
    private record Invitation(
        int Id,
        string Token,
        DateTime ExpiresAtUtc);
    private record AcceptedInvitation(int ClubId);
    private async Task<(ApiTestClient Owner, int OwnerId, Club Club)> CreateAsync(string? name = null)
    {
        var owner = new ApiTestClient(_factory);
        var ownerId = await owner.RegisterAndLoginAsync();
        var bookId = await owner.CreateBookAsync();
        using var response = await owner.PostAsync(Url, new { name = name ?? $"Club {Guid.NewGuid():N}", bookId });
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var club = await response.Content.ReadFromJsonAsync<Club>();
        Assert.NotNull(club);
        Assert.Equal(ownerId, club.CreatedByUserId);
        Assert.Equal(bookId, club.BookId);
        Assert.Equal(1, club.MemberCount);
        return (owner, ownerId, club);
    }

    [Fact]
    public async Task Create_AndGetMine_ReturnOwnerClub()
    {
        var (owner, _, club) = await CreateAsync();
        var mine = await owner.Http.GetFromJsonAsync<List<Club>>($"{Url}/mine");
        Assert.Equal(club.Id, Assert.Single(mine!).Id);
        var fetched = await owner.Http.GetFromJsonAsync<Club>($"{Url}/{club.Id}");
        Assert.Equal(club.Id, fetched!.Id);
    }

    [Fact]
    public async Task Membership_Lifecycle_PersistsAcrossRequests()
    {
        var (owner, _, club) = await CreateAsync();
        var member = new ApiTestClient(_factory);
        await member.RegisterAndLoginAsync();
        using var hidden = await member.Http.GetAsync($"{Url}/{club.Id}");
        Assert.Equal(HttpStatusCode.NotFound, hidden.StatusCode);
        for (var i = 0; i < 2; i++)
        {
            using var joined = await member.PostAsync($"{Url}/{club.Id}/join");
            Assert.Equal(HttpStatusCode.OK, joined.StatusCode);
            Assert.Equal(2, (await joined.Content.ReadFromJsonAsync<Club>())!.MemberCount);
        }
        var mine = await member.Http.GetFromJsonAsync<List<Club>>($"{Url}/mine");
        Assert.Equal(club.Id, Assert.Single(mine!).Id);
        var discovery = await member.Http.GetFromJsonAsync<Page>($"{Url}/discover?search={Uri.EscapeDataString(club.Name)}");
        Assert.True(Assert.Single(discovery!.Items).IsMember);
        for (var i = 0; i < 2; i++)
        {
            using var left = await member.DeleteAsync($"{Url}/{club.Id}/leave");
            Assert.Equal(HttpStatusCode.NoContent, left.StatusCode);
        }
        Assert.Empty((await member.Http.GetFromJsonAsync<List<Club>>($"{Url}/mine"))!);
        var after = await owner.Http.GetFromJsonAsync<Club>($"{Url}/{club.Id}");
        Assert.Equal(1, after!.MemberCount);
        discovery = await member.Http.GetFromJsonAsync<Page>($"{Url}/discover?search={Uri.EscapeDataString(club.Name)}");
        Assert.False(Assert.Single(discovery!.Items).IsMember);
        using var denied = await member.Http.GetAsync($"{Url}/{club.Id}");
        Assert.Equal(HttpStatusCode.NotFound, denied.StatusCode);
    }

    [Fact]
    public async Task Owner_CannotLeave()
    {
        var (owner, _, club) = await CreateAsync();
        using var response = await owner.DeleteAsync($"{Url}/{club.Id}/leave");
        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        Assert.Equal(1, (await owner.Http.GetFromJsonAsync<Club>($"{Url}/{club.Id}"))!.MemberCount);
    }

    [Fact]
    public async Task MissingClub_Returns404()
    {
        var api = new ApiTestClient(_factory);
        await api.RegisterAndLoginAsync();
        using var join = await api.PostAsync($"{Url}/2147483647/join");
        using var leave = await api.DeleteAsync($"{Url}/2147483647/leave");
        using var get = await api.Http.GetAsync($"{Url}/2147483647");
        Assert.Equal(HttpStatusCode.NotFound, join.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, leave.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, get.StatusCode);
    }

    [Fact]
    public async Task Anonymous_EndpointsReturn401()
    {
        var api = new ApiTestClient(_factory);
        using var mine = await api.Http.GetAsync($"{Url}/mine");
        using var discover = await api.Http.GetAsync($"{Url}/discover");
        using var get = await api.Http.GetAsync($"{Url}/1");
        using var create = await api.PostAsync(Url, new { name = "Readers", bookId = 1 });
        using var join = await api.PostAsync($"{Url}/1/join");
        using var leave = await api.DeleteAsync($"{Url}/1/leave");
        foreach (var response in new[] { mine, discover, get, create, join, leave })
            Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Theory]
    [InlineData("page=0")]
    [InlineData("pageSize=0")]
    [InlineData("pageSize=100")]
    [InlineData("sort=invalid")]
    public async Task Discover_InvalidQuery_Returns400(string query)
    {
        var api = new ApiTestClient(_factory);
        await api.RegisterAndLoginAsync();
        using var response = await api.Http.GetAsync($"{Url}/discover?{query}");
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Discover_SearchSortAndPagination_WorkOnPostgres()
    {
        var prefix = Guid.NewGuid().ToString("N");
        var (owner, _, first) = await CreateAsync($"{prefix} First");
        var (_, _, second) = await CreateAsync($"{prefix} Second");
        var member = new ApiTestClient(_factory);
        await member.RegisterAndLoginAsync();
        using var joined = await member.PostAsync($"{Url}/{first.Id}/join");
        joined.EnsureSuccessStatusCode();
        var query = $"{Url}/discover?search={prefix.ToUpperInvariant()}&pageSize=1";
        var popular = await member.Http.GetFromJsonAsync<Page>($"{query}&sort=popular&page=1");
        Assert.Equal(2, popular!.TotalCount);
        Assert.Equal(2, popular.TotalPages);
        Assert.True(popular.HasNextPage);
        Assert.Equal(first.Id, Assert.Single(popular.Items).Id);
        Assert.True(popular.Items[0].IsMember);
        var next = await member.Http.GetFromJsonAsync<Page>($"{query}&sort=popular&page=2");
        Assert.Equal(second.Id, Assert.Single(next!.Items).Id);
        Assert.True(next.HasPreviousPage);
        var newest = await owner.Http.GetFromJsonAsync<Page>($"{query}&sort=newest");
        Assert.Equal(second.Id, Assert.Single(newest!.Items).Id);
        var empty = await owner.Http.GetFromJsonAsync<Page>($"{query}&page=3");
        Assert.Empty(empty!.Items);
    }

    [Fact]
    public async Task ConcurrentJoin_SameUser_AllSucceedAndCountOnce()
    {
        var (owner, _, club) = await CreateAsync();
        var member = new ApiTestClient(_factory);
        await member.RegisterAndLoginAsync();
        var responses = await Task.WhenAll(Enumerable.Range(0, 8).Select(_ => member.PostAsync($"{Url}/{club.Id}/join")));
        try
        {
            Assert.All(responses, response => Assert.Equal(HttpStatusCode.OK, response.StatusCode));
            var fetched = await owner.Http.GetFromJsonAsync<Club>($"{Url}/{club.Id}");
            Assert.Equal(2, fetched!.MemberCount);
        }
        finally
        {
            foreach (var response in responses) response.Dispose();
        }
    }

    [Fact]
    public async Task PrivateClub_IsHiddenAndRejectsUnauthorizedMembership()
    {
        var owner = new ApiTestClient(_factory);
        await owner.RegisterAndLoginAsync();

        var bookId = await owner.CreateBookAsync();
        var name = $"Private {Guid.NewGuid():N}";

        using var created = await owner.PostAsync(Url, new
        {
            name,
            bookId,
            isPublic = false
        });

        Assert.Equal(HttpStatusCode.Created, created.StatusCode);

        var club = await created.Content.ReadFromJsonAsync<Club>();

        Assert.NotNull(club);
        Assert.False(club.IsPublic);

        var outsider = new ApiTestClient(_factory);
        await outsider.RegisterAndLoginAsync();

        var discovery = await outsider.Http.GetFromJsonAsync<Page>(
            $"{Url}/discover?search={Uri.EscapeDataString(name)}");

        Assert.NotNull(discovery);
        Assert.Empty(discovery.Items);
        Assert.Equal(0, discovery.TotalCount);

        using var get = await outsider.Http.GetAsync(
            $"{Url}/{club.Id}");

        using var join = await outsider.PostAsync(
            $"{Url}/{club.Id}/join");

        using var leave = await outsider.DeleteAsync(
            $"{Url}/{club.Id}/leave");

        Assert.Equal(HttpStatusCode.NotFound, get.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, join.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, leave.StatusCode);

        var fetched = await owner.Http.GetFromJsonAsync<Club>(
            $"{Url}/{club.Id}");

        Assert.NotNull(fetched);
        Assert.False(fetched.IsPublic);
        Assert.Equal(1, fetched.MemberCount);

        var mine = await owner.Http.GetFromJsonAsync<List<Club>>(
            $"{Url}/mine");

        Assert.Equal(club.Id, Assert.Single(mine!).Id);
    }

    [Fact]
    public async Task Create_WithoutVisibility_DefaultsToPublic()
    {
        var (owner, _, club) = await CreateAsync();

        Assert.True(club.IsPublic);

        var fetched = await owner.Http.GetFromJsonAsync<Club>(
            $"{Url}/{club.Id}");

        Assert.NotNull(fetched);
        Assert.True(fetched.IsPublic);
    }

    private async Task<(ApiTestClient Owner, Club Club)>
        CreatePrivateClubAsync()
    {
        var owner = new ApiTestClient(_factory);
        await owner.RegisterAndLoginAsync();

        var bookId = await owner.CreateBookAsync();

        using var response = await owner.PostAsync(Url, new
        {
            name = $"Private {Guid.NewGuid():N}",
            bookId,
            isPublic = false
        });

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);

        var club = await response.Content.ReadFromJsonAsync<Club>();

        Assert.NotNull(club);
        Assert.False(club.IsPublic);

        return (owner, club);
    }

    private record InvitationPreview(string Name, string BookTitle, string? BookAuthor);

    [Fact]
    public async Task Invitation_Preview_ReturnsBasicDetailsWithoutRedeeming()
    {
        var (owner, club) = await CreatePrivateClubAsync();
        using var created = await owner.PostAsync($"{Url}/{club.Id}/invitations");
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        var invitation = await created.Content.ReadFromJsonAsync<Invitation>();
        Assert.NotNull(invitation);

        var anonymous = new ApiTestClient(_factory);
        for (var attempt = 0; attempt < 2; attempt++)
        {
            using var response = await anonymous.PostAsync(
                $"{Url}/invitations/preview", new { token = invitation.Token });
            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
            Assert.True(response.Headers.CacheControl?.NoStore == true);
            var preview = await response.Content.ReadFromJsonAsync<InvitationPreview>();
            Assert.NotNull(preview);
            Assert.Equal(club.Name, preview.Name);
            Assert.Equal(club.BookTitle, preview.BookTitle);
            Assert.Equal("Frank Herbert", preview.BookAuthor);
        }

        await anonymous.RegisterAndLoginAsync();
        using var hidden = await anonymous.Http.GetAsync($"{Url}/{club.Id}");
        Assert.Equal(HttpStatusCode.NotFound, hidden.StatusCode);
        using var accepted = await anonymous.PostAsync(
            $"{Url}/invitations/accept", new { token = invitation.Token });
        Assert.Equal(HttpStatusCode.OK, accepted.StatusCode);

        using var used = await anonymous.PostAsync(
            $"{Url}/invitations/preview", new { token = invitation.Token });
        Assert.Equal(HttpStatusCode.NotFound, used.StatusCode);
    }

    [Theory]
    [InlineData("revoked")]
    [InlineData("public")]
    [InlineData("expired")]
    [InlineData("unknown")]
    public async Task Invitation_Preview_UnavailableTokenReturnsNoClubDetails(string state)
    {
        var (owner, club) = await CreatePrivateClubAsync();
        using var created = await owner.PostAsync($"{Url}/{club.Id}/invitations");
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        var invitation = await created.Content.ReadFromJsonAsync<Invitation>();
        Assert.NotNull(invitation);
        var token = invitation.Token;

        if (state == "revoked")
        {
            using var revoked = await owner.DeleteAsync($"{Url}/{club.Id}/invitations/{invitation.Id}");
            Assert.Equal(HttpStatusCode.NoContent, revoked.StatusCode);
        }
        else if (state == "public")
        {
            using var updated = await owner.PutAsync($"{Url}/{club.Id}/visibility", new { isPublic = true });
            Assert.Equal(HttpStatusCode.NoContent, updated.StatusCode);
        }
        else if (state == "expired")
        {
            using var scope = Microsoft.Extensions.DependencyInjection.ServiceProviderServiceExtensions.CreateScope(_factory.Services);
            var db = Microsoft.Extensions.DependencyInjection.ServiceProviderServiceExtensions.GetRequiredService<global::BookClub.Api.Data.AppDbContext>(scope.ServiceProvider);
            var stored = await db.BookClubInvitations.FindAsync(invitation.Id);
            Assert.NotNull(stored);
            stored.CreatedAtUtc = DateTime.UtcNow.AddDays(-8);
            stored.ExpiresAtUtc = DateTime.UtcNow.AddDays(-1);
            await db.SaveChangesAsync();
        }
        else
        {
            token = new string('A', 64);
        }

        var anonymous = new ApiTestClient(_factory);
        using var response = await anonymous.PostAsync(
            $"{Url}/invitations/preview", new { token });
        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        var body = await response.Content.ReadAsStringAsync();
        Assert.Contains("This invitation is no longer valid.", body);
        Assert.DoesNotContain(club.Name, body);
    }

    [Fact]
    public async Task Invitation_Accept_CreatesMembership()
    {
        var (owner, club) = await CreatePrivateClubAsync();

        using var created = await owner.PostAsync(
            $"{Url}/{club.Id}/invitations");

        Assert.Equal(HttpStatusCode.Created, created.StatusCode);

        var invitation = await created.Content
            .ReadFromJsonAsync<Invitation>();

        Assert.NotNull(invitation);
        Assert.Equal(64, invitation.Token.Length);
        Assert.True(invitation.ExpiresAtUtc > DateTime.UtcNow);

        var member = new ApiTestClient(_factory);
        await member.RegisterAndLoginAsync();

        using var accepted = await member.PostAsync(
            $"{Url}/invitations/accept",
            new { token = invitation.Token });

        Assert.Equal(HttpStatusCode.OK, accepted.StatusCode);

        var result = await accepted.Content
            .ReadFromJsonAsync<AcceptedInvitation>();

        Assert.NotNull(result);
        Assert.Equal(club.Id, result.ClubId);

        var fetched = await member.Http.GetFromJsonAsync<Club>(
            $"{Url}/{club.Id}");

        Assert.NotNull(fetched);
        Assert.Equal(2, fetched.MemberCount);
        Assert.False(fetched.IsPublic);

        var mine = await member.Http.GetFromJsonAsync<List<Club>>(
            $"{Url}/mine");

        Assert.Equal(club.Id, Assert.Single(mine!).Id);
    }

    [Fact]
    public async Task Invitation_NonOwnerCannotManageInvitations()
    {
        var (owner, club) = await CreatePrivateClubAsync();

        using var created = await owner.PostAsync(
            $"{Url}/{club.Id}/invitations");

        Assert.Equal(HttpStatusCode.Created, created.StatusCode);

        var invitation = await created.Content
            .ReadFromJsonAsync<Invitation>();

        Assert.NotNull(invitation);

        var outsider = new ApiTestClient(_factory);
        await outsider.RegisterAndLoginAsync();

        using var unauthorizedCreate = await outsider.PostAsync(
            $"{Url}/{club.Id}/invitations");

        using var unauthorizedList = await outsider.Http.GetAsync(
            $"{Url}/{club.Id}/invitations");

        using var unauthorizedRevoke = await outsider.DeleteAsync(
            $"{Url}/{club.Id}/invitations/{invitation.Id}");

        Assert.Equal(
            HttpStatusCode.NotFound,
            unauthorizedCreate.StatusCode);

        Assert.Equal(
            HttpStatusCode.NotFound,
            unauthorizedList.StatusCode);

        Assert.Equal(
            HttpStatusCode.NotFound,
            unauthorizedRevoke.StatusCode);

        using var ownerList = await owner.Http.GetAsync(
            $"{Url}/{club.Id}/invitations");

        Assert.Equal(HttpStatusCode.OK, ownerList.StatusCode);
    }

    [Fact]
    public async Task Invitation_RevokedTokenCannotBeAccepted()
    {
        var (owner, club) = await CreatePrivateClubAsync();

        using var created = await owner.PostAsync(
            $"{Url}/{club.Id}/invitations");

        Assert.Equal(HttpStatusCode.Created, created.StatusCode);

        var invitation = await created.Content
            .ReadFromJsonAsync<Invitation>();

        Assert.NotNull(invitation);

        using var revoked = await owner.DeleteAsync(
            $"{Url}/{club.Id}/invitations/{invitation.Id}");

        Assert.Equal(HttpStatusCode.NoContent, revoked.StatusCode);

        var member = new ApiTestClient(_factory);
        await member.RegisterAndLoginAsync();

        using var accepted = await member.PostAsync(
            $"{Url}/invitations/accept",
            new { token = invitation.Token });

        Assert.Equal(HttpStatusCode.NotFound, accepted.StatusCode);
        Assert.Contains("This invitation can no longer be accepted.",
            await accepted.Content.ReadAsStringAsync());

        var fetched = await owner.Http.GetFromJsonAsync<Club>(
            $"{Url}/{club.Id}");

        Assert.NotNull(fetched);
        Assert.Equal(1, fetched.MemberCount);
    }

    [Fact]
    public async Task Invitation_ConcurrentAcceptance_OnlyOneSucceeds()
    {
        var (owner, club) = await CreatePrivateClubAsync();

        using var created = await owner.PostAsync(
            $"{Url}/{club.Id}/invitations");

        Assert.Equal(HttpStatusCode.Created, created.StatusCode);

        var invitation = await created.Content
            .ReadFromJsonAsync<Invitation>();

        Assert.NotNull(invitation);

        var first = new ApiTestClient(_factory);
        var second = new ApiTestClient(_factory);

        await first.RegisterAndLoginAsync();
        await second.RegisterAndLoginAsync();

        var responses = await Task.WhenAll(
            first.PostAsync(
                $"{Url}/invitations/accept",
                new { token = invitation.Token }),

            second.PostAsync(
                $"{Url}/invitations/accept",
                new { token = invitation.Token }));

        try
        {
            Assert.Single(responses.Where(
                r => r.StatusCode == HttpStatusCode.OK));

            Assert.Single(responses.Where(
                r => r.StatusCode == HttpStatusCode.NotFound));

            var fetched = await owner.Http.GetFromJsonAsync<Club>(
                $"{Url}/{club.Id}");

            Assert.NotNull(fetched);
            Assert.Equal(2, fetched.MemberCount);

            var rejectedClient =
                responses[0].StatusCode == HttpStatusCode.NotFound
                    ? first
                    : second;

            using var retry = await rejectedClient.PostAsync(
                $"{Url}/invitations/accept",
                new { token = invitation.Token });

            Assert.Equal(HttpStatusCode.NotFound, retry.StatusCode);
        }
        finally
        {
            foreach (var response in responses)
            {
                response.Dispose();
            }
        }
    }

    [Fact]
    public async Task Visibility_OwnerCanChangeVisibilityAndPreserveMembers()
    {
        var (owner, _, club) = await CreateAsync();

        var member = new ApiTestClient(_factory);
        await member.RegisterAndLoginAsync();

        using var joined = await member.PostAsync(
            $"{Url}/{club.Id}/join");

        Assert.Equal(HttpStatusCode.OK, joined.StatusCode);

        using var updated = await owner.PutAsync(
            $"{Url}/{club.Id}/visibility",
            new { isPublic = false });

        Assert.Equal(
            HttpStatusCode.NoContent,
            updated.StatusCode);

        var fetched = await member.Http.GetFromJsonAsync<Club>(
            $"{Url}/{club.Id}");

        Assert.NotNull(fetched);
        Assert.False(fetched.IsPublic);
        Assert.Equal(2, fetched.MemberCount);

        var outsider = new ApiTestClient(_factory);
        await outsider.RegisterAndLoginAsync();

        var query =
            $"{Url}/discover?search={Uri.EscapeDataString(club.Name)}";

        var hidden = await outsider.Http
            .GetFromJsonAsync<Page>(query);

        Assert.NotNull(hidden);
        Assert.Empty(hidden.Items);
        Assert.Equal(0, hidden.TotalCount);

        using var deniedJoin = await outsider.PostAsync(
            $"{Url}/{club.Id}/join");

        Assert.Equal(
            HttpStatusCode.NotFound,
            deniedJoin.StatusCode);

        using var makePublic = await owner.PutAsync(
            $"{Url}/{club.Id}/visibility",
            new { isPublic = true });

        Assert.Equal(
            HttpStatusCode.NoContent,
            makePublic.StatusCode);

        var discovery = await outsider.Http
            .GetFromJsonAsync<Page>(query);

        Assert.NotNull(discovery);

        var discoveredClub = Assert.Single(discovery.Items);

        Assert.Equal(club.Id, discoveredClub.Id);
        Assert.True(discoveredClub.IsPublic);
        Assert.Equal(2, discoveredClub.MemberCount);

        using var allowedJoin = await outsider.PostAsync(
            $"{Url}/{club.Id}/join");

        Assert.Equal(HttpStatusCode.OK, allowedJoin.StatusCode);
    }

    [Fact]
    public async Task Visibility_NonOwnerCannotChangeVisibility()
    {
        var (owner, _, club) = await CreateAsync();

        var member = new ApiTestClient(_factory);
        await member.RegisterAndLoginAsync();

        using var joined = await member.PostAsync(
            $"{Url}/{club.Id}/join");

        Assert.Equal(HttpStatusCode.OK, joined.StatusCode);

        using var denied = await member.PutAsync(
            $"{Url}/{club.Id}/visibility",
            new { isPublic = false });

        Assert.Equal(
            HttpStatusCode.NotFound,
            denied.StatusCode);

        var fetched = await owner.Http.GetFromJsonAsync<Club>(
            $"{Url}/{club.Id}");

        Assert.NotNull(fetched);
        Assert.True(fetched.IsPublic);

        var anonymous = new ApiTestClient(_factory);

        using var unauthorized = await anonymous.PutAsync(
            $"{Url}/{club.Id}/visibility",
            new { isPublic = false });

        Assert.Equal(
            HttpStatusCode.Unauthorized,
            unauthorized.StatusCode);
    }

    [Fact]
    public async Task Visibility_ChangingVisibilityRevokesInvitations()
    {
        var (owner, club) = await CreatePrivateClubAsync();

        using var created = await owner.PostAsync(
            $"{Url}/{club.Id}/invitations");

        Assert.Equal(
            HttpStatusCode.Created,
            created.StatusCode);

        var invitation = await created.Content
            .ReadFromJsonAsync<Invitation>();

        Assert.NotNull(invitation);

        using var makePublic = await owner.PutAsync(
            $"{Url}/{club.Id}/visibility",
            new { isPublic = true });

        Assert.Equal(
            HttpStatusCode.NoContent,
            makePublic.StatusCode);

        using var makePrivate = await owner.PutAsync(
            $"{Url}/{club.Id}/visibility",
            new { isPublic = false });

        Assert.Equal(
            HttpStatusCode.NoContent,
            makePrivate.StatusCode);

        var member = new ApiTestClient(_factory);
        await member.RegisterAndLoginAsync();

        using var rejected = await member.PostAsync(
            $"{Url}/invitations/accept",
            new { token = invitation.Token });

        Assert.Equal(
            HttpStatusCode.NotFound,
            rejected.StatusCode);

        using var newInvitation = await owner.PostAsync(
            $"{Url}/{club.Id}/invitations");

        Assert.Equal(
            HttpStatusCode.Created,
            newInvitation.StatusCode);

        var replacement = await newInvitation.Content
            .ReadFromJsonAsync<Invitation>();

        Assert.NotNull(replacement);

        using var unchanged = await owner.PutAsync(
            $"{Url}/{club.Id}/visibility",
            new { isPublic = false });

        Assert.Equal(
            HttpStatusCode.NoContent,
            unchanged.StatusCode);

        using var accepted = await member.PostAsync(
            $"{Url}/invitations/accept",
            new { token = replacement.Token });

        Assert.Equal(HttpStatusCode.OK, accepted.StatusCode);

        var fetched = await owner.Http.GetFromJsonAsync<Club>(
            $"{Url}/{club.Id}");

        Assert.NotNull(fetched);
        Assert.False(fetched.IsPublic);
        Assert.Equal(2, fetched.MemberCount);
    }
}
