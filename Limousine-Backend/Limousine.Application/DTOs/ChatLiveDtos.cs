using System.ComponentModel.DataAnnotations;

namespace Limousine.Application.DTOs
{
    // ---------- Shared ----------

    public class ChatMessageViewDto
    {
        public int Id { get; set; }

        /// <summary>customer | bot | admin | system</summary>
        public string Sender { get; set; } = string.Empty;
        public string Content { get; set; } = string.Empty;
        public DateTime CreatedAt { get; set; }
    }

    // ---------- Customer side ----------

    public class StartChatRequestDto
    {
        [StringLength(5)]
        public string? Language { get; set; }
    }

    public class StartChatResponseDto
    {
        public Guid ConversationId { get; set; }

        /// <summary>Secret. The widget stores it and sends it as X-Chat-Token (and to the hub).</summary>
        public string Token { get; set; } = string.Empty;
        public string Status { get; set; } = "bot";
    }

    public class CustomerSendMessageDto
    {
        [Required(ErrorMessage = "Message content is required")]
        public string Content { get; set; } = string.Empty;

        [StringLength(5)]
        public string? Language { get; set; }
    }

    public class CustomerChatStateDto
    {
        /// <summary>bot | waiting_human | human | closed</summary>
        public string Status { get; set; } = "bot";
        public List<ChatMessageViewDto> Messages { get; set; } = new();
        public ChatContactDto? Contact { get; set; }
    }

    // ---------- Admin side ----------

    public class ChatConversationDto
    {
        public int Id { get; set; }
        public Guid PublicId { get; set; }
        public string Status { get; set; } = "bot";
        public string Language { get; set; } = "en";
        public string? HandoffReason { get; set; }
        public int? AssignedAdminId { get; set; }
        public string? AssignedAdminName { get; set; }
        public int UnreadForAdmin { get; set; }
        public DateTime CreatedAt { get; set; }
        public DateTime LastMessageAt { get; set; }
        public string? LastMessage { get; set; }
        public List<ChatMessageViewDto>? Messages { get; set; }
    }

    public class AdminChatReplyDto
    {
        [Required(ErrorMessage = "Message content is required")]
        [StringLength(2000, ErrorMessage = "Message is too long")]
        public string Content { get; set; } = string.Empty;
    }

    public enum ChatActionResult
    {
        Ok = 0,
        NotFound = 1,
        Conflict = 2
    }
}
