using Limousine.Application.DTOs;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;

namespace Limousine.Application.Interfaces
{
    /// <summary>
    /// Talks to the language model. Keeping it behind an interface means the provider
    /// (OpenRouter, Anthropic, ...) can be replaced without touching the chat logic.
    /// </summary>
    public interface IChatLlmClient
    {
        /// <summary>Returns the model reply, or null if the provider failed (the client logs the reason).</summary>
        Task<string?> CompleteAsync(string systemPrompt, IReadOnlyList<ChatMessageDto> messages, CancellationToken cancellationToken = default);
    }
}
