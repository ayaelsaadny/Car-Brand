using Limousine.API.Errors;
using Limousine.Application.Interfaces;
using Limousine.Core.Entities;
using Limousine.Core.Interfaces.Repositories;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using System;
using System.ComponentModel.DataAnnotations;
using System.Security.Cryptography;
using System.Threading;
using System.Threading.Tasks;

namespace Limousine.API.Controllers
{
    public class ForgotPasswordDto
    {
        [Required, EmailAddress, StringLength(150)]
        public string Email { get; set; } = string.Empty;
        public string Language { get; set; } = "en";
    }

    public class ResetPasswordDto
    {
        [Required]
        public string Token { get; set; } = string.Empty;

        [Required]
        [RegularExpression(@"^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{12,100}$", ErrorMessage = "Password must be at least 12 characters with uppercase and lowercase letters, a number and a symbol")]
        public string NewPassword { get; set; } = string.Empty;
    }

    [EnableRateLimiting("password-reset")]
    public class PasswordResetController : BaseApiController
    {
        private readonly IUnitOfWork _unitOfWork;
        private readonly IAuthService _auth;
        private readonly IEmailService _email;
        private readonly ITimeLimitedDataProtector _protector;
        private readonly IMemoryCache _cache;
        private readonly IConfiguration _configuration;
        private readonly IWebHostEnvironment _environment;
        private readonly ILogger<PasswordResetController> _logger;

        public PasswordResetController(IUnitOfWork unitOfWork, IAuthService auth, IEmailService email,
            IDataProtectionProvider protection, IMemoryCache cache, IConfiguration configuration,
            IWebHostEnvironment environment, ILogger<PasswordResetController> logger)
        {
            _unitOfWork = unitOfWork;
            _auth = auth;
            _email = email;
            _protector = protection.CreateProtector("password-reset").ToTimeLimitedDataProtector();
            _cache = cache;
            _configuration = configuration;
            _environment = environment;
            _logger = logger;
        }

        [HttpPost("forgot")]
        public async Task<IActionResult> Forgot([FromBody] ForgotPasswordDto dto, CancellationToken cancellationToken)
        {
            var email = dto.Email.Trim().ToLower();
            var user = await _unitOfWork.Repository<ApplicationUser>()
                .FirstOrDefaultAsync(u => u.Email == email, cancellationToken);

            if (user != null && user.IsActive && !_cache.TryGetValue("reset:" + user.Id, out _))
            {
                _cache.Set("reset:" + user.Id, true, TimeSpan.FromMinutes(2));
                // The password stamp makes the link stop working after the password changes
                var token = _protector.Protect($"{user.Id}|{Stamp(user.PasswordHash)}", TimeSpan.FromMinutes(30));
                var site = _environment.IsDevelopment()
                    ? "http://localhost:4200"
                    : (_configuration["EmailSettings:AdminPortalBaseUrl"] ?? "https://oudylimousine.com").TrimEnd('/');
                var french = dto.Language == "fr";
                var link = $"{site}/{(french ? "fr" : "en")}/auth/reset-password#{token}";

                if (!await _email.SendPasswordResetAsync(user.Email, link, french, cancellationToken) && _environment.IsDevelopment())
                {
                    _logger.LogWarning("DEVELOPMENT ONLY - password reset link: {Link}", link);
                }
            }

            // Same answer whether the account exists or not
            return Ok(new ApiResponse(200, "If this email has an account, a reset link has been sent."));
        }

        [HttpPost("reset")]
        public async Task<IActionResult> Reset([FromBody] ResetPasswordDto dto, CancellationToken cancellationToken)
        {
            try
            {
                var parts = _protector.Unprotect(dto.Token).Split('|');
                var user = await _unitOfWork.Repository<ApplicationUser>().GetByIdAsync(int.Parse(parts[0]), cancellationToken);
                if (user != null && user.IsActive && Stamp(user.PasswordHash) == parts[1])
                {
                    await _auth.SetPasswordAsync(user.Id, dto.NewPassword, cancellationToken);
                    return Ok(new ApiResponse(200, "Password changed successfully."));
                }
            }
            catch (CryptographicException) { }

            return BadRequest(new ApiResponse(400, "This link is invalid or has expired."));
        }

        private static string Stamp(string passwordHash) =>
            Convert.ToHexString(SHA256.HashData(System.Text.Encoding.UTF8.GetBytes(passwordHash)));
    }
}
