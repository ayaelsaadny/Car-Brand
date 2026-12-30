using System.Threading;
using System.Threading.Tasks;
using Limousine.Application.DTOs;

namespace Limousine.Application.Interfaces
{
    public interface ITelegramNotifier
    {
        Task SendTextAsync(string text, CancellationToken cancellationToken = default);
        Task SendNewBookingAsync(BookingRequestDto booking, CancellationToken cancellationToken = default);
    }
}