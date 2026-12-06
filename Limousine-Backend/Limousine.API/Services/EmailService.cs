using Limousine.Application.DTOs;
using Limousine.Application.Interfaces;
using Limousine.Core.Entities;
using Limousine.Core.Enums;
using Limousine.Core.Interfaces.Repositories;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using System;
using System.Collections.Generic;
using System.Linq;
using System.Net;
using System.Net.Mail;
using System.Text;
using System.Threading;
using System.Threading.Tasks;

namespace Limousine.API.Services
{
    public class EmailService : IEmailService
    {
        private readonly IConfiguration _configuration;
        private readonly IUnitOfWork _unitOfWork;
        private readonly IHttpContextAccessor _httpContextAccessor;
        private readonly ILogger<EmailService> _logger;

        public EmailService(
            IConfiguration configuration,
            IUnitOfWork unitOfWork,
            IHttpContextAccessor httpContextAccessor,
            ILogger<EmailService> logger)
        {
            _configuration = configuration;
            _unitOfWork = unitOfWork;
            _httpContextAccessor = httpContextAccessor;
            _logger = logger;
        }

        public async Task SendNewBookingNotificationAsync(BookingRequestDto booking, CancellationToken cancellationToken = default)
        {
            var result = await SendBookingEmailInternalAsync(booking, overrideRecipient: null, isTest: false, cancellationToken);
            if (!result.Sent)
            {
                _logger.LogWarning("Booking notification email skipped for {BookingReference}: {Reason}", booking.BookingReference, result.Message);
            }
        }

        public async Task<(bool Sent, string Message)> SendTestBookingNotificationAsync(string? overrideRecipient = null, CancellationToken cancellationToken = default)
        {
            var sampleBooking = new BookingRequestDto
            {
                BookingReference = $"TEST-{DateTime.UtcNow:yyyyMMddHHmm}",
                CustomerName = "OUDY VIP Test Client",
                CustomerEmail = "client.test@oudeylimo.com",
                CustomerPhone = "+1 438 989 1189",
                ServiceName = "VIP Airport Meet & Greet",
                VehicleName = "Mercedes-Benz S580 Maybach",
                PickupLocation = "Montréal-Trudeau Airport (YUL)",
                DropoffLocation = "Downtown Montréal — Ritz-Carlton",
                PickupDateTime = DateTime.UtcNow.AddHours(3),
                PickupDate = DateTime.UtcNow.AddHours(3).ToString("yyyy-MM-dd"),
                PickupTime = DateTime.UtcNow.AddHours(3).ToString("HH:mm"),
                NumberOfPassengers = 2,
                NumberOfLuggage = 2,
                EstimatedPrice = 350,
                Status = BookingStatus.Pending,
                SpecialNotes = "Sample test booking email triggered from Admin Settings."
            };

            return await SendBookingEmailInternalAsync(sampleBooking, overrideRecipient, isTest: true, cancellationToken);
        }

        private async Task<(bool Sent, string Message)> SendBookingEmailInternalAsync(
            BookingRequestDto booking,
            string? overrideRecipient,
            bool isTest,
            CancellationToken cancellationToken)
        {
            var settings = await _unitOfWork.Repository<WebsiteSetting>().GetAllAsync(cancellationToken);

            var recipientRaw = !string.IsNullOrWhiteSpace(overrideRecipient)
                ? overrideRecipient
                : settings.FirstOrDefault(s => s.Key == "BookingNotificationEmail")?.Value;

            if (string.IsNullOrWhiteSpace(recipientRaw))
            {
                recipientRaw = _configuration["EmailSettings:AdminNotificationEmail"];
            }
            if (string.IsNullOrWhiteSpace(recipientRaw))
            {
                recipientRaw = settings.FirstOrDefault(s => s.Key == "ContactEmail")?.Value;
            }

            var recipients = ParseRecipients(recipientRaw);
            if (recipients.Count == 0)
            {
                return (false, "No owner notification email address is configured.");
            }

            var smtpHost = _configuration["EmailSettings:SmtpHost"] ?? "smtp.gmail.com";
            var smtpPort = int.TryParse(_configuration["EmailSettings:SmtpPort"], out var port) ? port : 587;
            var enableSsl = !bool.TryParse(_configuration["EmailSettings:EnableSsl"], out var ssl) || ssl;
            var username = _configuration["EmailSettings:Username"];
            var password = _configuration["EmailSettings:Password"];
            var senderEmail = !string.IsNullOrWhiteSpace(_configuration["EmailSettings:SenderEmail"])
                ? _configuration["EmailSettings:SenderEmail"]!
                : username;
            var senderName = _configuration["EmailSettings:SenderName"] ?? "OUDY Executive Fleet";

            var adminBookingsUrl = BuildAdminBookingsUrl(booking.BookingReference, settings);

            if (string.IsNullOrWhiteSpace(smtpHost) || string.IsNullOrWhiteSpace(senderEmail) || string.IsNullOrWhiteSpace(username) || string.IsNullOrWhiteSpace(password))
            {
                _logger.LogInformation(
                    "SMTP not configured yet. New booking email preview -> To: {Recipients} | Ref: {Ref} | AdminLink: {Url}",
                    string.Join(", ", recipients),
                    booking.BookingReference,
                    adminBookingsUrl
                );
                return (false, "SMTP sender credentials are not configured yet in appsettings.json (EmailSettings:Username / Password).");
            }

            var subjectPrefix = isTest ? "[TEST] " : "";
            var subject = $"{subjectPrefix}New Booking Request #{booking.BookingReference} — {booking.CustomerName}";
            var currency = settings.FirstOrDefault(s => s.Key == "Currency")?.Value;
            currency = string.IsNullOrWhiteSpace(currency) ? "SAR" : currency.Trim().ToUpperInvariant();
            var htmlBody = BuildBookingEmailHtml(booking, adminBookingsUrl, isTest, currency);

            try
            {
                using var message = new MailMessage
                {
                    From = new MailAddress(senderEmail, senderName),
                    Subject = subject,
                    Body = htmlBody,
                    IsBodyHtml = true
                };

                foreach (var r in recipients)
                {
                    message.To.Add(r);
                }

                using var client = new SmtpClient(smtpHost, smtpPort)
                {
                    EnableSsl = enableSsl,
                    Credentials = new NetworkCredential(username, password),
                    DeliveryMethod = SmtpDeliveryMethod.Network
                };

                await client.SendMailAsync(message, cancellationToken);
                _logger.LogInformation("Booking email sent to {Recipients} for {Ref}", string.Join(", ", recipients), booking.BookingReference);
                return (true, $"Email sent successfully to {string.Join(", ", recipients)}.");
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Failed sending booking notification email for {Ref}", booking.BookingReference);
                return (false, $"SMTP send failed: {ex.Message}");
            }
        }

        private string BuildAdminBookingsUrl(string bookingReference, IReadOnlyList<WebsiteSetting> settings)
        {
            var baseUrl = settings.FirstOrDefault(s => s.Key == "AdminPortalBaseUrl")?.Value;
            if (string.IsNullOrWhiteSpace(baseUrl))
            {
                baseUrl = _configuration["EmailSettings:AdminPortalBaseUrl"];
            }
            if (string.IsNullOrWhiteSpace(baseUrl))
            {
                var origin = _httpContextAccessor.HttpContext?.Request.Headers["Origin"].FirstOrDefault();
                if (!string.IsNullOrWhiteSpace(origin))
                {
                    baseUrl = origin;
                }
            }
            if (string.IsNullOrWhiteSpace(baseUrl))
            {
                baseUrl = "http://localhost:4200";
            }

            return $"{baseUrl.TrimEnd('/')}/en/bookings?search={Uri.EscapeDataString(bookingReference)}";
        }

        private static List<string> ParseRecipients(string? raw)
        {
            if (string.IsNullOrWhiteSpace(raw)) return new List<string>();
            return raw
                .Split(new[] { ',', ';', '\n' }, StringSplitOptions.RemoveEmptyEntries)
                .Select(e => e.Trim())
                .Where(e => !string.IsNullOrWhiteSpace(e) && e.Contains('@'))
                .Distinct(StringComparer.OrdinalIgnoreCase)
                .ToList();
        }

        private static string BuildBookingEmailHtml(BookingRequestDto booking, string adminBookingsUrl, bool isTest, string currency)
        {
            static string Enc(string? v) => WebUtility.HtmlEncode(string.IsNullOrWhiteSpace(v) ? "—" : v);

            var pickupDisplay = !string.IsNullOrWhiteSpace(booking.PickupDate) || !string.IsNullOrWhiteSpace(booking.PickupTime)
                ? $"{booking.PickupDate} {booking.PickupTime}".Trim()
                : booking.PickupDateTime.ToString("yyyy-MM-dd HH:mm");

            var fareDisplay = booking.EstimatedPrice.HasValue ? $"{booking.EstimatedPrice.Value:0.##} {currency}" : "Upon Confirmation";
            var bannerText = isTest ? "TEST BOOKING NOTIFICATION" : "NEW VIP BOOKING REQUEST";

            var sb = new StringBuilder();
            sb.Append($@"<!DOCTYPE html>
<html lang=""en"">
<head><meta charset=""utf-8""></head>
<body style=""margin:0;padding:24px;background-color:#F7F8FA;font-family:Arial,Helvetica,sans-serif;color:#0A1633;"">
  <table role=""presentation"" cellpadding=""0"" cellspacing=""0"" width=""100%"" style=""max-width:640px;margin:0 auto;background:#FFFFFF;border:1px solid #E3E8F0;border-radius:14px;overflow:hidden;"">
    <tr>
      <td style=""background:#0A1633;padding:26px 28px;border-bottom:3px solid #C9A55C;"">
        <div style=""font-size:11px;font-weight:700;letter-spacing:2px;color:#C9A55C;margin-bottom:6px;"">{bannerText}</div>
        <h1 style=""margin:0;font-size:22px;color:#FFFFFF;"">OUDY Executive Fleet</h1>
        <p style=""margin:6px 0 0;font-size:14px;color:#CBD5E1;"">Reference: <strong style=""color:#FFFFFF;"">{Enc(booking.BookingReference)}</strong></p>
      </td>
    </tr>
    <tr>
      <td style=""padding:26px 28px;"">
        <p style=""margin:0 0 18px;font-size:15px;line-height:1.5;color:#0A1633;"">
          A new limousine booking request has just been submitted. Review the trip and client details below:
        </p>

        <table role=""presentation"" cellpadding=""8"" cellspacing=""0"" width=""100%"" style=""border-collapse:collapse;font-size:14px;border:1px solid #E3E8F0;"">
          <tr style=""background:#F7F8FA;"">
            <td style=""width:38%;font-weight:700;border-bottom:1px solid #E3E8F0;"">Client Name</td>
            <td style=""border-bottom:1px solid #E3E8F0;"">{Enc(booking.CustomerName)}</td>
          </tr>
          <tr>
            <td style=""font-weight:700;border-bottom:1px solid #E3E8F0;"">Client Email</td>
            <td style=""border-bottom:1px solid #E3E8F0;"">{Enc(booking.CustomerEmail)}</td>
          </tr>
          <tr style=""background:#F7F8FA;"">
            <td style=""font-weight:700;border-bottom:1px solid #E3E8F0;"">Phone Number</td>
            <td style=""border-bottom:1px solid #E3E8F0;"">{Enc(booking.CustomerPhone)}</td>
          </tr>
          <tr>
            <td style=""font-weight:700;border-bottom:1px solid #E3E8F0;"">Service Package</td>
            <td style=""border-bottom:1px solid #E3E8F0;"">{Enc(booking.ServiceName)}</td>
          </tr>
          <tr style=""background:#F7F8FA;"">
            <td style=""font-weight:700;border-bottom:1px solid #E3E8F0;"">Vehicle Assigned</td>
            <td style=""border-bottom:1px solid #E3E8F0;"">{Enc(booking.VehicleName)}</td>
          </tr>
          <tr>
            <td style=""font-weight:700;border-bottom:1px solid #E3E8F0;"">Pickup Location</td>
            <td style=""border-bottom:1px solid #E3E8F0;"">{Enc(booking.PickupLocation)}</td>
          </tr>
          <tr style=""background:#F7F8FA;"">
            <td style=""font-weight:700;border-bottom:1px solid #E3E8F0;"">Drop-off Location</td>
            <td style=""border-bottom:1px solid #E3E8F0;"">{Enc(booking.DropoffLocation)}</td>
          </tr>
          <tr>
            <td style=""font-weight:700;border-bottom:1px solid #E3E8F0;"">Pickup Date &amp; Time</td>
            <td style=""border-bottom:1px solid #E3E8F0;"">{Enc(pickupDisplay)}</td>
          </tr>
          <tr style=""background:#F7F8FA;"">
            <td style=""font-weight:700;border-bottom:1px solid #E3E8F0;"">Passengers / Luggage</td>
            <td style=""border-bottom:1px solid #E3E8F0;"">{booking.NumberOfPassengers} Passengers • {booking.NumberOfLuggage} Luggage</td>
          </tr>
          <tr>
            <td style=""font-weight:700;border-bottom:1px solid #E3E8F0;"">Estimated Fare</td>
            <td style=""border-bottom:1px solid #E3E8F0;font-weight:700;color:#B0102F;"">{Enc(fareDisplay)}</td>
          </tr>
          <tr style=""background:#F7F8FA;"">
            <td style=""font-weight:700;"">Notes / Special Requests</td>
            <td>{Enc(booking.CustomerNotes ?? booking.SpecialNotes)}</td>
          </tr>
        </table>

        <div style=""text-align:center;margin:28px 0 8px;"">
          <a href=""{Enc(adminBookingsUrl)}""
             style=""display:inline-block;padding:14px 28px;background-color:#B0102F;color:#FFFFFF;text-decoration:none;font-size:15px;font-weight:700;border-radius:10px;"">
            View Booking in Admin Panel
          </a>
        </div>
        <p style=""margin:10px 0 0;text-align:center;font-size:12px;color:#5C677D;"">
          Direct link: <a href=""{Enc(adminBookingsUrl)}"" style=""color:#1B4F9C;"">{Enc(adminBookingsUrl)}</a>
        </p>
      </td>
    </tr>
  </table>
</body>
</html>");
            return sb.ToString();
        }
    }
}
