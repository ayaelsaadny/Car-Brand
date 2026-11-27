using Limousine.Application.DTOs;
using Limousine.Application.Interfaces;
using Limousine.Core.Entities;
using Limousine.Core.Interfaces.Repositories;
using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;

namespace Limousine.Application.Services
{
    public class ReviewService : IReviewService
    {
        private readonly IUnitOfWork _unitOfWork;

        public ReviewService(IUnitOfWork unitOfWork)
        {
            _unitOfWork = unitOfWork;
        }

        public async Task<IReadOnlyList<ReviewDto>> GetApprovedReviewsAsync(CancellationToken cancellationToken = default)
        {
            var reviews = await _unitOfWork.Repository<Review>()
                .FindAsync(r => r.IsApproved, cancellationToken);

            return reviews
                .OrderByDescending(r => r.CreatedAt)
                .Select(MapToDto)
                .ToList();
        }

        public async Task<IReadOnlyList<ReviewDto>> GetAllReviewsAsync(
            bool? isApproved = null,
            int? rating = null,
            DateTime? fromDate = null,
            DateTime? toDate = null,
            CancellationToken cancellationToken = default)
        {
            var query = await _unitOfWork.Repository<Review>().GetAllAsync(cancellationToken);
            var filtered = query.AsEnumerable();

            if (isApproved.HasValue)
            {
                filtered = filtered.Where(r => r.IsApproved == isApproved.Value);
            }

            if (rating.HasValue && rating.Value >= 1 && rating.Value <= 5)
            {
                filtered = filtered.Where(r => r.Rating == rating.Value);
            }

            if (fromDate.HasValue)
            {
                var start = fromDate.Value.Date;
                filtered = filtered.Where(r => r.CreatedAt >= start);
            }

            if (toDate.HasValue)
            {
                var end = toDate.Value.Date.AddDays(1).AddTicks(-1);
                filtered = filtered.Where(r => r.CreatedAt <= end);
            }

            return filtered
                .OrderByDescending(r => r.CreatedAt)
                .Select(MapToDto)
                .ToList();
        }

        public async Task<ValidateReviewTokenResultDto> ValidateTokenAsync(string token, CancellationToken cancellationToken = default)
        {
            if (string.IsNullOrWhiteSpace(token))
            {
                return new ValidateReviewTokenResultDto
                {
                    IsValid = false,
                    Status = "NotFound",
                    Message = "Review invitation token is required."
                };
            }

            var cleanToken = token.Trim();
            var invitations = await _unitOfWork.Repository<ReviewInvitation>()
                .FindAsync(i => i.Token == cleanToken, cancellationToken);

            var invitation = invitations.FirstOrDefault();
            if (invitation == null)
            {
                return new ValidateReviewTokenResultDto
                {
                    IsValid = false,
                    Status = "NotFound",
                    Message = "Invalid review invitation link."
                };
            }

            if (invitation.IsUsed)
            {
                return new ValidateReviewTokenResultDto
                {
                    IsValid = false,
                    Status = "AlreadyUsed",
                    Message = "This review invitation has already been submitted. Invitations can only be used once."
                };
            }

            if (invitation.ExpiresAt.HasValue && invitation.ExpiresAt.Value < DateTime.UtcNow)
            {
                return new ValidateReviewTokenResultDto
                {
                    IsValid = false,
                    Status = "Expired",
                    Message = "This review invitation link has expired."
                };
            }

            string? bookingRef = null;
            if (invitation.BookingRequestId.HasValue)
            {
                var booking = await _unitOfWork.Repository<BookingRequest>()
                    .GetByIdAsync(invitation.BookingRequestId.Value, cancellationToken);
                bookingRef = booking?.BookingReference;
            }

            return new ValidateReviewTokenResultDto
            {
                IsValid = true,
                Status = "Valid",
                CustomerName = invitation.CustomerName,
                CustomerEmail = invitation.CustomerEmail,
                BookingRequestId = invitation.BookingRequestId,
                BookingReference = bookingRef
            };
        }

        public async Task<ReviewDto> CreateReviewAsync(
            CreateReviewDto dto,
            int? userId = null,
            string? fallbackName = null,
            CancellationToken cancellationToken = default)
        {
            ReviewInvitation? invitation = null;
            if (!string.IsNullOrWhiteSpace(dto.Token))
            {
                var tokenCheck = await ValidateTokenAsync(dto.Token, cancellationToken);
                if (!tokenCheck.IsValid)
                {
                    throw new InvalidOperationException(tokenCheck.Message ?? "Invalid review invitation token.");
                }

                var invitations = await _unitOfWork.Repository<ReviewInvitation>()
                    .FindAsync(i => i.Token == dto.Token.Trim(), cancellationToken);
                invitation = invitations.FirstOrDefault();
            }

            int punctuality = Math.Clamp(dto.PunctualityRating, 1, 5);
            int professionalism = Math.Clamp(dto.ProfessionalismRating, 1, 5);
            int comfort = Math.Clamp(dto.ComfortRating, 1, 5);
            int safety = Math.Clamp(dto.SafetyRating, 1, 5);
            int personalized = Math.Clamp(dto.PersonalizedRating, 1, 5);

            int overallRating = dto.Rating.HasValue && dto.Rating.Value >= 1 && dto.Rating.Value <= 5
                ? dto.Rating.Value
                : (int)Math.Round((punctuality + professionalism + comfort + safety + personalized) / 5.0, MidpointRounding.AwayFromZero);
            overallRating = Math.Clamp(overallRating, 1, 5);

            string authorName = !string.IsNullOrWhiteSpace(dto.AuthorName)
                ? dto.AuthorName.Trim()
                : (invitation != null && !string.IsNullOrWhiteSpace(invitation.CustomerName)
                    ? invitation.CustomerName
                    : (!string.IsNullOrWhiteSpace(fallbackName) ? fallbackName.Trim() : "VIP Client"));

            var review = new Review
            {
                UserId = userId,
                AuthorName = authorName,
                AuthorEmail = invitation?.CustomerEmail,
                City = dto.City?.Trim(),
                Rating = overallRating,
                PunctualityRating = punctuality,
                ProfessionalismRating = professionalism,
                ComfortRating = comfort,
                SafetyRating = safety,
                PersonalizedRating = personalized,
                BookingRequestId = invitation?.BookingRequestId,
                ReviewInvitationId = invitation?.Id,
                Comment = !string.IsNullOrWhiteSpace(dto.Comment) ? dto.Comment.Trim() : null,
                IsApproved = false,
                CreatedAt = DateTime.UtcNow
            };

            if (invitation != null)
            {
                invitation.IsUsed = true;
                invitation.UsedAt = DateTime.UtcNow;
                _unitOfWork.Repository<ReviewInvitation>().Update(invitation);
            }

            await _unitOfWork.Repository<Review>().AddAsync(review, cancellationToken);
            await _unitOfWork.CompleteAsync(cancellationToken);

            return MapToDto(review);
        }

        public async Task<ReviewInvitationDto> GenerateInvitationAsync(
            GenerateReviewInvitationDto dto,
            bool createdByAdmin = true,
            string? baseUrl = null,
            CancellationToken cancellationToken = default)
        {
            string customerName = dto.CustomerName?.Trim() ?? string.Empty;
            string? customerEmail = dto.CustomerEmail?.Trim();
            string? customerPhone = dto.CustomerPhone?.Trim();
            string? bookingRef = null;

            if (dto.BookingRequestId.HasValue)
            {
                var booking = await _unitOfWork.Repository<BookingRequest>()
                    .GetByIdAsync(dto.BookingRequestId.Value, cancellationToken);
                if (booking != null)
                {
                    bookingRef = booking.BookingReference;
                    if (string.IsNullOrWhiteSpace(customerName))
                        customerName = booking.CustomerFullName;
                    if (string.IsNullOrWhiteSpace(customerEmail))
                        customerEmail = booking.CustomerEmail;
                    if (string.IsNullOrWhiteSpace(customerPhone))
                        customerPhone = booking.CustomerPhoneNumber;
                }
            }

            if (string.IsNullOrWhiteSpace(customerName))
            {
                customerName = "Valued VIP Client";
            }

            var token = Guid.NewGuid().ToString("N");
            var invitation = new ReviewInvitation
            {
                Token = token,
                BookingRequestId = dto.BookingRequestId,
                CustomerName = customerName,
                CustomerEmail = customerEmail,
                CustomerPhone = customerPhone,
                IsUsed = false,
                CreatedAt = DateTime.UtcNow,
                ExpiresAt = DateTime.UtcNow.AddDays(30),
                CreatedByAdmin = createdByAdmin
            };

            await _unitOfWork.Repository<ReviewInvitation>().AddAsync(invitation, cancellationToken);
            await _unitOfWork.CompleteAsync(cancellationToken);

            string host = string.IsNullOrWhiteSpace(baseUrl) ? "http://localhost:4200" : baseUrl.TrimEnd('/');
            string reviewUrl = $"{host}/en/review?token={token}";

            return new ReviewInvitationDto
            {
                Id = invitation.Id,
                Token = invitation.Token,
                ReviewUrl = reviewUrl,
                BookingRequestId = invitation.BookingRequestId,
                BookingReference = bookingRef,
                CustomerName = invitation.CustomerName,
                CustomerEmail = invitation.CustomerEmail,
                CustomerPhone = invitation.CustomerPhone,
                IsUsed = invitation.IsUsed,
                CreatedAt = invitation.CreatedAt,
                CreatedByAdmin = invitation.CreatedByAdmin
            };
        }

        public async Task<ReviewInvitationDto?> GetOrCreateBookingInvitationAsync(
            int bookingRequestId,
            string? baseUrl = null,
            CancellationToken cancellationToken = default)
        {
            var booking = await _unitOfWork.Repository<BookingRequest>()
                .GetByIdAsync(bookingRequestId, cancellationToken);
            if (booking == null) return null;

            // Check if there is an existing unused invitation for this booking
            var existing = await _unitOfWork.Repository<ReviewInvitation>()
                .FindAsync(i => i.BookingRequestId == bookingRequestId && !i.IsUsed, cancellationToken);

            string host = string.IsNullOrWhiteSpace(baseUrl) ? "http://localhost:4200" : baseUrl.TrimEnd('/');

            var active = existing.FirstOrDefault();
            if (active != null)
            {
                return new ReviewInvitationDto
                {
                    Id = active.Id,
                    Token = active.Token,
                    ReviewUrl = $"{host}/en/review?token={active.Token}",
                    BookingRequestId = active.BookingRequestId,
                    BookingReference = booking.BookingReference,
                    CustomerName = active.CustomerName,
                    CustomerEmail = active.CustomerEmail,
                    CustomerPhone = active.CustomerPhone,
                    IsUsed = active.IsUsed,
                    CreatedAt = active.CreatedAt,
                    CreatedByAdmin = active.CreatedByAdmin
                };
            }

            // Create a new one
            return await GenerateInvitationAsync(new GenerateReviewInvitationDto
            {
                BookingRequestId = booking.Id,
                CustomerName = booking.CustomerFullName,
                CustomerEmail = booking.CustomerEmail,
                CustomerPhone = booking.CustomerPhoneNumber
            }, createdByAdmin: false, baseUrl: baseUrl, cancellationToken: cancellationToken);
        }

        public async Task<bool> UpdateReviewStatusAsync(int id, bool isApproved, CancellationToken cancellationToken = default)
        {
            var review = await _unitOfWork.Repository<Review>().GetByIdAsync(id, cancellationToken);
            if (review == null)
                return false;

            review.IsApproved = isApproved;
            review.ReviewedAt = DateTime.UtcNow;

            _unitOfWork.Repository<Review>().Update(review);
            await _unitOfWork.CompleteAsync(cancellationToken);

            return true;
        }

        public async Task<bool> DeleteReviewAsync(int id, CancellationToken cancellationToken = default)
        {
            var review = await _unitOfWork.Repository<Review>().GetByIdAsync(id, cancellationToken);
            if (review == null)
                return false;

            _unitOfWork.Repository<Review>().Delete(review);
            await _unitOfWork.CompleteAsync(cancellationToken);

            return true;
        }

        private static ReviewDto MapToDto(Review r)
        {
            return new ReviewDto
            {
                Id = r.Id,
                UserId = r.UserId,
                AuthorName = r.AuthorName,
                AuthorEmail = r.AuthorEmail,
                City = r.City,
                Rating = r.Rating,
                PunctualityRating = r.PunctualityRating,
                ProfessionalismRating = r.ProfessionalismRating,
                ComfortRating = r.ComfortRating,
                SafetyRating = r.SafetyRating,
                PersonalizedRating = r.PersonalizedRating,
                BookingRequestId = r.BookingRequestId,
                Comment = r.Comment,
                IsApproved = r.IsApproved,
                CreatedAt = r.CreatedAt,
                ReviewedAt = r.ReviewedAt
            };
        }
    }
}
