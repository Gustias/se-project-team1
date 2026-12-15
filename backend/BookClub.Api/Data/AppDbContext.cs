
using BookClub.Api.Models;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;
using BookClubEntity = global::BookClub.Api.Models.BookClub;

namespace BookClub.Api.Data;

public class AppDbContext : IdentityDbContext<User, IdentityRole<int>, int>
{
    public AppDbContext(DbContextOptions<AppDbContext> options)
        : base(options)
    {
    }

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        modelBuilder.Entity<ReadingProgress>()
            .HasIndex(rp => new
            {
                rp.UserId,
                rp.BookId
            })
            .IsUnique();

        modelBuilder.Entity<ReadingLog>()
            .HasIndex(rl => new
            {
                rl.UserId,
                rl.BookId,
                rl.Date
            });

        modelBuilder.Entity<ReadingLog>()
            .ToTable(t => t.HasCheckConstraint(
                "CK_ReadingLogs_Pages",
                "\"EndPage\" >= \"StartPage\""));

        modelBuilder.Entity<Book>()
            .HasIndex(b => b.ExternalId)
            .IsUnique();

        modelBuilder.Entity<BookRatingEntry>(entity =>
        {
            entity.Property(r => r.Rating)
                .HasConversion(
                    rating => rating.Value,
                    value => new BookRating(value));

            entity.HasIndex(r => new
            {
                r.UserId,
                r.BookId
            })
            .IsUnique();

            entity.ToTable(table => table.HasCheckConstraint(
                "CK_BookRatingEntries_Rating",
                "\"Rating\" >= 1 AND \"Rating\" <= 5"));
        });

        modelBuilder.Entity<ReadingProgress>()
            .Property(p => p.Status)
            .HasConversion<string>()
            .HasMaxLength(20);

        // Book clubs
        modelBuilder.Entity<BookClubEntity>(entity =>
        {
            entity.Property(c => c.Name)
                .IsRequired()
                .HasMaxLength(120);

            entity.Property(c => c.IsPublic)
                .HasDefaultValue(true);

            entity.HasOne(c => c.Book)
                .WithMany(b => b.BookClubs)
                .HasForeignKey(c => c.BookId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(c => c.CreatedByUser)
                .WithMany(u => u.CreatedBookClubs)
                .HasForeignKey(c => c.CreatedByUserId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        // Club memberships
        modelBuilder.Entity<ClubMembership>(entity =>
        {
            entity.HasIndex(m => new
            {
                m.BookClubId,
                m.UserId
            })
            .IsUnique();

            entity.HasOne(m => m.BookClub)
                .WithMany(c => c.Memberships)
                .HasForeignKey(m => m.BookClubId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasOne(m => m.User)
                .WithMany(u => u.ClubMemberships)
                .HasForeignKey(m => m.UserId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        // Book club invitations
        modelBuilder.Entity<BookClubInvitation>(entity =>
        {
            entity.Property(i => i.TokenHash)
                .IsRequired()
                .HasMaxLength(64);

            entity.HasIndex(i => i.TokenHash)
                .IsUnique();

            entity.HasIndex(i => i.BookClubId);

            entity.HasOne(i => i.BookClub)
                .WithMany()
                .HasForeignKey(i => i.BookClubId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        // Book club discussion comments
        modelBuilder.Entity<BookClubDiscussionComment>(entity =>
        {
            entity.Property(c => c.Content)
                .IsRequired()
                .HasMaxLength(4000);

            entity.HasIndex(c => new
            {
                c.BookClubId,
                c.CreatedAtUtc,
                c.Id
            });

            entity.HasOne(c => c.BookClub)
                .WithMany()
                .HasForeignKey(c => c.BookClubId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasOne(c => c.AuthorUser)
                .WithMany()
                .HasForeignKey(c => c.AuthorUserId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.ToTable(table => table.HasCheckConstraint(
                "CK_BookClubDiscussionComments_RequiredProgress",
                "\"RequiredProgressPercent\" >= 0 AND " +
                "\"RequiredProgressPercent\" <= 100"));
        });
    }

    public DbSet<Book> Books => Set<Book>();
    public DbSet<ReadingProgress> ReadingProgresses => Set<ReadingProgress>();
    public DbSet<ReadingLog> ReadingLogs => Set<ReadingLog>();
    public DbSet<BookRatingEntry> BookRatingEntries => Set<BookRatingEntry>();
    public DbSet<BookClubEntity> BookClubs => Set<BookClubEntity>();
    public DbSet<ClubMembership> ClubMemberships => Set<ClubMembership>();
    public DbSet<BookClubInvitation> BookClubInvitations => Set<BookClubInvitation>();
    public DbSet<BookClubDiscussionComment> BookClubDiscussionComments => Set<BookClubDiscussionComment>();
}
