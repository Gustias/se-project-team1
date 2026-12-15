using System.Diagnostics.Metrics;
using BookClub.Api.Metrics;
using BookClub.Api.Services;
using BookClub.Api.Tests.IntegrationTests;

namespace BookClub.Api.Tests;

[Collection("Metrics")]
public class OpenLibraryServiceTests
{
    [Fact]
    public async Task SearchBooksAsync_RecordsBookSearchCount()
    {
        using var cache = new OpenLibrarySearchCache(TimeSpan.FromMinutes(15));
        using var httpClient = new HttpClient(new FakeOpenLibraryHandler())
        {
            BaseAddress = new Uri("https://openlibrary.org/")
        };

        var service = new OpenLibraryService(httpClient, cache);

        using var listener = new MeterListener();

        long searchCount = 0;

        listener.InstrumentPublished = (instrument, meterListener) =>
        {
            if (instrument.Meter.Name == BookClubMetrics.MeterName && instrument.Name == "bookclub.search.count")
            {
                meterListener.EnableMeasurementEvents(instrument);
            }
        };

        listener.SetMeasurementEventCallback<long>(
            (instrument, measurement, tags, state) =>
            {
                Interlocked.Add(ref searchCount, measurement);
            });

        listener.Start();

        var first = await service.SearchBooksAsync("Dune");

        Assert.Single(first);
        Assert.Equal(1L, searchCount);

        var second = await service.SearchBooksAsync("Dune");

        Assert.Single(second);
        Assert.Equal(2L, searchCount);
    }
}
