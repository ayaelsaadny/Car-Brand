using Limousine.Application.DTOs;
using System.Threading;
using System.Threading.Tasks;

namespace Limousine.Application.Interfaces
{
    public interface IChatService
    {
        Task<ChatReplyDto> AskAsync(ChatRequestDto request, CancellationToken cancellationToken = default);
    }
}
