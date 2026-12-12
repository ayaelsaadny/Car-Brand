using System.Threading;
using System.Threading.Tasks;
using Limousine.Application.DTOs;

namespace Limousine.Application.Interfaces
{
    public interface ITelegramNotifier
    {
        Task SendNewBookingAsync(BookingRequestDto booking, CancellationToken cancellationToken = default);
    }
}