using System;

namespace Limousine.Core.Entities
{
    /// <summary>
    /// One question/answer pair the chat assistant may use. Managed by the admin from the dashboard.
    /// </summary>
    public class ChatFaq : BaseEntitiy
    {
        public string? Category { get; set; }
        public string QuestionEn { get; set; } = string.Empty;
        public string? QuestionFr { get; set; }
        public string AnswerEn { get; set; } = string.Empty;
        public string? AnswerFr { get; set; }

        /// <summary>Inactive entries are kept but not sent to the assistant.</summary>
        public bool IsActive { get; set; } = true;

        public int DisplayOrder { get; set; }
        public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
        public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;
    }
}