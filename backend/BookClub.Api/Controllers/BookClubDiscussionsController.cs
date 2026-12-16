using BookClub.Api.DTOs;
using BookClub.Api.Extensions;
using BookClub.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace BookClub.Api.Controllers;

[Authorize]
[ApiController]
[Route("api/book-clubs/{id:int}/discussions")]
[ResponseCache(
    NoStore = true,
    Location = ResponseCacheLocation.None)]
public class BookClubDiscussionsController : ControllerBase
{
    private readonly BookClubDiscussionService _discussionService;
    private readonly DiscussionRealtimeNotifier _realtimeNotifier;

    public BookClubDiscussionsController(
        BookClubDiscussionService discussionService,
        DiscussionRealtimeNotifier realtimeNotifier)
    {
        _discussionService = discussionService;
        _realtimeNotifier = realtimeNotifier;
    }

    [HttpGet]
    public async Task<IActionResult> Get(
        int id,
        [FromQuery] BookClubDiscussionQueryDto request,
        CancellationToken cancellationToken)
    {
        var userId = User.GetUserId();

        if (userId is null)
        {
            return Unauthorized();
        }

        var discussion = await _discussionService.GetAsync(
            id,
            userId.Value,
            request.Page,
            request.PageSize,
            cancellationToken);

        if (discussion is null)
        {
            return NotFound();
        }

        return Ok(discussion);
    }

    [HttpPost]
    public async Task<IActionResult> Create(
        int id,
        [FromBody] CreateBookClubDiscussionCommentDto request,
        CancellationToken cancellationToken)
    {
        var userId = User.GetUserId();

        if (userId is null)
        {
            return Unauthorized();
        }

        var commentId = await _discussionService.CreateAsync(
            id,
            userId.Value,
            request.Content,
            request.RequiredProgressPercent,
            cancellationToken);

        if (commentId is null)
        {
            return NotFound();
        }

        // The comment is already committed. Delivery is best effort.
        await _realtimeNotifier.NotifyCommentAsync(id);

        return StatusCode(
            StatusCodes.Status201Created,
            new { Id = commentId.Value });
    }
}
