using Limousine.Core.Enums;

namespace Limousine.Core.Entities
{
    public class ChatConversation : BaseEntitiy
    {
        /// <summary>Public identifier used by the customer widget (never expose the int Id).</summary>
        public Guid PublicId { get; set; } = Guid.NewGuid();

        /// <summary>Secret the customer widget must send to read/write this conversation.</summary>
        public string AccessToken { get; set; } = string.Empty;

        public string Language { get; set; } = "en";
        public ChatConversationStatus Status { get; set; } = ChatConversationStatus.Bot;

        /// <summary>Why the conversation was handed off (customer_request, sensitive_topic, upset_customer, bot_unsure, ...).</summary>
        public string? HandoffReason { get; set; }

        /// <summary>How many times the bot could not answer (2 = automatic hand-off).</summary>
        public int UnknownCount { get; set; }

        public int? AssignedAdminId { get; set; }
        public string? AssignedAdminName { get; set; }

        public int UnreadForAdmin { get; set; }

        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
        public DateTime LastMessageAt { get; set; } = DateTime.UtcNow;

        public ICollection<ChatMessage> Messages { get; set; } = new List<ChatMessage>();
    }
}
