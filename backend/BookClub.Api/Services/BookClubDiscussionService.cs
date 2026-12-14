using BookClub.Api.Data;
using BookClub.Api.Exceptions;
using BookClub.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace BookClub.Api.Services;

public class BookClubDiscussionService
{
    private readonly AppDbContext _dbContext;

    public BookClubDiscussionService(AppDbContext dbContext)
    {
        _dbContext = dbContext;
    }

    public async Task<int?> CreateAsync(
        int clubId,
        int userId,
        string content,
        int requiredProgressPercent,
        CancellationToken cancellationToken = default)
    {
        await using var transaction = _dbContext.Database.IsNpgsql()
            ? await _dbContext.Database.BeginTransactionAsync(
                cancellationToken)
            : null;

        if (transaction is not null &&
            !await BookClubWriteLock.AcquireAsync(
                _dbContext,
                clubId,
                cancellationToken))
        {
            return null;
        }

        var isMember = await _dbContext.ClubMemberships
            .AnyAsync(
                membership =>
                    membership.BookClubId == clubId &&
                    membership.UserId == userId,
                cancellationToken);

        if (!isMember)
        {
            return null;
        }

        var normalizedContent = content?.Trim();

        if (string.IsNullOrWhiteSpace(normalizedContent))
        {
            throw new InvalidDiscussionCommentException(
                "Discussion comment cannot be empty.");
        }

        if (normalizedContent.Length > 4000)
        {
            throw new InvalidDiscussionCommentException(
                "Discussion comment cannot exceed 4000 characters.");
        }

        if (requiredProgressPercent < 0 ||
            requiredProgressPercent > 100)
        {
            throw new InvalidDiscussionCommentException(
                "Required reading progress must be between 0 and 100.");
        }

        var comment = new BookClubDiscussionComment
        {
            BookClubId = clubId,
            AuthorUserId = userId,
            Content = normalizedContent,
            RequiredProgressPercent = requiredProgressPercent,
            CreatedAtUtc = DateTime.UtcNow
        };

        _dbContext.BookClubDiscussionComments.Add(comment);

        await _dbContext.SaveChangesAsync(cancellationToken);

        if (transaction is not null)
        {
            await transaction.CommitAsync(cancellationToken);
        }

        return comment.Id;
    }
}