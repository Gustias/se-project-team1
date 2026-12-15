namespace BookClub.Api.Models;

public class BookClubInvitation
{
    public int Id { get; set; }

    public int BookClubId { get; set; }
    public BookClub BookClub { get; set; } = null!;

    public required string TokenHash { get; set; }

    public DateTime CreatedAtUtc { get; set; }
        = DateTime.UtcNow;

    public DateTime ExpiresAtUtc { get; set; }

    public DateTime? RedeemedAtUtc { get; set; }

    public DateTime? RevokedAtUtc { get; set; }
}
