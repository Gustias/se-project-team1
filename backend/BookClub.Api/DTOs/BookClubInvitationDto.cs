
using System.ComponentModel.DataAnnotations;

namespace BookClub.Api.DTOs;

public record BookClubInvitationDto(
    int Id,
    DateTime CreatedAtUtc,
    DateTime ExpiresAtUtc,
    DateTime? RedeemedAtUtc,
    DateTime? RevokedAtUtc);

public record CreatedBookClubInvitationDto(
    int Id,
    string Token,
    DateTime ExpiresAtUtc);

public class AcceptBookClubInvitationDto
{
    [Required]
    [StringLength(64, MinimumLength = 64)]
    public required string Token { get; set; }
}
