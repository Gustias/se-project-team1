namespace BookClub.Api.Exceptions;

public class InvalidDiscussionCommentException : DomainException
{
    public InvalidDiscussionCommentException(string message)
        : base(message)
    {
    }
}
