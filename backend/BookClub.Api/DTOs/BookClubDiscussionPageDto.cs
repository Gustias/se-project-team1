namespace BookClub.Api.DTOs;

public class BookClubDiscussionPageDto
    : PagedResultDto<BookClubDiscussionCommentDto>
{
    public int ViewerProgressPercent { get; set; }
}
