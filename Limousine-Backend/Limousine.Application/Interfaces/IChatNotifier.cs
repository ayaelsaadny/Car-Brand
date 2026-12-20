using Limousine.Core.Entities;

namespace Limousine.Application.Interfaces
{
    /// <summary>Pushes live updates (implemented with SignalR in the API project).</summary>
    public interface IChatNotifier
    {
        Task MessageAddedAsync(ChatConversation conversation, ChatMessage message, CancellationToken ct = default);
        Task ConversationChangedAsync(ChatConversation conversation, CancellationToken ct = default);

        /// <summary>A conversation needs a human now (hand-off). Admins get a sound + toast.</summary>
        Task AttentionNeededAsync(ChatConversation conversation, string reason, CancellationToken ct = default);
    }
}
