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

            // Free models are often rate-limited upstream (429). Retry a few times, and rotate to the
            // fallback models (Chat:FallbackModels) if some are configured.
            var models = new List<string> { _options.Model };
            models.AddRange(_options.FallbackModels.Where(m => !string.IsNullOrWhiteSpace(m)));

            var attempts = Math.Max(1, _options.MaxAttempts);
            for (var attempt = 0; attempt < attempts; attempt++)
            {
                var model = models[attempt % models.Count];
                var (text, retryable) = await SendOnceAsync(model, payloadMessages, cancellationToken);

                if (text != null) return text;
                if (!retryable || attempt == attempts - 1) return null;

                var delay = TimeSpan.FromSeconds(1.5 * (attempt + 1));
                _logger.LogWarning("OpenRouter busy (model {Model}). Retrying in {Delay}s ({Attempt}/{Max}).",
                    model, delay.TotalSeconds, attempt + 1, attempts - 1);
                await Task.Delay(delay, cancellationToken);
            }

            return null;
        }

        /// <summary>One request. Returns the text, or null plus whether a retry makes sense.</summary>
        private async Task<(string? Text, bool Retryable)> SendOnceAsync(
            string model, List<object> payloadMessages, CancellationToken cancellationToken)
        {
            var payload = new
            {
                model,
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
                    var code = (int)response.StatusCode;
                    _logger.LogError("OpenRouter returned {StatusCode} for model {Model}: {Body}", code, model, Truncate(body));
                    return (null, IsRetryable(code));
                }

                using var doc = JsonDocument.Parse(body);
                var root = doc.RootElement;

                // OpenRouter can answer 200 with an "error" object in some failure cases.
                if (root.TryGetProperty("error", out var error))
                {
                    _logger.LogError("OpenRouter error for model {Model}: {Error}", model, Truncate(error.ToString()));
                    var code = error.ValueKind == JsonValueKind.Object &&
                               error.TryGetProperty("code", out var c) && c.TryGetInt32(out var n) ? n : 0;
                    return (null, IsRetryable(code));
                }

                if (root.TryGetProperty("choices", out var choices) && choices.GetArrayLength() > 0 &&
                    choices[0].TryGetProperty("message", out var message) &&
                    message.TryGetProperty("content", out var content) &&
                    content.ValueKind == JsonValueKind.String &&
                    !string.IsNullOrWhiteSpace(content.GetString()))
                {
                    return (content.GetString(), false);
                }

                // Empty answer: free models sometimes return nothing. Worth one more try.
                _logger.LogError("Unexpected or empty OpenRouter response for model {Model}: {Body}", model, Truncate(body));
                return (null, true);
            }
            catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
            {
                throw; // the caller (browser) went away
            }
            catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException or JsonException)
            {
                _logger.LogError(ex, "Chat request to OpenRouter failed (model {Model}).", model);
                return (null, true);
            }
        }

        private static bool IsRetryable(int statusCode) => statusCode is 429 or 408 or >= 500;

        private static string Truncate(string text) => text.Length <= 500 ? text : text[..500];
    }
}
