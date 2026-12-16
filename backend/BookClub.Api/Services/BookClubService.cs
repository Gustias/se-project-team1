
using System.Linq.Expressions;
using BookClub.Api.Data;
using BookClub.Api.DTOs;
using BookClub.Api.Exceptions;
using BookClub.Api.Metrics;
using BookClub.Api.Models;
using Microsoft.EntityFrameworkCore;
using Npgsql;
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
            IsPublic = club.IsPublic,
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
            CreatedAtUtc = now,
            IsPublic = request.IsPublic
        };

        club.Memberships.Add(new ClubMembership
        {
            BookClub = club,
            UserId = userId,
            JoinedAtUtc = now
        });

        _dbContext.BookClubs.Add(club);

        await _dbContext.SaveChangesAsync(cancellationToken);
        BookClubMetrics.BookClubsCreated.Add(1);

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
            IsPublic = club.IsPublic,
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
    public async Task<PagedResultDto<DiscoverBookClubDto>> DiscoverAsync(
        int userId,
        DiscoverBookClubsQueryDto request,
        CancellationToken cancellationToken = default)
    {
        var query = _dbContext.BookClubs
            .AsNoTracking()
            .Where(club => club.IsPublic);

        var search = request.Search?.Trim();

        if (!string.IsNullOrWhiteSpace(search))
        {
            var normalizedSearch = search.ToLowerInvariant();

            query = query.Where(club =>
                club.Name.ToLower().Contains(normalizedSearch) ||
                club.Book.Title.ToLower().Contains(normalizedSearch) ||
                (club.Book.Author != null &&
                club.Book.Author.ToLower().Contains(normalizedSearch)));
        }

        var totalCount = await query.CountAsync(cancellationToken);

        query = request.Sort switch
        {
            "popular" => query
                .OrderByDescending(club => club.Memberships.Count)
                .ThenByDescending(club => club.CreatedAtUtc)
                .ThenByDescending(club => club.Id),

            _ => query
                .OrderByDescending(club => club.CreatedAtUtc)
                .ThenByDescending(club => club.Id)
        };

        var clubs = await query
            .Skip((request.Page - 1) * request.PageSize)
            .Take(request.PageSize)
            .Select(club => new DiscoverBookClubDto
            {
                Id = club.Id,
                Name = club.Name,
                BookId = club.BookId,
                BookTitle = club.Book.Title,
                BookAuthor = club.Book.Author,
                BookExternalId = club.Book.ExternalId,
                BookIsbn13 = club.Book.Isbn13,
                BookIsbn10 = club.Book.Isbn10,
                CreatedByUserId = club.CreatedByUserId,
                CreatedAtUtc = club.CreatedAtUtc,
                MemberCount = club.Memberships.Count,
                IsPublic = club.IsPublic,
                IsMember = club.Memberships.Any(
                    membership => membership.UserId == userId)
            })
            .ToListAsync(cancellationToken);

        return new PagedResultDto<DiscoverBookClubDto>
        {
            Items = clubs,
            Page = request.Page,
            PageSize = request.PageSize,
            TotalCount = totalCount
        };
    }
    public async Task<GetBookClubDto?> JoinAsync(
        int id,
        int userId,
        CancellationToken cancellationToken = default)
    {
        await using var transaction = _dbContext.Database.IsNpgsql()
            ? await _dbContext.Database.BeginTransactionAsync(
                cancellationToken)
            : null;

        if (transaction is not null &&
            !await BookClubWriteLock.AcquireAsync(
                _dbContext, id, cancellationToken))
        {
            return null;
        }

        var exists = await _dbContext.BookClubs
            .AnyAsync(
                club => club.Id == id &&
                    (club.IsPublic ||
                    club.Memberships.Any(
                        membership => membership.UserId == userId)),
                cancellationToken);

        if (!exists)
        {
            return null;
        }

        var isMember = await _dbContext.ClubMemberships
            .AnyAsync(
                membership =>
                    membership.BookClubId == id &&
                    membership.UserId == userId,
                cancellationToken);

        var joinedNow = false;
        if (!isMember)
        {
            var membership = new ClubMembership
            {
                BookClubId = id,
                UserId = userId,
                JoinedAtUtc = DateTime.UtcNow
            };

            _dbContext.ClubMemberships.Add(membership);

            try
            {
                await _dbContext.SaveChangesAsync(
                    cancellationToken);
                joinedNow = true;
            }
            catch (DbUpdateException exception)
                when (
                    exception.InnerException is PostgresException postgres &&
                    postgres.SqlState == PostgresErrorCodes.UniqueViolation &&
                    postgres.ConstraintName ==
                        "IX_ClubMemberships_BookClubId_UserId")
            {
                _dbContext.Entry(membership).State =
                    EntityState.Detached;
            }
        }

        if (joinedNow)
        {
            BookClubMetrics.ClubMembersJoined.Add(1);
        }

        var result = await GetAsync(
            id,
            userId,
            cancellationToken);

        if (transaction is not null)
        {
            await transaction.CommitAsync(cancellationToken);
        }

        return result;
    }

    public async Task<bool> LeaveAsync(
        int id,
        int userId,
        CancellationToken cancellationToken = default)
    {
        await using var transaction = _dbContext.Database.IsNpgsql()
            ? await _dbContext.Database.BeginTransactionAsync(
                cancellationToken)
            : null;

        if (transaction is not null &&
            !await BookClubWriteLock.AcquireAsync(
                _dbContext, id, cancellationToken))
        {
            return false;
        }

        var club = await _dbContext.BookClubs
            .Include(club => club.Memberships)
            .FirstOrDefaultAsync(
                club => club.Id == id &&
                    (club.IsPublic ||
                    club.Memberships.Any(
                        membership => membership.UserId == userId)),
                cancellationToken);

        if (club is null)
        {
            return false;
        }

        if (club.CreatedByUserId == userId)
        {
            throw new BookClubOwnerCannotLeaveException();
        }

        var membership = club.Memberships
            .FirstOrDefault(
                membership => membership.UserId == userId);

        if (membership is null)
        {
            if (transaction is not null)
            {
                await transaction.CommitAsync(cancellationToken);
            }

            return true;
        }

        _dbContext.Remove(membership);

        await _dbContext.SaveChangesAsync(cancellationToken);

        if (transaction is not null)
        {
            await transaction.CommitAsync(cancellationToken);
        }

        return true;
    }

    public async Task<bool> UpdateVisibilityAsync(
        int id,
        int userId,
        bool isPublic,
        CancellationToken cancellationToken = default)
    {
        await using var transaction =
            await _dbContext.Database.BeginTransactionAsync(
                cancellationToken);

        var clubs = await _dbContext.BookClubs
            .FromSqlInterpolated($"""
                SELECT *
                FROM "BookClubs"
                WHERE "Id" = {id}
                    AND "CreatedByUserId" = {userId}
                FOR NO KEY UPDATE
                """)
            .ToListAsync(cancellationToken);

        var club = clubs.SingleOrDefault();

        if (club is null)
        {
            return false;
        }

        if (club.IsPublic == isPublic)
        {
            await transaction.CommitAsync(cancellationToken);
            return true;
        }

        club.IsPublic = isPublic;

        await _dbContext.SaveChangesAsync(cancellationToken);

        var now = DateTime.UtcNow;

        await _dbContext.BookClubInvitations
            .Where(invitation =>
                invitation.BookClubId == id &&
                invitation.RedeemedAtUtc == null &&
                invitation.RevokedAtUtc == null &&
                invitation.ExpiresAtUtc > now)
            .ExecuteUpdateAsync(
                setters => setters.SetProperty(
                    invitation => invitation.RevokedAtUtc,
                    (DateTime?)now),
                cancellationToken);

        await transaction.CommitAsync(cancellationToken);

        return true;
    }
}
