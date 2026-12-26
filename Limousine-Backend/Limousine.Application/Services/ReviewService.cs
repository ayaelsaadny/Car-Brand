using Limousine.Application.DTOs;
using Limousine.Application.Interfaces;
using Limousine.Core.Entities;
using Limousine.Core.Enums;
using Limousine.Core.Interfaces.Repositories;
using System;
using System.Collections.Generic;
using System.Linq;
using System.Security.Cryptography;
using System.Threading;
using System.Threading.Tasks;

namespace Limousine.Application.Services
{
    public class ReviewService : IReviewService
    {
        private const int InvitationValidDays = 7;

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

            var result = filtered
                .OrderByDescending(r => r.CreatedAt)
                .Select(MapToDto)
                .ToList();

            // Attach each trip's booking reference so the admin can tell which ride was reviewed.
            var bookingIds = result
                .Where(r => r.BookingRequestId.HasValue)
                .Select(r => r.BookingRequestId!.Value)
                .Distinct()
                .ToList();

            if (bookingIds.Count > 0)
            {
                var bookings = await _unitOfWork.Repository<BookingRequest>()
                    .FindAsync(b => bookingIds.Contains(b.Id), cancellationToken);
                var references = bookings.ToDictionary(b => b.Id, b => b.BookingReference);

                foreach (var review in result)
                {
                    if (review.BookingRequestId.HasValue
                        && references.TryGetValue(review.BookingRequestId.Value, out var reference))
                    {
                        review.BookingReference = reference;
                    }
                }
            }

            return result;
        }

        public async Task<ValidateReviewTokenResultDto> ValidateTokenAsync(string token, CancellationToken cancellationToken = default)
        {
            var (_, _, result) = await ResolveAsync(token, cancellationToken);
            return result;
        }

        public async Task<ReviewDto> CreateReviewAsync(
            CreateReviewDto dto,
            int? userId = null,
            string? fallbackName = null,
            CancellationToken cancellationToken = default)
        {
            // A review can only be created through a valid, unused invitation.
            if (string.IsNullOrWhiteSpace(dto.Token))
            {
                throw new InvalidOperationException("A valid review link is required.");
            }

            var (invitation, _, check) = await ResolveAsync(dto.Token, cancellationToken);
            if (!check.IsValid || invitation == null)
            {
                throw new InvalidOperationException(check.Message ?? "Invalid review invitation link.");
            }

            // A general link can produce many reviews; a booking link produces exactly one.
            bool isGeneral = ReviewTokens.IsGeneral(invitation.Token);

            // No default stars: every criterion must be explicitly rated 1-5.
            int[] ratings =
            {
                dto.PunctualityRating,
                dto.ProfessionalismRating,
                dto.ComfortRating,
                dto.SafetyRating,
                dto.PersonalizedRating
            };
            if (ratings.Any(r => r < 1 || r > 5))
            {
                throw new InvalidOperationException("Please rate every criterion from 1 to 5.");
            }

            int overallRating = (int)Math.Round(ratings.Average(), MidpointRounding.AwayFromZero);
            overallRating = Math.Clamp(overallRating, 1, 5);

            // The name saved on the invitation (from the booking) is final: the client cannot change it.
            string authorName = invitation != null && !string.IsNullOrWhiteSpace(invitation.CustomerName)
                ? invitation.CustomerName.Trim()
                : (!string.IsNullOrWhiteSpace(dto.AuthorName)
                    ? dto.AuthorName.Trim()
                    : (!string.IsNullOrWhiteSpace(fallbackName) ? fallbackName.Trim() : "VIP Client"));

            var now = DateTime.UtcNow;

            var review = new Review
            {
                UserId = userId,
                AuthorName = authorName,
                AuthorEmail = invitation.CustomerEmail,
                City = string.IsNullOrWhiteSpace(dto.City) ? null : dto.City.Trim(),
                Rating = overallRating,
                PunctualityRating = dto.PunctualityRating,
                ProfessionalismRating = dto.ProfessionalismRating,
                ComfortRating = dto.ComfortRating,
                SafetyRating = dto.SafetyRating,
                PersonalizedRating = dto.PersonalizedRating,
                BookingRequestId = invitation.BookingRequestId,
                ReviewInvitationId = isGeneral ? null : invitation.Id,
                Comment = !string.IsNullOrWhiteSpace(dto.Comment) ? dto.Comment.Trim() : null,
                IsApproved = false,
                CreatedAt = now
            };

            // Close the link and save the review in the SAME save, so one link = one review.
            if (!isGeneral)
            {
                invitation.IsUsed = true;
                invitation.UsedAt = now;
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
            // Links exist per booking only, and only for completed trips.
            if (!dto.BookingRequestId.HasValue)
            {
                throw new InvalidOperationException("A review link must be created for a booking.");
            }

            var booking = await _unitOfWork.Repository<BookingRequest>()
                .GetByIdAsync(dto.BookingRequestId.Value, cancellationToken);
            if (booking == null)
            {
                throw new InvalidOperationException("Booking was not found.");
            }

            if (booking.Status != BookingStatus.Completed)
            {
                throw new InvalidOperationException("A review link can only be sent after the booking is completed.");
            }

            var bookingId = booking.Id;
            var existing = await _unitOfWork.Repository<ReviewInvitation>()
                .FindAsync(i => i.BookingRequestId == bookingId, cancellationToken);
            var existingList = existing.ToList();

            if (existingList.Any(i => i.IsUsed))
            {
                throw new InvalidOperationException("This booking has already been reviewed.");
            }

            var now = DateTime.UtcNow;

            // Any older unused link stops working: only the newest link is valid.
            foreach (var old in existingList.Where(i => !i.IsUsed && (!i.ExpiresAt.HasValue || i.ExpiresAt.Value > now)))
            {
                old.ExpiresAt = now;
                _unitOfWork.Repository<ReviewInvitation>().Update(old);
            }

            string customerName = !string.IsNullOrWhiteSpace(dto.CustomerName)
                ? dto.CustomerName.Trim()
                : booking.CustomerFullName;
            if (string.IsNullOrWhiteSpace(customerName))
            {
                customerName = "Valued VIP Client";
            }

            string? customerEmail = !string.IsNullOrWhiteSpace(dto.CustomerEmail)
                ? dto.CustomerEmail.Trim()
                : booking.CustomerEmail;
            string? customerPhone = !string.IsNullOrWhiteSpace(dto.CustomerPhone)
                ? dto.CustomerPhone.Trim()
                : booking.CustomerPhoneNumber;

            var token = NewToken();
            var invitation = new ReviewInvitation
            {
                Token = token,
                BookingRequestId = booking.Id,
                CustomerName = customerName,
                CustomerEmail = customerEmail,
                CustomerPhone = customerPhone,
                IsUsed = false,
                CreatedAt = now,
                ExpiresAt = now.AddDays(InvitationValidDays),
                CreatedByAdmin = createdByAdmin
            };

            await _unitOfWork.Repository<ReviewInvitation>().AddAsync(invitation, cancellationToken);
            await _unitOfWork.CompleteAsync(cancellationToken);

            return MapInvitation(invitation, booking.BookingReference, baseUrl);
        }

        public async Task<ReviewInvitationDto?> GetOrCreateBookingInvitationAsync(
            int bookingRequestId,
            string? baseUrl = null,
            CancellationToken cancellationToken = default)
        {
            var booking = await _unitOfWork.Repository<BookingRequest>()
                .GetByIdAsync(bookingRequestId, cancellationToken);
            if (booking == null || booking.Status != BookingStatus.Completed) return null;

            var invitations = (await _unitOfWork.Repository<ReviewInvitation>()
                .FindAsync(i => i.BookingRequestId == bookingRequestId, cancellationToken)).ToList();

            // Already reviewed: nothing more to send.
            if (invitations.Any(i => i.IsUsed)) return null;

            var now = DateTime.UtcNow;
            var active = invitations
                .Where(i => !i.IsUsed && (!i.ExpiresAt.HasValue || i.ExpiresAt.Value > now))
                .OrderByDescending(i => i.CreatedAt)
                .FirstOrDefault();

            if (active != null)
            {
                return MapInvitation(active, booking.BookingReference, baseUrl);
            }

            return await GenerateInvitationAsync(new GenerateReviewInvitationDto
            {
                BookingRequestId = booking.Id
            }, createdByAdmin: true, baseUrl: baseUrl, cancellationToken: cancellationToken);
        }

        public async Task<ReviewInvitationDto?> ResendBookingInvitationAsync(
            int bookingRequestId,
            string? baseUrl = null,
            CancellationToken cancellationToken = default)
        {
            var booking = await _unitOfWork.Repository<BookingRequest>()
                .GetByIdAsync(bookingRequestId, cancellationToken);
            if (booking == null || booking.Status != BookingStatus.Completed) return null;

            var invitations = await _unitOfWork.Repository<ReviewInvitation>()
                .FindAsync(i => i.BookingRequestId == bookingRequestId, cancellationToken);
            if (invitations.Any(i => i.IsUsed)) return null;

            // GenerateInvitationAsync closes older unused links and issues a fresh one.
            return await GenerateInvitationAsync(new GenerateReviewInvitationDto
            {
                BookingRequestId = booking.Id
            }, createdByAdmin: true, baseUrl: baseUrl, cancellationToken: cancellationToken);
        }

        public async Task<IReadOnlyList<BookingReviewStateDto>> GetBookingReviewStatesAsync(
            IEnumerable<int> bookingRequestIds,
            CancellationToken cancellationToken = default)
        {
            var ids = (bookingRequestIds ?? Enumerable.Empty<int>()).Distinct().ToList();
            if (ids.Count == 0) return new List<BookingReviewStateDto>();

            var invitations = (await _unitOfWork.Repository<ReviewInvitation>()
                .FindAsync(i => i.BookingRequestId.HasValue && ids.Contains(i.BookingRequestId.Value), cancellationToken))
                .ToList();

            var now = DateTime.UtcNow;
            var result = new List<BookingReviewStateDto>();

            foreach (var id in ids)
            {
                var forBooking = invitations.Where(i => i.BookingRequestId == id).ToList();
                var state = new BookingReviewStateDto { BookingRequestId = id, State = "None" };

                if (forBooking.Any(i => i.IsUsed))
                {
                    state.State = "Reviewed";
                }
                else if (forBooking.Count > 0)
                {
                    var active = forBooking
                        .Where(i => !i.ExpiresAt.HasValue || i.ExpiresAt.Value > now)
                        .OrderByDescending(i => i.CreatedAt)
                        .FirstOrDefault();

                    if (active != null)
                    {
                        state.State = "Sent";
                        state.ExpiresAt = active.ExpiresAt;
                    }
                    else
                    {
                        state.State = "Expired";
                        state.ExpiresAt = forBooking.Max(i => i.ExpiresAt);
                    }
                }

                result.Add(state);
            }

            return result;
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

        public async Task<ReviewInvitationDto> GetOrCreateGeneralInvitationAsync(
            string? baseUrl = null,
            CancellationToken cancellationToken = default)
        {
            var now = DateTime.UtcNow;
            var existing = (await _unitOfWork.Repository<ReviewInvitation>()
                .FindAsync(i => i.Token.StartsWith(ReviewTokens.GeneralPrefix) && !i.BookingRequestId.HasValue, cancellationToken))
                .ToList();

            var active = existing
                .Where(i => !i.ExpiresAt.HasValue || i.ExpiresAt.Value > now)
                .OrderByDescending(i => i.CreatedAt)
                .FirstOrDefault();

            if (active != null)
            {
                return MapInvitation(active, null, baseUrl);
            }

            return await CreateGeneralInvitationAsync(baseUrl, cancellationToken);
        }

        public async Task<ReviewInvitationDto> RegenerateGeneralInvitationAsync(
            string? baseUrl = null,
            CancellationToken cancellationToken = default)
        {
            var now = DateTime.UtcNow;
            var existing = (await _unitOfWork.Repository<ReviewInvitation>()
                .FindAsync(i => i.Token.StartsWith(ReviewTokens.GeneralPrefix) && !i.BookingRequestId.HasValue, cancellationToken))
                .ToList();

            // The old general link stops working; the new one is saved in the same save.
            foreach (var old in existing.Where(i => !i.ExpiresAt.HasValue || i.ExpiresAt.Value > now))
            {
                old.ExpiresAt = now;
                _unitOfWork.Repository<ReviewInvitation>().Update(old);
            }

            return await CreateGeneralInvitationAsync(baseUrl, cancellationToken);
        }

        private async Task<ReviewInvitationDto> CreateGeneralInvitationAsync(
            string? baseUrl,
            CancellationToken cancellationToken)
        {
            var invitation = new ReviewInvitation
            {
                // Normal tokens are hex and never start with the general prefix.
                Token = ReviewTokens.GeneralPrefix + NewToken(),
                BookingRequestId = null,
                CustomerName = string.Empty,
                IsUsed = false,
                CreatedAt = DateTime.UtcNow,
                ExpiresAt = null,
                CreatedByAdmin = true
            };

            await _unitOfWork.Repository<ReviewInvitation>().AddAsync(invitation, cancellationToken);
            await _unitOfWork.CompleteAsync(cancellationToken);

            return MapInvitation(invitation, null, baseUrl);
        }

        // ---------- helpers ----------

        /// <summary>
        /// Finds the invitation for a token and checks everything that decides if it can be used:
        /// exists, not used, not expired, and its booking is Completed.
        /// </summary>
        private async Task<(ReviewInvitation? Invitation, BookingRequest? Booking, ValidateReviewTokenResultDto Result)> ResolveAsync(
            string? token,
            CancellationToken cancellationToken)
        {
            if (string.IsNullOrWhiteSpace(token))
            {
                return (null, null, Fail("NotFound", "Invalid review invitation link."));
            }

            var cleanToken = token.Trim();
            var invitations = await _unitOfWork.Repository<ReviewInvitation>()
                .FindAsync(i => i.Token == cleanToken, cancellationToken);

            var invitation = invitations.FirstOrDefault();
            if (invitation == null)
            {
                return (null, null, Fail("NotFound", "Invalid review invitation link."));
            }

            // The general link: reusable, not tied to a booking, no trip details.
            if (ReviewTokens.IsGeneral(cleanToken))
            {
                if (invitation.BookingRequestId.HasValue)
                {
                    return (invitation, null, Fail("NotFound", "Invalid review invitation link."));
                }

                if (invitation.ExpiresAt.HasValue && invitation.ExpiresAt.Value < DateTime.UtcNow)
                {
                    return (invitation, null, Fail("Expired", "This review link has expired."));
                }

                return (invitation, null, new ValidateReviewTokenResultDto
                {
                    IsValid = true,
                    Status = "Valid"
                });
            }

            if (invitation.IsUsed)
            {
                return (invitation, null, Fail("AlreadyUsed", "This review has already been received. Each link can only be used once."));
            }

            if (invitation.ExpiresAt.HasValue && invitation.ExpiresAt.Value < DateTime.UtcNow)
            {
                return (invitation, null, Fail("Expired", "This review link has expired."));
            }

            if (!invitation.BookingRequestId.HasValue)
            {
                return (invitation, null, Fail("NotAllowed", "This review link is not linked to a trip."));
            }

            var booking = await _unitOfWork.Repository<BookingRequest>()
                .GetByIdAsync(invitation.BookingRequestId.Value, cancellationToken);
            if (booking == null || booking.Status != BookingStatus.Completed)
            {
                return (invitation, booking, Fail("NotAllowed", "This trip is not completed yet."));
            }

            var result = new ValidateReviewTokenResultDto
            {
                IsValid = true,
                Status = "Valid",
                CustomerName = invitation.CustomerName,
                BookingRequestId = booking.Id,
                BookingReference = booking.BookingReference,
                ServiceName = booking.ServiceNameSnapshot,
                VehicleName = booking.VehicleNameSnapshot,
                PickupLocation = booking.PickupLocation,
                DropoffLocation = booking.DropoffLocation,
                PickupDateTime = booking.PickupDateTime
            };

            return (invitation, booking, result);
        }

        private static ValidateReviewTokenResultDto Fail(string status, string message)
        {
            return new ValidateReviewTokenResultDto
            {
                IsValid = false,
                Status = status,
                Message = message
            };
        }

        private static string NewToken()
        {
            // 128 random bits from a cryptographic generator, 32 hex characters.
            return Convert.ToHexString(RandomNumberGenerator.GetBytes(16)).ToLowerInvariant();
        }

        private static ReviewInvitationDto MapInvitation(ReviewInvitation i, string? bookingReference, string? baseUrl)
        {
            string host = string.IsNullOrWhiteSpace(baseUrl) ? "https://oudylimousine.com" : baseUrl.TrimEnd('/');

            return new ReviewInvitationDto
            {
                Id = i.Id,
                Token = i.Token,
                ReviewUrl = $"{host}/en/review?token={i.Token}",
                BookingRequestId = i.BookingRequestId,
                BookingReference = bookingReference,
                CustomerName = i.CustomerName,
                CustomerEmail = i.CustomerEmail,
                CustomerPhone = i.CustomerPhone,
                IsUsed = i.IsUsed,
                UsedAt = i.UsedAt,
                ExpiresAt = i.ExpiresAt,
                CreatedAt = i.CreatedAt,
                CreatedByAdmin = i.CreatedByAdmin
            };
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