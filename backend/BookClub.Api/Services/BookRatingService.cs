using BookClub.Api.Data;
using BookClub.Api.DTOs;
using BookClub.Api.Metrics;
using BookClub.Api.Models;
using Microsoft.EntityFrameworkCore;
namespace BookClub.Api.Services;

using BookClub.Api.Data.Repositories;

public class BookRatingService
{
    private readonly AppDbContext _dbContext;
    private readonly OwnedEntityRepository<BookRatingEntry> _ownedEntityRepository;

    public BookRatingService(
        AppDbContext dbContext,
        OwnedEntityRepository<BookRatingEntry> ownedEntityRepository)
    {
        _dbContext = dbContext;
        _ownedEntityRepository = ownedEntityRepository;
    }

    public async Task<BookRatingDto?> CreateAsync(
        int userId,
        int bookId,
        int rating,
        CancellationToken cancellationToken = default)
    {
        var userExists = await _dbContext.Users
            .AnyAsync(
                u => u.Id == userId,
                cancellationToken);

        if (!userExists)
        {
            return null;
        }

        var bookExists = await _dbContext.Books
            .AnyAsync(
                b => b.Id == bookId,
                cancellationToken);

        if (!bookExists)
        {
            return null;
        }

        var hasReadBook =
            await _dbContext.ReadingProgresses
                .AnyAsync(
                    rp =>
                        rp.UserId == userId &&
                        rp.BookId == bookId &&
                        rp.Status == ReadingStatus.Read,
                    cancellationToken);

        if (!hasReadBook)
        {
            return null;
        }

        var existing =
            await _dbContext.BookRatingEntries
                .FirstOrDefaultAsync(
                    r =>
                        r.UserId == userId &&
                        r.BookId == bookId,
                    cancellationToken);

        if (existing is not null)
        {
            return null;
        }

        var bookRating = new BookRating(rating);

        var entry = new BookRatingEntry
        {
            UserId = userId,
            BookId = bookId,
            Rating = bookRating
        };

        _dbContext.BookRatingEntries.Add(entry);

        await _dbContext.SaveChangesAsync(
            cancellationToken);
        BookClubMetrics.RatingsSubmitted.Add(1);
        return ToDto(entry);
    }

    public async Task<BookRatingDto?> GetAsync(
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

    private static BookRatingDto ToDto(BookRatingEntry entry)
    {
        return new BookRatingDto
        {
            Id = entry.Id,
            UserId = entry.UserId,
            BookId = entry.BookId,
            Rating = entry.Rating.Value
        };
    }

    public async Task<List<BookRatingListItemDto>> GetListAsync(
        int userId,
        CancellationToken cancellationToken = default)
    {
        var entries =
            await _dbContext.BookRatingEntries
                .Where(e => e.UserId == userId)
                .Include(e => e.Book)
                .OrderByDescending(e => e.Rating)
                .ThenBy(e => e.Book.Title)
                .ToListAsync(cancellationToken);

        return entries
            .Select(e => new BookRatingListItemDto
            {
                BookId = e.BookId,
                Title = e.Book.Title,
                Author = e.Book.Author,
                Rating = e.Rating.Value
            })
            .ToList();
    }
}
