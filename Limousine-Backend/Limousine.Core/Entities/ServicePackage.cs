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
        public ICollection<ServicePackageTranslation> Translations { get; set; } = new List<ServicePackageTranslation>();
    }
}
