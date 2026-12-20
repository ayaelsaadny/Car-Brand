using Limousine.API;
using Limousine.API.Hubs;
using Limousine.API.Middleware;
using Limousine.Infrastracture.Data;
using Limousine.Infrastracture.Data.Seed;
using Microsoft.EntityFrameworkCore;

var builder = WebApplication.CreateBuilder(args);

// Add services to the container.
builder.Services.AddControllers();
builder.Services.AddSwaggerDocumentation();

builder.Services.AddCors(options =>
{
    options.AddPolicy("AllowFrontend", policy =>
    {
        policy.WithOrigins("http://localhost:4200")
              .SetIsOriginAllowed(_ => true)
              .AllowAnyHeader()
              .AllowAnyMethod()
              .AllowCredentials()
              .WithExposedHeaders("Content-Language");
    });
});

builder.Services.AddDbContextServices(builder.Configuration);
builder.Services.AddServices(builder.Configuration);
builder.Services.AddChatModule(builder.Configuration, builder.Environment);

var app = builder.Build();

// Seed initial deployment data
using (var scope = app.Services.CreateScope())
{
    var services = scope.ServiceProvider;
    var logger = services.GetRequiredService<ILogger<Program>>();
    try
    {
        var context = services.GetRequiredService<AppDbContext>();
        await AppDbContextSeed.SeedAsync(context, logger);
    }
    catch (Exception ex)
    {
        logger.LogError(ex, "An error occurred during database seeding.");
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
