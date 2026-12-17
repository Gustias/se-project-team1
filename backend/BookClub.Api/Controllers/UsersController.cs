using BookClub.Api.Data;
using BookClub.Api.DTOs;
using BookClub.Api.Extensions;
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

    private readonly AppDbContext _dbContext;

    public UsersController(
        UserManager<User> userManager,
        AppDbContext dbContext)
    {
        _userManager = userManager;
        _dbContext = dbContext;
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
            .Select(user => new UserSearchResultDto
            {
                Id = user.Id,
                UserName = user.UserName!
            })
            .ToListAsync(cancellationToken);

        return Ok(users);
    }

    [HttpGet("{id:int}")]
    public async Task<IActionResult> GetProfile(
        int id,
        CancellationToken cancellationToken)
    {
        var authenticatedUserId = User.GetUserId();
        if (authenticatedUserId is null)
        {
            return Unauthorized();
        }

        var viewerId = authenticatedUserId.Value;

        var userName = await _userManager.Users
            .Where(user => user.Id == id)
            .Select(user => user.UserName)
            .FirstOrDefaultAsync(cancellationToken);

        if (userName is null)
        {
            return NotFound();
        }

        var ratings = await _dbContext.BookRatingEntries
            .AsNoTracking()
            .Include(entry => entry.Book)
            .Where(entry => entry.UserId == id)
            .OrderByDescending(entry => entry.Id)
            .ToListAsync(cancellationToken);

        // Private clubs are listed only if the viewer belongs to them too.
        var clubs = await _dbContext.ClubMemberships
            .Where(m => m.UserId == id &&
                (m.BookClub.IsPublic ||
                 m.BookClub.Memberships.Any(v => v.UserId == viewerId)))
            .OrderByDescending(m => m.JoinedAtUtc)
            .Select(m => new UserProfileClubDto
            {
                Id = m.BookClubId,
                Name = m.BookClub.Name,
                JoinedAtUtc = m.JoinedAtUtc,
                IsMember = m.BookClub.Memberships.Any(v => v.UserId == viewerId)
            })
            .ToListAsync(cancellationToken);

        return Ok(new UserProfileDto
        {
            UserName = userName,
            Ratings = ratings.Select(entry => new UserProfileRatingDto
            {
                BookId = entry.BookId,
                ExternalId = entry.Book.ExternalId,
                Title = entry.Book.Title,
                Author = entry.Book.Author,
                Rating = entry.Rating.Value
            }).ToList(),
            Clubs = clubs
        });
    }
}
