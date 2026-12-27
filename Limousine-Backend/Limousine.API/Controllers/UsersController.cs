using Limousine.API.Errors;
using Limousine.API.Extensions;
using Limousine.Application.DTOs;
using Limousine.Application.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;

namespace Limousine.API.Controllers
{
    [Authorize(Roles = "Admin")]
    public class UsersController : BaseApiController
    {
        private readonly IAuthService _authService;

        public UsersController(IAuthService authService)
        {
            _authService = authService;
        }

        [HttpGet]
        [ProducesResponseType(typeof(ApiResponse<IReadOnlyList<UserDto>>), 200)]
        public async Task<ActionResult<ApiResponse<IReadOnlyList<UserDto>>>> GetAll(CancellationToken cancellationToken)
        {
            var users = await _authService.GetAllUsersAsync(cancellationToken);
            return HandleResult(users);
        }

        [HttpGet("{id}")]
        [ProducesResponseType(typeof(ApiResponse<UserDto>), 200)]
        [ProducesResponseType(typeof(ApiResponse), 404)]
        public async Task<ActionResult<ApiResponse<UserDto>>> GetById(int id, CancellationToken cancellationToken)
        {
            var user = await _authService.GetUserByIdAsync(id, cancellationToken);
            return HandleResult(user);
        }

        [HttpPost]
        [ProducesResponseType(typeof(ApiResponse<UserDto>), 201)]
        [ProducesResponseType(typeof(ApiResponse), 400)]
        public async Task<ActionResult<ApiResponse<UserDto>>> Create([FromBody] CreateUserDto dto, CancellationToken cancellationToken)
        {
            var created = await _authService.CreateUserAsync(dto, cancellationToken);
            return HandleCreated(created, "User created successfully.");
        }

        [HttpDelete("{id:int}")]
        [ProducesResponseType(typeof(ApiResponse), 200)]
        [ProducesResponseType(typeof(ApiResponse), 400)]
        [ProducesResponseType(typeof(ApiResponse), 404)]
        public async Task<ActionResult<ApiResponse>> Delete(int id, CancellationToken cancellationToken)
        {
            if (User.GetUserId() == id)
            {
                return HandleBadRequest("You cannot delete your own account.");
            }

            var success = await _authService.DeleteUserAsync(id, cancellationToken);
            if (!success)
            {
                return HandleNotFound($"User with ID {id} not found.");
            }

            return HandleSuccess("User deleted successfully.");
        }

        [HttpPut("{id}/status")]
        [ProducesResponseType(typeof(ApiResponse), 200)]
        [ProducesResponseType(typeof(ApiResponse), 400)]
        [ProducesResponseType(typeof(ApiResponse), 404)]
        public async Task<ActionResult<ApiResponse>> ToggleStatus(int id, [FromBody] ToggleUserStatusDto dto, CancellationToken cancellationToken)
        {
            var currentUserId = User.GetUserId();
            if (currentUserId.HasValue && currentUserId.Value == id && !dto.IsActive)
            {
                return HandleBadRequest("You cannot deactivate your own active administrator account.");
            }

            var success = await _authService.ToggleUserStatusAsync(id, dto.IsActive, cancellationToken);
            if (!success)
            {
                return HandleNotFound($"User with ID {id} not found.");
            }

            var statusText = dto.IsActive ? "activated" : "deactivated";
            return HandleSuccess($"User account {statusText} successfully.");
        }

        [HttpPut("{id}/role")]
        [ProducesResponseType(typeof(ApiResponse<UserDto>), 200)]
        [ProducesResponseType(typeof(ApiResponse), 400)]
        [ProducesResponseType(typeof(ApiResponse), 404)]
        public async Task<ActionResult<ApiResponse<UserDto>>> UpdateRole(int id, [FromBody] UpdateUserRoleDto dto, CancellationToken cancellationToken)
        {
            var currentUserId = User.GetUserId();
            if (currentUserId.HasValue && currentUserId.Value == id)
            {
                return BadRequest(new ApiResponse(400, "You cannot change your own role."));
            }

            var updated = await _authService.UpdateUserRoleAsync(id, dto.Role, cancellationToken);
            if (updated == null)
            {
                return NotFound(new ApiResponse(404, $"User with ID {id} not found."));
            }

            return HandleResult(updated, "User role updated successfully.");
        }
    }
}
