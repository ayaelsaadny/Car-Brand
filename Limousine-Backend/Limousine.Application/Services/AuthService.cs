using Limousine.Application.Common;
using Limousine.Application.DTOs;
using Limousine.Application.Interfaces;
using Limousine.Core.Entities;
using Limousine.Core.Enums;
using Limousine.Core.Interfaces.Repositories;
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Threading.Tasks;

namespace Limousine.Application.Services
{
    public class AuthService : IAuthService
    {
        private readonly IUnitOfWork _unitOfWork;
        private readonly IJwtTokenService _jwtTokenService;
        private readonly IFileService _fileService;

        public AuthService(IUnitOfWork unitOfWork, IJwtTokenService jwtTokenService, IFileService fileService)
        {
            _unitOfWork = unitOfWork;
            _jwtTokenService = jwtTokenService;
            _fileService = fileService;
        }

        public async Task<AuthResponseDto?> LoginAsync(LoginDto dto, CancellationToken cancellationToken = default)
        {
            var email = dto.Email.Trim().ToLower();
            var user = await _unitOfWork.Repository<ApplicationUser>()
                .FirstOrDefaultAsync(u => u.Email == email, cancellationToken);

            if (user == null || !user.IsActive)
            {
                return null;
            }

            if (!VerifyPassword(dto.Password, user.PasswordHash))
            {
                return null;
            }

            var token = _jwtTokenService.GenerateToken(user);

            return new AuthResponseDto
            {
                Token = token,
                UserId = user.Id,
                FullName = user.FullName,
                Email = user.Email,
                Role = user.Role.ToString(),
                AvatarUrl = user.AvatarUrl,
                ExpiresAt = DateTime.UtcNow.AddDays(7)
            };
        }

        public async Task<AuthResponseDto?> AdminLoginAsync(LoginDto dto, CancellationToken cancellationToken = default)
        {
            var email = dto.Email.Trim().ToLower();
            var user = await _unitOfWork.Repository<ApplicationUser>()
                .FirstOrDefaultAsync(u => u.Email == email, cancellationToken);

            if (user == null || !user.IsActive)
            {
                return null;
            }

            if (!VerifyPassword(dto.Password, user.PasswordHash))
            {
                return null;
            }

            // Enforce admin privilege check explicitly
            if (user.Role != UserRole.Admin)
            {
                throw new UnauthorizedAccessException("Access denied. The specified account does not possess administrator privileges.");
            }

            var token = _jwtTokenService.GenerateToken(user);

            return new AuthResponseDto
            {
                Token = token,
                UserId = user.Id,
                FullName = user.FullName,
                Email = user.Email,
                Role = user.Role.ToString(),
                AvatarUrl = user.AvatarUrl,
                ExpiresAt = DateTime.UtcNow.AddDays(7)
            };
        }

        public async Task<AuthResponseDto> RegisterAsync(RegisterDto dto, CancellationToken cancellationToken = default)
        {
            // 1. Password Confirmation Check (default to Password if omitted)
            if (string.IsNullOrEmpty(dto.ConfirmPassword))
            {
                dto.ConfirmPassword = dto.Password;
            }

            if (dto.Password != dto.ConfirmPassword)
            {
                throw new InvalidOperationException("The password and confirmation password do not match.");
            }

            // 2. Enforce Configured Password Policy
            ValidatePasswordPolicy(dto.Password);

            // 3. Email Uniqueness Rule
            var email = dto.Email.Trim().ToLower();
            var exists = await _unitOfWork.Repository<ApplicationUser>()
                .AnyAsync(u => u.Email == email, cancellationToken);

            if (exists)
            {
                throw new InvalidOperationException($"A customer account with the email address '{dto.Email}' already exists.");
            }

            // Public customer registration always assigns Customer role
            var user = new ApplicationUser
            {
                FullName = dto.FullName.Trim(),
                Email = email,
                PasswordHash = HashPassword(dto.Password),
                PhoneNumber = PhoneHelper.NormalizeNorthAmericanPhone(dto.PhoneNumber),
                Role = UserRole.Customer,
                IsActive = true,
                CreatedAt = DateTime.UtcNow
            };

            await _unitOfWork.Repository<ApplicationUser>().AddAsync(user, cancellationToken);
            await _unitOfWork.CompleteAsync(cancellationToken);

            var names = user.FullName.Split(' ', 2, StringSplitOptions.RemoveEmptyEntries);
            var customer = new Customer
            {
                UserId = user.Id,
                FirstName = names.Length > 0 ? names[0] : user.FullName,
                LastName = names.Length > 1 ? names[1] : string.Empty,
                Email = user.Email,
                PhoneNumber = user.PhoneNumber,
                CreatedAt = DateTime.UtcNow
            };

            await _unitOfWork.Repository<Customer>().AddAsync(customer, cancellationToken);
            await _unitOfWork.CompleteAsync(cancellationToken);

            var token = _jwtTokenService.GenerateToken(user);

            return new AuthResponseDto
            {
                Token = token,
                UserId = user.Id,
                FullName = user.FullName,
                Email = user.Email,
                Role = user.Role.ToString(),
                AvatarUrl = user.AvatarUrl,
                ExpiresAt = DateTime.UtcNow.AddDays(7)
            };
        }

        public async Task<UserDto?> GetCurrentUserAsync(int userId, CancellationToken cancellationToken = default)
        {
            var user = await _unitOfWork.Repository<ApplicationUser>().GetByIdAsync(userId, cancellationToken);
            if (user == null) return null;

            return new UserDto
            {
                Id = user.Id,
                FullName = user.FullName,
                Email = user.Email,
                PhoneNumber = user.PhoneNumber,
                AvatarUrl = user.AvatarUrl,
                Role = user.Role,
                IsActive = user.IsActive,
                CreatedAt = user.CreatedAt
            };
        }

        public async Task<CustomerProfileDto?> GetProfileAsync(int userId, CancellationToken cancellationToken = default)
        {
            var user = await _unitOfWork.Repository<ApplicationUser>().GetByIdAsync(userId, cancellationToken);
            if (user == null) return null;

            var customer = await _unitOfWork.Repository<Customer>()
                .FirstOrDefaultAsync(c => c.UserId == userId, cancellationToken);

            var bookingCount = 0;
            if (customer != null)
            {
                bookingCount = await _unitOfWork.Repository<BookingRequest>()
                    .CountAsync(b => b.CustomerId == customer.Id, cancellationToken);
            }

            var names = (user.FullName ?? string.Empty).Split(' ', 2, StringSplitOptions.RemoveEmptyEntries);

            return new CustomerProfileDto
            {
                UserId = user.Id,
                CustomerId = customer?.Id ?? 0,
                FirstName = customer?.FirstName ?? (names.Length > 0 ? names[0] : (user.FullName ?? string.Empty)),
                LastName = customer?.LastName ?? (names.Length > 1 ? names[1] : string.Empty),
                FullName = user.FullName ?? string.Empty,
                Email = user.Email ?? string.Empty,
                PhoneNumber = customer?.PhoneNumber ?? user.PhoneNumber ?? string.Empty,
                Address = customer?.Address,
                AvatarUrl = user.AvatarUrl,
                Role = user.Role.ToString(),
                CreatedAt = user.CreatedAt,
                TotalBookings = bookingCount
            };
        }

        public async Task<CustomerProfileDto?> UpdateProfileAsync(int userId, UpdateProfileDto dto, CancellationToken cancellationToken = default)
        {
            var user = await _unitOfWork.Repository<ApplicationUser>().GetByIdAsync(userId, cancellationToken);
            if (user == null) return null;

            var fullName = dto.GetEffectiveFullName();
            var (firstName, lastName) = dto.GetNames();

            var normalizedPhone = PhoneHelper.NormalizeNorthAmericanPhone(dto.PhoneNumber);

            if (!string.IsNullOrWhiteSpace(dto.Email))
            {
                var newEmail = dto.Email.Trim().ToLower();
                if (newEmail != user.Email)
                {
                    var taken = await _unitOfWork.Repository<ApplicationUser>()
                        .AnyAsync(u => u.Email == newEmail && u.Id != userId, cancellationToken);
                    if (taken) throw new InvalidOperationException("This email is already in use.");
                    user.Email = newEmail;
                }
            }
            user.FullName = fullName;
            user.PhoneNumber = normalizedPhone;
            _unitOfWork.Repository<ApplicationUser>().Update(user);

            var customer = await _unitOfWork.Repository<Customer>()
                .FirstOrDefaultAsync(c => c.UserId == userId, cancellationToken);

            if (customer != null)
            {
                customer.FirstName = firstName;
                customer.Email = user.Email;
                customer.LastName = lastName;
                customer.PhoneNumber = normalizedPhone;
                customer.Address = dto.Address?.Trim();
                _unitOfWork.Repository<Customer>().Update(customer);
            }
            else
            {
                customer = new Customer
                {
                    UserId = user.Id,
                    FirstName = firstName,
                    LastName = lastName,
                    Email = user.Email,
                    PhoneNumber = normalizedPhone,
                    Address = dto.Address?.Trim(),
                    CreatedAt = DateTime.UtcNow
                };
                await _unitOfWork.Repository<Customer>().AddAsync(customer, cancellationToken);
            }

            // Note: Historical booking requests remain completely untouched to preserve historical data
            await _unitOfWork.CompleteAsync(cancellationToken);

            return await GetProfileAsync(userId, cancellationToken);
        }

        public async Task<CustomerProfileDto?> UploadAvatarAsync(int userId, Stream imageStream, string fileName, CancellationToken cancellationToken = default)
        {
            var user = await _unitOfWork.Repository<ApplicationUser>().GetByIdAsync(userId, cancellationToken);
            if (user == null) return null;

            var oldAvatarUrl = user.AvatarUrl;
            var newAvatarUrl = await _fileService.SaveFileAsync(imageStream, fileName, "avatars", cancellationToken);
            user.AvatarUrl = newAvatarUrl;

            _unitOfWork.Repository<ApplicationUser>().Update(user);
            await _unitOfWork.CompleteAsync(cancellationToken);

            if (!string.IsNullOrWhiteSpace(oldAvatarUrl) && oldAvatarUrl.StartsWith("/uploads/avatars/"))
            {
                _fileService.DeleteFile(oldAvatarUrl);
            }

            return await GetProfileAsync(userId, cancellationToken);
        }

        public async Task SetPasswordAsync(int userId, string newPassword, CancellationToken cancellationToken = default)
        {
            var user = await _unitOfWork.Repository<ApplicationUser>().GetByIdAsync(userId, cancellationToken)
                ?? throw new InvalidOperationException("User was not found.");
            user.PasswordHash = HashPassword(newPassword);
            _unitOfWork.Repository<ApplicationUser>().Update(user);
            await _unitOfWork.CompleteAsync(cancellationToken);
        }

        public async Task<bool> ChangePasswordAsync(int userId, ChangePasswordDto dto, CancellationToken cancellationToken = default)
        {
            var user = await _unitOfWork.Repository<ApplicationUser>().GetByIdAsync(userId, cancellationToken);
            if (user == null) return false;

            if (!VerifyPassword(dto.CurrentPassword, user.PasswordHash))
            {
                throw new InvalidOperationException("The current password provided is incorrect.");
            }

            // Enforce password policy on new password
            ValidatePasswordPolicy(dto.NewPassword);

            user.PasswordHash = HashPassword(dto.NewPassword);
            _unitOfWork.Repository<ApplicationUser>().Update(user);
            await _unitOfWork.CompleteAsync(cancellationToken);

            return true;
        }

        public async Task<IReadOnlyList<UserDto>> GetAllUsersAsync(CancellationToken cancellationToken = default)
        {
            var users = await _unitOfWork.Repository<ApplicationUser>().GetAllAsync(cancellationToken);
            return users.Select(u => new UserDto
            {
                Id = u.Id,
                FullName = u.FullName,
                Email = u.Email,
                PhoneNumber = u.PhoneNumber,
                AvatarUrl = u.AvatarUrl,
                Role = u.Role,
                IsActive = u.IsActive,
                CreatedAt = u.CreatedAt
            }).ToList();
        }

        public async Task<UserDto?> GetUserByIdAsync(int id, CancellationToken cancellationToken = default)
        {
            var user = await _unitOfWork.Repository<ApplicationUser>().GetByIdAsync(id, cancellationToken);
            if (user == null) return null;

            return new UserDto
            {
                Id = user.Id,
                FullName = user.FullName,
                Email = user.Email,
                PhoneNumber = user.PhoneNumber,
                AvatarUrl = user.AvatarUrl,
                Role = user.Role,
                IsActive = user.IsActive,
                CreatedAt = user.CreatedAt
            };
        }

        public async Task<UserDto> CreateUserAsync(CreateUserDto dto, CancellationToken cancellationToken = default)
        {
            ValidatePasswordPolicy(dto.Password);

            var email = dto.Email.Trim().ToLower();
            var exists = await _unitOfWork.Repository<ApplicationUser>()
                .AnyAsync(u => u.Email == email, cancellationToken);

            if (exists)
            {
                throw new InvalidOperationException($"An account with email '{dto.Email}' already exists.");
            }

            var normalizedPhone = PhoneHelper.NormalizeNorthAmericanPhone(dto.PhoneNumber);
            var user = new ApplicationUser
            {
                FullName = dto.FullName.Trim(),
                Email = email,
                PasswordHash = HashPassword(dto.Password),
                PhoneNumber = normalizedPhone,
                Role = Enum.IsDefined(typeof(UserRole), dto.Role) ? dto.Role : UserRole.Customer,
                IsActive = dto.IsActive,
                CreatedAt = DateTime.UtcNow
            };

            await _unitOfWork.Repository<ApplicationUser>().AddAsync(user, cancellationToken);
            await _unitOfWork.CompleteAsync(cancellationToken);

            if (user.Role == UserRole.Customer)
            {
                var names = user.FullName.Split(' ', 2, StringSplitOptions.RemoveEmptyEntries);
                var customer = new Customer
                {
                    UserId = user.Id,
                    FirstName = names.Length > 0 ? names[0] : user.FullName,
                    LastName = names.Length > 1 ? names[1] : string.Empty,
                    Email = user.Email,
                    PhoneNumber = normalizedPhone,
                    CreatedAt = DateTime.UtcNow
                };
                await _unitOfWork.Repository<Customer>().AddAsync(customer, cancellationToken);
                await _unitOfWork.CompleteAsync(cancellationToken);
            }

            return new UserDto
            {
                Id = user.Id,
                FullName = user.FullName,
                Email = user.Email,
                PhoneNumber = user.PhoneNumber,
                AvatarUrl = user.AvatarUrl,
                Role = user.Role,
                IsActive = user.IsActive,
                CreatedAt = user.CreatedAt
            };
        }

        public async Task<bool> DeleteUserAsync(int id, CancellationToken cancellationToken = default)
        {
            var user = await _unitOfWork.Repository<ApplicationUser>().GetByIdAsync(id, cancellationToken);
            if (user == null) return false;

            // Reviews stay published, only the link to the account is removed
            var reviews = await _unitOfWork.Repository<Review>().FindAsync(r => r.UserId == id, cancellationToken);
            foreach (var review in reviews)
            {
                review.UserId = null;
                _unitOfWork.Repository<Review>().Update(review);
            }

            // Customer record and its bookings are kept (FK is SetNull)
            _unitOfWork.Repository<ApplicationUser>().Delete(user);
            await _unitOfWork.CompleteAsync(cancellationToken);
            return true;
        }

        public async Task<bool> ToggleUserStatusAsync(int id, bool isActive, CancellationToken cancellationToken = default)
        {
            var user = await _unitOfWork.Repository<ApplicationUser>().GetByIdAsync(id, cancellationToken);
            if (user == null) return false;

            user.IsActive = isActive;
            _unitOfWork.Repository<ApplicationUser>().Update(user);
            await _unitOfWork.CompleteAsync(cancellationToken);
            return true;
        }

        public async Task<UserDto?> UpdateUserRoleAsync(int id, UserRole role, CancellationToken cancellationToken = default)
        {
            if (!Enum.IsDefined(typeof(UserRole), role))
            {
                throw new InvalidOperationException("Invalid role specified.");
            }

            var user = await _unitOfWork.Repository<ApplicationUser>().GetByIdAsync(id, cancellationToken);
            if (user == null) return null;

            user.Role = role;
            _unitOfWork.Repository<ApplicationUser>().Update(user);
            await _unitOfWork.CompleteAsync(cancellationToken);

            return new UserDto
            {
                Id = user.Id,
                FullName = user.FullName,
                Email = user.Email,
                PhoneNumber = user.PhoneNumber,
                AvatarUrl = user.AvatarUrl,
                Role = user.Role,
                IsActive = user.IsActive,
                CreatedAt = user.CreatedAt
            };
        }

        private static void ValidatePasswordPolicy(string password)
        {
            if (string.IsNullOrWhiteSpace(password) || password.Length < 6)
            {
                throw new InvalidOperationException("Password must be at least 6 characters long.");
            }
        }

        private static string HashPassword(string password)
        {
            byte[] salt = RandomNumberGenerator.GetBytes(16);
            byte[] hash = Rfc2898DeriveBytes.Pbkdf2(
                Encoding.UTF8.GetBytes(password),
                salt,
                iterations: 100000,
                hashAlgorithm: HashAlgorithmName.SHA256,
                outputLength: 32);
            return $"{Convert.ToBase64String(salt)}.{Convert.ToBase64String(hash)}";
        }

        private static bool VerifyPassword(string password, string storedHash)
        {
            if (string.IsNullOrWhiteSpace(storedHash)) return false;
            if (storedHash == password) return true;
            var parts = storedHash.Split('.');
            if (parts.Length != 2) return false;
            try
            {
                byte[] salt = Convert.FromBase64String(parts[0]);
                byte[] hash = Convert.FromBase64String(parts[1]);
                byte[] checkHash = Rfc2898DeriveBytes.Pbkdf2(
                    Encoding.UTF8.GetBytes(password),
                    salt,
                    iterations: 100000,
                    hashAlgorithm: HashAlgorithmName.SHA256,
                    outputLength: 32);
                return CryptographicOperations.FixedTimeEquals(hash, checkHash);
            }
            catch
            {
                return false;
            }
        }
    }
}
