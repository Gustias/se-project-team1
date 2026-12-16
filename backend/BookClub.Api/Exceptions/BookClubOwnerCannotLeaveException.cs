namespace BookClub.Api.Exceptions;

public sealed class BookClubOwnerCannotLeaveException
    : DomainException
{
    public BookClubOwnerCannotLeaveException()
        : base("The club owner cannot leave their own club.")
    {
    }
}
