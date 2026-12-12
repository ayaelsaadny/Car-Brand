using System.ComponentModel.DataAnnotations;

namespace Limousine.Application.DTOs
{
    public class CreateReviewDto
    {
        // A valid single-use invitation token is now mandatory.
        [Required(ErrorMessage = "A valid review link is required.")]
        [MaxLength(200)]
        public string? Token { get; set; }

        // No default values: a missing rating is 0 and fails validation (stars start empty).
        [Range(1, 5, ErrorMessage = "Please rate punctuality between 1 and 5 stars.")]
        public int PunctualityRating { get; set; }

        [Range(1, 5, ErrorMessage = "Please rate professionalism between 1 and 5 stars.")]
        public int ProfessionalismRating { get; set; }

        [Range(1, 5, ErrorMessage = "Please rate comfort between 1 and 5 stars.")]
        public int ComfortRating { get; set; }

        [Range(1, 5, ErrorMessage = "Please rate safety between 1 and 5 stars.")]
        public int SafetyRating { get; set; }

        [Range(1, 5, ErrorMessage = "Please rate the personalized experience between 1 and 5 stars.")]
        public int PersonalizedRating { get; set; }

        // Ignored by the service (overall is always calculated from the five criteria).
        // Kept only so older clients that still send it do not break. Will be removed later.
        public int? Rating { get; set; }

        [MaxLength(1000, ErrorMessage = "Comment is too long (max 1000 characters).")]
        public string? Comment { get; set; }

        [Required(ErrorMessage = "Please enter your name.")]
        [MaxLength(100, ErrorMessage = "Name is too long (max 100 characters).")]
        public string? AuthorName { get; set; }

        [MaxLength(100)]
        public string? City { get; set; }
    }
}