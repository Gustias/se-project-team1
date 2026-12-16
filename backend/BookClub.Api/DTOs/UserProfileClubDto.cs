namespace BookClub.Api.DTOs;

public class UserProfileClubDto
{
    public int Id { get; set; }
    public required string Name { get; set; }
    public DateTime JoinedAtUtc { get; set; }
    public bool IsMember { get; set; }
}
