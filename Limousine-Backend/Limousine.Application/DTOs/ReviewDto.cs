using System;

namespace Limousine.Application.DTOs
{
    public class ReviewDto
    {
        public int Id { get; set; }
        public int? UserId { get; set; }
        public string AuthorName { get; set; } = string.Empty;
        public string? AuthorEmail { get; set; }
        public string? City { get; set; }
        public int Rating { get; set; }
        
        public int PunctualityRating { get; set; } = 5;
        public int ProfessionalismRating { get; set; } = 5;
        public int ComfortRating { get; set; } = 5;
        public int SafetyRating { get; set; } = 5;
        public int PersonalizedRating { get; set; } = 5;

        public int? BookingRequestId { get; set; }
        public string? BookingReference { get; set; }

        public string? Comment { get; set; }
        public bool IsApproved { get; set; }
        public DateTime CreatedAt { get; set; }
        public DateTime? ReviewedAt { get; set; }
        public bool IsGuest => !UserId.HasValue;
    }
}
