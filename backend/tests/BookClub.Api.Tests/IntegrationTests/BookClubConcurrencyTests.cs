using System.Net;
using System.Net.Http.Json;
using BookClub.Api.Data;
using BookClub.Api.Services;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using Microsoft.Extensions.DependencyInjection;
using Npgsql;

namespace BookClub.Api.Tests.IntegrationTests;

[Trait("Category", "Integration")]
public class BookClubConcurrencyTests : IClassFixture<ApiFactory>
{
    private const string Url = "/api/book-clubs";
    private readonly ApiFactory _factory;

    public BookClubConcurrencyTests(ApiFactory factory)
    {
        _factory = factory;
    }

    private record Club(int Id);
    private record Invitation(int Id, string Token);

    private async Task<(ApiTestClient Owner, int ClubId)> CreateClubAsync(
        bool isPublic)
    {
        var owner = new ApiTestClient(_factory);
        await owner.RegisterAndLoginAsync();

        var bookId = await owner.CreateBookAsync();

        using var response = await owner.PostAsync(Url, new
        {
            name = $"Concurrency {Guid.NewGuid():N}",
            bookId,
            isPublic
        });

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);

        var club = await response.Content.ReadFromJsonAsync<Club>();
        Assert.NotNull(club);

        return (owner, club.Id);
    }

    private static async Task WaitForClubLockAsync(
        AppDbContext holder,
        IDbContextTransaction transaction,
        int waiterPid,
        Task operation,
        CancellationToken cancellationToken)
    {
        var connection = (NpgsqlConnection)holder.Database.GetDbConnection();

        await using var command = connection.CreateCommand();
        command.Transaction = (NpgsqlTransaction)transaction.GetDbTransaction();
        command.CommandText = "SELECT @holder = ANY(pg_blocking_pids(@waiter))";
        command.Parameters.AddWithValue("holder", connection.ProcessID);
        command.Parameters.AddWithValue("waiter", waiterPid);

        while (true)
        {
            cancellationToken.ThrowIfCancellationRequested();

            Assert.False(
                operation.IsCompleted,
                "The operation completed without waiting for the club row lock.");

            if (await command.ExecuteScalarAsync(cancellationToken) is true)
            {
                return;
            }

            await Task.Delay(25, cancellationToken);
        }
    }

    [Fact]
    public async Task Join_WaitsForVisibilityChange_AndRejectsPrivateClub()
    {
        var (_, clubId) = await CreateClubAsync(isPublic: true);
        var member = new ApiTestClient(_factory);
        var memberId = await member.RegisterAndLoginAsync();

        using var holderScope = _factory.Services.CreateScope();
        using var waiterScope = _factory.Services.CreateScope();

        var holder = holderScope.ServiceProvider
            .GetRequiredService<AppDbContext>();
        var waiter = waiterScope.ServiceProvider
            .GetRequiredService<AppDbContext>();

        using var timeout = new CancellationTokenSource(
            TimeSpan.FromSeconds(15));
        var cancellationToken = timeout.Token;

        await using var transaction = await holder.Database
            .BeginTransactionAsync(cancellationToken);

        // Update the club but leave the change uncommitted.
        await holder.Database.ExecuteSqlInterpolatedAsync($"""
            UPDATE "BookClubs"
            SET "IsPublic" = false
            WHERE "Id" = {clubId}
            """, cancellationToken);

        await waiter.Database.OpenConnectionAsync(cancellationToken);

        var waiterPid = ((NpgsqlConnection)waiter.Database
            .GetDbConnection()).ProcessID;

        var operation = new BookClubService(waiter)
            .JoinAsync(clubId, memberId, cancellationToken);

        try
        {
            await WaitForClubLockAsync(
                holder,
                transaction,
                waiterPid,
                operation,
                cancellationToken);

            await transaction.CommitAsync(cancellationToken);

            Assert.Null(await operation);
        }
        finally
        {
            if (!operation.IsCompleted)
            {
                timeout.Cancel();

                try
                {
                    await operation;
                }
                catch (OperationCanceledException)
                {
                }
            }
        }

        Assert.False(await waiter.ClubMemberships.AnyAsync(
            m => m.BookClubId == clubId && m.UserId == memberId));
    }

    [Fact]
    public async Task Accept_WaitsForVisibilityChange_AndRejectsPublicClub()
    {
        var (owner, clubId) = await CreateClubAsync(isPublic: false);

        using var created = await owner.PostAsync(
            $"{Url}/{clubId}/invitations");

        Assert.Equal(HttpStatusCode.Created, created.StatusCode);

        var invitation = await created.Content.ReadFromJsonAsync<Invitation>();
        Assert.NotNull(invitation);

        var member = new ApiTestClient(_factory);
        var memberId = await member.RegisterAndLoginAsync();

        using var holderScope = _factory.Services.CreateScope();
        using var waiterScope = _factory.Services.CreateScope();

        var holder = holderScope.ServiceProvider
            .GetRequiredService<AppDbContext>();
        var waiter = waiterScope.ServiceProvider
            .GetRequiredService<AppDbContext>();

        using var timeout = new CancellationTokenSource(
            TimeSpan.FromSeconds(15));
        var cancellationToken = timeout.Token;

        await using var transaction = await holder.Database
            .BeginTransactionAsync(cancellationToken);

        // Hold the same row lock as the visibility update service.
        // Leave the invitation unchanged to isolate the visibility check.
        await holder.Database.ExecuteSqlInterpolatedAsync($"""
            UPDATE "BookClubs"
            SET "IsPublic" = true
            WHERE "Id" = {clubId}
            """, cancellationToken);

        await waiter.Database.OpenConnectionAsync(cancellationToken);

        var waiterPid = ((NpgsqlConnection)waiter.Database
            .GetDbConnection()).ProcessID;

        var operation = new BookClubInvitationService(waiter)
            .AcceptAsync(invitation.Token, memberId, cancellationToken);

        try
        {
            await WaitForClubLockAsync(
                holder,
                transaction,
                waiterPid,
                operation,
                cancellationToken);

            await transaction.CommitAsync(cancellationToken);

            Assert.Null(await operation);
        }
        finally
        {
            if (!operation.IsCompleted)
            {
                timeout.Cancel();

                try
                {
                    await operation;
                }
                catch (OperationCanceledException)
                {
                }
            }
        }

        Assert.False(await waiter.ClubMemberships.AnyAsync(
            m => m.BookClubId == clubId && m.UserId == memberId));

        var storedInvitation = await waiter.BookClubInvitations
            .AsNoTracking()
            .SingleAsync(i => i.Id == invitation.Id);

        Assert.Null(storedInvitation.RedeemedAtUtc);
    }

    [Fact]
    public async Task AcceptAndRevoke_OnlyOneOperationSucceeds()
    {
        var (owner, clubId) = await CreateClubAsync(isPublic: false);

        using var created = await owner.PostAsync(
            $"{Url}/{clubId}/invitations");

        Assert.Equal(HttpStatusCode.Created, created.StatusCode);

        var invitation = await created.Content.ReadFromJsonAsync<Invitation>();
        Assert.NotNull(invitation);

        var member = new ApiTestClient(_factory);
        var memberId = await member.RegisterAndLoginAsync();

        var acceptance = member.PostAsync(
            $"{Url}/invitations/accept",
            new { token = invitation.Token });

        var revocation = owner.DeleteAsync(
            $"{Url}/{clubId}/invitations/{invitation.Id}");

        await Task.WhenAll(acceptance, revocation);

        using var accepted = await acceptance;
        using var revoked = await revocation;

        var acceptanceWon = accepted.StatusCode == HttpStatusCode.OK;

        Assert.Equal(
            acceptanceWon ? HttpStatusCode.OK : HttpStatusCode.NotFound,
            accepted.StatusCode);

        Assert.Equal(
            acceptanceWon ? HttpStatusCode.NotFound : HttpStatusCode.NoContent,
            revoked.StatusCode);

        using var scope = _factory.Services.CreateScope();

        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();

        var storedInvitation = await db.BookClubInvitations
            .AsNoTracking()
            .SingleAsync(i => i.Id == invitation.Id);

        Assert.Equal(acceptanceWon, storedInvitation.RedeemedAtUtc.HasValue);
        Assert.Equal(!acceptanceWon, storedInvitation.RevokedAtUtc.HasValue);

        Assert.Equal(acceptanceWon, await db.ClubMemberships.AnyAsync(
            m => m.BookClubId == clubId && m.UserId == memberId));
    }

    [Fact]
    public async Task Revoke_ByNonOwner_DoesNotWaitForClubLock()
    {
        var (owner, clubId) = await CreateClubAsync(isPublic: false);

        using var created = await owner.PostAsync(
            $"{Url}/{clubId}/invitations");

        Assert.Equal(HttpStatusCode.Created, created.StatusCode);

        var invitation = await created.Content
            .ReadFromJsonAsync<Invitation>();

        Assert.NotNull(invitation);

        var nonOwner = new ApiTestClient(_factory);
        var nonOwnerId = await nonOwner.RegisterAndLoginAsync();

        using var holderScope = _factory.Services.CreateScope();
        using var waiterScope = _factory.Services.CreateScope();

        var holder = holderScope.ServiceProvider
            .GetRequiredService<AppDbContext>();

        var waiter = waiterScope.ServiceProvider
            .GetRequiredService<AppDbContext>();

        using var timeout = new CancellationTokenSource(
            TimeSpan.FromSeconds(15));

        var cancellationToken = timeout.Token;

        await using var transaction = await holder.Database
            .BeginTransactionAsync(cancellationToken);

        await holder.Database.ExecuteSqlInterpolatedAsync($"""
            UPDATE "BookClubs"
            SET "IsPublic" = "IsPublic"
            WHERE "Id" = {clubId}
            """, cancellationToken);

        var result = await new BookClubInvitationService(waiter)
            .RevokeAsync(
                clubId,
                invitation.Id,
                nonOwnerId,
                cancellationToken);

        Assert.False(result);

        await transaction.RollbackAsync(cancellationToken);

        var storedInvitation = await waiter.BookClubInvitations
            .AsNoTracking()
            .SingleAsync(i => i.Id == invitation.Id);

        Assert.Null(storedInvitation.RevokedAtUtc);
    }
}
