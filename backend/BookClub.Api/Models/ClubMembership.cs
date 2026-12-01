
namespace BookClub.Api.Models;

public class ClubMembership
{
    public int Id { get; set; }

    public required int BookClubId { get; set; }
    public BookClub BookClub { get; set; } = null!;

    public required int UserId { get; set; }
    public User User { get; set; } = null!;

    public DateTime JoinedAtUtc { get; set; } = DateTime.UtcNow;
}
