using Limousine.API.Errors;
using Limousine.Core.Entities;
using Limousine.Infrastracture.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System;
using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;

namespace Limousine.API.Controllers.Admin
{
    /// <summary>Admin management of the questions and answers the chat assistant can use.</summary>
    [Authorize(Roles = "Admin")]
    [Route("api/admin/chat-faq")]
    [Tags("Admin - Chat FAQ")]
    public class AdminChatFaqController : BaseApiController
    {
        private readonly AppDbContext _db;

        public AdminChatFaqController(AppDbContext db)
        {
            _db = db;
        }

        [HttpGet]
        public async Task<ActionResult<ApiResponse<IReadOnlyList<ChatFaqDto>>>> GetAll(CancellationToken cancellationToken)
        {
            var items = await _db.Set<ChatFaq>()
                .AsNoTracking()
                .OrderBy(f => f.DisplayOrder)
                .ThenBy(f => f.Id)
                .ToListAsync(cancellationToken);

            return HandleResult<IReadOnlyList<ChatFaqDto>>(items.Select(ToDto).ToList());
        }

        [HttpPost]
        public async Task<ActionResult<ApiResponse<ChatFaqDto>>> Create(
            [FromBody] ChatFaqRequest request,
            CancellationToken cancellationToken)
        {
            var nextOrder = await _db.Set<ChatFaq>().AnyAsync(cancellationToken)
                ? await _db.Set<ChatFaq>().MaxAsync(f => f.DisplayOrder, cancellationToken) + 1
                : 0;

            var entity = new ChatFaq { DisplayOrder = nextOrder };
            Apply(entity, request);

            _db.Set<ChatFaq>().Add(entity);
            await _db.SaveChangesAsync(cancellationToken);

            return HandleCreated(ToDto(entity), "FAQ entry created");
        }

        [HttpPut("{id:int}")]
        public async Task<ActionResult<ApiResponse<ChatFaqDto>>> Update(
            int id,
            [FromBody] ChatFaqRequest request,
            CancellationToken cancellationToken)
        {
            var entity = await _db.Set<ChatFaq>().FirstOrDefaultAsync(f => f.Id == id, cancellationToken);
            if (entity == null)
                return NotFound(new ApiResponse(404, "FAQ entry not found"));

            Apply(entity, request);
            await _db.SaveChangesAsync(cancellationToken);

            return HandleResult(ToDto(entity), "FAQ entry updated");
        }

        [HttpDelete("{id:int}")]
        public async Task<ActionResult<ApiResponse>> Delete(int id, CancellationToken cancellationToken)
        {
            var entity = await _db.Set<ChatFaq>().FirstOrDefaultAsync(f => f.Id == id, cancellationToken);
            if (entity == null)
                return HandleNotFound("FAQ entry not found");

            _db.Set<ChatFaq>().Remove(entity);
            await _db.SaveChangesAsync(cancellationToken);

            return HandleSuccess("FAQ entry deleted");
        }

        private static void Apply(ChatFaq entity, ChatFaqRequest r)
        {
            entity.Category = Clean(r.Category);
            entity.QuestionEn = r.QuestionEn.Trim();
            entity.QuestionFr = Clean(r.QuestionFr);
            entity.AnswerEn = r.AnswerEn.Trim();
            entity.AnswerFr = Clean(r.AnswerFr);
            entity.IsActive = r.IsActive;
            entity.UpdatedAtUtc = DateTime.UtcNow;
        }

        private static string? Clean(string? value) =>
            string.IsNullOrWhiteSpace(value) ? null : value.Trim();

        private static ChatFaqDto ToDto(ChatFaq f) => new()
        {
            Id = f.Id,
            Category = f.Category,
            QuestionEn = f.QuestionEn,
            QuestionFr = f.QuestionFr,
            AnswerEn = f.AnswerEn,
            AnswerFr = f.AnswerFr,
            IsActive = f.IsActive,
            DisplayOrder = f.DisplayOrder,
            UpdatedAtUtc = f.UpdatedAtUtc
        };
    }

    public class ChatFaqRequest
    {
        [MaxLength(50)]
        public string? Category { get; set; }

        [Required, MinLength(3), MaxLength(300)]
        public string QuestionEn { get; set; } = string.Empty;

        [MaxLength(300)]
        public string? QuestionFr { get; set; }

        [Required, MinLength(3), MaxLength(2000)]
        public string AnswerEn { get; set; } = string.Empty;

        [MaxLength(2000)]
        public string? AnswerFr { get; set; }

        public bool IsActive { get; set; } = true;
    }

    public class ChatFaqDto
    {
        public int Id { get; set; }
        public string? Category { get; set; }
        public string QuestionEn { get; set; } = string.Empty;
        public string? QuestionFr { get; set; }
        public string AnswerEn { get; set; } = string.Empty;
        public string? AnswerFr { get; set; }
        public bool IsActive { get; set; }
        public int DisplayOrder { get; set; }
        public DateTime UpdatedAtUtc { get; set; }
    }
}