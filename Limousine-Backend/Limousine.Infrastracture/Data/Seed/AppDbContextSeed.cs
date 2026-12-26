using Limousine.Core.Entities;
using Limousine.Core.Enums;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using System;
using System.Collections.Generic;
using System.Security.Cryptography;
using System.Text;
using System.Threading.Tasks;

namespace Limousine.Infrastracture.Data.Seed
{
    public static class AppDbContextSeed
    {
        public static async Task SeedAsync(AppDbContext context, ILogger logger, string? adminPassword = null)

        {
            try
            {
                // Apply pending EF migrations (replaces EnsureCreated)
                await context.Database.MigrateAsync();

                // Seed initial approved reviews if empty
                if (!await context.Reviews.AnyAsync())
                {
                    logger.LogInformation("Seeding initial approved customer reviews...");
                    var sampleReviews = new List<Review>
                    {
                        new() { AuthorName = "Anna M.", City = "Vancouver", Rating = 5, Comment = "The most reliable luxury chauffeur service we've used in North America. Unmatched punctuality and spotless vehicles.", IsApproved = true, CreatedAt = DateTime.UtcNow.AddDays(-25) },
                        new() { AuthorName = "George D.", City = "Boston", Rating = 5, Comment = "Airport transfer was completely seamless. The driver was waiting ahead of time and assisted with luggage.", IsApproved = true, CreatedAt = DateTime.UtcNow.AddDays(-20) },
                        new() { AuthorName = "Olivia W.", City = "London", Rating = 5, Comment = "VIP service of the highest tier. Immaculate Mercedes S-Class and total discretion. Highly recommended.", IsApproved = true, CreatedAt = DateTime.UtcNow.AddDays(-15) },
                        new() { AuthorName = "Karim S.", City = "Dubai", Rating = 5, Comment = "Exceptional corporate travel service for our executive team during international conferences.", IsApproved = true, CreatedAt = DateTime.UtcNow.AddDays(-10) },
                        new() { AuthorName = "Sophie L.", City = "Paris", Rating = 5, Comment = "A truly royal experience for our wedding celebration. Professional, elegant, and attentive to every detail.", IsApproved = true, CreatedAt = DateTime.UtcNow.AddDays(-5) }
                    };
                    await context.Reviews.AddRangeAsync(sampleReviews);
                    await context.SaveChangesAsync();
                }

                // 1. Seed Admin Account (the password comes from configuration: Admin:Password)
                var adminEmail = "admin@admin.com";
                var adminUser = await context.ApplicationUsers.FirstOrDefaultAsync(u => u.Email == adminEmail);
                if (adminUser == null)
                {
                    if (string.IsNullOrWhiteSpace(adminPassword) || adminPassword.Length < 12 || adminPassword == "admin123")
                    {
                        logger.LogWarning("Admin account NOT created: set a strong 'Admin:Password' (12+ characters) in user-secrets or environment variables.");
                    }
                    else
                    {
                        logger.LogInformation("Seeding default Admin account (admin@admin.com)...");
                        adminUser = new ApplicationUser
                        {
                            FullName = "System Administrator",
                            Email = adminEmail,
                            PasswordHash = HashPassword(adminPassword),
                            PhoneNumber = "+1234567890",
                            Role = UserRole.Admin,
                            IsActive = true,
                            CreatedAt = DateTime.UtcNow
                        };

                        await context.ApplicationUsers.AddAsync(adminUser);
                        await context.SaveChangesAsync();

                        var adminCustomer = await context.Customers.FirstOrDefaultAsync(c => c.UserId == adminUser.Id);
                        if (adminCustomer == null)
                        {
                            adminCustomer = new Customer
                            {
                                UserId = adminUser.Id,
                                FirstName = "System",
                                LastName = "Administrator",
                                Email = adminUser.Email,
                                PhoneNumber = adminUser.PhoneNumber ?? "+1234567890",
                                Address = "Headquarters",
                                CreatedAt = DateTime.UtcNow
                            };

                            await context.Customers.AddAsync(adminCustomer);
                            await context.SaveChangesAsync();
                        }
                    }
                }

                // 2. Seed One or More Active Categories
                if (!await context.Categories.AnyAsync())
                {
                    logger.LogInformation("Seeding initial Categories...");
                    var categories = new List<Category>
                    {
                        new Category
                        {
                            Name = "Airport Transfer",
                            Description = "Punctual, stress-free transfers to and from international and private airports.",
                            ImageUrl = "/images/categories/airport-transfer.jpg",
                            IsActive = true,
                            CreatedAt = DateTime.UtcNow
                        },
                        new Category
                        {
                            Name = "Corporate Travel",
                            Description = "Executive transportation for business meetings, conferences, and roadshows.",
                            ImageUrl = "/images/categories/corporate-travel.jpg",
                            IsActive = true,
                            CreatedAt = DateTime.UtcNow
                        },
                        new Category
                        {
                            Name = "Special Events & VIP",
                            Description = "Luxury chauffeur service for galas, weddings, and exclusive private celebrations.",
                            ImageUrl = "/images/categories/special-events.jpg",
                            IsActive = true,
                            CreatedAt = DateTime.UtcNow
                        }
                    };

                    await context.Categories.AddRangeAsync(categories);
                    await context.SaveChangesAsync();
                }

                // 3. Seed One or More Active Services
                if (!await context.Services.AnyAsync())
                {
                    logger.LogInformation("Seeding initial Services...");
                    var airportCategory = await context.Categories.FirstOrDefaultAsync(c => c.Name == "Airport Transfer");
                    var corporateCategory = await context.Categories.FirstOrDefaultAsync(c => c.Name == "Corporate Travel");

                    var services = new List<Service>();

                    if (airportCategory != null)
                    {
                        services.Add(new Service
                        {
                            Name = "VIP Airport Meet & Greet",
                            Description = "Premium curb-side or gate meet-and-greet with flight tracking and luggage assistance.",
                            ImageUrl = "/images/services/airport-vip.jpg",
                            Price = 150.00m,
                            IsActive = true,
                            CategoryId = airportCategory.Id,
                            CreatedAt = DateTime.UtcNow
                        });
                    }

                    if (corporateCategory != null)
                    {
                        services.Add(new Service
                        {
                            Name = "Executive Hourly Chauffeur",
                            Description = "Dedicated executive chauffeur by the hour for seamless point-to-point business travel.",
                            ImageUrl = "/images/services/hourly-chauffeur.jpg",
                            Price = 120.00m,
                            IsActive = true,
                            CategoryId = corporateCategory.Id,
                            CreatedAt = DateTime.UtcNow
                        });
                    }

                    if (services.Count > 0)
                    {
                        await context.Services.AddRangeAsync(services);
                        await context.SaveChangesAsync();
                    }
                }

                // 4. Seed One Active Default Vehicle
                if (!await context.Vehicles.AnyAsync())
                {
                    logger.LogInformation("Seeding initial active Default Vehicle...");
                    var defaultVehicle = new Vehicle
                    {
                        Name = "Mercedes-Benz S-Class",
                        Make = "Mercedes-Benz",
                        Model = "S 580",
                        Year = 2024,
                        LicensePlate = "LIM-7001",
                        Color = "Obsidian Black",
                        PassengerCapacity = 4,
                        LuggageCapacity = 3,
                        PricePerHour = 150.00m,
                        PricePerKm = 3.50m,
                        Features = "Burmester 3D Surround Sound, Rear-Seat Executive Package, Panoramic Sunroof, Privacy Glass, High-Speed Wi-Fi, Chilled Refreshments",
                        IsActive = true,
                        IsDefault = true,
                        CreatedAt = DateTime.UtcNow,
                        Images = new List<VehicleImage>
                        {
                            new VehicleImage
                            {
                                ImageUrl = "/images/vehicles/mercedes-s-class-main.jpg",
                                IsPrimary = true,
                                DisplayOrder = 1,
                                CreatedAt = DateTime.UtcNow
                            },
                            new VehicleImage
                            {
                                ImageUrl = "/images/vehicles/mercedes-s-class-interior.jpg",
                                IsPrimary = false,
                                DisplayOrder = 2,
                                CreatedAt = DateTime.UtcNow
                            }
                        }
                    };

                    await context.Vehicles.AddAsync(defaultVehicle);
                    await context.SaveChangesAsync();
                }

// 4c. Seed the five fleet vehicles
var fleet = new[]
{
    (Name: "Chevrolet Suburban", Make: "Chevrolet", Model: "Suburban", Plate: "LIM-7002", Image: "chevrolet-suburban-main.jpg", IsDefault: true),
    (Name: "Kia EV9", Make: "Kia", Model: "EV9", Plate: "LIM-7003", Image: "kia-ev9-main.jpg", IsDefault: false),
    (Name: "Cadillac Lyriq", Make: "Cadillac", Model: "Lyriq", Plate: "LIM-7004", Image: "cadillac-lyriq-main.jpg", IsDefault: false),
    (Name: "Cadillac Vistiq", Make: "Cadillac", Model: "Vistiq", Plate: "LIM-7005", Image: "cadillac-vistiq-main.jpg", IsDefault: false),
    (Name: "Cadillac Escalade", Make: "Cadillac", Model: "Escalade", Plate: "LIM-7006", Image: "cadillac-escalade-main.jpg", IsDefault: false)
};

// Make Chevrolet Suburban the only default vehicle
var existingVehicles = await context.Vehicles.ToListAsync();
foreach (var vehicle in existingVehicles)
{
    vehicle.IsDefault = false;
}

foreach (var f in fleet)
{
    var vehicle = await context.Vehicles
        .FirstOrDefaultAsync(v => v.LicensePlate == f.Plate);

    if (vehicle == null)
    {
        vehicle = new Vehicle
        {
            Name = f.Name,
            Make = f.Make,
            Model = f.Model,
            Year = 2025,
            LicensePlate = f.Plate,
            PricePerHour = 0m,
            IsActive = true,
            CreatedAt = DateTime.UtcNow
        };

        vehicle.Images.Add(new VehicleImage
        {
            ImageUrl = "/images/vehicles/" + f.Image,
            IsPrimary = true,
            DisplayOrder = 1,
            CreatedAt = DateTime.UtcNow
        });

        await context.Vehicles.AddAsync(vehicle);
    }

    vehicle.IsDefault = f.IsDefault;
}

await context.SaveChangesAsync();


                // 5. Seed Website Settings
                if (!await context.WebsiteSettings.AnyAsync())
                {
                    logger.LogInformation("Seeding initial Website Settings...");
                    var defaultVehicle = await context.Vehicles.FirstOrDefaultAsync(v => v.IsDefault);

                    var settings = new List<WebsiteSetting>
                    {
                        new WebsiteSetting { Key = "CompanyName", Value = "OUDY Executive Fleet", Description = "Company business title", Group = "General" },
                        new WebsiteSetting { Key = "ContactEmail", Value = "info@oudylimousine.com", Description = "Primary support email address", Group = "Contact" },
                        new WebsiteSetting { Key = "BookingNotificationEmail", Value = "info@oudylimousine.com", Description = "Site owner email(s) notified on every new booking (comma-separated)", Group = "Contact" },
                        new WebsiteSetting { Key = "AdminPortalBaseUrl", Value = "https://oudylimousine.com", Description = "Base URL of the Admin Portal used in booking notification email links", Group = "General" },
                        new WebsiteSetting { Key = "ContactPhone", Value = "+1 438 989 1189", Description = "24/7 Dispatch phone line", Group = "Contact" },
                        new WebsiteSetting { Key = "Currency", Value = "SAR", Description = "Base billing currency", Group = "Billing" },
                        new WebsiteSetting { Key = "DefaultVehicleId", Value = defaultVehicle?.Id.ToString() ?? "1", Description = "System default vehicle ID for single-vehicle operations", Group = "Booking" }
                    };

                    await context.WebsiteSettings.AddRangeAsync(settings);
                    await context.SaveChangesAsync();
                }
                else
                {
                    var existingSettings = await context.WebsiteSettings.ToListAsync();
                    var legacyUpdates = false;
                    foreach (var s in existingSettings)
                    {
                        if (s.Key == "CompanyName" && s.Value == "Premier Limousine Luxury Fleet")
                        {
                            s.Value = "OUDY Executive Fleet";
                            s.UpdatedAt = DateTime.UtcNow;
                            legacyUpdates = true;
                        }
                        else if (s.Key == "ContactEmail" && (s.Value == "support@limousine.com" || string.Equals(s.Value, "Mo.waheed80@gmail.com", StringComparison.OrdinalIgnoreCase)))
                        {
                            s.Value = "info@oudylimousine.com";
                            s.UpdatedAt = DateTime.UtcNow;
                            legacyUpdates = true;
                        }
                        else if (s.Key == "ContactPhone" && s.Value == "+1 (800) 555-0199")
                        {
                            s.Value = "+1 438 989 1189";
                            s.UpdatedAt = DateTime.UtcNow;
                            legacyUpdates = true;
                        }
                        else if (s.Key == "AdminPortalBaseUrl" && string.Equals(s.Value?.TrimEnd('/'), "http://localhost:4200", StringComparison.OrdinalIgnoreCase))
                        {
                            s.Value = "https://oudylimousine.com";
                            s.UpdatedAt = DateTime.UtcNow;
                            legacyUpdates = true;
                        }
                    }
                    if (legacyUpdates)
                    {
                        await context.SaveChangesAsync();
                    }

                    if (!existingSettings.Any(s => s.Key == "BookingNotificationEmail"))
                    {
                        await context.WebsiteSettings.AddAsync(new WebsiteSetting
                        {
                            Key = "BookingNotificationEmail",
                            Value = "info@oudylimousine.com",
                            Description = "Site owner email(s) notified on every new booking (comma-separated)",
                            Group = "Contact"
                        });
                        await context.SaveChangesAsync();
                    }

                    if (!existingSettings.Any(s => s.Key == "AdminPortalBaseUrl"))
                    {
                        await context.WebsiteSettings.AddAsync(new WebsiteSetting
                        {
                            Key = "AdminPortalBaseUrl",
                            Value = "https://oudylimousine.com",
                            Description = "Base URL of the Admin Portal used in booking notification email links",
                            Group = "General"
                        });
                        await context.SaveChangesAsync();
                    }
                }

                // 5b. Add-only: contact keys used by the website (adds only what is missing, never overwrites)
                var requiredContactSettings = new[]
                {
    new WebsiteSetting { Key = "WhatsAppNumber", Value = "12638999998", Description = "WhatsApp number, country code + digits only (no + or spaces)", Group = "Contact" }
};

                foreach (var required in requiredContactSettings)
                {
                    if (!await context.WebsiteSettings.AnyAsync(s => s.Key == required.Key))
                    {
                        context.WebsiteSettings.Add(required);
                    }
                }
                await context.SaveChangesAsync();

                // 4b. Add-only seed for the public website sections and services
                await ServiceContentSeed.SeedAsync(context, logger);

            // 5. Seed Category & Service Translations (en & fr)
                var allCategories = await context.Categories.ToListAsync();
                foreach (var cat in allCategories)
                {
                    if (!await context.CategoryTranslations.AnyAsync(t => t.CategoryId == cat.Id && t.LanguageCode == "en"))
                    {
                        await context.CategoryTranslations.AddAsync(new CategoryTranslation
                        {
                            CategoryId = cat.Id,
                            LanguageCode = "en",
                            Name = cat.Name,
                            Description = cat.Description
                        });
                    }

                    if (!await context.CategoryTranslations.AnyAsync(t => t.CategoryId == cat.Id && t.LanguageCode == "fr"))
                    {
                        var frName = cat.Name switch
                        {
                            "Airport Transfer" => "Transfert Aéroport",
                            "Corporate Travel" => "Voyages d'Affaires",
                            "Special Events & VIP" => "Événements Spéciaux et VIP",
                            "Corporate Transportation" => "Transport Corporatif",
                            _ => cat.Name
                        };
                        var frDesc = cat.Description switch
                        {
                            "Punctual, stress-free transfers to and from international and private airports." => "Transferts ponctuels et sereins depuis et vers les aéroports internationaux et privés.",
                            "Executive transportation for business meetings, conferences, and roadshows." => "Transport exécutif pour réunions d'affaires, conférences et tournées professionnelles.",
                            "Luxury chauffeur service for galas, weddings, and exclusive private celebrations." => "Service de chauffeur de luxe pour galas, mariages et réceptions privées exclusives.",
                            _ => cat.Description
                        };

                        await context.CategoryTranslations.AddAsync(new CategoryTranslation
                        {
                            CategoryId = cat.Id,
                            LanguageCode = "fr",
                            Name = frName,
                            Description = frDesc
                        });
                    }

                    if (!await context.CategoryTranslations.AnyAsync(t => t.CategoryId == cat.Id && t.LanguageCode == "ar"))
                    {
                        var arName = cat.Name switch
                        {
                            "Airport Transfer" => "توصيل المطار",
                            "Corporate Travel" => "تنقلات رجال الأعمال",
                            "Special Events & VIP" => "المناسبات الخاصة وكبار الشخصيات",
                            "Corporate Transportation" => "النقل التنفيذي للشركات",
                            _ => cat.Name
                        };
                        var arDesc = cat.Description switch
                        {
                            "Punctual, stress-free transfers to and from international and private airports." => "رحلات دقيقة ومريحة من وإلى المطارات الدولية والخاصة.",
                            "Executive transportation for business meetings, conferences, and roadshows." => "خدمة نقل تنفيذية لاجتماعات الأعمال والمؤتمرات والجولات الرسمية.",
                            "Luxury chauffeur service for galas, weddings, and exclusive private celebrations." => "خدمة سائق خاص فاخرة للحفلات والمناسبات الخاصة وكبار الشخصيات.",
                            _ => cat.Description
                        };

                        await context.CategoryTranslations.AddAsync(new CategoryTranslation
                        {
                            CategoryId = cat.Id,
                            LanguageCode = "ar",
                            Name = arName,
                            Description = arDesc
                        });
                    }
                }
                await context.SaveChangesAsync();

                var allServices = await context.Services.ToListAsync();
                foreach (var srv in allServices)
                {
                    if (!await context.ServiceTranslations.AnyAsync(t => t.ServiceId == srv.Id && t.LanguageCode == "en"))
                    {
                        await context.ServiceTranslations.AddAsync(new ServiceTranslation
                        {
                            ServiceId = srv.Id,
                            LanguageCode = "en",
                            Name = srv.Name,
                            Description = srv.Description
                        });
                    }

                    if (!await context.ServiceTranslations.AnyAsync(t => t.ServiceId == srv.Id && t.LanguageCode == "fr"))
                    {
                        var frName = srv.Name switch
                        {
                            "VIP Airport Meet & Greet" => "Accueil VIP à l'Aéroport",
                            "Executive Hourly Chauffeur" => "Chauffeur Exécutif à l'Heure",
                            "Executive Boardroom Chauffeur" => "Chauffeur de Direction et Conseil",
                            _ => srv.Name
                        };
                        var frDesc = srv.Description switch
                        {
                            "Premium curb-side or gate meet-and-greet with flight tracking and luggage assistance." => "Accueil personnalisé au terminal ou en porte avec suivi des vols et prise en charge des bagages.",
                            "Dedicated executive chauffeur by the hour for seamless point-to-point business travel." => "Service de chauffeur privé dédié à l'heure pour vos déplacements professionnels sans interruption.",
                            "Dedicated discreet chauffeur service for VIP executives and corporate delegations." => "Service de chauffeur discret et haut de gamme pour cadres dirigeants et délégations d'affaires.",
                            _ => srv.Description
                        };

                        await context.ServiceTranslations.AddAsync(new ServiceTranslation
                        {
                            ServiceId = srv.Id,
                            LanguageCode = "fr",
                            Name = frName,
                            Description = frDesc
                        });
                    }

                    if (!await context.ServiceTranslations.AnyAsync(t => t.ServiceId == srv.Id && t.LanguageCode == "ar"))
                    {
                        var arName = srv.Name switch
                        {
                            "VIP Airport Meet & Greet" => "استقبال VIP في المطار",
                            "Executive Hourly Chauffeur" => "سائق تنفيذي بالساعة",
                            "Executive Boardroom Chauffeur" => "سائق تنفيذي لمجالس الإدارة",
                            _ => srv.Name
                        };
                        var arDesc = srv.Description switch
                        {
                            "Premium curb-side or gate meet-and-greet with flight tracking and luggage assistance." => "استقبال فاخر عند البوابة أو الصالة مع متابعة الرحلة والمساعدة في الأمتعة.",
                            "Dedicated executive chauffeur by the hour for seamless point-to-point business travel." => "سائق تنفيذي مخصص بالساعة لتنقلات الأعمال السلسة بين الوجهات.",
                            "Dedicated discreet chauffeur service for VIP executives and corporate delegations." => "خدمة سائق خاص بخصوصية عالية لكبار التنفيذيين والوفود الرسمية.",
                            _ => srv.Description
                        };

                        await context.ServiceTranslations.AddAsync(new ServiceTranslation
                        {
                            ServiceId = srv.Id,
                            LanguageCode = "ar",
                            Name = arName,
                            Description = arDesc
                        });
                    }
                }
                await context.SaveChangesAsync();
            }
            catch (Exception ex)
            {
                logger.LogError(ex, "An error occurred while seeding initial data to the database.");
                throw;
            }
        }

        public static string HashPassword(string password)
        {
            byte[] salt = RandomNumberGenerator.GetBytes(16);
            byte[] hash = Rfc2898DeriveBytes.Pbkdf2(
                Encoding.UTF8.GetBytes(password),
                salt,
                iterations: 100000,
                hashAlgorithm: HashAlgorithmName.SHA256,
                outputLength: 32);
            return $"{Convert.ToBase64String(salt)}.{Convert.ToBase64String(hash)}";
        }

        public static bool VerifyPassword(string password, string storedHash)
        {
            var parts = storedHash.Split('.');
            if (parts.Length != 2) return false;
            byte[] salt = Convert.FromBase64String(parts[0]);
            byte[] hash = Convert.FromBase64String(parts[1]);
            byte[] checkHash = Rfc2898DeriveBytes.Pbkdf2(
                Encoding.UTF8.GetBytes(password),
                salt,
                iterations: 100000,
                hashAlgorithm: HashAlgorithmName.SHA256,
                outputLength: 32);
            return CryptographicOperations.FixedTimeEquals(hash, checkHash);
        }
    }
}
