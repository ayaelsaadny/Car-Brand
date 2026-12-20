using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Limousine.Infrastracture.Data.Migrations
{
    /// <inheritdoc />
    public partial class AddQuoteFlow : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateTime>(
                name: "CustomerConfirmedAt",
                table: "BookingRequests",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "QuoteLanguage",
                table: "BookingRequests",
                type: "nvarchar(5)",
                maxLength: 5,
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "QuoteSentAt",
                table: "BookingRequests",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "QuoteTokenExpiresAt",
                table: "BookingRequests",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "QuoteTokenHash",
                table: "BookingRequests",
                type: "nvarchar(64)",
                maxLength: 64,
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_BookingRequests_QuoteTokenHash",
                table: "BookingRequests",
                column: "QuoteTokenHash",
                unique: true,
                filter: "[QuoteTokenHash] IS NOT NULL");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_BookingRequests_QuoteTokenHash",
                table: "BookingRequests");

            migrationBuilder.DropColumn(
                name: "CustomerConfirmedAt",
                table: "BookingRequests");

            migrationBuilder.DropColumn(
                name: "QuoteLanguage",
                table: "BookingRequests");

            migrationBuilder.DropColumn(
                name: "QuoteSentAt",
                table: "BookingRequests");

            migrationBuilder.DropColumn(
                name: "QuoteTokenExpiresAt",
                table: "BookingRequests");

            migrationBuilder.DropColumn(
                name: "QuoteTokenHash",
                table: "BookingRequests");
        }
    }
}
