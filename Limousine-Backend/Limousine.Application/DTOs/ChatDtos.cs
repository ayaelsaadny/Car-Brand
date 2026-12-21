using System.ComponentModel.DataAnnotations;

namespace Limousine.Application.DTOs
{
    public class ChatMessageDto
    {
        /// <summary>"user" or "assistant".</summary>
        [Required(ErrorMessage = "Message role is required")]
        public string Role { get; set; } = "user";

        [Required(ErrorMessage = "Message content is required")]
        public string Content { get; set; } = string.Empty;
    }

    public class ChatRequestDto
    {
        /// <summary>
        /// The conversation so far (oldest first). The last message must be from the user.
        /// The conversation is kept by the frontend; nothing is stored on the server.
        /// </summary>
        [Required(ErrorMessage = "Messages are required")]
        [MinLength(1, ErrorMessage = "At least one message is required")]
        [MaxLength(50, ErrorMessage = "Too many messages")]
        public List<ChatMessageDto> Messages { get; set; } = new();

        /// <summary>Current website language: "en" or "fr". Used when the user's language is unclear.</summary>
        [StringLength(5)]
        public string? Language { get; set; }
    }

    public class ChatContactDto
    {
        public string? Phone { get; set; }
        public string? Email { get; set; }
        public string? WhatsAppUrl { get; set; }
    }

    public class ChatReplyDto
    {
        public string Reply { get; set; } = string.Empty;

        /// <summary>True when the assistant could not answer and the customer should contact the driver.</summary>
        public bool HandOff { get; set; }

        /// <summary>Driver contact details. Only filled when <see cref="HandOff"/> is true (use it to render buttons).</summary>
        public ChatContactDto? Contact { get; set; }
    }

    /// <summary>One Q&amp;A entry from the editable knowledge file (ChatKnowledge/faq.json).</summary>
    public class ChatFaqEntry
    {
        public string? Category { get; set; }
        public string QuestionEn { get; set; } = string.Empty;
        public string? QuestionFr { get; set; }
        public string AnswerEn { get; set; } = string.Empty;
        public string? AnswerFr { get; set; }
    }

    public class ChatOptions
    {
        public bool Enabled { get; set; } = true;

        /// <summary>OpenRouter API key. Never put it in appsettings.json: use user-secrets or an environment variable.</summary>
        public string ApiKey { get; set; } = string.Empty;

        public string BaseUrl { get; set; } = "https://openrouter.ai/api/v1";

        /// <summary>OpenRouter model id. Changing the model is just a config change.</summary>
        public string Model { get; set; } = "anthropic/claude-haiku-4.5";

        /// <summary>
        /// Other OpenRouter model ids tried when the main model is busy (429). Optional.
        /// Example in user-secrets: Chat:FallbackModels:0 = "some/other-model:free"
        /// </summary>
        public string[] FallbackModels { get; set; } = Array.Empty<string>();

        /// <summary>Total tries per customer message (the first try + retries) when the provider is busy.</summary>
        public int MaxAttempts { get; set; } = 3;

        public int MaxOutputTokens { get; set; } = 500;
        public int MaxMessages { get; set; } = 10;
        public int MaxMessageLength { get; set; } = 1000;
        public int TimeoutSeconds { get; set; } = 20;
        public int RequestsPerMinute { get; set; } = 10;

        /// <summary>Minutes without any message before a bot-only conversation is closed (the customer left).</summary>
        public int BotIdleMinutes { get; set; } = 20;

        /// <summary>Same, for conversations waiting for a person or handled by one.</summary>
        public int HumanIdleMinutes { get; set; } = 60;

        /// <summary>Booking page link. "{lang}" is replaced by "en" or "fr".</summary>
        public string BookingUrl { get; set; } = string.Empty;

        /// <summary>Shown to OpenRouter as the app name / site (optional attribution headers).</summary>
        public string SiteName { get; set; } = "Limousine Chat";
        public string SiteUrl { get; set; } = string.Empty;

        /// <summary>Path of the editable FAQ file, relative to the API content root.</summary>
        public string KnowledgeFile { get; set; } = "ChatKnowledge/faq.json";

        /// <summary>Absolute path resolved at startup (not bound from configuration).</summary>
        public string KnowledgeFilePath { get; set; } = string.Empty;
    }
}
