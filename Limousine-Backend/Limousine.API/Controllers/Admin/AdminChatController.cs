using Limousine.API.Errors;
using Limousine.API.Extensions;
using Limousine.Application.DTOs;
using Limousine.Application.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using System.Security.Claims;

namespace Limousine.API.Controllers.Admin
{
    /// <summary>Live chat inbox for staff: list, read, take over, reply, hand back to the bot, close.</summary>
    [Authorize(Roles = "Admin,Employee")]
    [Route("api/admin/chat")]
    [Tags("Admin - Chat")]
    public class AdminChatController : BaseApiController
    {
        private readonly IChatConversationService _chat;

        public AdminChatController(IChatConversationService chat)
        {
            _chat = chat;
        }

        private int AdminId => User.GetUserId() ?? throw new UnauthorizedAccessException();
        private string AdminName => User.FindFirst(ClaimTypes.Name)?.Value ?? "Team";
        private bool IsAdmin => User.IsAdmin();

        /// <param name="status">Optional: bot | waiting_human | human | closed</param>
        [HttpGet("conversations")]
        [ProducesResponseType(typeof(ApiResponse<List<ChatConversationDto>>), 200)]
        public async Task<ActionResult<ApiResponse<List<ChatConversationDto>>>> List(
            [FromQuery] string? status, CancellationToken ct)
        {
            return HandleResult(await _chat.ListAsync(status, ct));
        }

        [HttpGet("conversations/{id:int}")]
        [ProducesResponseType(typeof(ApiResponse<ChatConversationDto>), 200)]
        public async Task<ActionResult<ApiResponse<ChatConversationDto>>> Get(int id, CancellationToken ct)
        {
            return HandleResult(await _chat.GetAsync(id, ct));
        }

        [HttpPost("conversations/{id:int}/takeover")]
        public async Task<ActionResult<ApiResponse<ChatConversationDto>>> Takeover(int id, CancellationToken ct)
        {
            var (result, conversation) = await _chat.TakeoverAsync(id, AdminId, AdminName, ct);
            return Map(result, conversation, "This conversation is closed or already handled by another admin.");
        }

        [HttpPost("conversations/{id:int}/release")]
        public async Task<ActionResult<ApiResponse<ChatConversationDto>>> Release(int id, CancellationToken ct)
        {
            var (result, conversation) = await _chat.ReleaseAsync(id, AdminId, IsAdmin, ct);
            return Map(result, conversation, "You cannot hand back a conversation held by another admin.");
        }

        [HttpPost("conversations/{id:int}/close")]
        public async Task<ActionResult<ApiResponse<ChatConversationDto>>> Close(int id, CancellationToken ct)
        {
            var (result, conversation) = await _chat.CloseAsync(id, AdminId, IsAdmin, ct);
            return Map(result, conversation, "You cannot close a conversation held by another admin.");
        }

        [HttpPost("conversations/{id:int}/messages")]
        public async Task<ActionResult<ApiResponse<ChatMessageViewDto>>> Reply(
            int id, [FromBody] AdminChatReplyDto dto, CancellationToken ct)
        {
            var (result, message) = await _chat.AdminReplyAsync(id, AdminId, dto.Content, ct);
            return result switch
            {
                ChatActionResult.NotFound => NotFound(new ApiResponse(404, "Conversation not found.")),
                ChatActionResult.Conflict => Conflict(new ApiResponse(409, "Take over the conversation first.")),
                _ => HandleResult(message)
            };
        }

        private ActionResult<ApiResponse<ChatConversationDto>> Map(
            ChatActionResult result, ChatConversationDto? conversation, string conflictMessage) =>
            result switch
            {
                ChatActionResult.NotFound => NotFound(new ApiResponse(404, "Conversation not found.")),
                ChatActionResult.Conflict => Conflict(new ApiResponse(409, conflictMessage)),
                _ => HandleResult(conversation)
            };
    }
}
