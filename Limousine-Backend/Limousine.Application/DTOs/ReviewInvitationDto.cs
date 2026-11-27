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
        public DateTime CreatedAt { get; set; }
        public bool CreatedByAdmin { get; set; }
    }

    public class ValidateReviewTokenResultDto
    {
        public bool IsValid { get; set; }
        public string? Status { get; set; } // "Valid", "AlreadyUsed", "Expired", "NotFound"
        public string? Message { get; set; }
        public string? CustomerName { get; set; }
        public string? CustomerEmail { get; set; }
        public string? BookingReference { get; set; }
        public int? BookingRequestId { get; set; }
    }
}
