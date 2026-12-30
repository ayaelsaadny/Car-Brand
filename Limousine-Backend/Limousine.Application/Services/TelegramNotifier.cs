using System;
using System.Collections.Generic;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Net.Http.Json;
using System.Threading;
using System.Threading.Tasks;
using Limousine.Application.DTOs;
using Limousine.Application.Interfaces;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;

namespace Limousine.Application.Services
{
    public class TelegramNotifier : ITelegramNotifier
    {
        private readonly HttpClient _http;
        private readonly ILogger<TelegramNotifier> _logger;
        private readonly string? _botToken;
        private readonly string[] _chatIds;

        public TelegramNotifier(HttpClient http, IConfiguration config, ILogger<TelegramNotifier> logger)
        {
            _http = http;
            _logger = logger;
            _botToken = config["Telegram:BotToken"];
            _chatIds = config.GetSection("Telegram:ChatIds").Get<string[]>() ?? Array.Empty<string>();
        }

        public async Task SendTextAsync(string text, CancellationToken cancellationToken = default)
        {
            if (string.IsNullOrWhiteSpace(_botToken)) return;
            using var timeout = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
            timeout.CancelAfter(TimeSpan.FromSeconds(5));
            var url = $"https://api.telegram.org/bot{_botToken}/sendMessage";

            foreach (var chatId in _chatIds.Where(c => !string.IsNullOrWhiteSpace(c)))
            {
                try
                {
                    var res = await _http.PostAsJsonAsync(url, new { chat_id = chatId, text }, timeout.Token);
                    if (!res.IsSuccessStatusCode)
                        _logger.LogWarning("Telegram send failed for chat {ChatId}: {Status}", chatId, (int)res.StatusCode);
                }
                catch (Exception ex)
                {
                    _logger.LogWarning(ex, "Telegram send error for chat {ChatId}", chatId);
                }
            }
        }



        public async Task SendNewBookingAsync(BookingRequestDto b, CancellationToken cancellationToken = default)
        {
            if (string.IsNullOrWhiteSpace(_botToken) || _chatIds.Length == 0)
            {
                _logger.LogWarning("Telegram is not configured (BotToken/ChatIds missing).");
                return;
            }

            static string E(string? s) => WebUtility.HtmlEncode(s ?? string.Empty);

            var lines = new List<string>
            {
                "🚖 <b>New booking</b>",
                $"<b>Booking ref:</b> {E(b.BookingReference)}",
                $"<b>Name:</b> {E(b.CustomerName)}",
                $"<b>Phone:</b> {E(b.CustomerPhone)}",
                $"<b>Email:</b> {E(b.CustomerEmail)}",
                $"<b>Service:</b> {E(b.ServiceName)}",
                $"<b>From:</b> {E(b.PickupLocation)}",
                $"<b>To:</b> {E(b.DropoffLocation)}",
                $"<b>Date and time:</b> {b.PickupDateTime:yyyy-MM-dd HH:mm}",
                $"<b>Passengers:</b> {b.NumberOfPassengers}"
            };

            if (!string.IsNullOrWhiteSpace(b.CustomerNotes))
                lines.Add($"<b>Notes:</b> {E(b.CustomerNotes)}");

            var text = string.Join("\n", lines);
            var url = $"https://api.telegram.org/bot{_botToken}/sendMessage";

            foreach (var chatId in _chatIds.Where(c => !string.IsNullOrWhiteSpace(c)))
            {
                try
                {
                    var res = await _http.PostAsJsonAsync(url, new
                    {
                        chat_id = chatId,
                        text,
                        parse_mode = "HTML",
                        disable_web_page_preview = true
                    }, cancellationToken);

                    if (!res.IsSuccessStatusCode)
                    {
                        var body = await res.Content.ReadAsStringAsync(cancellationToken);
                        _logger.LogWarning("Telegram send failed for chat {ChatId}: {Status} {Body}", chatId, (int)res.StatusCode, body);
                    }
                }
                catch (Exception ex)
                {
                    _logger.LogWarning(ex, "Telegram send error for chat {ChatId}", chatId);
                }
            }
        }
    }
}