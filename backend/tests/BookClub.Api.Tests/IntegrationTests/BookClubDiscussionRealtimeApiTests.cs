using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using BookClub.Api.DTOs;
using BookClub.Api.Hubs;

namespace BookClub.Api.Tests.IntegrationTests;

[Trait("Category", "Integration")]
public class BookClubDiscussionRealtimeApiTests : IClassFixture<ApiFactory>
{
    private readonly ApiFactory _factory;

    public BookClubDiscussionRealtimeApiTests(ApiFactory factory)
    {
        _factory = factory;
    }

    private record IdOnly(int Id);
    private record UserView(string UserName);

    private async Task<(ApiTestClient Owner, int ClubId)> CreateClubAsync(bool isPublic = true)
    {
        var owner = new ApiTestClient(_factory);
        await owner.RegisterAndLoginAsync();
        var bookId = await owner.CreateBookAsync();
        using var created = await owner.PostAsync("/api/book-clubs", new
        {
            name = $"Readers {Guid.NewGuid():N}",
            bookId,
            isPublic
        });
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        return (owner, (await created.Content.ReadFromJsonAsync<IdOnly>())!.Id);
    }

    private async Task<ApiTestClient> CreateMemberAsync(int clubId)
    {
        var member = new ApiTestClient(_factory);
        await member.RegisterAndLoginAsync();
        using var joined = await member.PostAsync($"/api/book-clubs/{clubId}/join");
        joined.EnsureSuccessStatusCode();
        return member;
    }

    private static async Task PostCommentAsync(ApiTestClient api, int clubId, string content, int checkpoint = 0)
    {
        using var response = await api.PostAsync($"/api/book-clubs/{clubId}/discussions", new
        {
            content,
            requiredProgressPercent = checkpoint
        });
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
    }

    [Fact]
    public async Task Negotiate_Anonymous_Returns401()
    {
        var anonymous = new ApiTestClient(_factory);
        using var response = await anonymous.Http.PostAsync(
            $"{BookClubDiscussionHub.Path}/negotiate?negotiateVersion=1", null);
        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task Negotiate_UntrustedBrowserOrigin_Returns403()
    {
        var api = new ApiTestClient(_factory);
        await api.RegisterAndLoginAsync();
        using var request = new HttpRequestMessage(HttpMethod.Post,
            $"{BookClubDiscussionHub.Path}/negotiate?negotiateVersion=1");
        request.Headers.Add("Origin", "https://untrusted.example");
        using var response = await api.Http.SendAsync(request);
        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task Outsider_CannotSubscribeOrSendTyping(bool isPublic)
    {
        var (_, clubId) = await CreateClubAsync(isPublic);
        var outsider = new ApiTestClient(_factory);
        await outsider.RegisterAndLoginAsync();
        await using var hub = await TestHub.ConnectAsync(outsider.Http);

        var join = await hub.InvokeAsync("JoinDiscussion", clubId);
        Assert.True(join.Completion.TryGetProperty("error", out _));
        var typing = await hub.InvokeAsync("SetTyping", true);
        Assert.True(typing.Completion.TryGetProperty("error", out _));
    }

    [Fact]
    public async Task Member_ReceivesNotification_WithoutSpoilerContent()
    {
        var (owner, clubId) = await CreateClubAsync();
        var member = await CreateMemberAsync(clubId);
        await using var hub = await TestHub.ConnectAsync(member.Http);
        var join = await hub.InvokeAsync("JoinDiscussion", clubId);
        Assert.False(join.Completion.TryGetProperty("error", out _));

        var secret = $"SPOILER_{Guid.NewGuid():N}";
        await PostCommentAsync(owner, clubId, secret, 50);

        var notification = await hub.ReadEventAsync("DiscussionChanged");
        Assert.Empty(notification.GetProperty("arguments").EnumerateArray());
        Assert.DoesNotContain(secret, notification.GetRawText());

        var discussion = await member.Http.GetFromJsonAsync<BookClubDiscussionPageDto>(
            $"/api/book-clubs/{clubId}/discussions");
        var comment = Assert.Single(discussion!.Items);
        Assert.True(comment.IsSpoilerHidden);
        Assert.Null(comment.Content);
    }

    [Fact]
    public async Task FormerMember_DoesNotReceiveNewEvents_AndCannotType()
    {
        var (owner, clubId) = await CreateClubAsync();
        var member = await CreateMemberAsync(clubId);
        await using var hub = await TestHub.ConnectAsync(member.Http);
        var join = await hub.InvokeAsync("JoinDiscussion", clubId);
        Assert.False(join.Completion.TryGetProperty("error", out _));

        using var leave = await member.DeleteAsync($"/api/book-clubs/{clubId}/leave");
        leave.EnsureSuccessStatusCode();
        await PostCommentAsync(owner, clubId, "Members only");

        // The publish completed before this invocation. Read through its
        // completion, which also consumes any mistakenly queued event.
        var typing = await hub.InvokeAsync("SetTyping", true);
        Assert.True(typing.Completion.TryGetProperty("error", out _));
        Assert.DoesNotContain(typing.Events, message => TestHub.IsEvent(message, "DiscussionChanged"));

        var rejoin = await hub.InvokeAsync("JoinDiscussion", clubId);
        Assert.True(rejoin.Completion.TryGetProperty("error", out _));
    }

    [Fact]
    public async Task Notification_IsIsolatedToTheSubscribedClub()
    {
        var (firstOwner, firstClub) = await CreateClubAsync();
        var (otherOwner, otherClub) = await CreateClubAsync();
        await using var hub = await TestHub.ConnectAsync(otherOwner.Http);
        var join = await hub.InvokeAsync("JoinDiscussion", otherClub);
        Assert.False(join.Completion.TryGetProperty("error", out _));

        await PostCommentAsync(firstOwner, firstClub, "Different club");
        var barrier = await hub.InvokeAsync("JoinDiscussion", otherClub);
        Assert.False(barrier.Completion.TryGetProperty("error", out _));
        Assert.DoesNotContain(barrier.Events, message => TestHub.IsEvent(message, "DiscussionChanged"));
    }

    [Fact]
    public async Task Typing_UsesAuthenticatedIdentity_AndCanBeStopped()
    {
        var (owner, clubId) = await CreateClubAsync();
        var member = await CreateMemberAsync(clubId);
        var identity = await owner.Http.GetFromJsonAsync<IdOnly>("/api/auth/me");
        var user = await owner.Http.GetFromJsonAsync<UserView>("/api/auth/me");
        await using var sender = await TestHub.ConnectAsync(owner.Http);
        await using var receiver = await TestHub.ConnectAsync(member.Http);
        Assert.False((await sender.InvokeAsync("JoinDiscussion", clubId)).Completion.TryGetProperty("error", out _));
        Assert.False((await receiver.InvokeAsync("JoinDiscussion", clubId)).Completion.TryGetProperty("error", out _));

        var start = await sender.InvokeAsync("SetTyping", true);
        Assert.False(start.Completion.TryGetProperty("error", out _));
        Assert.DoesNotContain(start.Events, message => TestHub.IsEvent(message, "UserTyping"));
        var started = await receiver.ReadEventAsync("UserTyping");
        var arguments = started.GetProperty("arguments");
        Assert.Equal(identity!.Id, arguments[0].GetInt32());
        Assert.Equal(user!.UserName, arguments[1].GetString());
        var typingKey = arguments[2].GetString();
        Assert.False(string.IsNullOrWhiteSpace(typingKey));

        var stop = await sender.InvokeAsync("SetTyping", false);
        Assert.False(stop.Completion.TryGetProperty("error", out _));
        var stopped = await receiver.ReadEventAsync("UserStoppedTyping");
        Assert.Equal(typingKey, stopped.GetProperty("arguments")[0].GetString());
    }

    // Exercise the real SignalR JSON protocol over HTTP using the same
    // cookie-preserving TestServer client as the rest of the API tests.
    // Long polling needs no extra NuGet client or external network access.
    private sealed class TestHub : IAsyncDisposable
    {
        private const char Separator = '\u001e';
        private readonly HttpClient _http;
        private readonly string _url;
        private readonly Queue<JsonElement> _messages = new();
        private int _nextInvocation;

        private TestHub(HttpClient http, string token)
        {
            _http = http;
            _url = $"{BookClubDiscussionHub.Path}?id={Uri.EscapeDataString(token)}";
        }

        public static async Task<TestHub> ConnectAsync(HttpClient http)
        {
            using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(15));
            using var negotiation = await http.PostAsync(
                $"{BookClubDiscussionHub.Path}/negotiate?negotiateVersion=1", null, timeout.Token);
            negotiation.EnsureSuccessStatusCode();
            using var json = JsonDocument.Parse(await negotiation.Content.ReadAsStringAsync(timeout.Token));
            var hub = new TestHub(http, json.RootElement.GetProperty("connectionToken").GetString()!);

            // The first GET establishes the long polling transport.
            using var initial = await http.GetAsync(hub._url, timeout.Token);
            initial.EnsureSuccessStatusCode();
            await hub.SendAsync(new { protocol = "json", version = 1 }, timeout.Token);
            var handshake = await hub.ReadAsync(timeout.Token);
            Assert.False(handshake.TryGetProperty("error", out _));
            Assert.False(handshake.TryGetProperty("type", out _));
            return hub;
        }

        public static bool IsEvent(JsonElement message, string name) =>
            message.TryGetProperty("type", out var type) && type.GetInt32() == 1 &&
            message.TryGetProperty("target", out var target) && target.GetString() == name;

        public async Task<(JsonElement Completion, List<JsonElement> Events)> InvokeAsync(
            string target, params object[] arguments)
        {
            using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(15));
            var invocationId = (++_nextInvocation).ToString();
            await SendAsync(new { type = 1, invocationId, target, arguments }, timeout.Token);
            var events = new List<JsonElement>();
            while (true)
            {
                var message = await ReadAsync(timeout.Token);
                if (message.TryGetProperty("type", out var type) && type.GetInt32() == 3 &&
                    message.GetProperty("invocationId").GetString() == invocationId)
                {
                    return (message, events);
                }
                events.Add(message);
            }
        }

        public async Task<JsonElement> ReadEventAsync(string target)
        {
            using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(15));
            while (true)
            {
                var message = await ReadAsync(timeout.Token);
                if (IsEvent(message, target)) return message;
            }
        }

        private async Task SendAsync(object message, CancellationToken cancellationToken)
        {
            using var content = new StringContent(JsonSerializer.Serialize(message) + Separator,
                Encoding.UTF8, "text/plain");
            using var response = await _http.PostAsync(_url, content, cancellationToken);
            response.EnsureSuccessStatusCode();
        }

        private async Task<JsonElement> ReadAsync(CancellationToken cancellationToken)
        {
            while (_messages.Count == 0)
            {
                using var response = await _http.GetAsync(_url, cancellationToken);
                Assert.Equal(HttpStatusCode.OK, response.StatusCode);
                var body = await response.Content.ReadAsStringAsync(cancellationToken);
                foreach (var frame in body.Split(Separator, StringSplitOptions.RemoveEmptyEntries))
                {
                    using var document = JsonDocument.Parse(frame);
                    _messages.Enqueue(document.RootElement.Clone());
                }
            }
            return _messages.Dequeue();
        }

        public async ValueTask DisposeAsync()
        {
            using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(5));
            using var response = await _http.DeleteAsync(_url, timeout.Token);
        }
    }
}
