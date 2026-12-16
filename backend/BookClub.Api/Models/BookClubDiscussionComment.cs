namespace BookClub.Api.Models;

public class BookClubDiscussionComment
{
    public int Id { get; set; }

    public required int BookClubId { get; set; }
    public BookClub BookClub { get; set; } = null!;

    public required int AuthorUserId { get; set; }
    public User AuthorUser { get; set; } = null!;

    public required string Content { get; set; }

    public int RequiredProgressPercent { get; set; }

    public DateTime CreatedAtUtc { get; set; }
        = DateTime.UtcNow;
}
