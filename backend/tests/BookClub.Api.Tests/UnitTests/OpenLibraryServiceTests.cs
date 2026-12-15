using System.Diagnostics.Metrics;
using System.Net;
using System.Text;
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

    [Fact]
    public async Task SearchBooksAsync_DifferentLimitsHaveIndependentCacheEntries()
    {
        using var cache = new OpenLibrarySearchCache(TimeSpan.FromMinutes(15));
        using var handler = new TrackingSearchHandler();
        using var client = new HttpClient(handler)
        {
            BaseAddress = new Uri("https://openlibrary.org/")
        };
        var service = new OpenLibraryService(client, cache);

        await service.SearchBooksAsync("Dune", limit: 40);
        await service.SearchBooksAsync("Dune", limit: 100);
        await service.SearchBooksAsync("Dune", limit: 40);

        Assert.Equal(2, handler.Requests.Count);
        Assert.Contains("limit=40", handler.Requests[0]);
        Assert.Contains("limit=100", handler.Requests[1]);
    }

    [Fact]
    public async Task SearchBooksAsync_CancellingFirstCallerDoesNotCancelSharedRequest()
    {
        using var cache = new OpenLibrarySearchCache(TimeSpan.FromMinutes(15));
        using var handler = new TrackingSearchHandler(waitForRelease: true);
        using var client = new HttpClient(handler)
        {
            BaseAddress = new Uri("https://openlibrary.org/")
        };
        using var cancellation = new CancellationTokenSource();
        var service = new OpenLibraryService(client, cache);

        var first = service.SearchBooksAsync("Dune", cancellation.Token, 40);
        await handler.Started.Task.WaitAsync(TimeSpan.FromSeconds(5));
        var second = service.SearchBooksAsync("Dune", limit: 40);

        try
        {
            cancellation.Cancel();
            await Assert.ThrowsAnyAsync<OperationCanceledException>(
                async () => { await first; });
        }
        finally
        {
            handler.Release.TrySetResult(true);
        }

        Assert.Single(await second.WaitAsync(TimeSpan.FromSeconds(5)));
        Assert.Single(handler.Requests);
    }

    private sealed class TrackingSearchHandler : HttpMessageHandler
    {
        private readonly bool _waitForRelease;
        public List<string> Requests { get; } = new();
        public TaskCompletionSource<bool> Started { get; } = new(
            TaskCreationOptions.RunContinuationsAsynchronously);
        public TaskCompletionSource<bool> Release { get; } = new(
            TaskCreationOptions.RunContinuationsAsynchronously);

        public TrackingSearchHandler(bool waitForRelease = false)
        {
            _waitForRelease = waitForRelease;
        }

        protected override async Task<HttpResponseMessage> SendAsync(
            HttpRequestMessage request,
            CancellationToken cancellationToken)
        {
            Requests.Add(request.RequestUri!.Query);
            Started.TrySetResult(true);

            if (_waitForRelease)
            {
                await Release.Task.WaitAsync(cancellationToken);
            }

            return new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent("""
                    {"numFound":1,"docs":[{"key":"/works/OL123W","title":"Dune"}]}
                    """, Encoding.UTF8, "application/json")
            };
        }
    }
}
