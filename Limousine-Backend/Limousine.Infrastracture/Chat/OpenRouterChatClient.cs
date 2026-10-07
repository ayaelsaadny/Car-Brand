using Limousine.Application.DTOs;
using Limousine.Application.Interfaces;
using Microsoft.Extensions.Logging;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;

namespace Limousine.Infrastracture.Chat
{
    /// <summary>
    /// Calls OpenRouter's OpenAI-compatible "chat/completions" endpoint.
    /// To use another OpenRouter model, only change Chat:Model in the configuration.
    /// </summary>
    public class OpenRouterChatClient : IChatLlmClient
    {
        private readonly HttpClient _http;
        private readonly ChatOptions _options;
        private readonly ILogger<OpenRouterChatClient> _logger;

        public OpenRouterChatClient(HttpClient http, ChatOptions options, ILogger<OpenRouterChatClient> logger)
        {
            _http = http;
            _options = options;
            _logger = logger;
        }

        public async Task<string?> CompleteAsync(
            string systemPrompt,
            IReadOnlyList<ChatMessageDto> messages,
            CancellationToken cancellationToken = default)
        {
            if (string.IsNullOrWhiteSpace(_options.ApiKey))
            {
                _logger.LogError("Chat:ApiKey is not configured. Set it with user-secrets or the Chat__ApiKey environment variable.");
                return null;
            }

            var payloadMessages = new List<object> { new { role = "system", content = systemPrompt } };
            payloadMessages.AddRange(messages.Select(m => (object)new { role = m.Role, content = m.Content }));

            var payload = new
            {
                model = _options.Model,
                max_tokens = _options.MaxOutputTokens,
                temperature = 0.2,
                messages = payloadMessages
            };

            using var request = new HttpRequestMessage(HttpMethod.Post, "chat/completions")
            {
                Content = JsonContent.Create(payload)
            };
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", _options.ApiKey);
            request.Headers.Add("X-Title", _options.SiteName);
            if (!string.IsNullOrWhiteSpace(_options.SiteUrl))
                request.Headers.Add("HTTP-Referer", _options.SiteUrl);

            try
            {
                using var response = await _http.SendAsync(request, cancellationToken);
                var body = await response.Content.ReadAsStringAsync(cancellationToken);

                if (!response.IsSuccessStatusCode)
                {
                    _logger.LogError("OpenRouter returned {StatusCode}: {Body}", (int)response.StatusCode, Truncate(body));
                    return null;
                }

                using var doc = JsonDocument.Parse(body);
                var root = doc.RootElement;

                // OpenRouter can answer 200 with an "error" object in some failure cases.
                if (root.TryGetProperty("error", out var error))
                {
                    _logger.LogError("OpenRouter error: {Error}", Truncate(error.ToString()));
                    return null;
                }

                if (root.TryGetProperty("choices", out var choices) && choices.GetArrayLength() > 0 &&
                    choices[0].TryGetProperty("message", out var message) &&
                    message.TryGetProperty("content", out var content) &&
                    content.ValueKind == JsonValueKind.String)
                {
                    return content.GetString();
                }

                _logger.LogError("Unexpected OpenRouter response: {Body}", Truncate(body));
                return null;
            }
            catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
            {
                throw; // the caller (browser) went away
            }
            catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException or JsonException)
            {
                _logger.LogError(ex, "Chat request to OpenRouter failed.");
                return null;
            }
        }

        private static string Truncate(string text) => text.Length <= 500 ? text : text[..500];
    }
}
