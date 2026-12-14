
using BookClub.Api.DTOs;
using BookClub.Api.Extensions;
using BookClub.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using BookClub.Api.Exceptions;

namespace BookClub.Api.Controllers;

[Authorize]
[ApiController]
[Route("api/book-clubs")]
public class BookClubsController : ControllerBase
{
    private readonly BookClubService _bookClubService;

    public BookClubsController(BookClubService bookClubService)
    {
        _bookClubService = bookClubService;
    }

    [HttpPost]
    public async Task<IActionResult> Create(
        [FromBody] CreateBookClubDto request,
        CancellationToken cancellationToken)
    {
        var userId = User.GetUserId();

        if (userId is null)
        {
            return Unauthorized();
        }

        var club = await _bookClubService.CreateAsync(
            userId.Value,
            request,
            cancellationToken);

        return CreatedAtAction(
            nameof(Get),
            new { id = club.Id },
            club);
    }

    [HttpGet("mine")]
    public async Task<IActionResult> GetMine(
        CancellationToken cancellationToken)
    {
        var userId = User.GetUserId();

        if (userId is null)
        {
            return Unauthorized();
        }

        var clubs = await _bookClubService.GetMineAsync(
            userId.Value,
            cancellationToken);

        return Ok(clubs);
    }

    [HttpGet("{id:int}")]
    public async Task<IActionResult> Get(
        int id,
        CancellationToken cancellationToken)
    {
        var userId = User.GetUserId();

        if (userId is null)
        {
            return Unauthorized();
        }

        var club = await _bookClubService.GetAsync(
            id,
            userId.Value,
            cancellationToken);

        if (club is null)
        {
            return NotFound();
        }

        return Ok(club);
    }

    [HttpGet("discover")]
    public async Task<IActionResult> Discover(
        [FromQuery] DiscoverBookClubsQueryDto request,
        CancellationToken cancellationToken)
    {
        var userId = User.GetUserId();

        if (userId is null)
        {
            return Unauthorized();
        }

        var result = await _bookClubService.DiscoverAsync(
            userId.Value,
            request,
            cancellationToken);

        return Ok(result);
    }

    [HttpPost("{id:int}/join")]
    public async Task<IActionResult> Join(
        int id,
        CancellationToken cancellationToken)
    {
        var userId = User.GetUserId();

        if (userId is null)
        {
            return Unauthorized();
        }

        var club = await _bookClubService.JoinAsync(
            id,
            userId.Value,
            cancellationToken);

        if (club is null)
        {
            return NotFound();
        }

        return Ok(club);
    }

    [HttpDelete("{id:int}/leave")]
    public async Task<IActionResult> Leave(
        int id,
        CancellationToken cancellationToken)
    {
        var userId = User.GetUserId();

        if (userId is null)
        {
            return Unauthorized();
        }

        try
        {
            var success = await _bookClubService.LeaveAsync(
                id,
                userId.Value,
                cancellationToken);

            if (!success)
            {
                return NotFound();
            }

            return NoContent();
        }
        catch (BookClubOwnerCannotLeaveException exception)
        {
            return Conflict(new ProblemDetails
            {
                Status = StatusCodes.Status409Conflict,
                Title = "Club owner cannot leave",
                Detail = exception.Message
            });
        }
    }

    [HttpPut("{id:int}/visibility")]
    public async Task<IActionResult> UpdateVisibility(
        int id,
        [FromBody] UpdateBookClubVisibilityDto request,
        CancellationToken cancellationToken)
    {
        var userId = User.GetUserId();

        if (userId is null)
        {
            return Unauthorized();
        }

        var updated = await _bookClubService
            .UpdateVisibilityAsync(
                id,
                userId.Value,
                request.IsPublic,
                cancellationToken);

        return updated
            ? NoContent()
            : NotFound();
    }
}
