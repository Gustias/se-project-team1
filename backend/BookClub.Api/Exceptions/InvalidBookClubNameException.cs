
namespace BookClub.Api.Exceptions;

public sealed class InvalidBookClubNameException : DomainException
{
    public InvalidBookClubNameException()
        : base("Club name must contain 3 to 120 characters.")
    {
    }
}
