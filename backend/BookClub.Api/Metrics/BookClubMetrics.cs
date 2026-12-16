using System.Diagnostics.Metrics;

namespace BookClub.Api.Metrics;

public static class BookClubMetrics
{
    public const string MeterName = "BookClub.Api";

    private static readonly Meter Meter = new(MeterName);

    // Book search
    public static readonly Counter<long> BookSearchCount =
        Meter.CreateCounter<long>(
            "bookclub.search.count",
            description: "Number of initiated book searches.");

    // Cache
    public static readonly Counter<long> CacheHits =
        Meter.CreateCounter<long>(
            "bookclub.cache.hits",
            description: "Number of initial search cache hits.");

    public static readonly Counter<long> CacheMisses =
        Meter.CreateCounter<long>(
            "bookclub.cache.misses",
            description: "Number of search cache misses.");

    // Reading progress
    public static readonly Counter<long> ReadingProgressCreated =
        Meter.CreateCounter<long>(
            "bookclub.reading.progress.created",
            unit: "entries");

    public static readonly Counter<long> ReadingProgressUpdated =
        Meter.CreateCounter<long>(
            "bookclub.reading.progress.updated",
            unit: "entries");

    public static readonly Counter<long> ReadingProgressDeleted =
        Meter.CreateCounter<long>(
            "bookclub.reading.progress.deleted",
            unit: "entries");

    // Book clubs
    public static readonly Counter<long> BookClubsCreated =
        Meter.CreateCounter<long>(
            "bookclub.clubs.created",
            unit: "clubs");

    public static readonly Counter<long> ClubMembersJoined =
        Meter.CreateCounter<long>(
            "bookclub.clubs.members.joined",
            unit: "members");

    // Ratings
    public static readonly Counter<long> RatingsSubmitted =
        Meter.CreateCounter<long>(
            "bookclub.ratings.submitted",
            unit: "ratings");

    public static readonly Histogram<double> OpenLibraryRequestDuration =
        Meter.CreateHistogram<double>(
            "bookclub.openlibrary.request.duration",
            unit: "s",
            description: "Duration of Open Library API requests.");
}
