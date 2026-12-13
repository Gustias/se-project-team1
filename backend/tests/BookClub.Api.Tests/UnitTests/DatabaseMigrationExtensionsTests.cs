using BookClub.Api.Data;
using Microsoft.AspNetCore.Builder;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Logging.Testing;

namespace BookClub.Api.Tests;

public class DatabaseMigrationExtensionsTests
{
    private const string BrokenConnectionString =
        "Host=localhost;Port=1;Database=x;Username=x;Password=x;Timeout=2";

    // Builds the app (without starting it) and gives us a way to read its logs.
    private static (WebApplication App, FakeLoggerProvider Logs) CreateApp(
        Action<DbContextOptionsBuilder> useDatabase)
    {
        var builder = WebApplication.CreateBuilder();
        var logs = new FakeLoggerProvider();

        builder.Logging.AddProvider(logs);
        builder.Services.AddDbContext<AppDbContext>(useDatabase);

        return (builder.Build(), logs);
    }

    [Fact]
    public async Task InMemoryDatabase_IsSkipped_WithoutThrowing()
    {
        var (app, logs) = CreateApp(o => o.UseInMemoryDatabase("test"));

        await app.ApplyMigrationsAsync();

        Assert.Contains(logs.Collector.GetSnapshot(), r => r.Message.Contains("skipping"));
    }

    [Fact]
    public async Task BrokenDatabase_ThrowsSoTheAppDoesNotStart()
    {
        var (app, _) = CreateApp(o => o.UseNpgsql(BrokenConnectionString));

        await Assert.ThrowsAnyAsync<Exception>(() => app.ApplyMigrationsAsync());
    }

    [Fact]
    public async Task BrokenDatabase_LogsACriticalMessageWithTheException()
    {
        var (app, logs) = CreateApp(o => o.UseNpgsql(BrokenConnectionString));

        await Assert.ThrowsAnyAsync<Exception>(() => app.ApplyMigrationsAsync());

        var critical = Assert.Single(logs.Collector.GetSnapshot(), r => r.Level == LogLevel.Critical);
        Assert.NotNull(critical.Exception);
    }
}
