using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;

namespace Limousine.Application.DTOs
{
    public class PackageTranslationDto
    {
        [Required, StringLength(150)]
        public string Name { get; set; } = string.Empty;
        [StringLength(1000)]
        public string? Description { get; set; }
        public string? Content { get; set; }
    }

    public class ServicePackageDto
    {
        public int Id { get; set; }
        public int ServiceId { get; set; }
        public int DurationHours { get; set; }
        public int DisplayOrder { get; set; }
        public bool IsActive { get; set; }
        public string Name { get; set; } = string.Empty;
        public string? ImageUrl { get; set; }
        public string? GalleryJson { get; set; }
        public string? Description { get; set; }
        public string? Content { get; set; }
        public Dictionary<string, PackageTranslationDto> Translations { get; set; } = new();
    }

    public class SaveServicePackageDto
    {
        [Range(1, 24, ErrorMessage = "Duration must be between 1 and 24 hours")]
        public int DurationHours { get; set; }
        public int DisplayOrder { get; set; }
        public bool IsActive { get; set; } = true;
        /// <summary>Gallery urls. null = keep the current gallery, empty list = remove all photos</summary>
        public List<string>? Gallery { get; set; }
        [Required]
        public Dictionary<string, PackageTranslationDto> Translations { get; set; } = new();
    }
}
