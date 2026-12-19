using Limousine.Application.DTOs;
using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;

namespace Limousine.Application.Interfaces
{
    public interface IReviewService
    {
        Task<IReadOnlyList<ReviewDto>> GetApprovedReviewsAsync(CancellationToken cancellationToken = default);

        Task<IReadOnlyList<ReviewDto>> GetAllReviewsAsync(
            bool? isApproved = null,
            int? rating = null,
            DateTime? fromDate = null,
            DateTime? toDate = null,
            CancellationToken cancellationToken = default);

        Task<ValidateReviewTokenResultDto> ValidateTokenAsync(string token, CancellationToken cancellationToken = default);

        Task<ReviewDto> CreateReviewAsync(
            CreateReviewDto dto,
            int? userId = null,
            string? fallbackName = null,
            CancellationToken cancellationToken = default);

        Task<ReviewInvitationDto> GenerateInvitationAsync(
            GenerateReviewInvitationDto dto,
            bool createdByAdmin = true,
            string? baseUrl = null,
            CancellationToken cancellationToken = default);

        /// <summary>
        /// Returns the active (unused, not expired) invitation of a booking, or creates one.
        /// Returns null if the booking does not exist or is not Completed.
        /// </summary>
        Task<ReviewInvitationDto?> GetOrCreateBookingInvitationAsync(
            int bookingRequestId,
            string? baseUrl = null,
            CancellationToken cancellationToken = default);

        /// <summary>
        /// Issues a brand new link for a booking (old unused links stop working).
        /// Returns null if the booking does not exist, is not Completed, or was already reviewed.
        /// </summary>
        Task<ReviewInvitationDto?> ResendBookingInvitationAsync(
            int bookingRequestId,
            string? baseUrl = null,
            CancellationToken cancellationToken = default);

        /// <summary>
        /// Review-link state (None / Sent / Reviewed / Expired) for the given bookings.
        /// </summary>
        Task<IReadOnlyList<BookingReviewStateDto>> GetBookingReviewStatesAsync(
            IEnumerable<int> bookingRequestIds,
            CancellationToken cancellationToken = default);

        /// <summary>
        /// Returns the active general review link (reusable, not tied to a booking), or creates it.
        /// </summary>
        Task<ReviewInvitationDto> GetOrCreateGeneralInvitationAsync(
            string? baseUrl = null,
            CancellationToken cancellationToken = default);

        /// <summary>
        /// Issues a brand new general link. The previous general link stops working.
        /// </summary>
        Task<ReviewInvitationDto> RegenerateGeneralInvitationAsync(
            string? baseUrl = null,
            CancellationToken cancellationToken = default);

        Task<bool> UpdateReviewStatusAsync(int id, bool isApproved, CancellationToken cancellationToken = default);
        Task<bool> DeleteReviewAsync(int id, CancellationToken cancellationToken = default);
    }
}