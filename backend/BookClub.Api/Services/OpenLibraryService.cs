using System.Diagnostics;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;
using System.Globalization;
using BookClub.Api.DTOs;
using BookClub.Api.Metrics;

namespace BookClub.Api.Services;

public class OpenLibraryService
{
    private readonly HttpClient _httpClient;
    private readonly OpenLibrarySearchCache _cache;

    public OpenLibraryService(
        HttpClient httpClient,
        OpenLibrarySearchCache cache)
    {
        _httpClient = httpClient;
        _cache = cache;
    }

    public async Task<List<BookSearchResultDto>> SearchBooksAsync(
        string query,
        CancellationToken cancellationToken = default,
        int limit = 100)
    {
        cancellationToken.ThrowIfCancellationRequested();
        BookClubMetrics.BookSearchCount.Add(1);

        var normalizedQuery = query.Trim();
        var cacheKey = $"limit:{limit}|{normalizedQuery}";

        return await _cache.GetOrCreateAsync(
            cacheKey,
            async () =>
            {
                // The in-flight request is shared across callers. Cancel only
                // this caller's wait, not the shared upstream HTTP request.
                using var timeout = new CancellationTokenSource(
                    TimeSpan.FromSeconds(20));

                return await FetchBooksFromOpenLibraryAsync(
                    normalizedQuery,
                    limit,
                    timeout.Token);
            },
            cancellationToken);
    }

    private async Task<List<BookSearchResultDto>> FetchBooksFromOpenLibraryAsync(
        string normalizedQuery,
        int limit,
        CancellationToken cancellationToken = default)
    {
        var isIsbn = TryNormalizeIsbn(
            normalizedQuery,
            out var isbnQuery);

        string searchQuery;

        if (isIsbn)
        {
            searchQuery = $"isbn:{isbnQuery}";
        }
        else
        {
            var escapedQuery =
                EscapeSearchQuery(normalizedQuery);

            searchQuery =
                $"title:{escapedQuery} OR author:{escapedQuery}";
        }

        var encodedQuery =
            Uri.EscapeDataString(searchQuery);

        var url =
            $"search.json?q={encodedQuery}&limit={limit}" +
            "&fields=key,title,author_name,cover_i,first_publish_year,isbn,publisher,alternative_title,author_alternative_name";

        using var response =
            await GetOpenLibraryResponseAsync(
                url,
                cancellationToken);

        response.EnsureSuccessStatusCode();

        await using var stream =
            await response.Content.ReadAsStreamAsync(
                cancellationToken);

        var openLibraryResponse =
            await JsonSerializer.DeserializeAsync<OpenLibrarySearchResponse>(
                stream,
                cancellationToken: cancellationToken);

        if (openLibraryResponse?.Docs == null)
        {
            return new List<BookSearchResultDto>();
        }

        var docs = openLibraryResponse.Docs
            .Where(book =>
                !string.IsNullOrWhiteSpace(book.Title));

        if (!isIsbn)
        {
            docs = docs.Where(book =>
            new[] { book.Title! }
                .Concat(book.AlternativeTitles ?? [])
                .Concat(book.AuthorName ?? [])
                .Concat(book.AuthorAlternativeNames ?? [])
                .Any(text => Matches(text, normalizedQuery)));
        }

        var results = docs
            .Take(30)
            .Select(book =>
            {
                var (isbn10, isbn13) =
                    PickIsbns(book.Isbn);

                return new BookSearchResultDto
                {
                    ExternalId = book.Key ?? "",
                    Title = book.Title ?? "",
                    Author = book.AuthorName != null
                        ? string.Join(", ", book.AuthorName)
                        : "",
                    CoverUrl = book.CoverI.HasValue
                        ? $"https://covers.openlibrary.org/b/id/{book.CoverI}-M.jpg"
                        : null,
                    Year = book.FirstPublishYear,
                    Isbn10 = isbn10,
                    Isbn13 = isbn13,
                    Publishers =
                        (book.Publishers ?? new List<string>())
                        .Distinct(
                            StringComparer.OrdinalIgnoreCase)
                        .Take(10)
                        .ToList()
                };
            })
            .ToList();

        // The small picker search may miss matches after local filtering.
        // Retry with the normal candidate limit only when more docs exist.
        if (results.Count == 0 && limit < 100 &&
            openLibraryResponse.NumFound > openLibraryResponse.Docs.Count)
        {
            return await FetchBooksFromOpenLibraryAsync(
                normalizedQuery, 100, cancellationToken);
        }

        return results;
    }

    public async Task<WorkDetailsDto?> GetWorkAsync(
        string workId,
        CancellationToken cancellationToken = default)
    {
        var url = $"works/{Uri.EscapeDataString(workId)}.json";

        using var response =
            await GetOpenLibraryResponseAsync(
                url,
                cancellationToken);

        if (response.StatusCode == System.Net.HttpStatusCode.NotFound)
        {
            return null;
        }

        response.EnsureSuccessStatusCode();

        await using var stream =
            await response.Content.ReadAsStreamAsync(cancellationToken);

        var work =
            await JsonSerializer.DeserializeAsync<OpenLibraryWork>(
                stream,
                cancellationToken: cancellationToken);

        if (work is null || string.IsNullOrWhiteSpace(work.Title))
        {
            return null;
        }

        return new WorkDetailsDto
        {
            ExternalId = workId,
            Title = work.Title,
            Author = await GetAuthorNamesAsync(work.Authors, cancellationToken),
            Description = ReadDescription(work.Description),
            CoverUrl = work.Covers?.FirstOrDefault(c => c > 0) is int coverId
                ? $"https://covers.openlibrary.org/b/id/{coverId}-L.jpg"
                : null,
            FirstPublishDate = work.FirstPublishDate
        };
    }

    private async Task<string?> GetAuthorNamesAsync(
        List<OpenLibraryWorkAuthor>? authors,
        CancellationToken cancellationToken)
    {
        var lookups = (authors ?? [])
            .Select(a => a.Author?.Key)
            .Where(key => key?.StartsWith("/authors/") == true)
            .Take(3)
            .Select(key => GetAuthorNameAsync(key!, cancellationToken));

        var names = (await Task.WhenAll(lookups))
            .Where(name => !string.IsNullOrWhiteSpace(name))
            .ToList();

        return names.Count > 0 ? string.Join(", ", names) : null;
    }

    private async Task<string?> GetAuthorNameAsync(
        string key,
        CancellationToken cancellationToken)
    {
        try
        {
            using var response = await GetOpenLibraryResponseAsync(
                $"{key.TrimStart('/')}.json",
                cancellationToken);

            if (!response.IsSuccessStatusCode)
            {
                return null;
            }

            await using var stream =
                await response.Content.ReadAsStreamAsync(cancellationToken);

            var author =
                await JsonSerializer.DeserializeAsync<OpenLibraryAuthor>(
                    stream,
                    cancellationToken: cancellationToken);

            return author?.Name;
        }
        catch (Exception ex) when (
            ex is HttpRequestException or JsonException or OperationCanceledException
            && !cancellationToken.IsCancellationRequested)
        {
            return null;
        }
    }

    public async Task<PagedResult<EditionSearchResultDto>?> SearchEditionsAsync(
        string workId,
        CancellationToken cancellationToken = default,
        int limit = 20,
        int offset = 0)
    {
        var url = $"works/{Uri.EscapeDataString(workId)}/editions.json" +
            $"?limit={limit}&offset={offset}";

        using var response =
            await GetOpenLibraryResponseAsync(
                url,
                cancellationToken);

        if (response.StatusCode == System.Net.HttpStatusCode.NotFound)
        {
            return null;
        }

        response.EnsureSuccessStatusCode();

        await using var stream =
            await response.Content.ReadAsStreamAsync(cancellationToken);

        var openLibraryResponse =
            await JsonSerializer.DeserializeAsync<OpenLibraryEditionsResponse>(
                stream,
                cancellationToken: cancellationToken);

        var entries = openLibraryResponse?.Entries ?? new List<OpenLibraryEdition>();

        var items = entries
            .Where(e => !string.IsNullOrWhiteSpace(e.Title))
            .Select(e => new EditionSearchResultDto
            {
                ExternalId = e.Key?.Split('/').Last() ?? "",
                WorkExternalId = workId,
                Title = e.Title ?? "",
                Subtitle = e.Subtitle,
                CoverUrl = e.Covers?.FirstOrDefault(c => c > 0) is int coverId
                    ? $"https://covers.openlibrary.org/b/id/{coverId}-M.jpg"
                    : null,
                PublishDate = e.PublishDate,
                Isbn10 = e.Isbn10?.FirstOrDefault(),
                Isbn13 = e.Isbn13?.FirstOrDefault(),
                Publishers = (e.Publishers ?? new List<string>())
                    .Distinct(StringComparer.OrdinalIgnoreCase)
                    .Take(10)
                    .ToList(),
                PageCount = e.NumberOfPages,
                Format = e.PhysicalFormat,
                Language = e.Languages?.FirstOrDefault()?.Key?.Split('/').Last()
            })
            .ToList();

        return new PagedResult<EditionSearchResultDto>
        {
            Total = openLibraryResponse?.Size ?? offset + entries.Count,
            Items = items
        };
    }

    private static bool Matches(string text, string query) =>
        CultureInfo.InvariantCulture.CompareInfo.IndexOf(
            text,
            query,
            CompareOptions.IgnoreCase) >= 0; // add  | CompareOptions.IgnoreNonSpace to ignore diacritics

    // Open Library returns the description either as a plain string
    // or as an object like { "type": "/type/text", "value": "..." }.
    private static string? ReadDescription(JsonElement? description)
    {
        if (description is not { } value)
        {
            return null;
        }

        return value.ValueKind switch
        {
            JsonValueKind.String => value.GetString(),
            JsonValueKind.Object
                when value.TryGetProperty("value", out var text)
                    && text.ValueKind == JsonValueKind.String => text.GetString(),
            _ => null
        };
    }

    private static string EscapeSearchQuery(string query)
    {
        return Regex.Replace(
            query,
            @"(\+|-|&&|\|\||!|\(|\)|\{|\}|\[|\]|\^|""|~|\*|\?|:|\\|/)",
            @"\$1");
    }

    private static (string? Isbn10, string? Isbn13) PickIsbns(
        List<string>? isbns)
    {
        if (isbns is null)
        {
            return (null, null);
        }

        var cleaned = isbns
            .Select(i => i.Replace("-", "").Trim())
            .ToList();

        return (
            cleaned.FirstOrDefault(i => i.Length == 10),
            cleaned.FirstOrDefault(i => i.Length == 13)
        );
    }

    private static bool TryNormalizeIsbn(string input, out string isbn)
    {
        // Remove hyphens and spaces: "978-0-14-032872-1" -> "9780140328721"
        isbn = input.Replace("-", "").Replace(" ", "").ToUpperInvariant();
        return Regex.IsMatch(isbn, @"^(\d{13}|\d{9}[\dX])$");
    }

    private class OpenLibrarySearchResponse
    {
        [JsonPropertyName("numFound")]
        public long NumFound { get; set; }

        [JsonPropertyName("docs")]
        public List<OpenLibraryBook> Docs { get; set; } = new();
    }

    private class OpenLibraryWork
    {
        [JsonPropertyName("title")]
        public string? Title { get; set; }

        [JsonPropertyName("description")]
        public JsonElement? Description { get; set; }

        [JsonPropertyName("covers")]
        public List<int>? Covers { get; set; }

        [JsonPropertyName("first_publish_date")]
        public string? FirstPublishDate { get; set; }

        [JsonPropertyName("authors")]
        public List<OpenLibraryWorkAuthor>? Authors { get; set; }
    }

    private class OpenLibraryWorkAuthor
    {
        [JsonPropertyName("author")]
        public OpenLibraryKeyRef? Author { get; set; }
    }

    private class OpenLibraryAuthor
    {
        [JsonPropertyName("name")]
        public string? Name { get; set; }
    }

    private class OpenLibraryEditionsResponse
    {
        [JsonPropertyName("size")]
        public int? Size { get; set; }

        [JsonPropertyName("entries")]
        public List<OpenLibraryEdition>? Entries { get; set; }
    }

    private class OpenLibraryEdition
    {
        [JsonPropertyName("key")]
        public string? Key { get; set; }

        [JsonPropertyName("title")]
        public string? Title { get; set; }

        [JsonPropertyName("covers")]
        public List<int>? Covers { get; set; }

        [JsonPropertyName("publish_date")]
        public string? PublishDate { get; set; }

        [JsonPropertyName("isbn_10")]
        public List<string>? Isbn10 { get; set; }

        [JsonPropertyName("isbn_13")]
        public List<string>? Isbn13 { get; set; }

        [JsonPropertyName("publishers")]
        public List<string>? Publishers { get; set; }

        [JsonPropertyName("number_of_pages")]
        public int? NumberOfPages { get; set; }

        [JsonPropertyName("subtitle")]
        public string? Subtitle { get; set; }

        [JsonPropertyName("physical_format")]
        public string? PhysicalFormat { get; set; }

        [JsonPropertyName("languages")]
        public List<OpenLibraryKeyRef>? Languages { get; set; }
    }

    private class OpenLibraryKeyRef
    {
        [JsonPropertyName("key")]
        public string? Key { get; set; }
    }

    private class OpenLibraryBook
    {
        [JsonPropertyName("key")]
        public string? Key { get; set; }

        [JsonPropertyName("title")]
        public string? Title { get; set; }

        [JsonPropertyName("author_name")]
        public List<string>? AuthorName { get; set; }

        [JsonPropertyName("cover_i")]
        public int? CoverI { get; set; }

        [JsonPropertyName("first_publish_year")]
        public int? FirstPublishYear { get; set; }

        [JsonPropertyName("isbn")]
        public List<string>? Isbn { get; set; }

        [JsonPropertyName("publisher")]
        public List<string>? Publishers { get; set; }

        [JsonPropertyName("alternative_title")]
        public List<string>? AlternativeTitles { get; set; }

        [JsonPropertyName("author_alternative_name")]
        public List<string>? AuthorAlternativeNames { get; set; }
    }

    private async Task<HttpResponseMessage> GetOpenLibraryResponseAsync(
        string url,
        CancellationToken cancellationToken)
    {
        var stopwatch = Stopwatch.StartNew();

        try
        {
            return await _httpClient.GetAsync(url, cancellationToken);
        }
        finally
        {
            stopwatch.Stop();

            BookClubMetrics.OpenLibraryRequestDuration.Record(
                stopwatch.Elapsed.TotalSeconds);
        }
    }
}
