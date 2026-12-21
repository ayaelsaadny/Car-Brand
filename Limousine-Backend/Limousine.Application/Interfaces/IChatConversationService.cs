using Limousine.Application.DTOs;

namespace Limousine.Application.Interfaces
{
    public interface IChatConversationService
    {
        // Customer
        Task<StartChatResponseDto> StartAsync(string? language, CancellationToken ct = default);
        Task<CustomerChatStateDto> GetCustomerStateAsync(Guid publicId, string token, CancellationToken ct = default);
        Task<CustomerChatStateDto> SendCustomerMessageAsync(Guid publicId, string token, CustomerSendMessageDto dto, CancellationToken ct = default);
        Task<bool> ValidateCustomerAsync(Guid publicId, string token, CancellationToken ct = default);

        // Admin
        Task<List<ChatConversationDto>> ListAsync(string? status, CancellationToken ct = default);
        Task<ChatConversationDto?> GetAsync(int id, CancellationToken ct = default);
        Task<(ChatActionResult Result, ChatConversationDto? Conversation)> TakeoverAsync(int id, int adminId, string adminName, CancellationToken ct = default);
        Task<(ChatActionResult Result, ChatConversationDto? Conversation)> ReleaseAsync(int id, int adminId, bool isAdmin, CancellationToken ct = default);
        Task<(ChatActionResult Result, ChatConversationDto? Conversation)> CloseAsync(int id, int adminId, bool isAdmin, CancellationToken ct = default);
        Task<(ChatActionResult Result, ChatMessageViewDto? Message)> AdminReplyAsync(int id, int adminId, string content, CancellationToken ct = default);

        // Background job: closes conversations the customer walked away from. Returns how many were closed.
        Task<int> CloseIdleAsync(CancellationToken ct = default);
    }
}
