using Limousine.Core.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Limousine.Infrastracture.Data.Configurations
{
    /// <summary>
    /// One invitation link can produce one review only, enforced by the database.
    /// Reviews without an invitation (NULL) are not affected.
    /// </summary>
    public class ReviewUniqueInvitationConfiguration : IEntityTypeConfiguration<Review>
    {
        public void Configure(EntityTypeBuilder<Review> builder)
        {
            builder.HasIndex(r => r.ReviewInvitationId)
                   .IsUnique();
        }
    }
}