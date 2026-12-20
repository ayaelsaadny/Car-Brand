using Limousine.Core.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Limousine.Infrastracture.Data.Config
{
    public class ChatFaqConfiguration : IEntityTypeConfiguration<ChatFaq>
    {
        public void Configure(EntityTypeBuilder<ChatFaq> builder)
        {
            builder.ToTable("ChatFaqs");
            builder.HasKey(f => f.Id);

            builder.Property(f => f.Category).HasMaxLength(50);
            builder.Property(f => f.QuestionEn).IsRequired().HasMaxLength(300);
            builder.Property(f => f.QuestionFr).HasMaxLength(300);
            builder.Property(f => f.AnswerEn).IsRequired().HasMaxLength(2000);
            builder.Property(f => f.AnswerFr).HasMaxLength(2000);

            builder.HasIndex(f => new { f.IsActive, f.DisplayOrder });
        }
    }
}