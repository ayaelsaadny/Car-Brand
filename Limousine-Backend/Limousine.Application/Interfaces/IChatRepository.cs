using Limousine.Core.Entities;
using Limousine.Core.Enums;

namespace Limousine.Application.Interfaces
{
    public interface IChatRepository
    {
        Task<ChatConversation> CreateConversationAsync(string language, CancellationToken ct = default);
        Task<ChatConversation?> FindByPublicIdAsync(Guid publicId, CancellationToken ct = default);
        Task<ChatConversation?> FindByIdAsync(int id, CancellationToken ct = default);
        Task<List<ChatConversation>> ListAsync(ChatConversationStatus? status, int take, CancellationToken ct = default);
        Task<List<ChatMessage>> GetMessagesAsync(int conversationId, int? takeLast, CancellationToken ct = default);
        Task<Dictionary<int, string>> GetLastMessagesAsync(IEnumerable<int> conversationIds, CancellationToken ct = default);

        /// <summary>Adds a message and updates LastMessageAt / UnreadForAdmin. Saves immediately.</summary>
        Task<ChatMessage> AddMessageAsync(ChatConversation conversation, ChatSender sender, string content, CancellationToken ct = default);

        Task SaveAsync(CancellationToken ct = default);

        /// <summary>
        /// Atomic takeover: succeeds only if the conversation is not closed and is not already held
        /// by another admin. Two admins clicking at the same time: exactly one wins.
        /// </summary>
        Task<bool> TryTakeoverAsync(int conversationId, int adminId, string adminName, CancellationToken ct = default);
    }
}
