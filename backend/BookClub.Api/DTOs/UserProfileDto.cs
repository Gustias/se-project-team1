namespace BookClub.Api.DTOs;

public class UserProfileDto
{
    public required string UserName { get; set; }
    public required List<UserProfileRatingDto> Ratings { get; set; }
    public required List<UserProfileClubDto> Clubs { get; set; }
}
