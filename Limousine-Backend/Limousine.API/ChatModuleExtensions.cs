using Limousine.API.Errors;
using Limousine.Application.DTOs;
using Limousine.Application.Interfaces;
using Limousine.Application.Services;
using Limousine.API.Hubs;
using Limousine.Infrastracture.Chat;
using Limousine.Infrastracture.Repositories;
using Microsoft.AspNetCore.RateLimiting;
using System.Threading.RateLimiting;

namespace Limousine.API
{
    /// <summary>
    /// Registers everything the chat assistant needs. Kept in its own file so it does not
    /// touch DependencyInjection.cs. Program.cs only needs one call to AddChatModule()
    /// and one call to UseRateLimiter().
    /// </summary>
    public static class ChatModuleExtensions
    {
        public const string RateLimitPolicy = "chat";

        public static IServiceCollection AddChatModule(
            this IServiceCollection services,
            IConfiguration configuration,
            IHostEnvironment environment)
        {
            var options = configuration.GetSection("Chat").Get<ChatOptions>() ?? new ChatOptions();
            options.KnowledgeFilePath = Path.Combine(environment.ContentRootPath, options.KnowledgeFile);
            services.AddSingleton(options);

            services.AddSingleton<ChatKnowledgeProvider>(); // faq.json: first import and fallback
            services.AddSingleton<IChatKnowledgeProvider, DbChatKnowledgeProvider>();
            services.AddScoped<IChatService, ChatService>();

            // Stored conversations + admin hand-off + real-time (SignalR)
            services.AddScoped<IChatRepository, ChatRepository>();
            services.AddScoped<IChatConversationService, ChatConversationService>();
            services.AddScoped<IChatNotifier, SignalRChatNotifier>();
            services.AddSignalR();
            services.AddHostedService<ChatIdleCloser>(); // closes chats the customer walked away from

            services.AddHttpClient<IChatLlmClient, OpenRouterChatClient>(client =>
            {
                client.BaseAddress = new Uri(options.BaseUrl.TrimEnd('/') + "/");
                client.Timeout = TimeSpan.FromSeconds(options.TimeoutSeconds);
            });

            // Protects the model bill: limit requests per IP address.
            // (Behind a reverse proxy, configure ForwardedHeaders so the real client IP is used.)
            services.AddRateLimiter(limiter =>
            {
                limiter.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
                limiter.AddPolicy(RateLimitPolicy, httpContext =>
                    RateLimitPartition.GetFixedWindowLimiter(
                        httpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown",
                        _ => new FixedWindowRateLimiterOptions
                        {
                            PermitLimit = options.RequestsPerMinute,
                            Window = TimeSpan.FromMinutes(1),
                            QueueLimit = 0
                        }));

                limiter.OnRejected = async (context, cancellationToken) =>
                {
                    context.HttpContext.Response.StatusCode = StatusCodes.Status429TooManyRequests;
                    await context.HttpContext.Response.WriteAsJsonAsync(
                        new ApiResponse(429, "Too many messages. Please wait a moment and try again."),
                        cancellationToken);
                };
            });

            return services;
        }
    }
}
