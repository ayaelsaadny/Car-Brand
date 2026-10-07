using Limousine.Application.DTOs;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;

namespace Limousine.Application.Interfaces
{
    public interface IChatKnowledgeProvider
    {
        /// <summary>Returns the FAQ entries from the editable file. Reloaded automatically when the file changes.</summary>
        Task<IReadOnlyList<ChatFaqEntry>> GetFaqAsync(CancellationToken cancellationToken = default);
    }
}
