using System.ComponentModel.DataAnnotations;

namespace BookClub.Api.DTOs;

public class CreateBookClubDiscussionCommentDto
{
    [Required]
    [StringLength(4000, MinimumLength = 1)]
    public required string Content { get; set; }

    [Range(0, 100)]
    public required int RequiredProgressPercent { get; set; }
}
