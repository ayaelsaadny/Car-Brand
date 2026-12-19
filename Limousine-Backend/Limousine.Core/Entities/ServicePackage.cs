using System.Collections.Generic;

namespace Limousine.Core.Entities
{
    public class ServicePackage : BaseEntitiy
    {
        public int ServiceId { get; set; }
        public Service Service { get; set; } = null!;
        public int DurationHours { get; set; }
        public int DisplayOrder { get; set; }
        public bool IsActive { get; set; } = true;
        public string? ImageUrl { get; set; }
        /// <summary>More photos of the package: a JSON array of image urls</summary>
        public string? GalleryJson { get; set; }
        public ICollection<ServicePackageTranslation> Translations { get; set; } = new List<ServicePackageTranslation>();
    }
}
