using Limousine.Core.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Limousine.Infrastracture.Data.Config
{
    public class ChatConversationConfiguration : IEntityTypeConfiguration<ChatConversation>
    {
        public void Configure(EntityTypeBuilder<ChatConversation> builder)
        {
            builder.HasKey(c => c.Id);
            builder.HasIndex(c => c.PublicId).IsUnique();
            builder.HasIndex(c => new { c.Status, c.LastMessageAt });

            builder.Property(c => c.AccessToken).IsRequired().HasMaxLength(100);
            builder.Property(c => c.Language).IsRequired().HasMaxLength(5);
            builder.Property(c => c.HandoffReason).HasMaxLength(50);
            builder.Property(c => c.AssignedAdminName).HasMaxLength(150);
            builder.Property(c => c.Status).HasConversion<int>();
        }
    }

    public class ChatMessageConfiguration : IEntityTypeConfiguration<ChatMessage>
    {
        public void Configure(EntityTypeBuilder<ChatMessage> builder)
        {
            builder.HasKey(m => m.Id);
            builder.Property(m => m.Content).IsRequired().HasMaxLength(4000);
            builder.Property(m => m.Sender).HasConversion<int>();
            builder.HasIndex(m => new { m.ConversationId, m.CreatedAt });

            builder.HasOne(m => m.Conversation)
                .WithMany(c => c.Messages)
                .HasForeignKey(m => m.ConversationId)
                .OnDelete(DeleteBehavior.Cascade);
        }
    }
}
