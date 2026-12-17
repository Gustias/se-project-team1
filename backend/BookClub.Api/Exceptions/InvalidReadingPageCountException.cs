namespace BookClub.Api.Exceptions;

public sealed class InvalidReadingPageCountException : DomainException
{
    public InvalidReadingPageCountException()
        : base("Pages read cannot exceed the total number of pages.")
    {
    }
}
