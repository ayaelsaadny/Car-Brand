using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Limousine.Infrastracture.Data.Migrations
{
    /// <inheritdoc />
    public partial class AddUniqueReviewInvitation : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(name: "IX_Reviews_ReviewInvitationId", table: "Reviews");

            migrationBuilder.CreateIndex(
                name: "IX_Reviews_ReviewInvitationId",
                table: "Reviews",
                column: "ReviewInvitationId",
                unique: true,
                filter: "[ReviewInvitationId] IS NOT NULL");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(name: "IX_Reviews_ReviewInvitationId", table: "Reviews");

            migrationBuilder.CreateIndex(
                name: "IX_Reviews_ReviewInvitationId",
                table: "Reviews",
                column: "ReviewInvitationId");
        }
    }
}
