using Limousine.Core.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json;
using System.Threading.Tasks;

namespace Limousine.Infrastracture.Data.Seed
{
    /// <summary>
    /// Add-only seed for the public website sections and services (EN/FR).
    /// Safe to run on every startup: a category is matched by Name and a service by Slug.
    /// Anything that already exists is left untouched, so admin edits are never overwritten.
    /// No delete/truncate anywhere.
    /// </summary>
    public static class ServiceContentSeed
    {
        private sealed record Tr(string Name, string Description, string? PageContent = null, string? ButtonText = null);
        private sealed record Svc(string Slug, string Image, string[]? Gallery, Tr En, Tr Fr);
        private sealed record Cat(string Name, string Image, Tr En, Tr Fr, Svc[] Services);

        // The "...Desc" texts in the i18n files end with "..." (teasers). The short description
        // must be a complete sentence, so the trailing dots are replaced by one full stop.
        private static string D(string s) => s.TrimEnd('.', '\u2026', ' ') + ".";

        private static string[] G(params string[] images) => images;

        private static IEnumerable<Cat> Data()
        {
            yield return new Cat(
                "Airport Transfers", "assets/menu/airport.jpg",
                new Tr("Airport Transfers", "Private luxury ride to and from the airport, and everywhere you need to go."),
                new Tr("Transferts aéroport", "Un trajet privé de luxe vers et depuis l'aéroport, et partout où vous devez aller."),
                new[]
                {
                    new Svc("airport-pickup", "assets/menu/airport-pickup.jpg", null,
                        new Tr("Airport Pickup",
                            D("Your chauffeur is waiting for you at arrivals when your flight lands..."),
                            "Your chauffeur is waiting for you at arrivals when your flight lands. We track your flight in case of delays, help you with your luggage, and drive you straight to your destination in a comfortable luxury vehicle. No queues, no hunting for a taxi, just a smooth arrival with OUDY."),
                        new Tr("Accueil aéroport",
                            D("Votre chauffeur vous attend à l'arrivée dès l'atterrissage de votre vol..."),
                            "Votre chauffeur vous attend à l'arrivée dès l'atterrissage de votre vol. Nous suivons votre vol en cas de retard, nous vous aidons avec vos bagages, puis nous vous conduisons directement à votre destination dans un véhicule de luxe confortable. Pas de files d'attente, pas de taxi à chercher, juste une arrivée fluide avec OUDY.")),

                    new Svc("airport-dropoff", "assets/menu/airport-dropoff.jpg", null,
                        new Tr("Airport Drop-off",
                            D("A private ride from your door to the terminal, on time and without stress..."),
                            "A private ride from your door to the terminal, on time and without stress. OUDY's chauffeur arrives at the agreed time, loads your luggage, and drives you to the airport in comfort, so you reach your terminal relaxed and with time to spare."),
                        new Tr("Transfert vers l'aéroport",
                            D("Un trajet privé de votre porte jusqu'au terminal, à l'heure et sans stress..."),
                            "Un trajet privé de votre porte jusqu'au terminal, à l'heure et sans stress. Le chauffeur OUDY arrive à l'heure convenue, charge vos bagages et vous conduit à l'aéroport en tout confort, pour que vous arriviez détendu et avec de l'avance."))
                });

            yield return new Cat(
                "Private City Experiences", "assets/menu/city.jpg",
                new Tr("Private City Experiences", "Discover Montreal. Experience the Vibe. Travel in Luxury."),
                new Tr("Expériences urbaines privées", "Découvrez Montréal. Vivez l'ambiance. Voyagez dans le luxe."),
                new[]
                {
                    new Svc("montreal-city-tour", "assets/menu/montreal.jpg", null,
                        new Tr("Montréal City Tour",
                            "Take a private tour of Montréal's landmarks and hidden gems in comfort with your own chauffeur.",
                            null, "Explore the tours"),
                        new Tr("Visite de la ville de Montréal",
                            "Faites une visite privée des sites emblématiques et des trésors cachés de Montréal, en tout confort avec votre chauffeur.",
                            null, "Découvrir la visite"))
                });

            yield return new Cat(
                "City-to-City Transfers", "assets/menu/city-to-city.jpg",
                new Tr("City-to-City Transfers", "Your Destination. Our Commitment to Excellence."),
                new Tr("Transferts entre villes", "Votre destination. Notre engagement envers l'excellence."),
                new[]
                {
                    new Svc("montreal-to-ottawa", "assets/menu/Ottawa.jpg",
                        G("assets/menu/Ottawa.jpg", "assets/menu/Ottawa-1.jpg", "assets/menu/Ottawa-2.jpg", "assets/menu/Ottawa-3.jpg"),
                        new Tr("Montréal to Ottawa",
                            D("Private ride from Montréal to Ottawa, in comfort and safety with a professional chauffeur..."),
                            "Private ride from Montréal to Ottawa, in comfort and safety with a professional chauffeur. He picks you up at your door and takes you to your destination in a comfortable vehicle."),
                        new Tr("De Montréal à Ottawa",
                            D("Un trajet privé de Montréal à Ottawa, en tout confort et en toute sécurité avec un chauffeur professionnel..."),
                            "Un trajet privé de Montréal à Ottawa, en tout confort et en toute sécurité avec un chauffeur professionnel. Il vous prend à votre porte et vous conduit à destination dans un véhicule confortable.")),

                    new Svc("montreal-to-quebec-city", "assets/menu/quebec-city.jpg",
                        G("assets/menu/quebec-city.jpg", "assets/menu/quebec-1.jpg", "assets/menu/quebec-2.jpg", "assets/menu/quebec-3.jpg"),
                        new Tr("Montréal to Québec City",
                            D("Travel from Montréal to Québec City in a luxury vehicle, while your chauffeur handles the road from start to finish..."),
                            "Travel from Montréal to Québec City in a luxury vehicle, while your chauffeur handles the road from start to finish. Relax and enjoy your time until you arrive."),
                        new Tr("De Montréal à Québec",
                            D("Voyagez de Montréal à Québec dans un véhicule de luxe, pendant que votre chauffeur s'occupe de la route du début à la fin..."),
                            "Voyagez de Montréal à Québec dans un véhicule de luxe, pendant que votre chauffeur s'occupe de la route du début à la fin. Détendez-vous et profitez de votre temps jusqu'à l'arrivée.")),

                    new Svc("montreal-to-mont-tremblant", "assets/menu/mont-tremblant.jpg",
                        G("assets/menu/mont-tremblant.jpg", "assets/menu/monttremblant-1.jpg", "assets/menu/monttremblant-2.jpg", "assets/menu/monttremblant-3.jpg"),
                        new Tr("Montréal to Mont-Tremblant",
                            D("Heading to Mont-Tremblant? We take you there from Montréal smoothly and comfortably, from your door to your destination..."),
                            "Heading to Mont-Tremblant? We take you there from Montréal smoothly and comfortably, from your door to your destination. A professional chauffeur and a comfortable vehicle are waiting for you."),
                        new Tr("De Montréal à Mont-Tremblant",
                            D("Direction Mont-Tremblant ? Nous vous y conduisons depuis Montréal en douceur et en confort, de votre porte à votre destination..."),
                            "Direction Mont-Tremblant ? Nous vous y conduisons depuis Montréal en douceur et en confort, de votre porte à votre destination. Un chauffeur professionnel et un véhicule confortable vous attendent.")),

                    new Svc("montreal-to-toronto", "assets/menu/toronto.jpg",
                        G("assets/menu/toronto.jpg", "assets/menu/toronto-1.jpg", "assets/menu/toronto-2.jpg", "assets/menu/toronto-3.jpg"),
                        new Tr("Montréal to Toronto",
                            D("A long journey from Montréal to Toronto, made comfortable in a spacious vehicle with a private chauffeur..."),
                            "A long journey from Montréal to Toronto, made comfortable in a spacious vehicle with a private chauffeur. You have the space to work or rest all the way."),
                        new Tr("De Montréal à Toronto",
                            D("Un long trajet de Montréal à Toronto, rendu confortable dans un véhicule spacieux avec chauffeur privé..."),
                            "Un long trajet de Montréal à Toronto, rendu confortable dans un véhicule spacieux avec chauffeur privé. Vous avez l'espace pour travailler ou vous reposer tout au long du chemin.")),

                    new Svc("other-city", "assets/menu/other-city.jpg",
                        G("assets/menu/other-city.jpg", "assets/menu/other-1.jpg", "assets/menu/other-2.jpg", "assets/menu/other-3.jpg"),
                        new Tr("Other City",
                            D("Traveling to a different city? Tell us where you are going and we will arrange your ride from Montréal..."),
                            "Traveling to a different city? Tell us where you are going and we will arrange your ride from Montréal. A professional chauffeur and a comfortable vehicle are waiting for you."),
                        new Tr("Autre ville",
                            D("Vous voyagez vers une autre ville ? Dites-nous où vous allez et nous organiserons votre trajet depuis Montréal..."),
                            "Vous voyagez vers une autre ville ? Dites-nous où vous allez et nous organiserons votre trajet depuis Montréal. Un chauffeur professionnel et un véhicule confortable vous attendent."))
                });

            yield return new Cat(
                "Private Chauffeur", "assets/menu/private-chauffeur.jpg",
                new Tr("Private Chauffeur", "Your own chauffeur for weddings, events and long days, with you every step of the way."),
                new Tr("Chauffeur privé", "Votre propre chauffeur pour mariages, événements et longues journées, à vos côtés à chaque étape."),
                new[]
                {
                    new Svc("weddings", "assets/menu/wedding.jpg", null,
                        new Tr("Weddings",
                            D("Make an unforgettable arrival, with an elegant chauffeur and an impeccable vehicle for the most beautiful day of your life..."),
                            "Make an unforgettable arrival, with an elegant chauffeur and an impeccable vehicle for the most beautiful day of your life. We take care of every detail of your transportation so your day stays calm and well organized."),
                        new Tr("Mariages",
                            D("Faites une arrivée inoubliable, avec un chauffeur élégant et un véhicule impeccable pour le plus beau jour de votre vie..."),
                            "Faites une arrivée inoubliable, avec un chauffeur élégant et un véhicule impeccable pour le plus beau jour de votre vie. Nous nous occupons de chaque détail de votre transport pour que votre journée reste calme et bien organisée.")),

                    new Svc("graduations", "assets/menu/graduations.jpg", null,
                        new Tr("Graduations",
                            D("Celebrate your success in style, with a private chauffeur taking you and your family to the ceremony and then to the celebration..."),
                            "Celebrate your success in style, with a private chauffeur taking you and your family to the ceremony and then to the celebration. You arrive relaxed and on time."),
                        new Tr("Remises de diplômes",
                            D("Célébrez votre réussite avec style, avec un chauffeur privé qui vous conduit, vous et votre famille, à la cérémonie puis à la fête..."),
                            "Célébrez votre réussite avec style, avec un chauffeur privé qui vous conduit, vous et votre famille, à la cérémonie puis à la fête. Vous arrivez détendu et à l'heure.")),

                    new Svc("events-parties", "assets/menu/events-parties.jpg", null,
                        new Tr("Events & Parties",
                            D("Enjoy your evening without thinking about the road, as your chauffeur takes you there and brings you back safely..."),
                            "Enjoy your evening without thinking about the road, as your chauffeur takes you there and brings you back safely. You go and return in complete comfort, from your door to your door."),
                        new Tr("Événements et fêtes",
                            D("Profitez de votre soirée sans penser à la route, car votre chauffeur vous emmène et vous ramène en toute sécurité..."),
                            "Profitez de votre soirée sans penser à la route, car votre chauffeur vous emmène et vous ramène en toute sécurité. Vous partez et revenez en tout confort, de votre porte à votre porte.")),

                    new Svc("shopping-errands", "assets/menu/shopping-errands.jpg", null,
                        new Tr("Shopping & Personal Errands",
                            D("Shop at your own pace, while your chauffeur waits for you, carries your bags and drives you from one stop to the next..."),
                            "Shop at your own pace, while your chauffeur waits for you, carries your bags and drives you from one stop to the next. You get your errands done in less time and with less effort."),
                        new Tr("Magasinage et courses personnelles",
                            D("Magasinez à votre rythme, pendant que votre chauffeur vous attend, porte vos sacs et vous conduit d'un arrêt à l'autre..."),
                            "Magasinez à votre rythme, pendant que votre chauffeur vous attend, porte vos sacs et vous conduit d'un arrêt à l'autre. Vous faites vos courses en moins de temps et avec moins d'efforts.")),

                    new Svc("hourly-chauffeur", "assets/menu/business-hourly.jpg", null,
                        new Tr("Hourly Chauffeur Service",
                            D("A chauffeur at your disposal for your meetings, site visits and full business days, with a flexible schedule that suits you..."),
                            "A chauffeur at your disposal for your meetings, site visits and full business days, with a flexible schedule that suits you. You move between appointments without worrying about driving or finding parking."),
                        new Tr("Chauffeur à l'heure",
                            D("Un chauffeur à votre disposition pour vos réunions, visites de chantier et journées d'affaires complètes, avec un horaire flexible qui vous convient..."),
                            "Un chauffeur à votre disposition pour vos réunions, visites de chantier et journées d'affaires complètes, avec un horaire flexible qui vous convient. Vous passez d'un rendez-vous à l'autre sans vous soucier de la conduite ni du stationnement."))
                });
        }

        public static async Task SeedAsync(AppDbContext context, ILogger logger)
        {
            int catOrder = 0;
            foreach (var c in Data())
            {
                catOrder++;

                var cat = await context.Categories.FirstOrDefaultAsync(x => x.Name == c.Name);
                if (cat == null)
                {
                    cat = new Category
                    {
                        Name = c.Name,
                        Description = c.En.Description,
                        ImageUrl = c.Image,
                        IsActive = true,
                        DisplayOrder = catOrder,
                        CreatedAt = DateTime.UtcNow
                    };
                    context.Categories.Add(cat);
                    await context.SaveChangesAsync();
                    logger.LogInformation("Seeded category '{Name}'", c.Name);
                }

                await EnsureCategoryTranslationAsync(context, cat.Id, "en", c.En);
                await EnsureCategoryTranslationAsync(context, cat.Id, "fr", c.Fr);

                int order = 0;
                foreach (var s in c.Services)
                {
                    order++;

                    // Already there (maybe edited by the admin): never touch it.
                    if (await context.Services.AnyAsync(x => x.Slug == s.Slug)) continue;

                    context.Services.Add(new Service
                    {
                        Name = s.En.Name,
                        Description = s.En.Description,
                        ImageUrl = s.Image,
                        Slug = s.Slug,
                        GalleryJson = s.Gallery == null ? null : JsonSerializer.Serialize(s.Gallery),
                        Price = null,
                        IsActive = true,
                        AllowVehicleSelection = true,
                        DisplayOrder = order,
                        CreatedAt = DateTime.UtcNow,
                        CategoryId = cat.Id,
                        Translations = new List<ServiceTranslation>
                        {
                            new() { LanguageCode = "en", Name = s.En.Name, Description = s.En.Description, PageContent = s.En.PageContent, ButtonText = s.En.ButtonText },
                            new() { LanguageCode = "fr", Name = s.Fr.Name, Description = s.Fr.Description, PageContent = s.Fr.PageContent, ButtonText = s.Fr.ButtonText }
                        }
                    });
                    logger.LogInformation("Seeded service '{Slug}'", s.Slug);
                }

                await context.SaveChangesAsync();
            }
        }

        private static async Task EnsureCategoryTranslationAsync(AppDbContext context, int categoryId, string lang, Tr t)
        {
            if (await context.CategoryTranslations.AnyAsync(x => x.CategoryId == categoryId && x.LanguageCode == lang)) return;

            context.CategoryTranslations.Add(new CategoryTranslation
            {
                CategoryId = categoryId,
                LanguageCode = lang,
                Name = t.Name,
                Description = t.Description
            });
            await context.SaveChangesAsync();
        }
    }
}
