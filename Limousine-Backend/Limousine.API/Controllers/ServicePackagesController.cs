using Limousine.API.Errors;
using Limousine.Application.DTOs;
using Limousine.Application.Interfaces;
using Limousine.Core.Entities;
using Limousine.Infrastracture.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;

namespace Limousine.API.Controllers
{
    internal static class PackageMapper
    {
        public static ServicePackageDto ToDto(ServicePackage p, string language)
        {
            var t = p.Translations.FirstOrDefault(x => x.LanguageCode == language)
                    ?? p.Translations.FirstOrDefault(x => x.LanguageCode == "en")
                    ?? p.Translations.FirstOrDefault();
            return new ServicePackageDto
            {
                Id = p.Id,
                ServiceId = p.ServiceId,
                DurationHours = p.DurationHours,
                DisplayOrder = p.DisplayOrder,
                IsActive = p.IsActive,
                ImageUrl = p.ImageUrl,
                GalleryJson = p.GalleryJson,
                Name = t?.Name ?? string.Empty,
                Description = t?.Description,
                Content = t?.Content,
                Translations = p.Translations.ToDictionary(
                    x => x.LanguageCode,
                    x => new PackageTranslationDto { Name = x.Name, Description = x.Description, Content = x.Content })
            };
        }
    }

    [Route("api/services/{serviceId:int}/packages")]
    public class ServicePackagesController : BaseApiController
    {
        private readonly AppDbContext _db;
        private readonly ICurrentLanguageService _language;

        public ServicePackagesController(AppDbContext db, ICurrentLanguageService language)
        {
            _db = db;
            _language = language;
        }

        [HttpGet]
        public async Task<ActionResult<ApiResponse<IReadOnlyList<ServicePackageDto>>>> Get(int serviceId, CancellationToken ct)
        {
            var packages = await _db.ServicePackages.AsNoTracking()
                .Include(p => p.Translations)
                .Where(p => p.ServiceId == serviceId && p.IsActive)
                .OrderBy(p => p.DisplayOrder).ThenBy(p => p.DurationHours)
                .ToListAsync(ct);
            IReadOnlyList<ServicePackageDto> result = packages.Select(p => PackageMapper.ToDto(p, _language.CurrentLanguage)).ToList();
            return HandleResult(result, "Packages retrieved successfully");
        }

        // One active package by id (used by the package page of the website)
        [HttpGet("~/api/packages/{id:int}")]
        public async Task<ActionResult<ApiResponse<ServicePackageDto>>> GetById(int id, CancellationToken ct)
        {
            var package = await _db.ServicePackages.AsNoTracking()
                .Include(p => p.Translations)
                .FirstOrDefaultAsync(p => p.Id == id && p.IsActive, ct);
            if (package == null) return NotFound(new ApiResponse(404, "Package not found."));
            return HandleResult(PackageMapper.ToDto(package, _language.CurrentLanguage), "Package retrieved successfully");
        }
    }

    [Authorize(Roles = "Admin")]
    [Route("api/admin/services/{serviceId:int}/packages")]
    [Tags("Admin - Service Packages")]
    public class AdminServicePackagesController : BaseApiController
    {
        private readonly AppDbContext _db;

        private readonly IFileService _fileService;

        public AdminServicePackagesController(AppDbContext db, IFileService fileService)
        {
            _db = db;
            _fileService = fileService;
        }

        // Main photo of a package
        [HttpPost("{id:int}/image")]
        [Consumes("multipart/form-data")]
        public async Task<ActionResult<ApiResponse<ServicePackageDto>>> UploadImage(int serviceId, int id, Microsoft.AspNetCore.Http.IFormFile file, CancellationToken ct)
        {
            if (file == null || file.Length == 0)
                return BadRequest(new ApiResponse(400, "No image file was uploaded."));
            if (file.Length > 5 * 1024 * 1024)
                return BadRequest(new ApiResponse(400, "Image file size exceeds the maximum limit of 5MB."));
            var extension = System.IO.Path.GetExtension(file.FileName).ToLowerInvariant();
            if (extension is not (".jpg" or ".jpeg" or ".png" or ".webp"))
                return BadRequest(new ApiResponse(400, "Allowed formats: .jpg, .jpeg, .png, .webp."));

            var package = await _db.ServicePackages.Include(p => p.Translations)
                .FirstOrDefaultAsync(p => p.Id == id && p.ServiceId == serviceId, ct);
            if (package == null) return NotFound(new ApiResponse(404, "Package not found."));

            var oldImage = package.ImageUrl;
            using var stream = file.OpenReadStream();
            package.ImageUrl = await _fileService.SaveFileAsync(stream, file.FileName, "packages", ct);
            await _db.SaveChangesAsync(ct);
            if (!string.IsNullOrWhiteSpace(oldImage)) _fileService.DeleteFile(oldImage);
            return HandleResult(PackageMapper.ToDto(package, "en"), "Package image uploaded successfully");
        }

        // One photo of the gallery of a package: it is uploaded and its url is returned (the urls are saved with the package)
        [HttpPost("gallery-image")]
        [Consumes("multipart/form-data")]
        public async Task<ActionResult<ApiResponse<string>>> UploadGalleryImage(int serviceId, Microsoft.AspNetCore.Http.IFormFile file, CancellationToken ct)
        {
            if (file == null || file.Length == 0)
                return BadRequest(new ApiResponse(400, "No image file was uploaded."));
            if (file.Length > 5 * 1024 * 1024)
                return BadRequest(new ApiResponse(400, "Image file size exceeds the maximum limit of 5MB."));
            var extension = System.IO.Path.GetExtension(file.FileName).ToLowerInvariant();
            if (extension is not (".jpg" or ".jpeg" or ".png" or ".webp"))
                return BadRequest(new ApiResponse(400, "Allowed formats: .jpg, .jpeg, .png, .webp."));
            if (!await _db.Services.AnyAsync(s => s.Id == serviceId, ct))
                return NotFound(new ApiResponse(404, "Service not found."));

            using var stream = file.OpenReadStream();
            var url = await _fileService.SaveFileAsync(stream, file.FileName, "packages", ct);
            return HandleResult(url, "Package gallery image uploaded successfully");
        }

        [HttpGet]
        public async Task<ActionResult<ApiResponse<IReadOnlyList<ServicePackageDto>>>> Get(int serviceId, CancellationToken ct)
        {
            var packages = await _db.ServicePackages.AsNoTracking()
                .Include(p => p.Translations)
                .Where(p => p.ServiceId == serviceId)
                .OrderBy(p => p.DisplayOrder).ThenBy(p => p.DurationHours)
                .ToListAsync(ct);
            IReadOnlyList<ServicePackageDto> result = packages.Select(p => PackageMapper.ToDto(p, "en")).ToList();
            return HandleResult(result, "Packages retrieved successfully");
        }

        [HttpPost]
        public async Task<ActionResult<ApiResponse<ServicePackageDto>>> Create(int serviceId, [FromBody] SaveServicePackageDto dto, CancellationToken ct)
        {
            if (!await _db.Services.AnyAsync(s => s.Id == serviceId, ct))
                return NotFound(new ApiResponse(404, "Service not found."));
            if (!dto.Translations.ContainsKey("en"))
                return BadRequest(new ApiResponse(400, "The English name is required."));

            var package = new ServicePackage { ServiceId = serviceId };
            Apply(package, dto);
            _db.ServicePackages.Add(package);
            await _db.SaveChangesAsync(ct);
            return HandleResult(PackageMapper.ToDto(package, "en"), "Package created successfully");
        }

        [HttpPut("{id:int}")]
        public async Task<ActionResult<ApiResponse<ServicePackageDto>>> Update(int serviceId, int id, [FromBody] SaveServicePackageDto dto, CancellationToken ct)
        {
            var package = await _db.ServicePackages.Include(p => p.Translations)
                .FirstOrDefaultAsync(p => p.Id == id && p.ServiceId == serviceId, ct);
            if (package == null) return NotFound(new ApiResponse(404, "Package not found."));
            if (!dto.Translations.ContainsKey("en"))
                return BadRequest(new ApiResponse(400, "The English name is required."));

            Apply(package, dto);
            await _db.SaveChangesAsync(ct);
            return HandleResult(PackageMapper.ToDto(package, "en"), "Package updated successfully");
        }

        // Packages are hidden with IsActive instead of deleted, so old bookings stay valid
        private static void Apply(ServicePackage package, SaveServicePackageDto dto)
        {
            package.DurationHours = dto.DurationHours;
            package.DisplayOrder = dto.DisplayOrder;
            package.IsActive = dto.IsActive;
            if (dto.Gallery != null)
            {
                var urls = dto.Gallery.Where(u => !string.IsNullOrWhiteSpace(u)).Select(u => u.Trim()).ToList();
                package.GalleryJson = urls.Count > 0 ? JsonSerializer.Serialize(urls) : null;
            }

            foreach (var (language, value) in dto.Translations)
            {
                var t = package.Translations.FirstOrDefault(x => x.LanguageCode == language);
                if (t == null)
                {
                    t = new ServicePackageTranslation { LanguageCode = language };
                    package.Translations.Add(t);
                }
                t.Name = value.Name.Trim();
                t.Description = value.Description;
                t.Content = value.Content;
            }
        }
    }
}
