using Limousine.Application.DTOs;
using Limousine.Core.Entities;
using Limousine.Core.Enums;
using Microsoft.Extensions.Logging;
using System;
using System.Collections.Generic;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Threading.Tasks;

namespace Limousine.Application.Services
{
    // Quote flow: admin sends a price -> customer confirms from a private link -> booking becomes Accepted.
    public partial class BookingService
    {
        private const int QuoteValidDays = 7;
        private const string PlaceholderGuestEmail = "guest@limousine.com";

        // ---------- helpers ----------

        private static string NewQuoteToken()
        {
            var bytes = RandomNumberGenerator.GetBytes(32);
            return Convert.ToBase64String(bytes).TrimEnd('=').Replace('+', '-').Replace('/', '_');
        }

        // Only the hash is stored, so a leaked database cannot be used to confirm bookings.
        private static string HashQuoteToken(string token)
        {
            return Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(token)));
        }

        private static string GetCurrency(IEnumerable<WebsiteSetting> settings)
        {
            var value = settings.FirstOrDefault(s => s.Key == "Currency")?.Value;
            return string.IsNullOrWhiteSpace(value) ? "CAD" : value.Trim().ToUpperInvariant();
        }

        private static string GetQuoteStatus(BookingRequest b)
        {
            if (b.CustomerConfirmedAt.HasValue) return "Confirmed";
            if (!b.QuoteSentAt.HasValue) return "None";
            if (b.Status != BookingStatus.Pending) return "Closed";
            if (b.QuoteTokenExpiresAt.HasValue && b.QuoteTokenExpiresAt.Value < DateTime.UtcNow) return "Expired";
            return "Sent";
        }

        // ready | expired | confirmed | closed
        private static string GetPublicQuoteState(BookingRequest b)
        {
            if (b.CustomerConfirmedAt.HasValue) return "confirmed";
            if (b.Status == BookingStatus.Accepted || b.Status == BookingStatus.InProgress || b.Status == BookingStatus.Completed) return "confirmed";
            if (b.Status == BookingStatus.Cancelled || b.Status == BookingStatus.Rejected) return "closed";
            if (b.QuoteTokenExpiresAt.HasValue && b.QuoteTokenExpiresAt.Value < DateTime.UtcNow) return "expired";
            return "ready";
        }

        private static PublicQuoteDto MapToPublicQuote(BookingRequest b, string currency)
        {
            var fullName = (b.CustomerFullName ?? string.Empty).Trim();
            var firstName = fullName.Split(' ', StringSplitOptions.RemoveEmptyEntries).FirstOrDefault() ?? string.Empty;

            return new PublicQuoteDto
            {
                BookingReference = b.BookingReference,
                CustomerFirstName = firstName,
                ServiceName = !string.IsNullOrWhiteSpace(b.ServiceNameSnapshot) ? b.ServiceNameSnapshot : (b.Service?.Name ?? string.Empty),
                PackageName = b.PackageNameSnapshot,
                PickupLocation = b.PickupLocation,
                DropoffLocation = b.DropoffLocation,
                PickupDateTime = b.PickupDateTime,
                NumberOfPassengers = b.NumberOfPassengers,
                Price = b.EstimatedPrice,
                Currency = currency,
                State = GetPublicQuoteState(b),
                ExpiresAt = b.QuoteTokenExpiresAt
            };
        }

        private async Task<BookingRequest?> FindByQuoteTokenAsync(string token, CancellationToken cancellationToken)
        {
            if (string.IsNullOrWhiteSpace(token) || token.Length > 100) return null;

            var hash = HashQuoteToken(token.Trim());
            var match = await _unitOfWork.BookingRequests.FirstOrDefaultAsync(b => b.QuoteTokenHash == hash, cancellationToken);
            if (match == null) return null;

            return await _unitOfWork.BookingRequests.GetByIdWithDetailsAsync(match.Id, cancellationToken);
        }

        // ---------- admin: send a quote ----------

        public async Task<SendQuoteResultDto?> SendQuoteAsync(int id, SendQuoteDto dto, string changedBy, string fallbackBaseUrl, CancellationToken cancellationToken = default)
        {
            if (id <= 0)
            {
                throw new InvalidOperationException("A valid booking ID is required.");
            }

            if (dto == null || dto.Price <= 0)
            {
                throw new InvalidOperationException("The price must be greater than 0, or left empty.");
            }

            var booking = await _unitOfWork.BookingRequests.GetByIdWithDetailsAsync(id, cancellationToken);
            if (booking == null) return null;

            if (booking.Status != BookingStatus.Pending)
            {
                throw new InvalidOperationException($"A quote can only be sent for Pending bookings. Current status is '{booking.Status}'.");
            }

            var language = string.Equals(dto.Language, "fr", StringComparison.OrdinalIgnoreCase) ? "fr" : "en";
            var token = NewQuoteToken();
            var now = DateTime.UtcNow;

            // A new quote always replaces the old link (the old token stops working).
            booking.EstimatedPrice = dto.Price;
            booking.QuoteSentAt = now;
            booking.QuoteTokenHash = HashQuoteToken(token);
            booking.QuoteTokenExpiresAt = now.AddDays(QuoteValidDays);
            booking.QuoteLanguage = language;
            booking.CustomerConfirmedAt = null;
            booking.UpdatedAt = now;
            _unitOfWork.BookingRequests.Update(booking);

            var historyNotes = dto.Price.HasValue
                ? $"Quote of {dto.Price:0.##} sent to the customer."
                : "Confirmation link sent to the customer without a price.";
            if (!string.IsNullOrWhiteSpace(dto.Notes))
            {
                historyNotes += " " + dto.Notes.Trim();
            }

            await _unitOfWork.Repository<BookingStatusHistory>().AddAsync(new BookingStatusHistory
            {
                BookingRequestId = booking.Id,
                PreviousStatus = BookingStatus.Pending,
                NewStatus = BookingStatus.Pending,
                ChangedAt = now,
                ChangedBy = changedBy,
                Notes = historyNotes
            }, cancellationToken);

            if (booking.Customer?.UserId != null)
            {
                await _unitOfWork.Repository<Notification>().AddAsync(new Notification
                {
                    UserId = booking.Customer.UserId,
                    Title = dto.Price.HasValue ? "Quote received" : "Please confirm your booking",
                    Message = dto.Price.HasValue
                        ? $"We sent you a quote for booking {booking.BookingReference}."
                        : $"We sent you a confirmation link for booking {booking.BookingReference}.",
                    Type = "Booking",
                    IsRead = false,
                    CreatedAt = now
                }, cancellationToken);
            }

            await _unitOfWork.CompleteAsync(cancellationToken);

            var settings = await _unitOfWork.Repository<WebsiteSetting>().GetAllAsync(cancellationToken);
            var baseUrl = settings.FirstOrDefault(s => s.Key == "AdminPortalBaseUrl")?.Value;
            if (string.IsNullOrWhiteSpace(baseUrl)) baseUrl = fallbackBaseUrl;
            if (string.IsNullOrWhiteSpace(baseUrl)) baseUrl = "https://oudylimousine.com";
            var currency = GetCurrency(settings);
            var quoteUrl = $"{baseUrl.TrimEnd('/')}/{language}/quote?token={Uri.EscapeDataString(token)}";

            var updated = await _unitOfWork.BookingRequests.GetByIdWithDetailsAsync(id, cancellationToken);
            var bookingDto = MapToDto(updated ?? booking, isAdmin: true);

            var emailSent = false;
            var emailMessage = "Email was not requested.";

            if (dto.SendEmail)
            {
                if (_emailService == null)
                {
                    emailMessage = "Email service is not available.";
                }
                else if (string.IsNullOrWhiteSpace(booking.CustomerEmail) ||
                         booking.CustomerEmail.Equals(PlaceholderGuestEmail, StringComparison.OrdinalIgnoreCase))
                {
                    emailMessage = "The customer did not give a real email address. Send the link by WhatsApp.";
                }
                else
                {
                    try
                    {
                        var result = await _emailService.SendQuoteToCustomerAsync(bookingDto, quoteUrl, language, dto.Notes, currency, cancellationToken);
                        emailSent = result.Sent;
                        emailMessage = result.Message;
                    }
                    catch (Exception ex)
                    {
                        _logger?.LogError(ex, "Unexpected error sending quote email for {BookingReference}", booking.BookingReference);
                        emailMessage = "The quote email could not be sent.";
                    }
                }
            }

            return new SendQuoteResultDto
            {
                Booking = bookingDto,
                QuoteUrl = quoteUrl,
                EmailSent = emailSent,
                EmailMessage = emailMessage,
                ExpiresAt = booking.QuoteTokenExpiresAt ?? DateTime.UtcNow
            };
        }

        // ---------- public: customer opens the link ----------

        public async Task<PublicQuoteDto?> GetQuoteByTokenAsync(string token, CancellationToken cancellationToken = default)
        {
            var booking = await FindByQuoteTokenAsync(token, cancellationToken);
            if (booking == null) return null;

            var settings = await _unitOfWork.Repository<WebsiteSetting>().GetAllAsync(cancellationToken);
            return MapToPublicQuote(booking, GetCurrency(settings));
        }

        // ---------- public: customer confirms ----------

        public async Task<PublicQuoteDto?> ConfirmQuoteAsync(string token, CancellationToken cancellationToken = default)
        {
            var booking = await FindByQuoteTokenAsync(token, cancellationToken);
            if (booking == null) return null;

            var settings = await _unitOfWork.Repository<WebsiteSetting>().GetAllAsync(cancellationToken);
            var currency = GetCurrency(settings);

            var state = GetPublicQuoteState(booking);
            if (state == "confirmed")
            {
                // Clicking twice is harmless.
                return MapToPublicQuote(booking, currency);
            }

            if (state == "expired")
            {
                throw new InvalidOperationException("This quote has expired. Please contact us to get a new one.");
            }

            if (state != "ready")
            {
                throw new InvalidOperationException("This quote is no longer available.");
            }

            var now = DateTime.UtcNow;
            var oldStatus = booking.Status;

            booking.Status = BookingStatus.Accepted;
            booking.CustomerConfirmedAt = now;
            booking.UpdatedAt = now;
            _unitOfWork.BookingRequests.Update(booking);

            await _unitOfWork.Repository<BookingStatusHistory>().AddAsync(new BookingStatusHistory
            {
                BookingRequestId = booking.Id,
                PreviousStatus = oldStatus,
                NewStatus = BookingStatus.Accepted,
                ChangedAt = now,
                ChangedBy = "Customer (quote link)",
                Notes = booking.EstimatedPrice.HasValue
                    ? $"Customer confirmed the quote of {booking.EstimatedPrice:0.##}."
                    : "Customer confirmed the booking."
            }, cancellationToken);

            if (booking.Customer?.UserId != null)
            {
                await _unitOfWork.Repository<Notification>().AddAsync(new Notification
                {
                    UserId = booking.Customer.UserId,
                    Title = "Booking Confirmed",
                    Message = $"Your booking {booking.BookingReference} is confirmed.",
                    Type = "Booking",
                    IsRead = false,
                    CreatedAt = now
                }, cancellationToken);
            }

            await _unitOfWork.CompleteAsync(cancellationToken);

            var updated = await _unitOfWork.BookingRequests.GetByIdWithDetailsAsync(booking.Id, cancellationToken);
            var final = updated ?? booking;

            if (_emailService != null)
            {
                try
                {
                    await _emailService.SendQuoteConfirmedNotificationAsync(MapToDto(final, isAdmin: true), cancellationToken);
                }
                catch (Exception ex)
                {
                    // Confirmation already succeeded, never fail because of the owner email.
                    _logger?.LogError(ex, "Unexpected error sending quote-confirmed email for {BookingReference}", final.BookingReference);
                }
            }

            return MapToPublicQuote(final, currency);
        }
    }
}
