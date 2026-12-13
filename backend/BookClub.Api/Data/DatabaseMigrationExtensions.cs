using Microsoft.EntityFrameworkCore;

namespace BookClub.Api.Data;

public static class DatabaseMigrationExtensions
{
    public static async Task ApplyMigrationsAsync(this WebApplication app)
    {
        using var scope = app.Services.CreateScope();

        // To log failures
        var logger = scope.ServiceProvider
            .GetRequiredService<ILoggerFactory>()
            .CreateLogger("DatabaseMigration");

        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();

        // Migrate() only works on relational providers
        if (!db.Database.IsRelational())
        {
            logger.LogInformation("Non-relational provider detected; skipping migrations.");
            return;
        }

        try
        {
            var pending = (await db.Database.GetPendingMigrationsAsync()).ToList();

            if (pending.Count == 0)
            {
                logger.LogInformation("Database schema is up to date.");
                return;
            }

            logger.LogInformation(
                "Applying {Count} pending migration(s)",
                pending.Count);

            await db.Database.MigrateAsync();

            logger.LogInformation("Database migrations applied successfully.");
        }
        catch (Exception ex)
        {
            logger.LogCritical(ex, "database migration failed. Aborting startup");
            throw;
        }
    }
}
