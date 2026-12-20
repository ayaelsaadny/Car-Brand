using Limousine.Application.Interfaces;
using Limousine.Core.Entities;
using Limousine.Core.Enums;
using Limousine.Infrastracture.Data;
using Microsoft.EntityFrameworkCore;
using System.Security.Cryptography;

namespace Limousine.Infrastracture.Repositories
{
    public class ChatRepository : IChatRepository
    {
        private readonly AppDbContext _db;

        public ChatRepository(AppDbContext db)
        {
            _db = db;
        }

        public async Task<ChatConversation> CreateConversationAsync(string language, CancellationToken ct = default)
        {
            var conversation = new ChatConversation
            {
                PublicId = Guid.NewGuid(),
                AccessToken = Convert.ToHexString(RandomNumberGenerator.GetBytes(32)),
                Language = language
            };
            _db.ChatConversations.Add(conversation);
            await _db.SaveChangesAsync(ct);
            return conversation;
        }

        public Task<ChatConversation?> FindByPublicIdAsync(Guid publicId, CancellationToken ct = default) =>
            _db.ChatConversations.FirstOrDefaultAsync(c => c.PublicId == publicId, ct);

        public Task<ChatConversation?> FindByIdAsync(int id, CancellationToken ct = default) =>
            _db.ChatConversations.FirstOrDefaultAsync(c => c.Id == id, ct);

        public async Task<List<ChatConversation>> ListAsync(ChatConversationStatus? status, int take, CancellationToken ct = default)
        {
            var query = _db.ChatConversations.AsNoTracking().AsQueryable();
            if (status.HasValue) query = query.Where(c => c.Status == status.Value);

            // Needs-attention first, then the most recent activity.
            return await query
                .OrderBy(c => c.Status == ChatConversationStatus.WaitingHuman ? 0
                            : c.Status == ChatConversationStatus.Human ? 1
                            : c.Status == ChatConversationStatus.Bot ? 2 : 3)
                .ThenByDescending(c => c.LastMessageAt)
                .Take(take)
                .ToListAsync(ct);
        }

        public async Task<List<ChatMessage>> GetMessagesAsync(int conversationId, int? takeLast, CancellationToken ct = default)
        {
            var query = _db.ChatMessages.AsNoTracking().Where(m => m.ConversationId == conversationId);

            if (takeLast.HasValue)
            {
                var latest = await query.OrderByDescending(m => m.CreatedAt).ThenByDescending(m => m.Id)
                    .Take(takeLast.Value).ToListAsync(ct);
                latest.Reverse();
                return latest;
            }

            return await query.OrderBy(m => m.CreatedAt).ThenBy(m => m.Id).ToListAsync(ct);
        }

        public async Task<Dictionary<int, string>> GetLastMessagesAsync(IEnumerable<int> conversationIds, CancellationToken ct = default)
        {
            var ids = conversationIds.ToList();
            if (ids.Count == 0) return new Dictionary<int, string>();

            var rows = await _db.ChatMessages.AsNoTracking()
                .Where(m => ids.Contains(m.ConversationId) && m.Sender != ChatSender.System)
                .GroupBy(m => m.ConversationId)
                .Select(g => new
                {
                    Id = g.Key,
                    Content = g.OrderByDescending(m => m.CreatedAt).ThenByDescending(m => m.Id).Select(m => m.Content).First()
                })
                .ToListAsync(ct);

            return rows.ToDictionary(r => r.Id, r => r.Content);
        }

        public async Task<ChatMessage> AddMessageAsync(ChatConversation conversation, ChatSender sender, string content, CancellationToken ct = default)
        {
            var message = new ChatMessage
            {
                ConversationId = conversation.Id,
                Sender = sender,
                Content = content.Length > 4000 ? content[..4000] : content,
                CreatedAt = DateTime.UtcNow
            };

            conversation.LastMessageAt = message.CreatedAt;
            if (sender == ChatSender.Customer) conversation.UnreadForAdmin++;

            _db.ChatMessages.Add(message);
            await _db.SaveChangesAsync(ct);
            return message;
        }

        public Task SaveAsync(CancellationToken ct = default) => _db.SaveChangesAsync(ct);

        public async Task<bool> TryTakeoverAsync(int conversationId, int adminId, string adminName, CancellationToken ct = default)
        {
            // One atomic UPDATE: wins only if the conversation is not closed and is free (or already ours).
            var rows = await _db.ChatConversations
                .Where(c => c.Id == conversationId
                         && c.Status != ChatConversationStatus.Closed
                         && (c.AssignedAdminId == null || c.AssignedAdminId == adminId))
                .ExecuteUpdateAsync(s => s
                    .SetProperty(c => c.Status, ChatConversationStatus.Human)
                    .SetProperty(c => c.AssignedAdminId, (int?)adminId)
                    .SetProperty(c => c.AssignedAdminName, adminName), ct);

            if (rows == 0) return false;

            // ExecuteUpdate bypasses the change tracker: drop the stale tracked copy.
            var tracked = _db.ChangeTracker.Entries<ChatConversation>().FirstOrDefault(e => e.Entity.Id == conversationId);
            if (tracked != null) await tracked.ReloadAsync(ct);
            return true;
        }
    }
}
