using Limousine.Core.Enums;

namespace Limousine.Core.Entities
{
    public class ChatMessage : BaseEntitiy
    {
        public int ConversationId { get; set; }
        public ChatConversation? Conversation { get; set; }

        public ChatSender Sender { get; set; }
        public string Content { get; set; } = string.Empty;
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    }
}
