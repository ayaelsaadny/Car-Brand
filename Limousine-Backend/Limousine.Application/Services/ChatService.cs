using Limousine.Application.DTOs;
using Limousine.Application.Interfaces;
using System.Text;
using System.Text.RegularExpressions;

namespace Limousine.Application.Services
{
    public class ChatService : IChatService
    {
        private const int MaxAssistantMessageLength = 3000;

        // Longer than this next to the marker means the model gave a real answer (see AskAsync).
        private const int MaxHandoffTextLength = 160;

        private static readonly Regex HandoffMarker = new(
            @"\[" + ChatTexts.HandoffMarkerName + @"(?::(en|fr))?\]",
            RegexOptions.IgnoreCase | RegexOptions.Compiled);

        private readonly IChatLlmClient _llmClient;
        private readonly IChatKnowledgeProvider _knowledge;
        private readonly IServiceManagementService _serviceManagementService;
        private readonly IVehicleService _vehicleService;
        private readonly ISettingService _settingService;
        private readonly ChatOptions _options;

        public ChatService(
            IChatLlmClient llmClient,
            IChatKnowledgeProvider knowledge,
            IServiceManagementService serviceManagementService,
            IVehicleService vehicleService,
            ISettingService settingService,
            ChatOptions options)
        {
            _llmClient = llmClient;
            _knowledge = knowledge;
            _serviceManagementService = serviceManagementService;
            _vehicleService = vehicleService;
            _settingService = settingService;
            _options = options;
        }

        public async Task<ChatReplyDto> AskAsync(ChatRequestDto request, CancellationToken cancellationToken = default)
        {
            var siteLanguage = NormalizeLanguage(request.Language);
            var messages = ValidateAndNormalize(request);
            var contact = await LoadContactAsync(cancellationToken);

            if (!_options.Enabled)
                return BuildHandoff(siteLanguage, ChatTexts.Unavailable(siteLanguage), contact);

            var systemPrompt = await BuildSystemPromptAsync(siteLanguage, cancellationToken);
            var raw = await _llmClient.CompleteAsync(systemPrompt, messages, cancellationToken);

            // Provider failure or empty answer: never show an error to the customer, send them to the driver.
            if (string.IsNullOrWhiteSpace(raw))
                return BuildHandoff(siteLanguage, ChatTexts.Unavailable(siteLanguage), contact);

            var match = HandoffMarker.Match(raw);
            if (match.Success)
            {
                var textWithoutMarker = HandoffMarker.Replace(raw, string.Empty).Trim();

                // The model really answered and added the marker by mistake: keep the answer, do not hand off.
                if (textWithoutMarker.Length > MaxHandoffTextLength)
                    return new ChatReplyDto { Reply = textWithoutMarker, HandOff = false };

                // Otherwise the marker means "I can't answer": show our own fixed message + the driver's contact.
                var replyLanguage = match.Groups[1].Success
                    ? match.Groups[1].Value.ToLowerInvariant()
                    : siteLanguage;

                return BuildHandoff(replyLanguage, ChatTexts.Handoff(replyLanguage), contact);
            }

            return new ChatReplyDto { Reply = raw.Trim(), HandOff = false };
        }

        // ---------- Validation ----------

        private List<ChatMessageDto> ValidateAndNormalize(ChatRequestDto request)
        {
            if (request.Messages == null || request.Messages.Count == 0)
                throw new InvalidOperationException("At least one message is required.");

            var result = new List<ChatMessageDto>();

            foreach (var message in request.Messages.TakeLast(_options.MaxMessages))
            {
                var role = message.Role?.Trim().ToLowerInvariant();
                if (role is not ("user" or "assistant"))
                    throw new InvalidOperationException("Message role must be 'user' or 'assistant'.");

                var content = message.Content?.Trim();
                if (string.IsNullOrEmpty(content))
                    throw new InvalidOperationException("Message content cannot be empty.");

                var maxLength = role == "user" ? _options.MaxMessageLength : MaxAssistantMessageLength;
                if (content.Length > maxLength)
                    throw new InvalidOperationException($"A message cannot exceed {maxLength} characters.");

                result.Add(new ChatMessageDto { Role = role, Content = content });
            }

            // The history must start with a user message.
            while (result.Count > 0 && result[0].Role == "assistant")
                result.RemoveAt(0);

            if (result.Count == 0 || result[^1].Role != "user")
                throw new InvalidOperationException("The last message must be from the user.");

            return result;
        }

        private static string NormalizeLanguage(string? language) =>
            language?.Trim().StartsWith("fr", StringComparison.OrdinalIgnoreCase) == true ? "fr" : "en";

        // ---------- Hand-off ----------

        private static ChatReplyDto BuildHandoff(string lang, string intro, ChatContactDto contact)
        {
            var sb = new StringBuilder(intro.Trim());

            if (!string.IsNullOrWhiteSpace(contact.Phone))
                sb.Append($"\n{ChatTexts.PhoneLabel(lang)}: {contact.Phone}");
            if (!string.IsNullOrWhiteSpace(contact.Email))
                sb.Append($"\n{ChatTexts.EmailLabel(lang)}: {contact.Email}");
            if (!string.IsNullOrWhiteSpace(contact.WhatsAppUrl))
                sb.Append($"\n{ChatTexts.WhatsAppLabel}: {contact.WhatsAppUrl}");

            return new ChatReplyDto { Reply = sb.ToString(), HandOff = true, Contact = contact };
        }

        private async Task<ChatContactDto> LoadContactAsync(CancellationToken ct)
        {
            var whatsapp = await GetSettingAsync("WhatsAppNumber", ct) ?? "12638999998";
            var digits = whatsapp == null ? null : new string(whatsapp.Where(char.IsDigit).ToArray());

            return new ChatContactDto
            {
                Phone = await GetSettingAsync("ContactPhone", ct),
                Email = await GetSettingAsync("ContactEmail", ct),
                WhatsAppUrl = string.IsNullOrEmpty(digits) ? null : $"https://wa.me/{digits}"
            };
        }

        private async Task<string?> GetSettingAsync(string key, CancellationToken ct)
        {
            var setting = await _settingService.GetSettingByKeyAsync(key, ct);
            return string.IsNullOrWhiteSpace(setting?.Value) ? null : setting.Value.Trim();
        }

        // ---------- Prompt ----------

        private async Task<string> BuildSystemPromptAsync(string siteLanguage, CancellationToken ct)
        {
            var company = await GetSettingAsync("CompanyName", ct) ?? "our company";
            var phone = await GetSettingAsync("ContactPhone", ct);
            var email = await GetSettingAsync("ContactEmail", ct);
            var hours = await GetSettingAsync("BusinessHours", ct);

            var sb = new StringBuilder();
            sb.AppendLine(ChatTexts.Rules
                .Replace("{company}", company)
                .Replace("{siteLanguage}", siteLanguage == "fr" ? "French" : "English"));

            sb.AppendLine();
            sb.AppendLine("BUSINESS");
            sb.AppendLine($"- Name: {company}");
            sb.AppendLine("- Service area: Montreal, Quebec only");
            if (phone != null) sb.AppendLine($"- Phone: {phone}");
            if (email != null) sb.AppendLine($"- Email: {email}");
            if (hours != null) sb.AppendLine($"- Business hours: {hours}");
            var bookingUrl = BuildBookingUrl(siteLanguage);
            if (bookingUrl != null) sb.AppendLine($"- Booking link (share it when the user wants to book): {bookingUrl}");

            // Prices are intentionally NOT included: the driver decides them.
            var services = await _serviceManagementService.GetAllAsync(new ServiceFilterQueryDto { ActiveOnly = true }, ct);
            sb.AppendLine();
            sb.AppendLine("SERVICES");
            if (services.Count == 0) sb.AppendLine("- (none available)");
            foreach (var s in services)
            {
                var route = !string.IsNullOrWhiteSpace(s.FromLocation) || !string.IsNullOrWhiteSpace(s.ToLocation)
                    ? $" | route: {s.FromLocation ?? "?"} -> {s.ToLocation ?? "?"}"
                    : string.Empty;
                sb.AppendLine($"- {Clean(s.Name)} | category: {Clean(s.CategoryName)}{route} | {Clean(s.Description)}");
            }

            var vehicles = await _vehicleService.GetAllAsync(true, ct);
            sb.AppendLine();
            sb.AppendLine("VEHICLE");
            if (vehicles.Count == 0) sb.AppendLine("- (none available)");
            foreach (var v in vehicles)
            {
                sb.AppendLine($"- {Clean(v.Name)} | {v.Make} {v.Model} {v.Year} | up to {v.PassengerCapacity} passengers | " +
                              $"up to {v.LuggageCapacity} bags | {Clean(v.Features)} | {Clean(v.Description)}");
            }

            var faq = await _knowledge.GetFaqAsync(ct);
            sb.AppendLine();
            sb.AppendLine("FAQ (approved answers from the driver)");
            if (faq.Count == 0) sb.AppendLine("- (empty)");
            foreach (var f in faq)
            {
                sb.AppendLine($"Q (EN): {Clean(f.QuestionEn)}");
                if (!string.IsNullOrWhiteSpace(f.QuestionFr)) sb.AppendLine($"Q (FR): {Clean(f.QuestionFr)}");
                sb.AppendLine($"A (EN): {Clean(f.AnswerEn)}");
                if (!string.IsNullOrWhiteSpace(f.AnswerFr)) sb.AppendLine($"A (FR): {Clean(f.AnswerFr)}");
                sb.AppendLine();
            }

            return sb.ToString();
        }

        private string? BuildBookingUrl(string lang) =>
            string.IsNullOrWhiteSpace(_options.BookingUrl)
                ? null
                : _options.BookingUrl.Replace("{lang}", lang);

        private static string Clean(string? text) =>
            string.IsNullOrWhiteSpace(text) ? string.Empty : Regex.Replace(text, @"\s+", " ").Trim();
    }
}
