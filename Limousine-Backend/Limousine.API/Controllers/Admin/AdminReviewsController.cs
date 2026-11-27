using Limousine.API.Errors;
using Limousine.Application.DTOs;
using Limousine.Application.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;

namespace Limousine.API.Controllers.Admin
{
    [Authorize(Roles = "Admin")]
    [Route("api/admin/reviews")]
    [Tags("Admin - Reviews")]
    public class AdminReviewsController : BaseApiController
    {
        private readonly IReviewService _reviewService;

        public AdminReviewsController(IReviewService reviewService)
        {
            _reviewService = reviewService;
        }

        /// <summary>
        /// Retrieves all reviews with advanced filters:
        /// - isApproved: null (all), true (approved), false (pending/rejected)
        /// - rating: filter by exact star rating (1 to 5)
        /// - fromDate / toDate: date range filtering
        /// </summary>
        [HttpGet]
        [ProducesResponseType(typeof(ApiResponse<IReadOnlyList<ReviewDto>>), 200)]
        public async Task<ActionResult<ApiResponse<IReadOnlyList<ReviewDto>>>> GetAllReviews(
            [FromQuery] bool? isApproved,
            [FromQuery] int? rating,
            [FromQuery] DateTime? fromDate,
            [FromQuery] DateTime? toDate,
            CancellationToken cancellationToken)
        {
            var reviews = await _reviewService.GetAllReviewsAsync(isApproved, rating, fromDate, toDate, cancellationToken);
            return HandleResult(reviews);
        }

        /// <summary>
        /// Generates a direct, single-use review link to send to a customer via email, SMS, or WhatsApp.
        /// </summary>
        [HttpPost("invitations")]
        [ProducesResponseType(typeof(ApiResponse<ReviewInvitationDto>), 201)]
        [ProducesResponseType(typeof(ApiResponse), 400)]
        public async Task<ActionResult<ApiResponse<ReviewInvitationDto>>> GenerateInvitation(
            [FromBody] GenerateReviewInvitationDto dto,
            CancellationToken cancellationToken)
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
            var invitation = await _reviewService.GenerateInvitationAsync(dto, createdByAdmin: true, baseUrl: baseUrl, cancellationToken: cancellationToken);
            return HandleCreated(invitation, "Single-use review link generated successfully.");
        }

        /// <summary>
        /// Approves a review so it appears publicly on the website.
        /// </summary>
        [HttpPut("{id:int}/approve")]
        [ProducesResponseType(typeof(ApiResponse), 200)]
        [ProducesResponseType(typeof(ApiResponse), 404)]
        public async Task<ActionResult<ApiResponse>> ApproveReview(int id, CancellationToken cancellationToken)
        {
            var success = await _reviewService.UpdateReviewStatusAsync(id, true, cancellationToken);
            if (!success)
            {
                return HandleNotFound("Review not found.");
            }

            return HandleSuccess("Review approved successfully and published to public site.");
        }

        /// <summary>
        /// Rejects a review so it remains hidden from the public website.
        /// </summary>
        [HttpPut("{id:int}/reject")]
        [ProducesResponseType(typeof(ApiResponse), 200)]
        [ProducesResponseType(typeof(ApiResponse), 404)]
        public async Task<ActionResult<ApiResponse>> RejectReview(int id, CancellationToken cancellationToken)
        {
            var success = await _reviewService.UpdateReviewStatusAsync(id, false, cancellationToken);
            if (!success)
            {
                return HandleNotFound("Review not found.");
            }

            return HandleSuccess("Review rejected and hidden from public display.");
        }

        /// <summary>
        /// Permanently deletes a review.
        /// </summary>
        [HttpDelete("{id:int}")]
        [ProducesResponseType(typeof(ApiResponse), 200)]
        [ProducesResponseType(typeof(ApiResponse), 404)]
        public async Task<ActionResult<ApiResponse>> DeleteReview(int id, CancellationToken cancellationToken)
        {
            var success = await _reviewService.DeleteReviewAsync(id, cancellationToken);
            if (!success)
            {
                return HandleNotFound("Review not found.");
            }

            return HandleSuccess("Review deleted successfully.");
        }
    }
}
