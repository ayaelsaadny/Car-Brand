using Limousine.Core.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Limousine.Infrastracture.Data.Config
{
    public class ServicePackageConfiguration : IEntityTypeConfiguration<ServicePackage>
    {
        public void Configure(EntityTypeBuilder<ServicePackage> builder)
        {
            builder.HasKey(p => p.Id);
            builder.HasOne(p => p.Service)
                .WithMany()
                .HasForeignKey(p => p.ServiceId)
                .OnDelete(DeleteBehavior.Cascade);
        }
    }

    public class ServicePackageTranslationConfiguration : IEntityTypeConfiguration<ServicePackageTranslation>
    {
        public void Configure(EntityTypeBuilder<ServicePackageTranslation> builder)
        {
            builder.HasKey(t => t.Id);
            builder.Property(t => t.LanguageCode).IsRequired().HasMaxLength(10);
            builder.Property(t => t.Name).IsRequired().HasMaxLength(150);
            builder.Property(t => t.Description).HasMaxLength(1000);
            builder.HasIndex(t => new { t.ServicePackageId, t.LanguageCode }).IsUnique();
            builder.HasOne(t => t.ServicePackage)
                .WithMany(p => p.Translations)
                .HasForeignKey(t => t.ServicePackageId)
                .OnDelete(DeleteBehavior.Cascade);
        }
    }
}
