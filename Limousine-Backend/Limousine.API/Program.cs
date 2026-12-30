using Microsoft.AspNetCore.HttpOverrides;
using Limousine.API;
using Limousine.API.Hubs;
using Limousine.API.Middleware;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.AspNetCore.DataProtection;
using Limousine.Infrastracture.Data;
using Limousine.Infrastracture.Data.Seed;
using Microsoft.EntityFrameworkCore;

var builder = WebApplication.CreateBuilder(args);

// Add services to the container.
builder.Services.AddControllers();
builder.Services.AddSwaggerDocumentation();

// CORS: allowed origins come from configuration (Cors:AllowedOrigins).
// Without any setting, both local development and production domains are allowed.
var allowedOrigins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>()
                     ?? new[]
                     {
                         "http://localhost:4200",
                         "https://localhost:4200",
                         "https://oudylimousine.com",
                         "https://www.oudylimousine.com"
                     };

builder.Services.AddCors(options =>
{
    options.AddPolicy("AllowFrontend", policy =>
    {
        policy.WithOrigins(allowedOrigins)
              .AllowAnyHeader()
              .AllowAnyMethod()
              .AllowCredentials()
              .WithExposedHeaders("Content-Language");
    });
});

builder.Services.AddDbContextServices(builder.Configuration);
builder.Services.AddServices(builder.Configuration);
builder.Services.AddChatModule(builder.Configuration, builder.Environment);

builder.Services.AddMemoryCache();
builder.Services.AddDataProtection();
builder.Services.AddRateLimiter(options => options.AddPolicy("password-reset", context =>
    System.Threading.RateLimiting.RateLimitPartition.GetFixedWindowLimiter(
        context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        _ => new System.Threading.RateLimiting.FixedWindowRateLimiterOptions { PermitLimit = 5, Window = TimeSpan.FromMinutes(15) })));

var app = builder.Build();
app.UseForwardedHeaders(new ForwardedHeadersOptions { ForwardedHeaders = ForwardedHeaders.XForwardedFor });

// Seed initial deployment data
using (var scope = app.Services.CreateScope())
{
    var services = scope.ServiceProvider;
    var logger = services.GetRequiredService<ILogger<Program>>();
    try
    {
        var context = services.GetRequiredService<AppDbContext>();
        await AppDbContextSeed.SeedAsync(context, logger, app.Configuration["Admin:Password"]);
    }
    catch (Exception ex)
    {
        logger.LogError(ex, "An error occurred during database seeding.");
    }

    // Validate SMTP email configuration on startup (never logs secret values)
    var smtpHost = app.Configuration["EmailSettings:SmtpHost"];
    var smtpUser = app.Configuration["EmailSettings:Username"];
    var smtpPass = app.Configuration["EmailSettings:Password"];
    var adminNotifEmail = app.Configuration["EmailSettings:AdminNotificationEmail"];
    if (string.IsNullOrWhiteSpace(smtpHost) || string.IsNullOrWhiteSpace(smtpUser) || string.IsNullOrWhiteSpace(smtpPass))
    {
        logger.LogWarning(
            "EmailSettings is incomplete on startup (SmtpHost={HasHost}, Username={HasUser}, Password={HasPass}). Booking emails will be skipped until configured.",
            !string.IsNullOrWhiteSpace(smtpHost),
            !string.IsNullOrWhiteSpace(smtpUser),
            !string.IsNullOrWhiteSpace(smtpPass));
    }
    else
    {
        logger.LogInformation(
            "EmailSettings configured on startup (Host={Host}, User={User}, DefaultRecipient={Recipient}).",
            smtpHost,
            smtpUser,
            string.IsNullOrWhiteSpace(adminNotifEmail) ? "(from DB BookingNotificationEmail)" : adminNotifEmail);
    }
}

// Global exception handling middleware
app.UseMiddleware<ExceptionMiddleware>();

// Language Resolution Middleware (evaluates query ?lang= and Accept-Language header)
app.UseMiddleware<LanguageResolutionMiddleware>();

// Enable Swagger UI documentation
app.UseSwagger();
app.UseSwaggerUI(c =>
{
    c.SwaggerEndpoint("/swagger/v1/swagger.json", "Limousine API v1");
    c.RoutePrefix = "swagger";
});

// Redirect root URL to swagger
app.MapGet("/", () => Results.Redirect("/swagger"));

app.UseHttpsRedirection();
app.UseStaticFiles();

app.UseCors("AllowFrontend");

app.UseAuthentication();
app.UseAuthorization();
app.UseRateLimiter();

app.MapControllers();
app.MapHub<ChatHub>("/hubs/chat");

app.Run();