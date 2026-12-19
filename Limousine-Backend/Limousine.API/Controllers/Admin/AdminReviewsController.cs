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
        private const string NotAvailableMessage =
            "A review link is only available for completed bookings that have not been reviewed yet.";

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
        /// Review-link state (None / Sent / Reviewed / Expired) for a list of bookings.
        /// Example: GET api/admin/reviews/booking-states?ids=1&amp;ids=2&amp;ids=3
        /// </summary>
        [HttpGet("booking-states")]
        [ProducesResponseType(typeof(ApiResponse<IReadOnlyList<BookingReviewStateDto>>), 200)]
        public async Task<ActionResult<ApiResponse<IReadOnlyList<BookingReviewStateDto>>>> GetBookingStates(
            [FromQuery] int[] ids,
            CancellationToken cancellationToken)
        {
            var states = await _reviewService.GetBookingReviewStatesAsync(ids ?? Array.Empty<int>(), cancellationToken);
            return HandleResult(states);
        }

        /// <summary>
        /// Gets the active single-use review link of a completed booking, or creates it.
        /// Used by the "Send on WhatsApp" and "Copy link" buttons of the booking.
        /// </summary>
        [HttpPost("booking/{bookingId:int}/invitation")]
        [ProducesResponseType(typeof(ApiResponse<ReviewInvitationDto>), 200)]
        [ProducesResponseType(typeof(ApiResponse), 400)]
        public async Task<ActionResult<ApiResponse<ReviewInvitationDto>>> GetBookingInvitation(
            int bookingId,
            CancellationToken cancellationToken)
        {
            var invitation = await _reviewService.GetOrCreateBookingInvitationAsync(bookingId, GetBaseUrl(), cancellationToken);
            if (invitation == null)
            {
                return BadRequest(new ApiResponse(400, NotAvailableMessage));
            }

            return HandleResult(invitation, "Review link ready.");
        }

        /// <summary>
        /// Issues a brand new review link for a booking. Any older unused link stops working.
        /// </summary>
        [HttpPost("booking/{bookingId:int}/invitation/resend")]
        [ProducesResponseType(typeof(ApiResponse<ReviewInvitationDto>), 200)]
        [ProducesResponseType(typeof(ApiResponse), 400)]
        public async Task<ActionResult<ApiResponse<ReviewInvitationDto>>> ResendBookingInvitation(
            int bookingId,
            CancellationToken cancellationToken)
        {
            var invitation = await _reviewService.ResendBookingInvitationAsync(bookingId, GetBaseUrl(), cancellationToken);
            if (invitation == null)
            {
                return BadRequest(new ApiResponse(400, NotAvailableMessage));
            }

            return HandleResult(invitation, "A new review link was generated. The previous link no longer works.");
        }

        /// <summary>
        /// Generates a single-use review link for a completed booking.
        /// Kept for compatibility; the booking buttons use the booking/{id}/invitation routes.
        /// </summary>
        [HttpPost("invitations")]
        [ProducesResponseType(typeof(ApiResponse<ReviewInvitationDto>), 201)]
        [ProducesResponseType(typeof(ApiResponse), 400)]
        public async Task<ActionResult<ApiResponse<ReviewInvitationDto>>> GenerateInvitation(
            [FromBody] GenerateReviewInvitationDto dto,
            CancellationToken cancellationToken)
        {
            try
            {
                var invitation = await _reviewService.GenerateInvitationAsync(dto, createdByAdmin: true, baseUrl: GetBaseUrl(), cancellationToken: cancellationToken);
                return HandleCreated(invitation, "Single-use review link generated successfully.");
            }
            catch (InvalidOperationException ex)
            {
                return BadRequest(new ApiResponse(400, ex.Message));
            }
        }

        /// <summary>
        /// Gets the general review link (reusable, not tied to a booking), or creates it.
        /// The admin copies it and sends it to any customer.
        /// </summary>
        [HttpPost("general-invitation")]
        [ProducesResponseType(typeof(ApiResponse<ReviewInvitationDto>), 200)]
        public async Task<ActionResult<ApiResponse<ReviewInvitationDto>>> GetGeneralInvitation(
            CancellationToken cancellationToken)
        {
            var invitation = await _reviewService.GetOrCreateGeneralInvitationAsync(GetBaseUrl(), cancellationToken);
            return HandleResult(invitation, "General review link ready.");
        }

        /// <summary>
        /// Issues a brand new general review link. The previous general link stops working.
        /// </summary>
        [HttpPost("general-invitation/regenerate")]
        [ProducesResponseType(typeof(ApiResponse<ReviewInvitationDto>), 200)]
        public async Task<ActionResult<ApiResponse<ReviewInvitationDto>>> RegenerateGeneralInvitation(
            CancellationToken cancellationToken)
        {
            var invitation = await _reviewService.RegenerateGeneralInvitationAsync(GetBaseUrl(), cancellationToken);
            return HandleResult(invitation, "A new general review link was generated. The previous one no longer works.");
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

        /// <summary>
        /// Website address used to build the review link (the admin site the request came from).
        /// </summary>
        private string GetBaseUrl()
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

            return !string.IsNullOrWhiteSpace(origin) ? origin : $"{Request.Scheme}://{Request.Host.Value}";
        }
    }
}