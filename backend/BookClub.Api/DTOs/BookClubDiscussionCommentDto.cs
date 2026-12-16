namespace BookClub.Api.DTOs;

public class BookClubDiscussionCommentDto
{
    public int Id { get; set; }

    public int AuthorUserId { get; set; }

    public required string AuthorUserName { get; set; }

    public string? Content { get; set; }

    public int RequiredProgressPercent { get; set; }

    public bool IsSpoilerHidden { get; set; }

    public DateTime CreatedAtUtc { get; set; }
}
