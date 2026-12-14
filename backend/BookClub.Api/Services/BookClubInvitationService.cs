
using System.Security.Cryptography;
using System.Text;
using BookClub.Api.Data;
using BookClub.Api.DTOs;
using BookClub.Api.Models;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace BookClub.Api.Services;

public class BookClubInvitationService
{
    private readonly AppDbContext _dbContext;

    public BookClubInvitationService(AppDbContext dbContext)
    {
        _dbContext = dbContext;
    }

    private static string HashToken(string token)
    {
        return Convert.ToHexString(
            SHA256.HashData(Encoding.UTF8.GetBytes(token)));
    }

    public async Task<CreatedBookClubInvitationDto?> CreateAsync(
        int clubId,
        int userId,
        CancellationToken cancellationToken = default)
    {
        await using var transaction =
            await _dbContext.Database.BeginTransactionAsync(
                cancellationToken);

        var clubs = await _dbContext.BookClubs
            .FromSqlInterpolated($"""
                SELECT *
                FROM "BookClubs"
                WHERE "Id" = {clubId}
                    AND "CreatedByUserId" = {userId}
                    AND NOT "IsPublic"
                FOR NO KEY UPDATE
                """)
            .AsNoTracking()
            .ToListAsync(cancellationToken);

        if (clubs.Count == 0)
        {
            return null;
        }

        var token = Convert.ToHexString(
            RandomNumberGenerator.GetBytes(32));

        var now = DateTime.UtcNow;

        var invitation = new BookClubInvitation
        {
            BookClubId = clubId,
            TokenHash = HashToken(token),
            CreatedAtUtc = now,
            ExpiresAtUtc = now.AddDays(7)
        };

        _dbContext.BookClubInvitations.Add(invitation);

        await _dbContext.SaveChangesAsync(cancellationToken);

        await transaction.CommitAsync(cancellationToken);

        return new CreatedBookClubInvitationDto(
            invitation.Id,
            token,
            invitation.ExpiresAtUtc);
    }

    public async Task<List<BookClubInvitationDto>?> GetAsync(
        int clubId,
        int userId,
        CancellationToken cancellationToken = default)
    {
        var authorized = await _dbContext.BookClubs
            .AnyAsync(
                club => club.Id == clubId &&
                    club.CreatedByUserId == userId,
                cancellationToken);

        if (!authorized)
        {
            return null;
        }

        return await _dbContext.BookClubInvitations
            .AsNoTracking()
            .Where(i => i.BookClubId == clubId)
            .OrderByDescending(i => i.CreatedAtUtc)
            .Select(i => new BookClubInvitationDto(
                i.Id,
                i.CreatedAtUtc,
                i.ExpiresAtUtc,
                i.RedeemedAtUtc,
                i.RevokedAtUtc))
            .ToListAsync(cancellationToken);
    }

    public async Task<bool> RevokeAsync(
        int clubId,
        int invitationId,
        int userId,
        CancellationToken cancellationToken = default)
    {
        await using var transaction =
            await _dbContext.Database.BeginTransactionAsync(
                cancellationToken);

        var clubs = await _dbContext.BookClubs
            .FromSqlInterpolated($"""
                SELECT *
                FROM "BookClubs"
                WHERE "Id" = {clubId}
                    AND "CreatedByUserId" = {userId}
                FOR NO KEY UPDATE
                """)
            .AsNoTracking()
            .ToListAsync(cancellationToken);

        if (clubs.Count == 0)
        {
            return false;
        }

        var now = DateTime.UtcNow;

        var updated = await _dbContext.BookClubInvitations
            .Where(i =>
                i.Id == invitationId &&
                i.BookClubId == clubId &&
                i.BookClub.CreatedByUserId == userId &&
                i.RedeemedAtUtc == null &&
                i.RevokedAtUtc == null &&
                i.ExpiresAtUtc > now)
            .ExecuteUpdateAsync(
                setters => setters.SetProperty(
                    i => i.RevokedAtUtc,
                    (DateTime?)now),
                cancellationToken);

        await transaction.CommitAsync(cancellationToken);

        return updated == 1;
    }

    public async Task<BookClubInvitationPreviewDto?> PreviewAsync(
        string token,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrEmpty(token) ||
            token.Length != 64 ||
            !token.All(Uri.IsHexDigit))
        {
            return null;
        }

        var hash = HashToken(token);
        var now = DateTime.UtcNow;

        return await _dbContext.BookClubInvitations
            .AsNoTracking()
            .Where(i =>
                i.TokenHash == hash &&
                i.ExpiresAtUtc > now &&
                i.RedeemedAtUtc == null &&
                i.RevokedAtUtc == null &&
                !i.BookClub.IsPublic)
            .Select(i => new BookClubInvitationPreviewDto(
                i.BookClub.Name,
                i.BookClub.Book.Title,
                i.BookClub.Book.Author,
                i.BookClub.Book.ExternalId,
                i.BookClub.Book.Isbn13,
                i.BookClub.Book.Isbn10))
            .SingleOrDefaultAsync(cancellationToken);
    }

    public async Task<int?> AcceptAsync(
        string token,
        int userId,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrEmpty(token) ||
            token.Length != 64 ||
            !token.All(Uri.IsHexDigit))
        {
            return null;
        }

        var hash = HashToken(token);

        await using var transaction =
            await _dbContext.Database.BeginTransactionAsync(
                cancellationToken);

        var clubId = await _dbContext.BookClubInvitations
            .Where(i => i.TokenHash == hash)
            .Select(i => (int?)i.BookClubId)
            .SingleOrDefaultAsync(cancellationToken);

        if (clubId is null ||
            !await BookClubWriteLock.AcquireAsync(
                _dbContext, clubId.Value, cancellationToken))
        {
            return null;
        }

        var now = DateTime.UtcNow;

        var updated = await _dbContext.BookClubInvitations
            .Where(i =>
                i.TokenHash == hash &&
                i.BookClubId == clubId.Value &&
                i.ExpiresAtUtc > now &&
                i.RedeemedAtUtc == null &&
                i.RevokedAtUtc == null &&
                !i.BookClub.IsPublic &&
                !i.BookClub.Memberships.Any(
                    m => m.UserId == userId))
            .ExecuteUpdateAsync(
                setters => setters.SetProperty(
                    i => i.RedeemedAtUtc,
                    (DateTime?)now),
                cancellationToken);

        if (updated != 1)
        {
            await transaction.RollbackAsync(cancellationToken);
            return null;
        }

        var membership = new ClubMembership
        {
            BookClubId = clubId.Value,
            UserId = userId,
            JoinedAtUtc = now
        };

        _dbContext.ClubMemberships.Add(membership);

        try
        {
            await _dbContext.SaveChangesAsync(cancellationToken);

            await transaction.CommitAsync(cancellationToken);

            return clubId;
        }
        catch (DbUpdateException exception)
            when (
                exception.InnerException is PostgresException postgres &&
                postgres.SqlState == PostgresErrorCodes.UniqueViolation &&
                postgres.ConstraintName ==
                    "IX_ClubMemberships_BookClubId_UserId")
        {
            await transaction.RollbackAsync(cancellationToken);

            _dbContext.Entry(membership).State =
                EntityState.Detached;

            return null;
        }
    }
}
