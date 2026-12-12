using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Limousine.Infrastracture.Data.Migrations
{
    /// <inheritdoc />
    public partial class AddReviewInvitationsAndRatings : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(@"
IF OBJECT_ID(N'[Reviews]') IS NULL
    CREATE TABLE [Reviews] (
        [Id] int IDENTITY(1,1) NOT NULL CONSTRAINT [PK_Reviews] PRIMARY KEY,
        [UserId] int NULL,
        [AuthorName] nvarchar(max) NOT NULL,
        [AuthorEmail] nvarchar(max) NULL,
        [City] nvarchar(max) NULL,
        [Rating] int NOT NULL,
        [Comment] nvarchar(max) NULL,
        [IsApproved] bit NOT NULL,
        [CreatedAt] datetime2 NOT NULL,
        [ReviewedAt] datetime2 NULL
    );");
            migrationBuilder.CreateTable(
                name: "ReviewInvitations",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    Token = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    BookingRequestId = table.Column<int>(type: "int", nullable: true),
                    CustomerName = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    CustomerEmail = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    CustomerPhone = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    IsUsed = table.Column<bool>(type: "bit", nullable: false),
                    UsedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    ExpiresAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    CreatedByAdmin = table.Column<bool>(type: "bit", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ReviewInvitations", x => x.Id);
                    table.ForeignKey(
                        name: "FK_ReviewInvitations_BookingRequests_BookingRequestId",
                        column: x => x.BookingRequestId,
                        principalTable: "BookingRequests",
                        principalColumn: "Id");
                });

            foreach (var col in new[] { "PunctualityRating", "ProfessionalismRating", "ComfortRating", "SafetyRating", "PersonalizedRating" })
            {
                migrationBuilder.AddColumn<int>(name: col, table: "Reviews", type: "int", nullable: false, defaultValue: 0);
            }
            migrationBuilder.AddColumn<int>(name: "BookingRequestId", table: "Reviews", type: "int", nullable: true);
            migrationBuilder.AddColumn<int>(name: "ReviewInvitationId", table: "Reviews", type: "int", nullable: true);

            migrationBuilder.CreateIndex(name: "IX_ReviewInvitations_BookingRequestId", table: "ReviewInvitations", column: "BookingRequestId");
            migrationBuilder.CreateIndex(name: "IX_Reviews_BookingRequestId", table: "Reviews", column: "BookingRequestId");
            migrationBuilder.CreateIndex(name: "IX_Reviews_ReviewInvitationId", table: "Reviews", column: "ReviewInvitationId");

            migrationBuilder.AddForeignKey(name: "FK_Reviews_BookingRequests_BookingRequestId", table: "Reviews",
                column: "BookingRequestId", principalTable: "BookingRequests", principalColumn: "Id");
            migrationBuilder.AddForeignKey(name: "FK_Reviews_ReviewInvitations_ReviewInvitationId", table: "Reviews",
                column: "ReviewInvitationId", principalTable: "ReviewInvitations", principalColumn: "Id");

            migrationBuilder.Sql(@"
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name='IX_Reviews_UserId' AND object_id=OBJECT_ID('Reviews'))
    CREATE INDEX [IX_Reviews_UserId] ON [Reviews] ([UserId]);
IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name='FK_Reviews_ApplicationUsers_UserId')
    ALTER TABLE [Reviews] ADD CONSTRAINT [FK_Reviews_ApplicationUsers_UserId] FOREIGN KEY ([UserId]) REFERENCES [ApplicationUsers] ([Id]);");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(name: "FK_Reviews_ReviewInvitations_ReviewInvitationId", table: "Reviews");
            migrationBuilder.DropForeignKey(name: "FK_Reviews_BookingRequests_BookingRequestId", table: "Reviews");
            migrationBuilder.DropTable(name: "ReviewInvitations");
            migrationBuilder.DropIndex(name: "IX_Reviews_BookingRequestId", table: "Reviews");
            migrationBuilder.DropIndex(name: "IX_Reviews_ReviewInvitationId", table: "Reviews");
            foreach (var col in new[] { "PunctualityRating", "ProfessionalismRating", "ComfortRating", "SafetyRating", "PersonalizedRating", "BookingRequestId", "ReviewInvitationId" })
            {
                migrationBuilder.DropColumn(name: col, table: "Reviews");
            }
        }
    }
}

