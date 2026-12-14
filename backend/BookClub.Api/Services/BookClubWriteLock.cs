using BookClub.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace BookClub.Api.Services;

internal static class BookClubWriteLock
{
    // Call inside a PostgreSQL transaction before modifying memberships or invitations.
    public static async Task<bool> AcquireAsync(
        AppDbContext dbContext,
        int clubId,
        CancellationToken cancellationToken)
    {
        var clubs = await dbContext.BookClubs
            .FromSqlInterpolated($"""
                SELECT *
                FROM "BookClubs"
                WHERE "Id" = {clubId}
                FOR NO KEY UPDATE
                """)
            .AsNoTracking()
            .ToListAsync(cancellationToken);

        return clubs.Count == 1;
    }
}
