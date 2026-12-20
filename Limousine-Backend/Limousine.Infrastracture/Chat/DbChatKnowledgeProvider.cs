using Limousine.Application.DTOs;
using Limousine.Application.Interfaces;
using Limousine.Core.Entities;
using Limousine.Infrastracture.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace Limousine.Infrastracture.Chat
{
    /// <summary>
    /// Reads the chat FAQ from the database, so the admin can add, edit and remove entries
    /// from the dashboard. Changes apply on the very next chat message (no restart).
    ///
    /// - If the table is empty, the entries of the old faq.json file are imported once, so nothing is lost.
    /// - If the database cannot be read (for example the migration was not applied yet),
    ///   it falls back to the file so the assistant keeps working.
    /// </summary>
    public class DbChatKnowledgeProvider : IChatKnowledgeProvider
    {
        private readonly IServiceScopeFactory _scopeFactory;
        private readonly ChatKnowledgeProvider _fileProvider;
        private readonly ILogger<DbChatKnowledgeProvider> _logger;
        private readonly SemaphoreSlim _seedLock = new(1, 1);
        private bool _seedChecked;

        public DbChatKnowledgeProvider(
            IServiceScopeFactory scopeFactory,
            ChatKnowledgeProvider fileProvider,
            ILogger<DbChatKnowledgeProvider> logger)
        {
            _scopeFactory = scopeFactory;
            _fileProvider = fileProvider;
            _logger = logger;
        }

        public async Task<IReadOnlyList<ChatFaqEntry>> GetFaqAsync(CancellationToken cancellationToken = default)
        {
            try
            {
                using var scope = _scopeFactory.CreateScope();
                var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();

                await SeedFromFileOnceAsync(db, cancellationToken);

                return await db.Set<ChatFaq>()
                    .AsNoTracking()
                    .Where(f => f.IsActive)
                    .OrderBy(f => f.DisplayOrder)
                    .ThenBy(f => f.Id)
                    .Select(f => new ChatFaqEntry
                    {
                        Category = f.Category,
                        QuestionEn = f.QuestionEn,
                        QuestionFr = f.QuestionFr,
                        AnswerEn = f.AnswerEn,
                        AnswerFr = f.AnswerFr
                    })
                    .ToListAsync(cancellationToken);
            }
            catch (OperationCanceledException)
            {
                throw;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Could not read the chat FAQ from the database. Falling back to faq.json.");
                return await _fileProvider.GetFaqAsync(cancellationToken);
            }
        }

        private async Task SeedFromFileOnceAsync(AppDbContext db, CancellationToken cancellationToken)
        {
            if (_seedChecked) return;

            await _seedLock.WaitAsync(cancellationToken);
            try
            {
                if (_seedChecked) return;

                if (!await db.Set<ChatFaq>().AnyAsync(cancellationToken))
                {
                    var fromFile = await _fileProvider.GetFaqAsync(cancellationToken);
                    var order = 0;
                    foreach (var e in fromFile)
                    {
                        db.Set<ChatFaq>().Add(new ChatFaq
                        {
                            Category = e.Category,
                            QuestionEn = e.QuestionEn,
                            QuestionFr = e.QuestionFr,
                            AnswerEn = e.AnswerEn,
                            AnswerFr = e.AnswerFr,
                            IsActive = true,
                            DisplayOrder = order++
                        });
                    }

                    if (fromFile.Count > 0)
                    {
                        await db.SaveChangesAsync(cancellationToken);
                        _logger.LogInformation("Imported {Count} chat FAQ entries from faq.json into the database.", fromFile.Count);
                    }
                }

                _seedChecked = true;
            }
            finally
            {
                _seedLock.Release();
            }
        }
    }
}