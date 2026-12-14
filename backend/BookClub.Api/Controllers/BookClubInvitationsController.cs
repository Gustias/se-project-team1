
using BookClub.Api.DTOs;
using BookClub.Api.Extensions;
using BookClub.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace BookClub.Api.Controllers;

[Authorize]
[ApiController]
[Route("api/book-clubs")]
public class BookClubInvitationsController : ControllerBase
{
    private readonly BookClubInvitationService _service;

    public BookClubInvitationsController(
        BookClubInvitationService service)
    {
        _service = service;
    }

    [HttpPost("{clubId:int}/invitations")]
    public async Task<IActionResult> Create(
        int clubId,
        CancellationToken cancellationToken)
    {
        var userId = User.GetUserId();

        if (userId is null)
        {
            return Unauthorized();
        }

        var invitation = await _service.CreateAsync(
            clubId,
            userId.Value,
            cancellationToken);

        return invitation is null
            ? NotFound()
            : StatusCode(StatusCodes.Status201Created, invitation);
    }

    [HttpGet("{clubId:int}/invitations")]
    public async Task<IActionResult> Get(
        int clubId,
        CancellationToken cancellationToken)
    {
        var userId = User.GetUserId();

        if (userId is null)
        {
            return Unauthorized();
        }

        var invitations = await _service.GetAsync(
            clubId,
            userId.Value,
            cancellationToken);

        return invitations is null
            ? NotFound()
            : Ok(invitations);
    }

    [HttpDelete("{clubId:int}/invitations/{invitationId:int}")]
    public async Task<IActionResult> Revoke(
        int clubId,
        int invitationId,
        CancellationToken cancellationToken)
    {
        var userId = User.GetUserId();

        if (userId is null)
        {
            return Unauthorized();
        }

        var revoked = await _service.RevokeAsync(
            clubId,
            invitationId,
            userId.Value,
            cancellationToken);

        return revoked
            ? NoContent()
            : NotFound();
    }

    [AllowAnonymous]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    [HttpPost("invitations/preview")]
    public async Task<IActionResult> Preview(
        [FromBody] AcceptBookClubInvitationDto request,
        CancellationToken cancellationToken)
    {
        var preview = await _service.PreviewAsync(
            request.Token, cancellationToken);

        return preview is null
            ? NotFound(new { message = "This invitation is no longer valid." })
            : Ok(preview);
    }

    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    [HttpPost("invitations/accept")]
    public async Task<IActionResult> Accept(
        [FromBody] AcceptBookClubInvitationDto request,
        CancellationToken cancellationToken)
    {
        var userId = User.GetUserId();

        if (userId is null)
        {
            return Unauthorized();
        }

        var clubId = await _service.AcceptAsync(
            request.Token,
            userId.Value,
            cancellationToken);

        return clubId is null
            ? NotFound(new { message = "This invitation can no longer be accepted." })
            : Ok(new { clubId });
    }
}
