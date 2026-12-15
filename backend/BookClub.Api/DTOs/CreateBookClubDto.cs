using System.ComponentModel.DataAnnotations;

namespace BookClub.Api.DTOs;

public class CreateBookClubDto
{
    [Required]
    [StringLength(120, MinimumLength = 3)]
    public required string Name { get; set; }

    [Range(1, int.MaxValue)]
    public int BookId { get; set; }

    public bool IsPublic { get; set; } = true;
}
