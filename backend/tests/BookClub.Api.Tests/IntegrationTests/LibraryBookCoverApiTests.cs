using System.Net.Http.Json;
using BookClub.Api.DTOs;

namespace BookClub.Api.Tests.IntegrationTests;

[Trait("Category", "Integration")]
public class LibraryBookCoverApiTests : IClassFixture<ApiFactory>
{
    private readonly ApiTestClient _api;

    public LibraryBookCoverApiTests(ApiFactory factory)
    {
        _api = new ApiTestClient(factory);
    }

    private record CreatedBook(int Id);

    [Theory]
    [InlineData("0441172717", "9780441172719")]
    [InlineData("0441172717", null)]
    [InlineData(null, "9780441172719")]
    [InlineData(null, null)]
    public async Task GetLibrary_ReturnsCoverIdentifiers(
        string? isbn10,
        string? isbn13)
    {
        var userId = await _api.RegisterAndLoginAsync();
        var workId = $"OL{Random.Shared.NextInt64(1000000000, long.MaxValue)}W";

        using var created = await _api.PostAsync("/api/books", new
        {
            externalId = $"/works/{workId}",
            title = "Cover regression test",
            author = "Test author",
            isbn10,
            isbn13
        });
        created.EnsureSuccessStatusCode();

        var book = await created.Content.ReadFromJsonAsync<CreatedBook>();
        Assert.NotNull(book);

        var progressId = await _api.CreateProgressAsync(userId, book.Id, 2);

        var entries = await _api.Http.GetFromJsonAsync<List<ReadingListItemDto>>(
            "/api/reading-progress");
        Assert.NotNull(entries);

        var entry = Assert.Single(entries, item => item.Id == progressId);
        Assert.Equal(book.Id, entry.BookId);
        Assert.Equal(workId, entry.ExternalId);
        Assert.Equal(isbn10, entry.Isbn10);
        Assert.Equal(isbn13, entry.Isbn13);
    }
}
