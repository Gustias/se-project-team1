
using System.ComponentModel.DataAnnotations;

namespace BookClub.Api.DTOs;

public class DiscoverBookClubsQueryDto
{
    [StringLength(120)]
    public string? Search { get; set; }

    [RegularExpression("^(newest|popular)$")]
    public string Sort { get; set; } = "newest";

    [Range(1, 100000)]
    public int Page { get; set; } = 1;

    [Range(1, 50)]
    public int PageSize { get; set; } = 20;
}
