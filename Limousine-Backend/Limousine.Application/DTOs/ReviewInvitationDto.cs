using System;

namespace Limousine.Application.DTOs
{
    public class GenerateReviewInvitationDto
    {
        public int? BookingRequestId { get; set; }
        public string? CustomerName { get; set; }
        public string? CustomerEmail { get; set; }
        public string? CustomerPhone { get; set; }
    }

    public class ReviewInvitationDto
    {
        public int Id { get; set; }
        public string Token { get; set; } = string.Empty;
        public string ReviewUrl { get; set; } = string.Empty;
        public int? BookingRequestId { get; set; }
        public string? BookingReference { get; set; }
        public string CustomerName { get; set; } = string.Empty;
        public string? CustomerEmail { get; set; }
        public string? CustomerPhone { get; set; }
        public bool IsUsed { get; set; }
        public DateTime? UsedAt { get; set; }
        public DateTime? ExpiresAt { get; set; }
        public DateTime CreatedAt { get; set; }
        public bool CreatedByAdmin { get; set; }
    }

    public class ValidateReviewTokenResultDto
    {
        public bool IsValid { get; set; }

        // "Valid", "AlreadyUsed", "Expired", "NotFound", "NotAllowed"
        public string? Status { get; set; }
        public string? Message { get; set; }
        public string? CustomerName { get; set; }

        // Kept so existing code compiles. The service no longer fills it (privacy).
        public string? CustomerEmail { get; set; }

        public string? BookingReference { get; set; }
        public int? BookingRequestId { get; set; }

        // Trip details shown on the review page (the booking has no driver field).
        public string? ServiceName { get; set; }
        public string? VehicleName { get; set; }
        public string? PickupLocation { get; set; }
        public string? DropoffLocation { get; set; }
        public DateTime? PickupDateTime { get; set; }
    }

    /// <summary>
    /// Review-link state of one booking, used by the bookings list in the admin.
    /// State: "None" (not sent), "Sent" (waiting), "Reviewed", "Expired".
    /// </summary>
    public class BookingReviewStateDto
    {
        public int BookingRequestId { get; set; }
        public string State { get; set; } = "None";
        public DateTime? ExpiresAt { get; set; }
    }
}