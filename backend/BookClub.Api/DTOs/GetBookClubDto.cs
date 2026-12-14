
namespace BookClub.Api.DTOs;

public class GetBookClubDto
{
    public int Id { get; set; }
    public required string Name { get; set; }
    public int BookId { get; set; }
    public required string BookTitle { get; set; }
    public int CreatedByUserId { get; set; }
    public DateTime CreatedAtUtc { get; set; }
    public int MemberCount { get; set; }
    public string? BookAuthor { get; set; }
    public string? BookExternalId { get; set; }
    public string? BookIsbn13 { get; set; }
    public string? BookIsbn10 { get; set; }
    public bool IsPublic { get; set; }
}
