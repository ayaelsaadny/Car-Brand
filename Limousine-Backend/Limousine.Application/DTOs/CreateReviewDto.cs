using System.ComponentModel.DataAnnotations;

namespace Limousine.Application.DTOs
{
    public class CreateReviewDto
    {
        public string? Token { get; set; }

        [Range(1, 5, ErrorMessage = "Punctuality rating must be between 1 and 5 stars.")]
        public int PunctualityRating { get; set; } = 5;

        [Range(1, 5, ErrorMessage = "Professionalism rating must be between 1 and 5 stars.")]
        public int ProfessionalismRating { get; set; } = 5;

        [Range(1, 5, ErrorMessage = "Comfort rating must be between 1 and 5 stars.")]
        public int ComfortRating { get; set; } = 5;

        [Range(1, 5, ErrorMessage = "Safety rating must be between 1 and 5 stars.")]
        public int SafetyRating { get; set; } = 5;

        [Range(1, 5, ErrorMessage = "Personalized experience rating must be between 1 and 5 stars.")]
        public int PersonalizedRating { get; set; } = 5;

        // Overall rating (if not provided, calculated automatically from criteria average)
        public int? Rating { get; set; }

        public string? Comment { get; set; }

        [Required(ErrorMessage = "Please enter your name.")]
        public string? AuthorName { get; set; }
        public string? City { get; set; }
    }
}
