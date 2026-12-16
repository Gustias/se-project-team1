namespace BookClub.Api.Models;

public class BookClub
{
    public int Id { get; set; }
    public required string Name { get; set; }

    public bool IsPublic { get; set; } = true;

    public required int BookId { get; set; }
    public Book Book { get; set; } = null!;

    public required int CreatedByUserId { get; set; }
    public User CreatedByUser { get; set; } = null!;

    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;

    public ICollection<ClubMembership> Memberships { get; set; }
        = new List<ClubMembership>();
}
