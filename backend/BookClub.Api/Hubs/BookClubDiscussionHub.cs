using BookClub.Api.Data;
using BookClub.Api.Extensions;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;

namespace BookClub.Api.Hubs;

[Authorize]
public sealed class BookClubDiscussionHub : Hub
{
    public const string Path = "/api/hubs/book-club-discussions";
    private const string JoinedClubKey = "DiscussionClubId";
    private readonly AppDbContext _dbContext;

    public BookClubDiscussionHub(AppDbContext dbContext)
    {
        _dbContext = dbContext;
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
}
