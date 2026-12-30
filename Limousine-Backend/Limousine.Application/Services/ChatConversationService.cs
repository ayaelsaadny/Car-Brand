using Limousine.Application.DTOs;
using Limousine.Application.Interfaces;
using Limousine.Core.Entities;
using Limousine.Core.Enums;
using System.Security.Cryptography;
using System.Text;

namespace Limousine.Application.Services
{
    /// <summary>
    /// Stores every conversation and decides who answers: the bot, or a human admin.
    /// The status is checked BEFORE the model is called, so a human-held conversation never reaches the model.
    /// </summary>
    public class ChatConversationService : IChatConversationService
    {
        private const int AutoHandoffAfterUnknown = int.MaxValue;

        private readonly IChatRepository _repo;
        private readonly IChatService _bot;
        private readonly IChatNotifier _notifier;
        private readonly ISettingService _settings;
        private readonly ChatOptions _options;
        private readonly ITelegramNotifier _telegram;
        private bool _showContact; // true when this reply carries the driver contact details (the widget then shows Call / Email buttons)

        public ChatConversationService(
            IChatRepository repo,
            IChatService bot,
            IChatNotifier notifier,
            ISettingService settings,
            ChatOptions options,
            ITelegramNotifier telegram)
        {
            _repo = repo;
            _bot = bot;
            _notifier = notifier;
            _settings = settings;
            _options = options;
            _telegram = telegram;
        }

        // =====================================================================
        // Customer
        // =====================================================================

        public async Task<StartChatResponseDto> StartAsync(string? language, CancellationToken ct = default)
        {
            var conversation = await _repo.CreateConversationAsync(NormalizeLanguage(language), ct);
            await _notifier.ConversationChangedAsync(conversation, ct);

            return new StartChatResponseDto
            {
                ConversationId = conversation.PublicId,
                Token = conversation.AccessToken,
                Status = StatusName(conversation.Status)
            };
        }

        public async Task<bool> ValidateCustomerAsync(Guid publicId, string token, CancellationToken ct = default) =>
            await LoadForCustomerAsync(publicId, token, ct) != null;

        public async Task<CustomerChatStateDto> GetCustomerStateAsync(Guid publicId, string token, CancellationToken ct = default)
        {
            var conversation = await LoadForCustomerAsync(publicId, token, ct)
                ?? throw new KeyNotFoundException("Conversation not found.");

            var messages = await _repo.GetMessagesAsync(conversation.Id, null, ct);
            return new CustomerChatStateDto
            {
                Status = StatusName(conversation.Status),
                Messages = messages.Select(ToView).ToList()
            };
        }

        public async Task<CustomerChatStateDto> SendCustomerMessageAsync(
            Guid publicId, string token, CustomerSendMessageDto dto, CancellationToken ct = default)
        {
            var conversation = await LoadForCustomerAsync(publicId, token, ct)
                ?? throw new KeyNotFoundException("Conversation not found.");

            var content = dto.Content?.Trim();
            if (string.IsNullOrEmpty(content))
                throw new InvalidOperationException("Message content cannot be empty.");
            if (content.Length > _options.MaxMessageLength)
                throw new InvalidOperationException($"A message cannot exceed {_options.MaxMessageLength} characters.");
            if (conversation.Status == ChatConversationStatus.Closed)
                throw new InvalidOperationException("This conversation is closed. Please start a new one.");

            if (!string.IsNullOrWhiteSpace(dto.Language))
                conversation.Language = NormalizeLanguage(dto.Language);
            var lang = conversation.Language;

            var added = new List<ChatMessage>();

            var isFirst = !(await _repo.GetMessagesAsync(conversation.Id, null, ct)).Any(m => m.Sender == ChatSender.Customer);

            // 1) Always store the customer's message first.
            await AddAsync(conversation, ChatSender.Customer, content, added, ct);

            // Telegram alert: first message of a chat, or the customer needs a person
            var needsPerson = ChatHandoffRules.Detect(content) != null;
            if (isFirst || needsPerson)
            {
                var title = needsPerson ? "Chat: customer needs a person" : "New chat on the website";
                var preview = content.Length > 500 ? content.Substring(0, 500) : content;
                await _telegram.SendTextAsync(title + "\n\nMessage: " + preview + "\n\nOpen Chats in the admin dashboard to reply.", ct);
            }



            // 2) If a human is involved, the model is NOT called.
            if (conversation.Status != ChatConversationStatus.Bot)
            {
                // Waiting for a human: remind the admins again (the customer wrote something new).
                if (conversation.Status == ChatConversationStatus.WaitingHuman)
                    await _notifier.AttentionNeededAsync(conversation, conversation.HandoffReason ?? ChatHandoffRules.CustomerRequest, ct);

                return await StateAsync(conversation, added, ct);
            }

            // 3) Rules that hand off immediately (asks for a person, refund/complaint, upset customer).
            var reason = ChatHandoffRules.Detect(content);
            if (reason != null)
            {
                await HandOffAsync(conversation, reason, added, ct);
                return await StateAsync(conversation, added, ct);
            }

            // 4) Ask the model with the stored history.
            var history = await _repo.GetMessagesAsync(conversation.Id, _options.MaxMessages * 2, ct);
            var request = new ChatRequestDto
            {
                Language = lang,
                Messages = history
                    .Where(m => m.Sender != ChatSender.System)
                    .Select(m => new ChatMessageDto
                    {
                        Role = m.Sender == ChatSender.Customer ? "user" : "assistant",
                        Content = m.Content
                    })
                    .ToList()
            };

            ChatReplyDto reply;
            try
            {
                reply = await _bot.AskAsync(request, ct);
            }
            catch (InvalidOperationException)
            {
                // The history could not be sent to the model (for example an over-long old message): let a human take it.
                await HandOffAsync(conversation, ChatHandoffRules.BotUnsure, added, ct);
                return await StateAsync(conversation, added, ct);
            }

            var botText = reply.Reply;
            if (reply.HandOff)
            {
                _showContact = true;
                // The model did not know (or was unavailable). The reply already carries the driver's contact details.
                conversation.UnknownCount++;
                
            }

            await AddAsync(conversation, ChatSender.Bot, botText, added, ct);

            if (reply.HandOff && conversation.UnknownCount >= AutoHandoffAfterUnknown)
                await HandOffAsync(conversation, ChatHandoffRules.BotUnsure, added, ct);
            else
                await _repo.SaveAsync(ct);

            return await StateAsync(conversation, added, ct);
        }

        // =====================================================================
        // Admin
        // =====================================================================

        public async Task<List<ChatConversationDto>> ListAsync(string? status, CancellationToken ct = default)
        {
            ChatConversationStatus? filter = status?.Trim().ToLowerInvariant() switch
            {
                "bot" => ChatConversationStatus.Bot,
                "waiting_human" => ChatConversationStatus.WaitingHuman,
                "human" => ChatConversationStatus.Human,
                "closed" => ChatConversationStatus.Closed,
                _ => null
            };

            var list = await _repo.ListAsync(filter, 200, ct);
            var last = await _repo.GetLastMessagesAsync(list.Select(c => c.Id), ct);

            return list.Select(c =>
            {
                var dto = ToDto(c);
                dto.LastMessage = last.TryGetValue(c.Id, out var text) ? Truncate(text, 80) : null;
                return dto;
            }).ToList();
        }

        public async Task<ChatConversationDto?> GetAsync(int id, CancellationToken ct = default)
        {
            var conversation = await _repo.FindByIdAsync(id, ct);
            if (conversation == null) return null;

            if (conversation.UnreadForAdmin != 0)
            {
                conversation.UnreadForAdmin = 0;
                await _repo.SaveAsync(ct);
                await _notifier.ConversationChangedAsync(conversation, ct);
            }

            var dto = ToDto(conversation);
            var messages = await _repo.GetMessagesAsync(id, null, ct);
            dto.Messages = messages.Select(ToView).ToList();
            return dto;
        }

        public async Task<(ChatActionResult Result, ChatConversationDto? Conversation)> TakeoverAsync(
            int id, int adminId, string adminName, CancellationToken ct = default)
        {
            var existing = await _repo.FindByIdAsync(id, ct);
            if (existing == null) return (ChatActionResult.NotFound, null);

            if (!await _repo.TryTakeoverAsync(id, adminId, adminName, ct))
                return (ChatActionResult.Conflict, null); // closed, or another admin has it

            var conversation = (await _repo.FindByIdAsync(id, ct))!;
            conversation.UnreadForAdmin = 0;
            var added = new List<ChatMessage>();
            await AddAsync(conversation, ChatSender.System, ChatLiveTexts.AdminJoined(conversation.Language, adminName), added, ct);
            await _notifier.ConversationChangedAsync(conversation, ct);

            return (ChatActionResult.Ok, ToDto(conversation));
        }

        public async Task<(ChatActionResult Result, ChatConversationDto? Conversation)> ReleaseAsync(
            int id, int adminId, bool isAdmin, CancellationToken ct = default)
        {
            var conversation = await _repo.FindByIdAsync(id, ct);
            if (conversation == null) return (ChatActionResult.NotFound, null);
            if (conversation.Status == ChatConversationStatus.Closed) return (ChatActionResult.Conflict, null);
            if (!CanManage(conversation, adminId, isAdmin)) return (ChatActionResult.Conflict, null);

            conversation.Status = ChatConversationStatus.Bot;
            conversation.AssignedAdminId = null;
            conversation.AssignedAdminName = null;
            conversation.HandoffReason = null;
            conversation.UnknownCount = 0;
            await _repo.SaveAsync(ct);

            var added = new List<ChatMessage>();
            await AddAsync(conversation, ChatSender.System, ChatLiveTexts.BackToAssistant(conversation.Language), added, ct);
            await _notifier.ConversationChangedAsync(conversation, ct);
            return (ChatActionResult.Ok, ToDto(conversation));
        }

        public async Task<(ChatActionResult Result, ChatConversationDto? Conversation)> CloseAsync(
            int id, int adminId, bool isAdmin, CancellationToken ct = default)
        {
            var conversation = await _repo.FindByIdAsync(id, ct);
            if (conversation == null) return (ChatActionResult.NotFound, null);
            if (!CanManage(conversation, adminId, isAdmin)) return (ChatActionResult.Conflict, null);

            conversation.Status = ChatConversationStatus.Closed;
            await _repo.SaveAsync(ct);

            var added = new List<ChatMessage>();
            await AddAsync(conversation, ChatSender.System, ChatLiveTexts.Closed(conversation.Language), added, ct);
            await _notifier.ConversationChangedAsync(conversation, ct);
            return (ChatActionResult.Ok, ToDto(conversation));
        }

        /// <summary>Closes conversations nobody has written in for a while (the customer left).</summary>
        public async Task<int> CloseIdleAsync(CancellationToken ct = default)
        {
            var now = DateTime.UtcNow;
            var botCutoff = now.AddMinutes(-Math.Max(1, _options.BotIdleMinutes));
            var humanCutoff = now.AddMinutes(-Math.Max(1, _options.HumanIdleMinutes));
            var closed = 0;

            foreach (var (status, cutoff) in new[]
            {
                (ChatConversationStatus.Bot, botCutoff),
                (ChatConversationStatus.WaitingHuman, humanCutoff),
                (ChatConversationStatus.Human, humanCutoff)
            })
            {
                var list = await _repo.ListAsync(status, 1000, ct);
                foreach (var item in list.Where(c => c.LastMessageAt < cutoff))
                {
                    // Load it again (tracked) and re-check: the customer may have written in the meantime.
                    var conversation = await _repo.FindByIdAsync(item.Id, ct);
                    if (conversation == null || conversation.Status == ChatConversationStatus.Closed || conversation.LastMessageAt >= cutoff)
                        continue;

                    conversation.Status = ChatConversationStatus.Closed;
                    await _repo.SaveAsync(ct);

                    var added = new List<ChatMessage>();
                    await AddAsync(conversation, ChatSender.System, ChatLiveTexts.Closed(conversation.Language), added, ct);
                    await _notifier.ConversationChangedAsync(conversation, ct);
                    closed++;
                }
            }

            return closed;
        }

        public async Task<(ChatActionResult Result, ChatMessageViewDto? Message)> AdminReplyAsync(
            int id, int adminId, string content, CancellationToken ct = default)
        {
            var conversation = await _repo.FindByIdAsync(id, ct);
            if (conversation == null) return (ChatActionResult.NotFound, null);

            // Only the admin who took over may write. Nobody can write into a bot or closed conversation.
            if (conversation.Status != ChatConversationStatus.Human || conversation.AssignedAdminId != adminId)
                return (ChatActionResult.Conflict, null);

            var text = content.Trim();
            if (text.Length == 0) throw new InvalidOperationException("Message content cannot be empty.");

            var added = new List<ChatMessage>();
            var message = await AddAsync(conversation, ChatSender.Admin, text, added, ct);
            return (ChatActionResult.Ok, ToView(message));
        }

        // =====================================================================
        // Helpers
        // =====================================================================

        private async Task HandOffAsync(ChatConversation conversation, string reason, List<ChatMessage> added, CancellationToken ct)
        {
            // No hand-off any more: only share the driver's contact details as a normal bot message.
            // The conversation stays with the bot, so the customer's next question is answered normally.
            _showContact = true;
            var contact = await LoadContactAsync(ct);
            await AddAsync(conversation, ChatSender.Bot,
                ChatLiveTexts.ContactDetails(conversation.Language, contact.Phone, contact.Email, contact.WhatsAppUrl), added, ct);
        }

        private async Task<ChatMessage> AddAsync(
            ChatConversation conversation, ChatSender sender, string content, List<ChatMessage> added, CancellationToken ct)
        {
            var message = await _repo.AddMessageAsync(conversation, sender, content, ct);
            added.Add(message);
            await _notifier.MessageAddedAsync(conversation, message, ct);
            return message;
        }

        private async Task<CustomerChatStateDto> StateAsync(ChatConversation conversation, List<ChatMessage> added, CancellationToken ct)
        {
            // The driver's contact details are returned whenever a human is expected, so the widget can show buttons.
            ChatContactDto? contact = null;
            if (conversation.Status != ChatConversationStatus.Bot || _showContact)
                contact = await LoadContactAsync(ct);

            return new CustomerChatStateDto
            {
                Status = StatusName(conversation.Status),
                Messages = added.Select(ToView).ToList(),
                Contact = contact
            };
        }

        private async Task<ChatContactDto> LoadContactAsync(CancellationToken ct)
        {
            async Task<string?> Get(string key)
            {
                var s = await _settings.GetSettingByKeyAsync(key, ct);
                return string.IsNullOrWhiteSpace(s?.Value) ? null : s.Value.Trim();
            }

            var whatsapp = await Get("WhatsAppNumber") ?? "12638999998";
            var digits = whatsapp == null ? null : new string(whatsapp.Where(char.IsDigit).ToArray());
            return new ChatContactDto
            {
                Phone = await Get("ContactPhone"),
                Email = await Get("ContactEmail"),
                WhatsAppUrl = string.IsNullOrEmpty(digits) ? null : $"https://wa.me/{digits}"
            };
        }

        private async Task<ChatConversation?> LoadForCustomerAsync(Guid publicId, string token, CancellationToken ct)
        {
            if (string.IsNullOrWhiteSpace(token)) return null;
            var conversation = await _repo.FindByPublicIdAsync(publicId, ct);
            if (conversation == null) return null;

            var a = Encoding.UTF8.GetBytes(conversation.AccessToken);
            var b = Encoding.UTF8.GetBytes(token.Trim());
            return CryptographicOperations.FixedTimeEquals(a, b) ? conversation : null;
        }

        private static bool CanManage(ChatConversation c, int adminId, bool isAdmin) =>
            isAdmin || c.AssignedAdminId == null || c.AssignedAdminId == adminId;

        private static string NormalizeLanguage(string? language) =>
            language?.Trim().StartsWith("fr", StringComparison.OrdinalIgnoreCase) == true ? "fr" : "en";

        public static string StatusName(ChatConversationStatus status) => status switch
        {
            ChatConversationStatus.Bot => "bot",
            ChatConversationStatus.WaitingHuman => "waiting_human",
            ChatConversationStatus.Human => "human",
            _ => "closed"
        };

        public static ChatMessageViewDto ToView(ChatMessage m) => new()
        {
            Id = m.Id,
            Sender = m.Sender.ToString().ToLowerInvariant(),
            Content = m.Content,
            CreatedAt = DateTime.SpecifyKind(m.CreatedAt, DateTimeKind.Utc)
        };

        public static ChatConversationDto ToDto(ChatConversation c) => new()
        {
            Id = c.Id,
            PublicId = c.PublicId,
            Status = StatusName(c.Status),
            Language = c.Language,
            HandoffReason = c.HandoffReason,
            AssignedAdminId = c.AssignedAdminId,
            AssignedAdminName = c.AssignedAdminName,
            UnreadForAdmin = c.UnreadForAdmin,
            CreatedAt = DateTime.SpecifyKind(c.CreatedAt, DateTimeKind.Utc),
            LastMessageAt = DateTime.SpecifyKind(c.LastMessageAt, DateTimeKind.Utc)
        };

        private static string Truncate(string text, int max) =>
            text.Length <= max ? text : text[..max] + "…";
    }
}
