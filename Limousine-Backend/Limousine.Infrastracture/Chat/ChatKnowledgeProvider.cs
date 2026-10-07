using Limousine.Application.DTOs;
using Limousine.Application.Interfaces;
using Microsoft.Extensions.Logging;
using System.Text.Json;

namespace Limousine.Infrastracture.Chat
{
    /// <summary>
    /// Reads the editable FAQ file (ChatKnowledge/faq.json).
    /// The file is re-read automatically when its "last modified" time changes,
    /// so editing the file is enough; no restart is needed.
    /// </summary>
    public class ChatKnowledgeProvider : IChatKnowledgeProvider
    {
        private static readonly JsonSerializerOptions JsonOptions = new()
        {
            PropertyNameCaseInsensitive = true,
            ReadCommentHandling = JsonCommentHandling.Skip,
            AllowTrailingCommas = true
        };

        private readonly ChatOptions _options;
        private readonly ILogger<ChatKnowledgeProvider> _logger;
        private readonly SemaphoreSlim _lock = new(1, 1);

        private IReadOnlyList<ChatFaqEntry> _cache = Array.Empty<ChatFaqEntry>();
        private DateTime _loadedWriteTimeUtc = DateTime.MinValue;

        public ChatKnowledgeProvider(ChatOptions options, ILogger<ChatKnowledgeProvider> logger)
        {
            _options = options;
            _logger = logger;
        }

        public async Task<IReadOnlyList<ChatFaqEntry>> GetFaqAsync(CancellationToken cancellationToken = default)
        {
            var path = _options.KnowledgeFilePath;

            if (string.IsNullOrWhiteSpace(path) || !File.Exists(path))
            {
                _logger.LogWarning("Chat FAQ file not found at '{Path}'. The assistant will answer without a FAQ.", path);
                return Array.Empty<ChatFaqEntry>();
            }

            var writeTime = File.GetLastWriteTimeUtc(path);
            if (writeTime == _loadedWriteTimeUtc)
                return _cache;

            await _lock.WaitAsync(cancellationToken);
            try
            {
                if (writeTime == _loadedWriteTimeUtc)
                    return _cache;

                try
                {
                    await using var stream = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite);
                    var file = await JsonSerializer.DeserializeAsync<FaqFile>(stream, JsonOptions, cancellationToken);

                    _cache = (file?.Faq ?? new List<ChatFaqEntry>())
                        .Where(e => !string.IsNullOrWhiteSpace(e.QuestionEn) && !string.IsNullOrWhiteSpace(e.AnswerEn))
                        .ToList();
                    _loadedWriteTimeUtc = writeTime;
                    _logger.LogInformation("Loaded {Count} chat FAQ entries from '{Path}'.", _cache.Count, path);
                }
                catch (JsonException ex)
                {
                    // Keep serving the last good version if someone saves a broken file.
                    _logger.LogError(ex, "Chat FAQ file '{Path}' is not valid JSON. Keeping the previous version.", path);
                    _loadedWriteTimeUtc = writeTime;
                }

                return _cache;
            }
            finally
            {
                _lock.Release();
            }
        }

        private sealed class FaqFile
        {
            public List<ChatFaqEntry> Faq { get; set; } = new();
        }
    }
}
