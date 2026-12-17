using BookClub.Api.Data;
using BookClub.Api.Data.Repositories;
using BookClub.Api.DTOs;
using BookClub.Api.Exceptions;
using BookClub.Api.Metrics;
using BookClub.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace BookClub.Api.Services;

public class ReadingProgressService
{
    private readonly AppDbContext _dbContext;
    private readonly OwnedEntityRepository<ReadingProgress> _ownedEntityRepository;

    public ReadingProgressService(
        AppDbContext dbContext,
        OwnedEntityRepository<ReadingProgress> ownedEntityRepository)
    {
        _dbContext = dbContext;
        _ownedEntityRepository = ownedEntityRepository;
    }

    public async Task<GetReadingProgressDto> CreateAsync(
        int userId,
        int bookId,
        int progress,
        string? lastChapterRead,
        ReadingStatus status,
        int? totalPages = null,
        int? pagesRead = null,
        DateOnly? date = null,
        CancellationToken cancellationToken = default)
    {
        var book = await _dbContext.Books
            .FirstOrDefaultAsync(
                b => b.Id == bookId,
                cancellationToken);

        if (book is null)
        {
            throw new BookNotFoundException(bookId);
        }

        var existing = await _dbContext.ReadingProgresses
            .FirstOrDefaultAsync(
                rp =>
                    rp.UserId == userId &&
                    rp.BookId == bookId,
                cancellationToken);

        if (existing is not null)
        {
            throw new ReadingProgressAlreadyExistsException();
        }

        ValidatePageCount(totalPages, pagesRead ?? 0);

        var entry = new ReadingProgress
        {
            UserId = userId,
            BookId = bookId,
            Progress = progress,
            LastChapterRead = lastChapterRead,
            DateRead = DateOnly.FromDateTime(DateTime.UtcNow),
            Status = status,
            TotalPages = totalPages,
            PagesRead = pagesRead ?? 0
        };

        _dbContext.ReadingProgresses.Add(entry);

        if (status == ReadingStatus.Reading)
        {
            AddReadingLog(userId, bookId, 0, entry.PagesRead, date);
        }

        await _dbContext.SaveChangesAsync(
            cancellationToken);
        BookClubMetrics.ReadingProgressCreated.Add(1);
        return ToDto(entry);
    }

    public async Task<GetReadingProgressDto?> UpdateAsync(
    int id,
    int userId,
    int progress,
    string? lastChapterRead,
    ReadingStatus status,
    int? totalPages = null,
    int? pagesRead = null,
    DateOnly? date = null,
    CancellationToken cancellationToken = default)
    {
        var existing = await _ownedEntityRepository
            .GetEntityAsync(
                id,
                userId,
                cancellationToken);

        if (existing is null)
        {
            return null;
        }

        var previousPagesRead = existing.PagesRead;
        var previousStatus = existing.Status;

        if (previousStatus == ReadingStatus.Reading && status == ReadingStatus.Read)
        {
            progress = 100;

            var finalTotalPages = totalPages ?? existing.TotalPages;

            if (finalTotalPages is > 0)
            {
                pagesRead = finalTotalPages.Value;
            }
        }

        if (totalPages.HasValue || pagesRead.HasValue)
        {
            ValidatePageCount(totalPages ?? existing.TotalPages, pagesRead ?? existing.PagesRead);
        }

        existing.Progress = progress;
        existing.LastChapterRead = lastChapterRead;
        existing.Status = status;

        if (totalPages is not null)
        {
            existing.TotalPages = totalPages.Value;
        }

        if (pagesRead is not null)
        {
            var newPagesRead = pagesRead.Value;

            if (newPagesRead < previousPagesRead)
            {
                await CorrectReadingLogsAsync(
                    userId,
                    existing.BookId,
                    newPagesRead,
                    cancellationToken);
            }
            else if (status == ReadingStatus.Reading ||
                    (previousStatus == ReadingStatus.Reading &&
                    status == ReadingStatus.Read))
            {
                AddReadingLog(
                    userId,
                    existing.BookId,
                    previousPagesRead,
                    newPagesRead,
                    date);
            }

            existing.PagesRead = newPagesRead;
        }

        await _dbContext.SaveChangesAsync(
            cancellationToken);
        BookClubMetrics.ReadingProgressUpdated.Add(1);

        return ToDto(existing);
    }

    public async Task<bool> DeleteAsync(
        int id,
        int userId,
        CancellationToken cancellationToken = default)
    {
        var deleted = await _ownedEntityRepository.DeleteAsync(
            id,
            userId,
            cancellationToken);

        if (deleted)
        {
            BookClubMetrics.ReadingProgressDeleted.Add(1);
        }

        return deleted;
    }

    public async Task<GetReadingProgressDto?> GetAsync(
        int id,
        int userId,
        CancellationToken cancellationToken = default)
    {
        return await _ownedEntityRepository
            .GetMappedAsync(
                id,
                userId,
                ToDto,
                cancellationToken);
    }

    public async Task<GetReadingProgressDto?> GetByWorkAsync(
        string workExternalId,
        int userId,
        CancellationToken cancellationToken = default)
    {
        var (canonical, prefixed, relative) =
            BookWorkIdentity.GetAliases(workExternalId);

        // Older versions could create multiple Book rows for the same work.
        // Use the same deterministic reading entry as the discussion service.
        var existing = await _dbContext.ReadingProgresses
            .Where(rp => rp.UserId == userId &&
                (rp.Book.ExternalId == canonical ||
                 rp.Book.ExternalId == prefixed ||
                 rp.Book.ExternalId == relative))
            .OrderByDescending(rp => rp.Id)
            .FirstOrDefaultAsync(cancellationToken);

        return existing is null
            ? null
            : ToDto(existing);
    }

    public async Task<List<ReadingListItemDto>> GetLibraryAsync(
        int userId,
        ReadingStatus? status = null,
        CancellationToken cancellationToken = default)
    {
        var query = _dbContext.ReadingProgresses
            .Where(rp => rp.UserId == userId);

        if (status.HasValue)
        {
            query = query.Where(
                rp => rp.Status == status.Value);
        }

        return await query
            .OrderByDescending(rp => rp.Id)
            .Select(rp => new ReadingListItemDto
            {
                Id = rp.Id,
                BookId = rp.BookId,
                ExternalId = rp.Book.ExternalId,
                Title = rp.Book.Title,
                Author = rp.Book.Author,
                Isbn10 = rp.Book.Isbn10,
                Isbn13 = rp.Book.Isbn13,
                Status = rp.Status,
                Progress = rp.Progress,
                PagesRead = rp.PagesRead,
                TotalPages = rp.TotalPages,
                LastChapterRead = rp.LastChapterRead
            })
            .ToListAsync(cancellationToken);
    }

    private async Task CorrectReadingLogsAsync(
    int userId,
    int bookId,
    int newPagesRead,
    CancellationToken cancellationToken)
    {
        var logs = await _dbContext.ReadingLogs
            .Where(l =>
                l.UserId == userId &&
                l.BookId == bookId &&
                l.EndPage > newPagesRead)
            .ToListAsync(cancellationToken);

        foreach (var log in logs)
        {
            if (log.StartPage >= newPagesRead)
            {
                _dbContext.ReadingLogs.Remove(log);
            }
            else
            {
                log.EndPage = newPagesRead;
            }
        }
    }

    private static void ValidatePageCount(int? totalPages, int pagesRead)
    {
        if (totalPages.HasValue && pagesRead > totalPages.Value)
        {
            throw new InvalidReadingPageCountException();
        }
    }

    private void AddReadingLog(
        int userId,
        int bookId,
        int startPage,
        int endPage,
        DateOnly? date)
    {
        if (endPage <= startPage)
        {
            return;
        }

        _dbContext.ReadingLogs.Add(new ReadingLog
        {
            UserId = userId,
            BookId = bookId,
            StartPage = startPage,
            EndPage = endPage,
            Date = date ?? DateOnly.FromDateTime(DateTime.UtcNow)
        });
    }

    private static GetReadingProgressDto ToDto(
        ReadingProgress entry)
    {
        return new GetReadingProgressDto
        {
            Id = entry.Id,
            UserId = entry.UserId,
            BookId = entry.BookId,
            Progress = entry.Progress,
            LastChapterRead = entry.LastChapterRead,
            DateRead = entry.DateRead,
            Status = entry.Status,
            TotalPages = entry.TotalPages,
            PagesRead = entry.PagesRead
        };
    }
}
