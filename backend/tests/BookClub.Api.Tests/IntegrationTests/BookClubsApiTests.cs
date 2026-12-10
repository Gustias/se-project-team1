using System.Net;
using System.Net.Http.Json;

namespace BookClub.Api.Tests.IntegrationTests;

[Trait("Category", "Integration")]
public class BookClubsApiTests : IClassFixture<ApiFactory>
{
    private const string Url = "/api/book-clubs";
    private readonly ApiFactory _factory;
    public BookClubsApiTests(ApiFactory factory) => _factory = factory;

    private record Club(int Id, string Name, int BookId, string BookTitle, int CreatedByUserId, int MemberCount, bool IsMember);
    private record Page(List<Club> Items, int TotalCount, int TotalPages, bool HasNextPage, bool HasPreviousPage);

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
}
