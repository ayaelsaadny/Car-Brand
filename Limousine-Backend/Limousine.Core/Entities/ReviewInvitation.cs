using System;

namespace Limousine.Core.Entities
{
    public class ReviewInvitation : BaseEntitiy
    {
        public string Token { get; set; } = string.Empty;
        public int? BookingRequestId { get; set; }
        public BookingRequest? BookingRequest { get; set; }

        public string CustomerName { get; set; } = string.Empty;
        public string? CustomerEmail { get; set; }
        public string? CustomerPhone { get; set; }

        public bool IsUsed { get; set; } = false;
        public DateTime? UsedAt { get; set; }
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
        public DateTime? ExpiresAt { get; set; }
        public bool CreatedByAdmin { get; set; } = false;
    }
}
