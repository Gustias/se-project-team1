using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using BookClub.Api.Data;
using BookClub.Api.DTOs;
using BookClub.Api.Models;
using Microsoft.Extensions.DependencyInjection;

namespace BookClub.Api.Tests.IntegrationTests;

[Trait("Category", "Integration")]
public class BookClubDiscussionsApiTests : IClassFixture<ApiFactory>
{
    private readonly ApiFactory _factory;

    public BookClubDiscussionsApiTests(ApiFactory factory)
    {
        _factory = factory;
    }

    private record IdOnly(int Id);

    private async Task<(ApiTestClient Owner, int ClubId, int BookId)> CreateClubAsync(
        bool isPublic = true)
    {
        var owner = new ApiTestClient(_factory);
        await owner.RegisterAndLoginAsync();
        var bookId = await owner.CreateBookAsync();
        using var response = await owner.PostAsync("/api/book-clubs", new
        {
            name = $"Readers {Guid.NewGuid():N}",
            bookId,
            isPublic
        });
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var club = await response.Content.ReadFromJsonAsync<IdOnly>();
        return (owner, club!.Id, bookId);
    }

    private static string Url(int clubId) => $"/api/book-clubs/{clubId}/discussions";

    private static async Task<int> PostCommentAsync(
        ApiTestClient api, int clubId, string content, int threshold)
    {
        using var response = await api.PostAsync(Url(clubId), new
        {
            content,
            requiredProgressPercent = threshold
        });
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<IdOnly>())!.Id;
    }

    [Fact]
    public async Task Spoilers_AreAbsentFromRawResponse_ThenUnlockAtThreshold()
    {
        var (owner, clubId, bookId) = await CreateClubAsync();
        var reader = new ApiTestClient(_factory);
        await reader.RegisterAndLoginAsync();
        using var join = await reader.PostAsync($"/api/book-clubs/{clubId}/join");
        join.EnsureSuccessStatusCode();

        var secret = $"SPOILER_{Guid.NewGuid():N}";
        await PostCommentAsync(owner, clubId, "General discussion", 0);
        var secretId = await PostCommentAsync(owner, clubId, secret, 50);

        using var before = await reader.Http.GetAsync(Url(clubId));
        before.EnsureSuccessStatusCode();
        Assert.True(before.Headers.CacheControl?.NoStore == true);
        var raw = await before.Content.ReadAsStringAsync();
        Assert.DoesNotContain(secret, raw);
        using var json = JsonDocument.Parse(raw);
        var hidden = json.RootElement.GetProperty("items").EnumerateArray()
            .Single(item => item.GetProperty("id").GetInt32() == secretId);
        Assert.True(hidden.GetProperty("isSpoilerHidden").GetBoolean());
        Assert.Equal(JsonValueKind.Null, hidden.GetProperty("content").ValueKind);

        using var progress = await reader.PostAsync("/api/reading-progress", new
        {
            bookId,
            progress = 49,
            status = (int)ReadingStatus.Reading,
            totalPages = 100,
            pagesRead = 49
        });
        progress.EnsureSuccessStatusCode();
        var progressId = (await progress.Content.ReadFromJsonAsync<IdOnly>())!.Id;
        var almost = await reader.Http.GetFromJsonAsync<BookClubDiscussionPageDto>(Url(clubId));
        Assert.NotNull(almost);
        Assert.Equal(49, almost.ViewerProgressPercent);
        Assert.Null(almost.Items.Single(c => c.Id == secretId).Content);

        using var update = await reader.PutAsync($"/api/reading-progress/{progressId}", new
        {
            progress = 50,
            status = (int)ReadingStatus.Reading,
            totalPages = 100,
            pagesRead = 50
        });
        update.EnsureSuccessStatusCode();
        var after = await reader.Http.GetFromJsonAsync<BookClubDiscussionPageDto>(Url(clubId));
        Assert.NotNull(after);
        Assert.Equal(50, after.ViewerProgressPercent);
        var unlocked = after.Items.Single(c => c.Id == secretId);
        Assert.False(unlocked.IsSpoilerHidden);
        Assert.Equal(secret, unlocked.Content);

        using var clear = await reader.DeleteAsync($"/api/reading-progress/{progressId}");
        clear.EnsureSuccessStatusCode();
        var reset = await reader.Http.GetFromJsonAsync<BookClubDiscussionPageDto>(Url(clubId));
        Assert.NotNull(reset);
        Assert.Equal(0, reset.ViewerProgressPercent);
        Assert.Null(reset.Items.Single(c => c.Id == secretId).Content);
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task Outsider_CannotReadOrPost(bool isPublic)
    {
        var (owner, clubId, _) = await CreateClubAsync(isPublic);
        await PostCommentAsync(owner, clubId, "Members only", 0);
        var outsider = new ApiTestClient(_factory);
        await outsider.RegisterAndLoginAsync();

        using var get = await outsider.Http.GetAsync(Url(clubId));
        using var post = await outsider.PostAsync(Url(clubId), new
        {
            content = "Unauthorized",
            requiredProgressPercent = 0
        });
        Assert.Equal(HttpStatusCode.NotFound, get.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, post.StatusCode);
        var page = await owner.Http.GetFromJsonAsync<BookClubDiscussionPageDto>(Url(clubId));
        Assert.Single(page!.Items);
    }

    [Fact]
    public async Task FormerMember_LosesAccess()
    {
        var (owner, clubId, _) = await CreateClubAsync();
        var reader = new ApiTestClient(_factory);
        await reader.RegisterAndLoginAsync();
        using var join = await reader.PostAsync($"/api/book-clubs/{clubId}/join");
        join.EnsureSuccessStatusCode();
        await PostCommentAsync(reader, clubId, "Member comment", 0);
        using var leave = await reader.DeleteAsync($"/api/book-clubs/{clubId}/leave");
        leave.EnsureSuccessStatusCode();
        using var get = await reader.Http.GetAsync(Url(clubId));
        using var post = await reader.PostAsync(Url(clubId), new
        {
            content = "Former member",
            requiredProgressPercent = 0
        });
        Assert.Equal(HttpStatusCode.NotFound, get.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, post.StatusCode);
        var page = await owner.Http.GetFromJsonAsync<BookClubDiscussionPageDto>(Url(clubId));
        Assert.Single(page!.Items);
    }

    [Fact]
    public async Task Anonymous_CannotReadOrPost()
    {
        var (_, clubId, _) = await CreateClubAsync();
        var anonymous = new ApiTestClient(_factory);
        using var get = await anonymous.Http.GetAsync(Url(clubId));
        using var post = await anonymous.PostAsync(Url(clubId), new
        {
            content = "Anonymous",
            requiredProgressPercent = 0
        });
        Assert.Equal(HttpStatusCode.Unauthorized, get.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, post.StatusCode);
    }

    [Theory]
    [InlineData("", 0)]
    [InlineData("   ", 0)]
    [InlineData("Invalid", -1)]
    [InlineData("Invalid", 101)]
    public async Task InvalidComment_Returns400(string content, int threshold)
    {
        var (owner, clubId, _) = await CreateClubAsync();
        using var response = await owner.PostAsync(Url(clubId), new
        {
            content,
            requiredProgressPercent = threshold
        });
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Pagination_ReturnsNewestFirstAndCorrectTotals()
    {
        var (owner, clubId, _) = await CreateClubAsync();
        var firstId = await PostCommentAsync(owner, clubId, "First", 0);
        var secondId = await PostCommentAsync(owner, clubId, "Second", 0);
        var newest = await owner.Http.GetFromJsonAsync<BookClubDiscussionPageDto>(
            $"{Url(clubId)}?page=1&pageSize=1");
        Assert.NotNull(newest);
        Assert.Equal(2, newest.TotalCount);
        Assert.True(newest.HasNextPage);
        Assert.Equal(secondId, Assert.Single(newest.Items).Id);
        var older = await owner.Http.GetFromJsonAsync<BookClubDiscussionPageDto>(
            $"{Url(clubId)}?page=2&pageSize=1");
        Assert.NotNull(older);
        Assert.True(older.HasPreviousPage);
        Assert.False(older.HasNextPage);
        Assert.Equal(firstId, Assert.Single(older.Items).Id);
    }

    [Fact]
    public async Task LegacyWorkAliases_SynchronizeProgressOnPostgres()
    {
        var owner = new ApiTestClient(_factory);
        await owner.RegisterAndLoginAsync();
        var reader = new ApiTestClient(_factory);
        var readerId = await reader.RegisterAndLoginAsync();
        int clubBookId;
        using (var scope = _factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var workId = $"OL{Random.Shared.NextInt64(1, long.MaxValue)}W";
            var clubBook = new Book { ExternalId = $"/works/{workId}", Title = "Dune" };
            var libraryBook = new Book { ExternalId = workId, Title = "Dune" };
            db.Books.AddRange(clubBook, libraryBook);
            await db.SaveChangesAsync();
            clubBookId = clubBook.Id;
            db.ReadingProgresses.Add(new ReadingProgress
            {
                UserId = readerId,
                BookId = libraryBook.Id,
                Status = ReadingStatus.Reading,
                Progress = 60,
                TotalPages = 100,
                PagesRead = 60
            });
            await db.SaveChangesAsync();
        }
        using var create = await owner.PostAsync("/api/book-clubs", new
        {
            name = "Legacy alias club",
            bookId = clubBookId
        });
        create.EnsureSuccessStatusCode();
        var clubId = (await create.Content.ReadFromJsonAsync<IdOnly>())!.Id;
        using var join = await reader.PostAsync($"/api/book-clubs/{clubId}/join");
        join.EnsureSuccessStatusCode();
        await PostCommentAsync(owner, clubId, "Unlocked", 60);
        await PostCommentAsync(owner, clubId, "Hidden", 61);
        var page = await reader.Http.GetFromJsonAsync<BookClubDiscussionPageDto>(Url(clubId));
        Assert.NotNull(page);
        Assert.Equal(60, page.ViewerProgressPercent);
        Assert.Equal("Unlocked", Assert.Single(page.Items.Where(c => !c.IsSpoilerHidden)).Content);
        Assert.Null(Assert.Single(page.Items.Where(c => c.IsSpoilerHidden)).Content);
    }
}
