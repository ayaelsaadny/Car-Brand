using System.Text.RegularExpressions;

namespace Limousine.Application.Services
{
    /// <summary>
    /// Keyword rules that hand the conversation to a human BEFORE asking the model.
    /// Deliberately simple and predictable (EN / FR / AR). Edit the lists to tune them.
    /// </summary>
    internal static class ChatHandoffRules
    {
        public const string CustomerRequest = "customer_request";
        public const string SensitiveTopic = "sensitive_topic";
        public const string UpsetCustomer = "upset_customer";
        public const string BotUnsure = "bot_unsure";

        private static readonly Regex HumanRequest = Build(
            "human", "real person", "live agent", "agent", "representative", "operator", "talk to someone",
            "speak to someone", "speak with someone", "talk to a person", "staff member", "customer service",
            "humain", "une vraie personne", "conseiller", "représentant", "parler à quelqu", "parler a quelqu",
            "service à la clientèle", "service a la clientele",
            "موظف", "كلم حد", "اكلم حد", "أكلم حد", "عايز اكلم", "عايز أكلم", "شخص حقيقي", "خدمة العملاء", "المدير");

        private static readonly Regex Sensitive = Build(
            "refund", "money back", "chargeback", "complaint", "complain", "lawyer", "lawsuit", "sue ",
            "remboursement", "rembourser", "plainte", "avocat", "poursuite",
            "استرجاع", "استرداد", "شكوى", "شكوي", "فلوس", "مرتجع", "محامي");

        private static readonly Regex Upset = Build(
            "angry", "furious", "terrible", "worst", "unacceptable", "scam", "ridiculous", "disgusting", "useless", "stupid bot",
            "en colère", "furieux", "inacceptable", "arnaque", "scandaleux", "nul ", "inutile",
            "غاضب", "متضايق", "زفت", "نصب", "غبي", "مش معقول", "سيء", "وحش");

        private static Regex Build(params string[] phrases) =>
            new(@"(?<![\p{L}\p{N}])(?:" + string.Join("|", phrases.Select(Regex.Escape)) + ")",
                RegexOptions.IgnoreCase | RegexOptions.CultureInvariant | RegexOptions.Compiled);

        /// <summary>Returns the hand-off reason, or null when the bot should answer.</summary>
        public static string? Detect(string message)
        {
            if (string.IsNullOrWhiteSpace(message)) return null;
            if (HumanRequest.IsMatch(message)) return CustomerRequest;
            if (Sensitive.IsMatch(message)) return SensitiveTopic;
            if (Upset.IsMatch(message)) return UpsetCustomer;
            return null;
        }
    }
}
