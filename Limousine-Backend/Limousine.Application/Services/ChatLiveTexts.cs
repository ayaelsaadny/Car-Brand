namespace Limousine.Application.Services
{
    /// <summary>Fixed bilingual texts for the live chat (written by the backend, not by the model).</summary>
    internal static class ChatLiveTexts
    {
        public static string ContactDetails(string lang, string? phone, string? email, string? whatsApp)
        {
            var fr = lang == "fr";
            var lines = new List<string>
            {
                fr ? "Pour cela, veuillez contacter directement le chauffeur :" : "For this, please contact the driver directly:"
            };
            if (!string.IsNullOrWhiteSpace(phone)) lines.Add((fr ? "T\u00e9l\u00e9phone : " : "Phone: ") + phone);
            if (!string.IsNullOrWhiteSpace(email)) lines.Add((fr ? "Courriel : " : "Email: ") + email);
            if (!string.IsNullOrWhiteSpace(whatsApp)) lines.Add("WhatsApp: " + whatsApp);
            return string.Join("\n", lines);
        }

        public static string ConnectingToTeam(string lang) => lang == "fr"
            ? "Je vous mets en contact avec un membre de l'équipe. Il vous répondra ici dès que possible. Vous pouvez continuer à écrire votre message."
            : "I'm connecting you with a team member. They will reply here as soon as possible. You can keep writing your message.";

        public static string AdminJoined(string lang, string name) => lang == "fr"
            ? $"{name} a rejoint la conversation."
            : $"{name} joined the conversation.";

        public static string BackToAssistant(string lang) => lang == "fr"
            ? "L'assistant virtuel reprend la conversation."
            : "The virtual assistant is back in the conversation.";

        public static string Closed(string lang) => lang == "fr"
            ? "Cette conversation est terminée. Merci !"
            : "This conversation has ended. Thank you!";

        public static string AgentHint(string lang) => lang == "fr"
            ? "Vous pouvez aussi écrire « agent » pour parler à une personne."
            : "You can also type \"agent\" to talk to a person.";
    }
}
