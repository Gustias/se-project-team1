namespace BookClub.Api.DTOs;

public class UserProfileRatingDto
{
    public int BookId { get; set; }
    public required string ExternalId { get; set; }
    public required string Title { get; set; }
    public string? Author { get; set; }
    public int Rating { get; set; }
}
