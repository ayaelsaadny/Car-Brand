using Limousine.Application.DTOs;
using System.Threading;
using System.Threading.Tasks;

namespace Limousine.Application.Interfaces
{
    public interface IEmailService
    {
        System.Threading.Tasks.Task<(bool Sent, string Message)> SendQuoteToCustomerAsync(BookingRequestDto booking, string quoteUrl, string language, string? notes, string currency, System.Threading.CancellationToken cancellationToken = default);
        System.Threading.Tasks.Task SendQuoteConfirmedNotificationAsync(BookingRequestDto booking, System.Threading.CancellationToken cancellationToken = default);
        Task<bool> SendPasswordResetAsync(string to, string link, bool french, CancellationToken cancellationToken = default);
        Task SendNewBookingNotificationAsync(BookingRequestDto booking, CancellationToken cancellationToken = default);
        Task<(bool Sent, string Message)> SendTestBookingNotificationAsync(string? overrideRecipient = null, CancellationToken cancellationToken = default);
    }
}
