using Limousine.Application.DTOs;
using Limousine.Core.Entities;
using MailKit;
using MailKit.Net.Smtp;
using MailKit.Security;
using Microsoft.Extensions.Logging;
using MimeKit;
using System;
using System.Collections.Generic;
using System.Linq;
using System.Net;
using System.Text;
using System.Threading;
using System.Threading.Tasks;

namespace Limousine.API.Services
{
    // Quote emails: one to the customer (price + confirm button), one to the owner (customer confirmed).
    public partial class EmailService
    {
        public async Task<(bool Sent, string Message)> SendQuoteToCustomerAsync(
            BookingRequestDto booking,
            string quoteUrl,
            string language,
            string? notes,
            string currency,
            CancellationToken cancellationToken = default)
        {
            if (string.IsNullOrWhiteSpace(booking.CustomerEmail) || !booking.CustomerEmail.Contains('@'))
            {
                return (false, "The customer has no valid email address.");
            }

            var fr = string.Equals(language, "fr", StringComparison.OrdinalIgnoreCase);
            var hasPrice = booking.EstimatedPrice.HasValue;
            var price = hasPrice ? $"{booking.EstimatedPrice!.Value:0.##} {currency}" : "";
            var subject = !hasPrice
                ? (fr ? $"Confirmez votre r\u00e9servation {booking.BookingReference}" : $"Please confirm your booking {booking.BookingReference}")
                : fr
                    ? $"Votre prix pour la r\u00e9servation {booking.BookingReference}"
                    : $"Your quote for booking {booking.BookingReference}";

            var html = BuildQuoteEmailHtml(booking, quoteUrl, fr, notes, price);
            var text = !hasPrice
                ? (fr
                    ? $"Bonjour {booking.CustomerName}, pour confirmer votre r\u00e9servation : {quoteUrl}"
                    : $"Hello {booking.CustomerName}, to confirm your booking: {quoteUrl}")
                : fr
                ? $"Bonjour {booking.CustomerName}, votre prix est de {price}. Pour confirmer votre r\u00e9servation : {quoteUrl}"
                : $"Hello {booking.CustomerName}, your quote is {price}. To confirm your booking: {quoteUrl}";

            return await SendHtmlAsync(
                new[] { booking.CustomerEmail.Trim() }, null, null, subject, html, text, booking.BookingReference);
        }

        public async Task SendQuoteConfirmedNotificationAsync(BookingRequestDto booking, CancellationToken cancellationToken = default)
        {
            var settings = await _unitOfWork.Repository<WebsiteSetting>().GetAllAsync(CancellationToken.None);

            var recipientRaw = settings.FirstOrDefault(s => s.Key == "BookingNotificationEmail")?.Value;
            if (string.IsNullOrWhiteSpace(recipientRaw)) recipientRaw = _configuration["EmailSettings:AdminNotificationEmail"];
            if (string.IsNullOrWhiteSpace(recipientRaw)) recipientRaw = DefaultNotificationEmail;

            var recipients = ParseRecipients(recipientRaw);
            if (recipients.Count == 0) return;

            var currency = settings.FirstOrDefault(s => s.Key == "Currency")?.Value;
            currency = string.IsNullOrWhiteSpace(currency) ? "CAD" : currency.Trim().ToUpperInvariant();

            var adminUrl = BuildAdminBookingsUrl(booking.BookingReference, settings);
            var price = booking.EstimatedPrice.HasValue ? $"{booking.EstimatedPrice.Value:0.##} {currency}" : "-";
            var subject = $"Quote confirmed by customer - #{booking.BookingReference} - {booking.CustomerName}";

            static string Enc(string? v) => WebUtility.HtmlEncode(string.IsNullOrWhiteSpace(v) ? "-" : v);

            var html = $@"<!DOCTYPE html>
<html><head><meta charset=""utf-8""></head>
<body style=""margin:0;padding:24px;background:#F7F8FA;font-family:Arial,Helvetica,sans-serif;color:#0A1633;"">
  <table role=""presentation"" width=""100%"" cellpadding=""0"" cellspacing=""0"" style=""max-width:600px;margin:0 auto;background:#FFFFFF;border:1px solid #E3E8F0;border-radius:14px;overflow:hidden;"">
    <tr><td style=""background:#0A1633;padding:22px 26px;border-bottom:3px solid #C9A55C;"">
      <div style=""font-size:11px;font-weight:700;letter-spacing:2px;color:#C9A55C;"">QUOTE CONFIRMED</div>
      <h1 style=""margin:6px 0 0;font-size:20px;color:#FFFFFF;"">The customer confirmed the booking</h1>
    </td></tr>
    <tr><td style=""padding:24px 26px;font-size:14px;line-height:1.6;"">
      <p style=""margin:0 0 14px;"">The booking is now <strong>Accepted</strong>.</p>
      <table role=""presentation"" width=""100%"" cellpadding=""8"" cellspacing=""0"" style=""border-collapse:collapse;border:1px solid #E3E8F0;"">
        <tr style=""background:#F7F8FA;""><td style=""width:35%;font-weight:700;"">Reference</td><td>{Enc(booking.BookingReference)}</td></tr>
        <tr><td style=""font-weight:700;"">Customer</td><td>{Enc(booking.CustomerName)}</td></tr>
        <tr style=""background:#F7F8FA;""><td style=""font-weight:700;"">Phone</td><td>{Enc(booking.CustomerPhone)}</td></tr>
        <tr><td style=""font-weight:700;"">Service</td><td>{Enc(booking.ServiceName)}{(string.IsNullOrWhiteSpace(booking.PackageName) ? "" : " - " + Enc(booking.PackageName))}</td></tr>
        <tr style=""background:#F7F8FA;""><td style=""font-weight:700;"">Pickup</td><td>{Enc(booking.PickupLocation)}</td></tr>
        <tr><td style=""font-weight:700;"">Drop-off</td><td>{Enc(booking.DropoffLocation)}</td></tr>
        <tr style=""background:#F7F8FA;""><td style=""font-weight:700;"">Date &amp; time</td><td>{Enc($"{booking.PickupDate} {booking.PickupTime}".Trim())}</td></tr>
        <tr><td style=""font-weight:700;"">Confirmed price</td><td style=""font-weight:700;color:#B0102F;"">{Enc(price)}</td></tr>
      </table>
      <div style=""text-align:center;margin:24px 0 4px;"">
        <a href=""{Enc(adminUrl)}"" style=""display:inline-block;padding:13px 26px;background:#B0102F;color:#FFFFFF;text-decoration:none;font-weight:700;border-radius:10px;"">Open booking</a>
      </div>
    </td></tr>
  </table>
</body></html>";

            var text = $"Quote confirmed by {booking.CustomerName} for booking #{booking.BookingReference} ({price}). Open: {adminUrl}";

            var replyTo = !string.IsNullOrWhiteSpace(booking.CustomerEmail) && !booking.CustomerEmail.Equals("guest@limousine.com", StringComparison.OrdinalIgnoreCase)
                ? booking.CustomerEmail
                : null;

            var result = await SendHtmlAsync(recipients, replyTo, booking.CustomerName, subject, html, text, booking.BookingReference);
            if (!result.Sent)
            {
                _logger.LogWarning("Quote-confirmed email failed for {Ref}: {Reason}", booking.BookingReference, result.Message);
            }
        }

        private static string BuildQuoteEmailHtml(BookingRequestDto b, string quoteUrl, bool fr, string? notes, string price)
        {
            static string Enc(string? v) => WebUtility.HtmlEncode(string.IsNullOrWhiteSpace(v) ? "-" : v);

            var firstName = (b.CustomerName ?? string.Empty).Trim().Split(' ', StringSplitOptions.RemoveEmptyEntries).FirstOrDefault() ?? string.Empty;

            var hello = fr ? $"Bonjour {Enc(firstName)}," : $"Hello {Enc(firstName)},";
            var hasPrice = !string.IsNullOrEmpty(price);
            var intro = !hasPrice
                ? (fr ? "Merci pour votre demande. Voici les d\u00e9tails de votre trajet :" : "Thank you for your request. Here are the details of your trip:")
                : fr
                    ? "Merci pour votre demande. Voici le prix pour votre trajet :"
                    : "Thank you for your request. Here is the price for your trip:";
            var button = fr ? "Confirmer ma r\u00e9servation" : "Confirm my booking";
            var priceLabel = fr ? "Prix" : "Price";
            var lblRef = fr ? "R\u00e9f\u00e9rence" : "Reference";
            var lblService = "Service";
            var lblPickup = fr ? "D\u00e9part" : "Pickup";
            var lblDropoff = fr ? "Destination" : "Drop-off";
            var lblDate = fr ? "Date et heure" : "Date & time";
            var lblPax = fr ? "Passagers" : "Passengers";

            var validUntil = b.QuoteExpiresAt.HasValue ? b.QuoteExpiresAt.Value.ToString("yyyy-MM-dd") : "";
            var footer = fr
                ? $"Ce lien est valable jusqu\u2019au {validUntil}. Votre r\u00e9servation n\u2019est confirm\u00e9e qu\u2019apr\u00e8s avoir cliqu\u00e9 sur le bouton."
                : $"This link is valid until {validUntil}. Your booking is only confirmed once you click the button.";

            var service = Enc(b.ServiceName) + (string.IsNullOrWhiteSpace(b.PackageName) ? "" : " - " + Enc(b.PackageName));
            var when = Enc($"{b.PickupDate} {b.PickupTime}".Trim());
            var noteBlock = string.IsNullOrWhiteSpace(notes)
                ? ""
                : $@"<p style=""margin:16px 0 0;padding:12px 14px;background:#F7F8FA;border-radius:8px;"">{Enc(notes)}</p>";

            var priceBlock = !hasPrice
                ? ""
                : $@"<div style=""text-align:center;margin:0 0 20px;padding:18px;background:#F7F8FA;border-radius:12px;"">
        <div style=""font-size:12px;letter-spacing:2px;color:#5C677D;"">{priceLabel.ToUpperInvariant()}</div>
        <div style=""font-size:30px;font-weight:700;color:#B0102F;"">{Enc(price)}</div>
      </div>";

            var sb = new StringBuilder();
            sb.Append($@"<!DOCTYPE html>
<html><head><meta charset=""utf-8""></head>
<body style=""margin:0;padding:24px;background:#F7F8FA;font-family:Arial,Helvetica,sans-serif;color:#0A1633;"">
  <table role=""presentation"" width=""100%"" cellpadding=""0"" cellspacing=""0"" style=""max-width:600px;margin:0 auto;background:#FFFFFF;border:1px solid #E3E8F0;border-radius:14px;overflow:hidden;"">
    <tr><td style=""background:#0A1633;padding:24px 28px;border-bottom:3px solid #C9A55C;"">
      <h1 style=""margin:0;font-size:22px;color:#FFFFFF;"">OUDY Limousine</h1>
    </td></tr>
    <tr><td style=""padding:26px 28px;font-size:15px;line-height:1.6;"">
      <p style=""margin:0 0 6px;"">{hello}</p>
      <p style=""margin:0 0 18px;"">{intro}</p>
      {priceBlock}
      <table role=""presentation"" width=""100%"" cellpadding=""8"" cellspacing=""0"" style=""border-collapse:collapse;font-size:14px;border:1px solid #E3E8F0;"">
        <tr style=""background:#F7F8FA;""><td style=""width:35%;font-weight:700;"">{lblRef}</td><td>{Enc(b.BookingReference)}</td></tr>
        <tr><td style=""font-weight:700;"">{lblService}</td><td>{service}</td></tr>
        <tr style=""background:#F7F8FA;""><td style=""font-weight:700;"">{lblPickup}</td><td>{Enc(b.PickupLocation)}</td></tr>
        <tr><td style=""font-weight:700;"">{lblDropoff}</td><td>{Enc(b.DropoffLocation)}</td></tr>
        <tr style=""background:#F7F8FA;""><td style=""font-weight:700;"">{lblDate}</td><td>{when}</td></tr>
        <tr><td style=""font-weight:700;"">{lblPax}</td><td>{b.NumberOfPassengers}</td></tr>
      </table>
      {noteBlock}
      <div style=""text-align:center;margin:28px 0 8px;"">
        <a href=""{Enc(quoteUrl)}"" style=""display:inline-block;padding:15px 32px;background:#B0102F;color:#FFFFFF;text-decoration:none;font-size:16px;font-weight:700;border-radius:10px;"">{button}</a>
      </div>
      <p style=""margin:16px 0 0;font-size:12px;color:#5C677D;text-align:center;"">{footer}</p>
    </td></tr>
  </table>
</body></html>");
            return sb.ToString();
        }

        // Generic sender (same SMTP settings and retry rules as the booking notification).
        private async Task<(bool Sent, string Message)> SendHtmlAsync(
            IReadOnlyList<string> to,
            string? replyToEmail,
            string? replyToName,
            string subject,
            string html,
            string text,
            string logRef)
        {
            var smtpHost = _configuration["EmailSettings:SmtpHost"]?.Trim();
            var smtpPort = int.TryParse(_configuration["EmailSettings:SmtpPort"], out var port) ? port : 587;
            var enableSsl = !bool.TryParse(_configuration["EmailSettings:EnableSsl"], out var ssl) || ssl;
            var username = _configuration["EmailSettings:Username"]?.Trim();
            var password = _configuration["EmailSettings:Password"];
            var senderEmail = !string.IsNullOrWhiteSpace(_configuration["EmailSettings:SenderEmail"])
                ? _configuration["EmailSettings:SenderEmail"]!.Trim()
                : username;
            var senderName = _configuration["EmailSettings:SenderName"]?.Trim() ?? "OUDY Executive Fleet";

            if (string.IsNullOrWhiteSpace(smtpHost) || string.IsNullOrWhiteSpace(senderEmail) ||
                string.IsNullOrWhiteSpace(username) || string.IsNullOrWhiteSpace(password))
            {
                _logger.LogWarning("SMTP is not fully configured. Skipping email for {Ref}", logRef);
                return (false, "SMTP sender credentials are missing (EmailSettings).");
            }

            if (!MailboxAddress.TryParse(senderEmail, out var fromAddress))
            {
                return (false, $"Configured sender email '{senderEmail}' is invalid.");
            }
            fromAddress.Name = senderName;

            var message = new MimeMessage();
            message.From.Add(fromAddress);
            foreach (var r in to)
            {
                if (MailboxAddress.TryParse(r, out var toAddr)) message.To.Add(toAddr);
            }
            if (message.To.Count == 0) return (false, "No valid recipient email address.");

            if (!string.IsNullOrWhiteSpace(replyToEmail) && MailboxAddress.TryParse(replyToEmail.Trim(), out var replyAddr))
            {
                replyAddr.Name = replyToName?.Trim() ?? string.Empty;
                message.ReplyTo.Add(replyAddr);
            }

            message.Subject = subject;
            message.Body = new BodyBuilder { HtmlBody = html, TextBody = text }.ToMessageBody();

            var secureOptions = enableSsl
                ? (smtpPort == 465 ? SecureSocketOptions.SslOnConnect : SecureSocketOptions.StartTls)
                : SecureSocketOptions.Auto;

            var maxAttempts = RetryDelaysMs.Length + 1;
            Exception? lastException = null;

            for (var attempt = 1; attempt <= maxAttempts; attempt++)
            {
                using var cts = new CancellationTokenSource(TimeSpan.FromSeconds(25));
                using var client = new SmtpClient { Timeout = 20000, CheckCertificateRevocation = false };
                try
                {
                    await client.ConnectAsync(smtpHost, smtpPort, secureOptions, cts.Token);
                    await client.AuthenticateAsync(username, password, cts.Token);
                    await client.SendAsync(message, cts.Token);
                    await client.DisconnectAsync(true, cts.Token);

                    _logger.LogInformation("Email '{Subject}' sent for {Ref} (attempt {Attempt}/{Max})", subject, logRef, attempt, maxAttempts);
                    return (true, $"Email sent to {string.Join(", ", to)}.");
                }
                catch (Exception ex)
                {
                    lastException = ex;
                    var transient = IsTransientSmtpError(ex);
                    _logger.LogWarning(ex, "SMTP attempt {Attempt}/{Max} failed for {Ref} (transient={Transient})", attempt, maxAttempts, logRef, transient);

                    try { if (client.IsConnected) await client.DisconnectAsync(false, CancellationToken.None); } catch { }

                    if (!transient || attempt == maxAttempts) break;
                    await Task.Delay(RetryDelaysMs[attempt - 1], CancellationToken.None);
                }
            }

            _logger.LogError(lastException, "Failed sending email for {Ref} after {Max} attempts", logRef, maxAttempts);
            return (false, $"SMTP send failed: {lastException?.Message}");
        }
    }
}
