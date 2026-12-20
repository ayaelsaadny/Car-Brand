using Limousine.API.Errors;
using Limousine.API.Extensions;
using Limousine.Application.DTOs;
using Limousine.API.Services;
using Limousine.Application.Interfaces;
using Limousine.Application.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using System;
using System.Collections.Generic;
using System.Security.Claims;
using System.Threading;
using System.Threading.Tasks;

namespace Limousine.API.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    [Tags("Public - Reviews")]
    public class ReviewsController : BaseApiController
    {
        private readonly IReviewService _reviewService;

        public ReviewsController(IReviewService reviewService)
        {
            _reviewService = reviewService;
        }

        // Address of the caller, used to slow down spam on the general link.
        private string ClientKey()
        {
            var forwarded = Request.Headers["X-Forwarded-For"].ToString();
            if (!string.IsNullOrWhiteSpace(forwarded))
            {
                return forwarded.Split(',')[0].Trim();
            }

            return HttpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown";
        }

        /// <summary>
        /// Retrieves all approved customer reviews for public display.
        /// </summary>
        [HttpGet]
        [AllowAnonymous]
        [ProducesResponseType(typeof(ApiResponse<IReadOnlyList<ReviewDto>>), 200)]
        public async Task<ActionResult<ApiResponse<IReadOnlyList<ReviewDto>>>> GetApprovedReviews(CancellationToken cancellationToken)
        {
            var reviews = await _reviewService.GetApprovedReviewsAsync(cancellationToken);
            return HandleResult(reviews);
        }

        /// <summary>
        /// Validates a single-use review token before presenting the review form to the customer.
        /// Returns the trip details to show on the page, or the reason the link cannot be used.
        /// </summary>
        [HttpGet("validate-token")]
        [AllowAnonymous]
        [ProducesResponseType(typeof(ApiResponse<ValidateReviewTokenResultDto>), 200)]
        public async Task<ActionResult<ApiResponse<ValidateReviewTokenResultDto>>> ValidateToken([FromQuery] string token, CancellationToken cancellationToken)
        {
            var result = await _reviewService.ValidateTokenAsync(token, cancellationToken);
            return HandleResult(result);
        }

        /// <summary>
        /// Submits a review using a verified, single-use invitation token.
        /// Evaluates all 5 review criteria (1 to 5 stars each). There is no way to submit without a valid token.
        /// </summary>
        [HttpPost]
        [AllowAnonymous]
        [ProducesResponseType(typeof(ApiResponse<ReviewDto>), 201)]
        [ProducesResponseType(typeof(ApiResponse), 400)]
        public async Task<ActionResult<ApiResponse<ReviewDto>>> SubmitReview([FromBody] CreateReviewDto dto, CancellationToken cancellationToken)
        {
            // The general link is open to anyone, so limit how often one device can use it.
            if (ReviewTokens.IsGeneral(dto.Token) && !GeneralReviewThrottle.TryAcquire(ClientKey()))
            {
                return StatusCode(429, new ApiResponse(429, "Too many reviews from this device. Please try again later."));
            }

            int? userId = User?.GetUserId();
            string? fallbackName = User?.FindFirst(ClaimTypes.Name)?.Value
                                   ?? User?.FindFirst("name")?.Value
                                   ?? User?.GetUserEmail();

            try
            {
                var created = await _reviewService.CreateReviewAsync(dto, userId, fallbackName, cancellationToken);
                return HandleCreated(created, "Thank you! Your review has been received and will appear once approved by our team.");
            }
            catch (InvalidOperationException ex)
            {
                return BadRequest(new ApiResponse(400, ex.Message));
            }
        }
    }
}