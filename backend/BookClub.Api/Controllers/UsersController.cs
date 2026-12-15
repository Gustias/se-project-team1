using BookClub.Api.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace BookClub.Api.Controllers;

[ApiController]
[Route("api/users")]
[Authorize]
public class UsersController : ControllerBase
{
    private readonly UserManager<User> _userManager;

    public UsersController(UserManager<User> userManager)
    {
        _userManager = userManager;
    }

    [HttpGet("search")]
    public async Task<IActionResult> Search(
        [FromQuery] string? q,
        CancellationToken cancellationToken)
    {
        var term = q?.Trim() ?? string.Empty;

        if (term.Length < 2 || term.Length > 50)
        {
            return BadRequest(new
            {
                Message = "Enter between 2 and 50 characters."
            });
        }

        var normalized = _userManager.NormalizeName(term);

        // Only public fields: never return email or other account data.
        var users = await _userManager.Users
            .Where(user => user.NormalizedUserName!.Contains(normalized))
            .OrderBy(user => user.NormalizedUserName)
            .Take(20)
            .Select(user => new { user.Id, user.UserName })
            .ToListAsync(cancellationToken);

        return Ok(users);
    }
}
