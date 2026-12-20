namespace Limousine.Core.Entities
{
    public class ServicePackageTranslation : BaseEntitiy
    {
        public int ServicePackageId { get; set; }
        public ServicePackage ServicePackage { get; set; } = null!;
        public string LanguageCode { get; set; } = string.Empty; // "en" or "fr"
        public string Name { get; set; } = string.Empty;
        public string? Description { get; set; }
        public string? Content { get; set; } // stops and what is included
    }
}
