using BookClub.Api.Data;
using BookClub.Api.Exceptions;
using BookClub.Api.Models;
using Microsoft.EntityFrameworkCore;
using System.Data;
using BookClub.Api.DTOs;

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

    public async Task<BookClubDiscussionPageDto?> GetAsync(
        int clubId,
        int userId,
        int page = 1,
        int pageSize = 20,
        CancellationToken cancellationToken = default)
    {
        if (page < 1 || page > 100000 ||
            pageSize < 1 || pageSize > 50)
        {
            throw new InvalidDiscussionCommentException(
                "Invalid discussion pagination parameters.");
        }

        await using var transaction = _dbContext.Database.IsNpgsql()
            ? await _dbContext.Database.BeginTransactionAsync(
                IsolationLevel.RepeatableRead,
                cancellationToken)
            : null;

        var bookExternalId = await _dbContext.BookClubs
            .AsNoTracking()
            .Where(club =>
                club.Id == clubId &&
                club.Memberships.Any(
                    membership => membership.UserId == userId))
            .Select(club => club.Book.ExternalId)
            .SingleOrDefaultAsync(cancellationToken);

        if (bookExternalId is null)
        {
            return null;
        }

        var (canonical, prefixed, relative) =
            BookWorkIdentity.GetAliases(bookExternalId);

        var readingProgress = await _dbContext.ReadingProgresses
            .AsNoTracking()
            .Where(progress =>
                progress.UserId == userId &&
                (progress.Book.ExternalId == canonical ||
                 progress.Book.ExternalId == prefixed ||
                 progress.Book.ExternalId == relative))
            .OrderByDescending(progress => progress.Id)
            .Select(progress => new
            {
                progress.Status,
                progress.Progress
            })
            .FirstOrDefaultAsync(cancellationToken);

        var viewerProgress = readingProgress is null
            ? 0
            : readingProgress.Status == ReadingStatus.Read
                ? 100
                : Math.Clamp(readingProgress.Progress, 0, 100);

        var query = _dbContext.BookClubDiscussionComments
            .AsNoTracking()
            .Where(comment => comment.BookClubId == clubId);

        var totalCount = await query.CountAsync(cancellationToken);

        var comments = await query
            .OrderByDescending(comment => comment.CreatedAtUtc)
            .ThenByDescending(comment => comment.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(comment => new BookClubDiscussionCommentDto
            {
                Id = comment.Id,
                AuthorUserId = comment.AuthorUserId,
                AuthorUserName =
                    comment.AuthorUser.UserName ?? "Unknown user",

                Content =
                    comment.RequiredProgressPercent <= viewerProgress
                        ? comment.Content
                        : null,

                IsSpoilerHidden =
                    comment.RequiredProgressPercent > viewerProgress,

                RequiredProgressPercent =
                    comment.RequiredProgressPercent,

                CreatedAtUtc = comment.CreatedAtUtc
            })
            .ToListAsync(cancellationToken);

        if (transaction is not null)
        {
            await transaction.CommitAsync(cancellationToken);
        }

        return new BookClubDiscussionPageDto
        {
            Items = comments,
            Page = page,
            PageSize = pageSize,
            TotalCount = totalCount,
            ViewerProgressPercent = viewerProgress
        };
    }
}
