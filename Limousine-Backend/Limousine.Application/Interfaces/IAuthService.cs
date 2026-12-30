using Limousine.Application.DTOs;
using Limousine.Core.Enums;
using System.Collections.Generic;
using System.IO;
using System.Threading;
using System.Threading.Tasks;

namespace Limousine.Application.Interfaces
{
    public interface IAuthService
    {
        Task<AuthResponseDto?> LoginAsync(LoginDto dto, CancellationToken cancellationToken = default);
        Task<AuthResponseDto?> AdminLoginAsync(LoginDto dto, CancellationToken cancellationToken = default);
        Task<AuthResponseDto> RegisterAsync(RegisterDto dto, CancellationToken cancellationToken = default);
        Task<UserDto?> GetCurrentUserAsync(int userId, CancellationToken cancellationToken = default);
        Task<CustomerProfileDto?> GetProfileAsync(int userId, CancellationToken cancellationToken = default);
        Task<CustomerProfileDto?> UpdateProfileAsync(int userId, UpdateProfileDto dto, CancellationToken cancellationToken = default);
        Task<CustomerProfileDto?> UploadAvatarAsync(int userId, Stream imageStream, string fileName, CancellationToken cancellationToken = default);
        Task SetPasswordAsync(int userId, string newPassword, CancellationToken cancellationToken = default);
        Task<bool> ChangePasswordAsync(int userId, ChangePasswordDto dto, CancellationToken cancellationToken = default);
        Task<IReadOnlyList<UserDto>> GetAllUsersAsync(CancellationToken cancellationToken = default);
        Task<UserDto?> GetUserByIdAsync(int id, CancellationToken cancellationToken = default);
        Task<UserDto> CreateUserAsync(CreateUserDto dto, CancellationToken cancellationToken = default);
        Task<bool> DeleteUserAsync(int id, CancellationToken cancellationToken = default);
        Task<bool> ToggleUserStatusAsync(int id, bool isActive, CancellationToken cancellationToken = default);
        Task<UserDto?> UpdateUserRoleAsync(int id, UserRole role, CancellationToken cancellationToken = default);
    }
}
