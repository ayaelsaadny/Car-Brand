using Limousine.API.Errors;
using Limousine.Application.DTOs;
using Limousine.Application.Interfaces;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace Limousine.API.Controllers
{
    /// <summary>
    /// Public website assistant.
    /// - POST api/chat: old stateless endpoint (the frontend sends the history; nothing is stored).
    /// - api/chat/conversations/...: stored conversations with admin hand-off (use these from the widget).
    /// </summary>
    [EnableRateLimiting(ChatModuleExtensions.RateLimitPolicy)]
    public class ChatController : BaseApiController
    {
        private const string TokenHeader = "X-Chat-Token";

        private readonly IChatService _chatService;
        private readonly IChatConversationService _conversations;

        public ChatController(IChatService chatService, IChatConversationService conversations)
        {
            _chatService = chatService;
            _conversations = conversations;
        }

        private string Token => Request.Headers[TokenHeader].ToString();

        /// <summary>Starts a stored conversation. Keep the returned token secret (the widget saves it).</summary>
        [HttpPost("conversations")]
        [ProducesResponseType(typeof(ApiResponse<StartChatResponseDto>), 200)]
        public async Task<ActionResult<ApiResponse<StartChatResponseDto>>> Start(
            [FromBody] StartChatRequestDto? request, CancellationToken cancellationToken = default)
        {
            return HandleResult(await _conversations.StartAsync(request?.Language, cancellationToken));
        }

        /// <summary>Returns the stored conversation (use after a page reload). Header: X-Chat-Token.</summary>
        [HttpGet("conversations/{id:guid}")]
        [ProducesResponseType(typeof(ApiResponse<CustomerChatStateDto>), 200)]
        public async Task<ActionResult<ApiResponse<CustomerChatStateDto>>> Get(
            Guid id, CancellationToken cancellationToken = default)
        {
            return HandleResult(await _conversations.GetCustomerStateAsync(id, Token, cancellationToken));
        }

        /// <summary>Sends a customer message. Returns the new messages (the bot's reply, or nothing while a human is handling it).</summary>
        [HttpPost("conversations/{id:guid}/messages")]
        [ProducesResponseType(typeof(ApiResponse<CustomerChatStateDto>), 200)]
        public async Task<ActionResult<ApiResponse<CustomerChatStateDto>>> Send(
            Guid id, [FromBody] CustomerSendMessageDto dto, CancellationToken cancellationToken = default)
        {
            return HandleResult(await _conversations.SendCustomerMessageAsync(id, Token, dto, cancellationToken));
        }

        [HttpPost]
        [ProducesResponseType(typeof(ApiResponse<ChatReplyDto>), 200)]
        [ProducesResponseType(typeof(ApiValidationErrorResponse), 400)]
        public async Task<ActionResult<ApiResponse<ChatReplyDto>>> Ask(
            [FromBody] ChatRequestDto request,
            CancellationToken cancellationToken = default)
        {
            var reply = await _chatService.AskAsync(request, cancellationToken);
            return HandleResult(reply);
        }
    }
}
