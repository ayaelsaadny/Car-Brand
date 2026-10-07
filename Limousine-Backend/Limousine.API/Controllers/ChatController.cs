using Limousine.API.Errors;
using Limousine.Application.DTOs;
using Limousine.Application.Interfaces;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace Limousine.API.Controllers
{
    /// <summary>
    /// Public website assistant. Stateless: the frontend sends the recent conversation with every request.
    /// </summary>
    [EnableRateLimiting(ChatModuleExtensions.RateLimitPolicy)]
    public class ChatController : BaseApiController
    {
        private readonly IChatService _chatService;

        public ChatController(IChatService chatService)
        {
            _chatService = chatService;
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
