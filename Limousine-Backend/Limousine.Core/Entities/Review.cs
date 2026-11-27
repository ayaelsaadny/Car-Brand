using System;

namespace Limousine.Core.Entities
{
    public class Review : BaseEntitiy
    {
        public int? UserId { get; set; }
        public ApplicationUser? User { get; set; }

        public string AuthorName { get; set; } = string.Empty;
        public string? AuthorEmail { get; set; }
        public string? City { get; set; }

        // Overall calculated rating (1 to 5)
        public int Rating { get; set; } = 5;

        // Specific Review Criteria (1 to 5 stars each)
        public int PunctualityRating { get; set; } = 5;       // Punctuality & Reliability
        public int ProfessionalismRating { get; set; } = 5;   // Professionalism
        public int ComfortRating { get; set; } = 5;           // Comfort & Cleanliness
        public int SafetyRating { get; set; } = 5;            // Safety & Discretion
        public int PersonalizedRating { get; set; } = 5;      // Personalized Experience

        public int? BookingRequestId { get; set; }
        public BookingRequest? BookingRequest { get; set; }

        public int? ReviewInvitationId { get; set; }
        public ReviewInvitation? ReviewInvitation { get; set; }

        public string? Comment { get; set; } // Optional text feedback

        public bool IsApproved { get; set; } = false; // Requires Admin approval
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
        public DateTime? ReviewedAt { get; set; }
    }
}
