using Limousine.API.Errors;
using Limousine.API.Extensions;
using Limousine.Application.DTOs;
using Limousine.Application.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using System;
using System.Collections.Generic;
using System.IO;
using System.Threading;
using System.Threading.Tasks;

namespace Limousine.API.Controllers
{
    [Authorize]
    public class AccountController : BaseApiController
    {
        private static readonly HashSet<string> AllowedAvatarExtensions = new(StringComparer.OrdinalIgnoreCase)
        {
            ".jpg", ".jpeg", ".png", ".webp"
        };

        private const long MaxAvatarSizeBytes = 5 * 1024 * 1024; // 5 MB

        private readonly IAuthService _authService;

        public AccountController(IAuthService authService)
        {
            _authService = authService;
        }

        [AllowAnonymous]
        [HttpPost("register")]
        [ProducesResponseType(typeof(ApiResponse<AuthResponseDto>), 201)]
        [ProducesResponseType(typeof(ApiResponse), 400)]
        public async Task<ActionResult<ApiResponse<AuthResponseDto>>> Register([FromBody] RegisterDto dto, CancellationToken cancellationToken)
        {
            var response = await _authService.RegisterAsync(dto, cancellationToken);
            return HandleCreated(response, "Customer registration successful");
        }

        [HttpGet("profile")]
        [ProducesResponseType(typeof(ApiResponse<CustomerProfileDto>), 200)]
        [ProducesResponseType(typeof(ApiResponse), 401)]
        [ProducesResponseType(typeof(ApiResponse), 404)]
        public async Task<ActionResult<ApiResponse<CustomerProfileDto>>> GetProfile(CancellationToken cancellationToken)
        {
            var userId = User.GetUserId();
            if (!userId.HasValue)
            {
                return Unauthorized(new ApiResponse(401, "User ID not found in claims."));
            }

            var profile = await _authService.GetProfileAsync(userId.Value, cancellationToken);
            return HandleResult(profile);
        }

        [HttpPut("profile")]
        [ProducesResponseType(typeof(ApiResponse<CustomerProfileDto>), 200)]
        [ProducesResponseType(typeof(ApiResponse), 400)]
        [ProducesResponseType(typeof(ApiResponse), 401)]
        public async Task<ActionResult<ApiResponse<CustomerProfileDto>>> UpdateProfile([FromBody] UpdateProfileDto dto, CancellationToken cancellationToken)
        {
            var userId = User.GetUserId();
            if (!userId.HasValue)
            {
                return Unauthorized(new ApiResponse(401, "User ID not found in claims."));
            }

            var updatedProfile = await _authService.UpdateProfileAsync(userId.Value, dto, cancellationToken);
            return HandleResult(updatedProfile, "Profile updated successfully");
        }

        [HttpPost("avatar")]
        [Consumes("multipart/form-data")]
        [ProducesResponseType(typeof(ApiResponse<CustomerProfileDto>), 200)]
        [ProducesResponseType(typeof(ApiResponse), 400)]
        [ProducesResponseType(typeof(ApiResponse), 401)]
        public async Task<ActionResult<ApiResponse<CustomerProfileDto>>> UploadAvatar(IFormFile file, CancellationToken cancellationToken)
        {
            var userId = User.GetUserId();
            if (!userId.HasValue)
            {
                return Unauthorized(new ApiResponse(401, "User ID not found in claims."));
            }

            if (file == null || file.Length == 0)
            {
                return BadRequest(new ApiResponse(400, "No image file was uploaded."));
            }

            if (file.Length > MaxAvatarSizeBytes)
            {
                return BadRequest(new ApiResponse(400, $"Image file size exceeds the maximum limit of {MaxAvatarSizeBytes / (1024 * 1024)}MB."));
            }

            var extension = Path.GetExtension(file.FileName);
            if (string.IsNullOrWhiteSpace(extension) || !AllowedAvatarExtensions.Contains(extension))
            {
                return BadRequest(new ApiResponse(400, "Invalid image format. Allowed formats: .jpg, .jpeg, .png, .webp."));
            }

            using var stream = file.OpenReadStream();
            var updatedProfile = await _authService.UploadAvatarAsync(userId.Value, stream, file.FileName, cancellationToken);
            return HandleResult(updatedProfile, "Profile photo updated successfully");
        }

        [HttpPost("change-password")]
        [ProducesResponseType(typeof(ApiResponse), 200)]
        [ProducesResponseType(typeof(ApiResponse), 400)]
        [ProducesResponseType(typeof(ApiResponse), 401)]
        public async Task<ActionResult<ApiResponse>> ChangePassword([FromBody] ChangePasswordDto dto, CancellationToken cancellationToken)
        {
            var userId = User.GetUserId();
            if (!userId.HasValue)
            {
                return Unauthorized(new ApiResponse(401, "User ID not found in claims."));
            }

            var success = await _authService.ChangePasswordAsync(userId.Value, dto, cancellationToken);
            if (!success)
            {
                return HandleBadRequest("Failed to change password. User was not found.");
            }

            return HandleSuccess("Password changed successfully");
        }
    }
}
