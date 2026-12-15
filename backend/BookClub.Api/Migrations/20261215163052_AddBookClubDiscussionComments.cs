using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql.EntityFrameworkCore.PostgreSQL.Metadata;

#nullable disable

namespace BookClub.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddBookClubDiscussionComments : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "BookClubDiscussionComments",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    BookClubId = table.Column<int>(type: "integer", nullable: false),
                    AuthorUserId = table.Column<int>(type: "integer", nullable: false),
                    Content = table.Column<string>(type: "character varying(4000)", maxLength: 4000, nullable: false),
                    RequiredProgressPercent = table.Column<int>(type: "integer", nullable: false),
                    CreatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_BookClubDiscussionComments", x => x.Id);
                    table.CheckConstraint("CK_BookClubDiscussionComments_RequiredProgress", "\"RequiredProgressPercent\" >= 0 AND \"RequiredProgressPercent\" <= 100");
                    table.ForeignKey(
                        name: "FK_BookClubDiscussionComments_AspNetUsers_AuthorUserId",
                        column: x => x.AuthorUserId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_BookClubDiscussionComments_BookClubs_BookClubId",
                        column: x => x.BookClubId,
                        principalTable: "BookClubs",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_BookClubDiscussionComments_AuthorUserId",
                table: "BookClubDiscussionComments",
                column: "AuthorUserId");

            migrationBuilder.CreateIndex(
                name: "IX_BookClubDiscussionComments_BookClubId_CreatedAtUtc_Id",
                table: "BookClubDiscussionComments",
                columns: new[] { "BookClubId", "CreatedAtUtc", "Id" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "BookClubDiscussionComments");
        }
    }
}
