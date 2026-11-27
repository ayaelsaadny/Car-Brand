using Limousine.API.Errors;
using Limousine.API.Extensions;
using Limousine.Application.DTOs;
using Limousine.Application.Interfaces;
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
        /// Gets or creates a single-use review invitation for a completed booking request.
        /// </summary>
        [HttpGet("booking/{bookingId:int}/invitation")]
        [AllowAnonymous]
        [ProducesResponseType(typeof(ApiResponse<ReviewInvitationDto>), 200)]
        [ProducesResponseType(typeof(ApiResponse), 404)]
        public async Task<ActionResult<ApiResponse<ReviewInvitationDto>>> GetBookingInvitation(int bookingId, CancellationToken cancellationToken)
        {
            string origin = Request.Headers["Origin"].ToString();
            if (string.IsNullOrWhiteSpace(origin))
            {
                origin = Request.Headers["Referer"].ToString();
                if (!string.IsNullOrWhiteSpace(origin) && Uri.TryCreate(origin, UriKind.Absolute, out var refUri))
                {
                    origin = $"{refUri.Scheme}://{refUri.Authority}";
                }
            }
            string baseUrl = !string.IsNullOrWhiteSpace(origin) ? origin : $"{Request.Scheme}://{Request.Host.Value}";
            var invitation = await _reviewService.GetOrCreateBookingInvitationAsync(bookingId, baseUrl, cancellationToken);
            return HandleResult(invitation, "Booking invitation retrieved successfully.");
        }

        /// <summary>
        /// Submits a review using a verified, single-use invitation token.
        /// Evaluates all 5 review criteria (1 to 5 stars each).
        /// </summary>
        [HttpPost]
        [AllowAnonymous]
        [ProducesResponseType(typeof(ApiResponse<ReviewDto>), 201)]
        [ProducesResponseType(typeof(ApiResponse), 400)]
        public async Task<ActionResult<ApiResponse<ReviewDto>>> SubmitReview([FromBody] CreateReviewDto dto, CancellationToken cancellationToken)
        {
            int? userId = User?.GetUserId();
            string? fallbackName = User?.FindFirst(ClaimTypes.Name)?.Value 
                                   ?? User?.FindFirst("name")?.Value 
                                   ?? User?.GetUserEmail();

            if (string.IsNullOrWhiteSpace(dto.AuthorName) && string.IsNullOrWhiteSpace(fallbackName))
            {
                return BadRequest(new ApiResponse(400, "Please provide your name."));
            }

            try
            {
                var created = await _reviewService.CreateReviewAsync(dto, userId, fallbackName, cancellationToken);
                return HandleCreated(created, "Your review has been submitted successfully and will appear once approved by our team.");
            }
            catch (InvalidOperationException ex)
            {
                return BadRequest(new ApiResponse(400, ex.Message));
            }
        }
    }
}
