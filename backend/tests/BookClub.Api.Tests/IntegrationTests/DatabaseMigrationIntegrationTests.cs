using BookClub.Api.Data;
using Microsoft.AspNetCore.Builder;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Microsoft.Extensions.DependencyInjection;
using Testcontainers.PostgreSql;

namespace BookClub.Api.Tests;

[Trait("Category", "Integration")]
public class DatabaseMigrationIntegrationTests
{
    private static WebApplication CreateApp(string connectionString)
    {
        var builder = WebApplication.CreateBuilder();
        builder.Services.AddDbContext<AppDbContext>(o => o.UseNpgsql(connectionString));
        return builder.Build();
    }

    [Fact]
    public async Task EmptyDatabase_GetsAllMigrationsApplied()
    {
        // Start a real, empty Postgres just for this test.
        await using var postgres = new PostgreSqlBuilder().WithImage("postgres:17").Build();
        await postgres.StartAsync();
        var app = CreateApp(postgres.GetConnectionString());

        await app.ApplyMigrationsAsync();

        using var scope = app.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        Assert.Empty(await db.Database.GetPendingMigrationsAsync());
    }

    [Fact]
    public async Task OldDatabase_GetsTheMissingMigrationsApplied()
    {
        await using var postgres = new PostgreSqlBuilder().WithImage("postgres:17").Build();
        await postgres.StartAsync();
        var app = CreateApp(postgres.GetConnectionString());

        using var scope = app.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();

        // Pretend the database was created by an older version of the app:
        // apply migrations only up to "AddBookRatings".
        await db.GetService<IMigrator>().MigrateAsync("AddBookRatings");
        Assert.NotEmpty(await db.Database.GetPendingMigrationsAsync());

        await app.ApplyMigrationsAsync();

        Assert.Empty(await db.Database.GetPendingMigrationsAsync());
    }
}
