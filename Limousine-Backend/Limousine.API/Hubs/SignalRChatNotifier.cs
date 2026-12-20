using Limousine.Application.Interfaces;
using Limousine.Application.Services;
using Limousine.Core.Entities;
using Microsoft.AspNetCore.SignalR;

namespace Limousine.API.Hubs
{
    public class SignalRChatNotifier : IChatNotifier
    {
        private readonly IHubContext<ChatHub> _hub;

        public SignalRChatNotifier(IHubContext<ChatHub> hub)
        {
            _hub = hub;
        }

        public async Task MessageAddedAsync(ChatConversation conversation, ChatMessage message, CancellationToken ct = default)
        {
            var view = ChatConversationService.ToView(message);
            var status = ChatConversationService.StatusName(conversation.Status);

            await _hub.Clients.Group(ChatHub.ConversationGroup(conversation.PublicId))
                .SendAsync("messageAdded", new { message = view, status }, ct);

            await _hub.Clients.Group(ChatHub.AdminsGroup)
                .SendAsync("messageAdded", new { conversationId = conversation.Id, message = view, status }, ct);
        }

        public async Task ConversationChangedAsync(ChatConversation conversation, CancellationToken ct = default)
        {
            await _hub.Clients.Group(ChatHub.ConversationGroup(conversation.PublicId))
                .SendAsync("statusChanged", new { status = ChatConversationService.StatusName(conversation.Status) }, ct);

            await _hub.Clients.Group(ChatHub.AdminsGroup)
                .SendAsync("conversationChanged", ChatConversationService.ToDto(conversation), ct);
        }

        public Task AttentionNeededAsync(ChatConversation conversation, string reason, CancellationToken ct = default) =>
            _hub.Clients.Group(ChatHub.AdminsGroup)
                .SendAsync("attentionNeeded", new { conversationId = conversation.Id, reason }, ct);
    }
}
