using BookClub.Api.Data;
using BookClub.Api.Extensions;
using BookClub.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;

namespace BookClub.Api.Hubs;

[Authorize]
public sealed class BookClubDiscussionHub : Hub
{
    public const string Path = "/api/hubs/book-club-discussions";
    private const string JoinedClubKey = "DiscussionClubId";
    private const string LastTypingKey = "LastTypingPulse";
    private const string TypingActiveKey = "TypingActive";
    private const string TypingIdentityKey = "TypingIdentity";
    private readonly AppDbContext _dbContext;
    private readonly DiscussionRealtimeNotifier _notifier;

    public BookClubDiscussionHub(
        AppDbContext dbContext,
        DiscussionRealtimeNotifier notifier)
    {
        _dbContext = dbContext;
        _notifier = notifier;
    }

    internal static string MemberGroup(int clubId, int userId) =>
        $"discussion:{clubId}:member:{userId}";

    public async Task JoinDiscussion(int clubId)
    {
        var userId = Context.User?.GetUserId();
        if (userId is null || clubId <= 0)
        {
            throw new HubException("Discussion unavailable.");
        }

        if (Context.Items.TryGetValue(JoinedClubKey, out var joined) &&
            joined is int joinedClubId && joinedClubId != clubId)
        {
            throw new HubException("Connect separately to another discussion.");
        }

        var isMember = await _dbContext.ClubMemberships.AnyAsync(
            membership => membership.BookClubId == clubId &&
                membership.UserId == userId.Value,
            Context.ConnectionAborted);

        if (!isMember)
        {
            throw new HubException("Discussion unavailable.");
        }

        await Groups.AddToGroupAsync(
            Context.ConnectionId,
            MemberGroup(clubId, userId.Value),
            Context.ConnectionAborted);

        Context.Items[JoinedClubKey] = clubId;
    }

    public async Task SetTyping(bool isTyping)
    {
        var userId = Context.User?.GetUserId();
        if (userId is null ||
            !Context.Items.TryGetValue(JoinedClubKey, out var joined) ||
            joined is not int clubId)
        {
            throw new HubException("Discussion unavailable.");
        }

        var now = DateTime.UtcNow;
        if (isTyping &&
            Context.Items.TryGetValue(LastTypingKey, out var last) &&
            last is DateTime lastPulse && now - lastPulse < TimeSpan.FromMilliseconds(1500))
        {
            return;
        }

        if (!isTyping && !Context.Items.ContainsKey(TypingActiveKey))
        {
            return;
        }

        // The authenticated member's identity is looked up on the server.
        // A client cannot supply another user's ID, name or club here.
        var member = await _dbContext.ClubMemberships.AsNoTracking()
            .Where(membership => membership.BookClubId == clubId &&
                membership.UserId == userId.Value)
            .Select(membership => new { membership.User.UserName })
            .SingleOrDefaultAsync(Context.ConnectionAborted);

        if (member is null)
        {
            throw new HubException("Discussion unavailable.");
        }

        if (isTyping)
        {
            Context.Items[LastTypingKey] = now;
            Context.Items[TypingActiveKey] = true;
        }
        else
        {
            Context.Items.Remove(TypingActiveKey);
        }

        // This random display key is distinct from the transport connection ID.
        if (!Context.Items.TryGetValue(TypingIdentityKey, out var identity))
        {
            identity = Guid.NewGuid().ToString("N");
            Context.Items[TypingIdentityKey] = identity;
        }

        await _notifier.NotifyTypingAsync(
            clubId, userId.Value, member.UserName ?? "Unknown user",
            (string)identity!, isTyping, Context.ConnectionAborted);
    }
}
