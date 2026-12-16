using System.Diagnostics.Metrics;

namespace BookClub.Api.Metrics;

public static class BookClubMetrics
{
    public const string MeterName = "BookClub.Api";

    private static readonly Meter Meter = new(MeterName);

    public static readonly Counter<long> BookSearchCount =
        Meter.CreateCounter<long>(
            "bookclub.search.count",
            description: "Number of initiated book searches.");

    public static readonly Counter<long> CacheHits =
        Meter.CreateCounter<long>(
            "bookclub.cache.hits",
            description: "Number of initial search cache hits.");

    public static readonly Counter<long> CacheMisses =
        Meter.CreateCounter<long>(
            "bookclub.cache.misses",
            description: "Number of initial search cache misses.");
}
