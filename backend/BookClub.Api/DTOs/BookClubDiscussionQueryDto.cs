using System.ComponentModel.DataAnnotations;

namespace BookClub.Api.DTOs;

public class BookClubDiscussionQueryDto
{
    [Range(1, 100000)]
    public int Page { get; set; } = 1;

    [Range(1, 50)]
    public int PageSize { get; set; } = 20;
}
