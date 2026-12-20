using Limousine.Application.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;

namespace Limousine.API.Hubs
{
    /// <summary>
    /// Real-time channel.
    /// - Customers join ONLY their own conversation, and only with the secret token.
    /// - Staff join the admins group and need a valid JWT (Admin or Employee).
    /// Messages are sent through the REST endpoints (so they are validated and stored); the hub only pushes.
    /// </summary>
    public class ChatHub : Hub
    {
        public const string AdminsGroup = "chat-admins";
        public static string ConversationGroup(Guid publicId) => $"chat-{publicId:N}";

        private readonly IChatConversationService _chat;

        public ChatHub(IChatConversationService chat)
        {
            _chat = chat;
        }

        [Authorize(Roles = "Admin,Employee")]
        public Task JoinAdmins() => Groups.AddToGroupAsync(Context.ConnectionId, AdminsGroup);

        public async Task<bool> JoinConversation(Guid conversationId, string token)
        {
            if (!await _chat.ValidateCustomerAsync(conversationId, token, Context.ConnectionAborted))
                return false;

            await Groups.AddToGroupAsync(Context.ConnectionId, ConversationGroup(conversationId));
            return true;
        }
    }
}
