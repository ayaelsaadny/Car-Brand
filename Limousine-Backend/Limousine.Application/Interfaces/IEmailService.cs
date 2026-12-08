using Limousine.Application.DTOs;
using System.Threading;
using System.Threading.Tasks;

namespace Limousine.Application.Interfaces
{
    public interface IEmailService
    {
        Task SendNewBookingNotificationAsync(BookingRequestDto booking, CancellationToken cancellationToken = default);
        Task<(bool Sent, string Message)> SendTestBookingNotificationAsync(string? overrideRecipient = null, CancellationToken cancellationToken = default);
    }
}
