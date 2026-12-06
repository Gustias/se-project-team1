
using System.Linq.Expressions;
using BookClub.Api.Data;
using BookClub.Api.DTOs;
using BookClub.Api.Exceptions;
using BookClub.Api.Models;
using Microsoft.EntityFrameworkCore;
using BookClubEntity = global::BookClub.Api.Models.BookClub;

namespace BookClub.Api.Services;

public class BookClubService
{
    private readonly AppDbContext _dbContext;

    public BookClubService(AppDbContext dbContext)
    {
        _dbContext = dbContext;
    }

    private static readonly Expression<Func<BookClubEntity, GetBookClubDto>>
        ClubProjection = club => new GetBookClubDto
        {
            Id = club.Id,
            Name = club.Name,
            BookId = club.BookId,
            BookTitle = club.Book.Title,
            CreatedByUserId = club.CreatedByUserId,
            CreatedAtUtc = club.CreatedAtUtc,
            MemberCount = club.Memberships.Count,
            BookAuthor = club.Book.Author,
            BookExternalId = club.Book.ExternalId,
            BookIsbn13 = club.Book.Isbn13,
            BookIsbn10 = club.Book.Isbn10
        };

    public async Task<GetBookClubDto> CreateAsync(
        int userId,
        CreateBookClubDto request,
        CancellationToken cancellationToken = default)
    {
        var name = request.Name?.Trim();

        if (string.IsNullOrWhiteSpace(name) ||
            name.Length < 3 ||
            name.Length > 120)
        {
            throw new InvalidBookClubNameException();
        }

        var book = await _dbContext.Books
            .AsNoTracking()
            .FirstOrDefaultAsync(
                b => b.Id == request.BookId,
                cancellationToken);

        if (book is null)
        {
            throw new BookNotFoundException(request.BookId);
        }

        var now = DateTime.UtcNow;

        var club = new BookClubEntity
        {
            Name = name,
            BookId = book.Id,
            CreatedByUserId = userId,
            CreatedAtUtc = now
        };

        club.Memberships.Add(new ClubMembership
        {
            BookClub = club,
            UserId = userId,
            JoinedAtUtc = now
        });

        _dbContext.BookClubs.Add(club);

        await _dbContext.SaveChangesAsync(cancellationToken);

        return new GetBookClubDto
        {
            Id = club.Id,
            Name = club.Name,
            BookId = club.BookId,
            BookTitle = book.Title,
            CreatedByUserId = club.CreatedByUserId,
            CreatedAtUtc = club.CreatedAtUtc,
            MemberCount = 1,
            BookAuthor = book.Author,
            BookExternalId = book.ExternalId,
            BookIsbn13 = book.Isbn13,
            BookIsbn10 = book.Isbn10
        };
    }

    public async Task<GetBookClubDto?> GetAsync(
        int id,
        int userId,
        CancellationToken cancellationToken = default)
    {
        return await _dbContext.BookClubs
            .AsNoTracking()
            .Where(club =>
                club.Id == id &&
                club.Memberships.Any(
                    membership => membership.UserId == userId))
            .Select(ClubProjection)
            .FirstOrDefaultAsync(cancellationToken);
    }

    public async Task<List<GetBookClubDto>> GetMineAsync(
        int userId,
        CancellationToken cancellationToken = default)
    {
        return await _dbContext.BookClubs
            .AsNoTracking()
            .Where(club =>
                club.Memberships.Any(
                    membership => membership.UserId == userId))
            .OrderByDescending(club => club.CreatedAtUtc)
            .Select(ClubProjection)
            .ToListAsync(cancellationToken);
    }
}
