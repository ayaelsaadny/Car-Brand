using System;

namespace Limousine.Application.Services
{
    /// <summary>
    /// Review links come in two kinds: single-use links of one booking (32 hex characters),
    /// and the general reusable link, which starts with "g". Hex never contains "g",
    /// so the two kinds cannot be confused.
    /// </summary>
    public static class ReviewTokens
    {
        public const string GeneralPrefix = "g";

        public static bool IsGeneral(string? token)
        {
            return !string.IsNullOrWhiteSpace(token)
                && token.Trim().StartsWith(GeneralPrefix, StringComparison.Ordinal);
        }
    }
}
