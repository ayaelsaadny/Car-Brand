using Limousine.Application.Interfaces;

namespace Limousine.API
{
    /// <summary>Every minute, closes chat conversations the customer walked away from.</summary>
    public class ChatIdleCloser : BackgroundService
    {
        private static readonly TimeSpan Interval = TimeSpan.FromMinutes(1);

        private readonly IServiceScopeFactory _scopes;
        private readonly ILogger<ChatIdleCloser> _logger;

        public ChatIdleCloser(IServiceScopeFactory scopes, ILogger<ChatIdleCloser> logger)
        {
            _scopes = scopes;
            _logger = logger;
        }

        protected override async Task ExecuteAsync(CancellationToken stoppingToken)
        {
            using var timer = new PeriodicTimer(Interval);
            try
            {
                while (await timer.WaitForNextTickAsync(stoppingToken))
                {
                    try
                    {
                        using var scope = _scopes.CreateScope();
                        var service = scope.ServiceProvider.GetRequiredService<IChatConversationService>();
                        var closed = await service.CloseIdleAsync(stoppingToken);
                        if (closed > 0) _logger.LogInformation("Closed {Count} idle chat conversation(s).", closed);
                    }
                    catch (Exception ex) when (ex is not OperationCanceledException)
                    {
                        _logger.LogWarning(ex, "Closing idle chat conversations failed.");
                    }
                }
            }
            catch (OperationCanceledException)
            {
                // the app is shutting down
            }
        }
    }
}