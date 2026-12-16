using BookClub.Api.Data;
using BookClub.Api.Hubs;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;

namespace BookClub.Api.Services;

public sealed class DiscussionRealtimeNotifier
{
    private readonly AppDbContext _dbContext;
    private readonly IHubContext<BookClubDiscussionHub> _hub;
    private readonly ILogger<DiscussionRealtimeNotifier> _logger;

    public DiscussionRealtimeNotifier(
        AppDbContext dbContext,
        IHubContext<BookClubDiscussionHub> hub,
        ILogger<DiscussionRealtimeNotifier> logger)
    {
        _dbContext = dbContext;
        _hub = hub;
        _logger = logger;
    }

    public async Task NotifyCommentAsync(int clubId)
    {
        // Never send comment content through the hub. Each receiver reads
        // the existing spoiler-filtered API with its own authenticated user.
        try
        {
            using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(3));
            var groups = await GetMemberGroupsAsync(clubId, null, timeout.Token);
            if (groups.Length > 0)
            {
                await _hub.Clients.Groups(groups).SendAsync(
                    "DiscussionChanged", timeout.Token);
            }
        }
        catch (Exception)
        {
            // Notification failure must not turn a committed post into an
            // apparent failure that encourages the user to post it twice.
            _logger.LogWarning("A discussion refresh notification could not be delivered.");
        }
    }

    public async Task NotifyTypingAsync(
        int clubId,
        int userId,
        string userName,
        string connectionId,
        bool isTyping,
        CancellationToken cancellationToken)
    {
        var groups = await GetMemberGroupsAsync(clubId, userId, cancellationToken);
        if (groups.Length == 0) return;

        if (isTyping)
        {
            await _hub.Clients.Groups(groups).SendAsync(
                "UserTyping", userId, userName, connectionId, cancellationToken);
        }
        else
        {
            await _hub.Clients.Groups(groups).SendAsync(
                "UserStoppedTyping", connectionId, cancellationToken);
        }
    }

    private async Task<string[]> GetMemberGroupsAsync(
        int clubId,
        int? excludedUserId,
        CancellationToken cancellationToken)
    {
        // Resolve current membership for every publication. Old connections
        // from users who left the club are not targeted by new notifications.
        var query = _dbContext.ClubMemberships.AsNoTracking()
            .Where(membership => membership.BookClubId == clubId);

        if (excludedUserId.HasValue)
        {
            query = query.Where(membership => membership.UserId != excludedUserId.Value);
        }

        var memberIds = await query.Select(membership => membership.UserId)
            .ToListAsync(cancellationToken);

        return memberIds.Select(userId =>
            BookClubDiscussionHub.MemberGroup(clubId, userId)).ToArray();
    }
}
