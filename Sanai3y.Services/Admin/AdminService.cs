using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Sanai3y.Data;
using Sanai3y.Data.Entities;
using Sanai3y.Data.Enums;
using Sanai3y.Services.Common;
using Sanai3y.Services.Dtos.Admin;
using Sanai3y.Services.Files;
using Sanai3y.Services.Notifications;
using Sanai3y.Services.Reviews;

namespace Sanai3y.Services.Admin;

public class AdminService : IAdminService
{
    private readonly AppDbContext _db;
    private readonly IFileService _fileService;
    private readonly INotificationService _notifications;
    private readonly ILogger<AdminService> _logger;

    public AdminService(
        AppDbContext db,
        IFileService fileService,
        INotificationService notifications,
        ILogger<AdminService> logger)
    {
        _db = db;
        _fileService = fileService;
        _notifications = notifications;
        _logger = logger;
    }

    // ---------- Workers / verification ----------

    public async Task<PagedResult<AdminWorkerDto>> GetPendingWorkersAsync(int page, int pageSize)
    {
        page = Math.Max(page, 1);
        pageSize = Math.Clamp(pageSize, 1, 50);

        var query = _db.WorkerProfiles
            .AsNoTracking()
            .Where(w => w.VerificationStatus == VerificationStatus.Pending);

        var totalCount = await query.CountAsync();

        var items = await query
            .OrderBy(w => w.User.FullName)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(w => new AdminWorkerDto
            {
                UserId = w.UserId,
                FullName = w.User.FullName,
                Email = w.User.Email ?? string.Empty,
                PhoneNumber = w.User.PhoneNumber,
                CityName = w.City.Name,
                Professions = w.Professions.Select(p => p.Profession.Name).ToList(),
                Districts = w.Districts.Select(d => d.District.Name).ToList(),
                ExperienceYears = w.ExperienceYears,
                Bio = w.Bio,
                VerificationStatus = w.VerificationStatus.ToString(),
                RejectReason = w.RejectReason,
                HasIdPhoto = w.IdPhotoPath != null,
                HasSelfie = w.SelfiePath != null
            })
            .ToListAsync();

        return new PagedResult<AdminWorkerDto>
        {
            Items = items,
            Page = page,
            PageSize = pageSize,
            TotalCount = totalCount
        };
    }

    public async Task<(Stream FileStream, string ContentType)> GetWorkerDocumentAsync(
        string workerId,
        string type)
    {
        var worker = await _db.WorkerProfiles
            .AsNoTracking()
            .FirstOrDefaultAsync(w => w.UserId == workerId);

        if (worker is null)
            throw new BusinessException("Worker not found.");

        var path = type?.ToLowerInvariant() switch
        {
            "id" => worker.IdPhotoPath,
            "selfie" => worker.SelfiePath,
            _ => throw new BusinessException("Document type must be 'id' or 'selfie'.")
        };

        if (string.IsNullOrWhiteSpace(path))
            throw new BusinessException("This document has not been uploaded.");

        return await _fileService.OpenPrivateAsync(path);
    }

    public async Task ApproveWorkerAsync(string workerId)
    {
        var worker = await _db.WorkerProfiles
            .Include(w => w.User)
            .FirstOrDefaultAsync(w => w.UserId == workerId);

        if (worker is null)
            throw new BusinessException("Worker not found.");

        if (worker.VerificationStatus == VerificationStatus.Approved)
            throw new BusinessException("This worker is already approved.");

        if (worker.VerificationStatus != VerificationStatus.Pending)
            throw new BusinessException("Only workers awaiting verification can be approved.");

        worker.VerificationStatus = VerificationStatus.Approved;
        worker.RejectReason = null;
        await _db.SaveChangesAsync();

        // AI Context rule 10: notify the worker after the state is committed.
        await BestEffort.RunAsync(
            () => _notifications.NotifyAsync(
                workerId,
                "Your verification was approved. You can now receive requests.",
                "/worker/profile"),
            ex => _logger.LogWarning(ex, "Failed to notify worker {WorkerId} of approval.", workerId));
    }

    public async Task RejectWorkerAsync(string workerId, string reason)
    {
        if (string.IsNullOrWhiteSpace(reason))
            throw new BusinessException("A rejection reason is required.");

        if (reason.Length > 500)
            throw new BusinessException("The rejection reason cannot exceed 500 characters.");

        var worker = await _db.WorkerProfiles
            .FirstOrDefaultAsync(w => w.UserId == workerId);

        if (worker is null)
            throw new BusinessException("Worker not found.");

        if (worker.VerificationStatus != VerificationStatus.Pending)
            throw new BusinessException("Only workers awaiting verification can be rejected.");

        worker.VerificationStatus = VerificationStatus.Rejected;
        worker.RejectReason = reason.Trim();
        await _db.SaveChangesAsync();

        await BestEffort.RunAsync(
            () => _notifications.NotifyAsync(
                workerId,
                "Your verification was rejected. Please check the reason and resubmit.",
                "/worker/verification"),
            ex => _logger.LogWarning(ex, "Failed to notify worker {WorkerId} of rejection.", workerId));
    }

    // ---------- Users ----------

    public async Task<PagedResult<AdminUserDto>> GetUsersAsync(
        string? search,
        int page,
        int pageSize)
    {
        page = Math.Max(page, 1);
        pageSize = Math.Clamp(pageSize, 1, 50);

        var query = _db.Users.AsNoTracking();

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim();
            query = query.Where(u =>
                u.FullName.Contains(term) ||
                (u.Email != null && u.Email.Contains(term)));
        }

        var totalCount = await query.CountAsync();

        var rows = await query
            .OrderBy(u => u.FullName)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(u => new
            {
                u.Id,
                u.FullName,
                Email = u.Email ?? string.Empty,
                u.PhoneNumber,
                u.Role,
                u.IsBlocked,
                u.CreatedAt,
                VerificationStatus = u.WorkerProfile == null
                    ? null
                    : (VerificationStatus?)u.WorkerProfile.VerificationStatus
            })
            .ToListAsync();

        var items = rows.Select(u => new AdminUserDto
        {
            Id = u.Id,
            FullName = u.FullName,
            Email = u.Email,
            PhoneNumber = u.PhoneNumber,
            Role = u.Role.ToString(),
            IsBlocked = u.IsBlocked,
            VerificationStatus = u.VerificationStatus?.ToString() ?? string.Empty,
            CreatedAt = u.CreatedAt
        }).ToList();

        return new PagedResult<AdminUserDto>
        {
            Items = items,
            Page = page,
            PageSize = pageSize,
            TotalCount = totalCount
        };
    }

    public async Task SetBlockedAsync(string userId, bool blocked)
    {
        var user = await _db.Users.FirstOrDefaultAsync(u => u.Id == userId);

        if (user is null)
            throw new BusinessException("User not found.");

        if (user.Role == UserRole.Admin && blocked)
            throw new BusinessException("Administrators cannot be blocked.");

        if (user.IsBlocked == blocked)
            return;

        user.IsBlocked = blocked;
        await _db.SaveChangesAsync();
    }

    // ---------- Reviews ----------

    public async Task<PagedResult<AdminReviewDto>> GetReviewsAsync(int page, int pageSize)
    {
        page = Math.Max(page, 1);
        pageSize = Math.Clamp(pageSize, 1, 50);

        var query = _db.Reviews.AsNoTracking();

        var totalCount = await query.CountAsync();

        var items = await query
            .OrderByDescending(r => r.CreatedAt)
            .ThenByDescending(r => r.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(r => new AdminReviewDto
            {
                Id = r.Id,
                JobRequestId = r.JobRequestId,
                CustomerName = r.Customer.FullName,
                WorkerName = r.Worker.User.FullName,
                WorkerId = r.WorkerId,
                Stars = r.Stars,
                Comment = r.Comment,
                IsHidden = r.IsHidden,
                CreatedAt = r.CreatedAt
            })
            .ToListAsync();

        return new PagedResult<AdminReviewDto>
        {
            Items = items,
            Page = page,
            PageSize = pageSize,
            TotalCount = totalCount
        };
    }

    public async Task HideReviewAsync(int reviewId)
    {
        var review = await _db.Reviews.FirstOrDefaultAsync(r => r.Id == reviewId);

        if (review is null)
            throw new BusinessException("Review not found.");

        if (review.IsHidden)
            return;

        review.IsHidden = true;
        await _db.SaveChangesAsync();

        // AI Context rule 6: hiding a review recalculates the worker's rating.
        await RatingCalculator.RecalculateAsync(_db, review.WorkerId);
        await _db.SaveChangesAsync();
    }

    // ---------- Dashboard ----------

    public async Task<AdminStatsDto> GetStatsAsync()
    {
        return new AdminStatsDto
        {
            TotalUsers = await _db.Users.CountAsync(),
            TotalCustomers = await _db.Users.CountAsync(u => u.Role == UserRole.Customer),
            TotalWorkers = await _db.Users.CountAsync(u => u.Role == UserRole.Worker),
            PendingVerifications = await _db.WorkerProfiles
                .CountAsync(w => w.VerificationStatus == VerificationStatus.Pending),
            ApprovedWorkers = await _db.WorkerProfiles
                .CountAsync(w => w.VerificationStatus == VerificationStatus.Approved),
            BlockedUsers = await _db.Users.CountAsync(u => u.IsBlocked),
            TotalRequests = await _db.JobRequests.CountAsync(),
            OpenRequests = await _db.JobRequests.CountAsync(r => r.Status == RequestStatus.Open),
            AgreedRequests = await _db.JobRequests.CountAsync(r => r.Status == RequestStatus.Agreed),
            CompletedRequests = await _db.JobRequests.CountAsync(r => r.Status == RequestStatus.Completed),
            CancelledRequests = await _db.JobRequests.CountAsync(r => r.Status == RequestStatus.Cancelled),
            ExpiredRequests = await _db.JobRequests.CountAsync(r => r.Status == RequestStatus.Expired),
            TotalQuotes = await _db.Quotes.CountAsync(),
            TotalReviews = await _db.Reviews.CountAsync()
        };
    }

    // ---------- Lookups (write side) ----------

    public async Task<IReadOnlyList<AdminLookupDto>> GetCitiesForAdminAsync()
    {
        return await _db.Cities
            .AsNoTracking()
            .OrderBy(c => c.Name)
            .Select(c => new AdminLookupDto
            {
                Id = c.Id,
                Name = c.Name,
                IsActive = c.IsActive
            })
            .ToListAsync();
    }

    public async Task<IReadOnlyList<AdminLookupDto>> GetDistrictsForAdminAsync()
    {
        return await _db.Districts
            .AsNoTracking()
            .OrderBy(d => d.City.Name)
            .ThenBy(d => d.Name)
            .Select(d => new AdminLookupDto
            {
                Id = d.Id,
                Name = d.Name,
                IsActive = d.IsActive,
                CityId = d.CityId,
                CityName = d.City.Name
            })
            .ToListAsync();
    }

    public async Task<IReadOnlyList<AdminLookupDto>> GetProfessionsForAdminAsync()
    {
        return await _db.Professions
            .AsNoTracking()
            .OrderBy(p => p.Name)
            .Select(p => new AdminLookupDto
            {
                Id = p.Id,
                Name = p.Name,
                IsActive = p.IsActive
            })
            .ToListAsync();
    }

    public async Task<int> CreateCityAsync(string name)
    {
        var clean = CleanName(name);

        if (await _db.Cities.AnyAsync(c => c.Name == clean))
            throw new BusinessException("A city with this name already exists.");

        var city = new City { Name = clean, IsActive = true };
        _db.Cities.Add(city);
        await _db.SaveChangesAsync();
        return city.Id;
    }

    public async Task RenameCityAsync(int id, string name)
    {
        var clean = CleanName(name);

        var city = await _db.Cities.FirstOrDefaultAsync(c => c.Id == id)
            ?? throw new BusinessException("City not found.");

        if (await _db.Cities.AnyAsync(c => c.Id != id && c.Name == clean))
            throw new BusinessException("A city with this name already exists.");

        city.Name = clean;
        await _db.SaveChangesAsync();
    }

    public async Task SetCityActiveAsync(int id, bool isActive)
    {
        var city = await _db.Cities.FirstOrDefaultAsync(c => c.Id == id)
            ?? throw new BusinessException("City not found.");

        city.IsActive = isActive;
        await _db.SaveChangesAsync();
    }

    public async Task<int> CreateDistrictAsync(int cityId, string name)
    {
        var clean = CleanName(name);

        var cityExists = await _db.Cities.AnyAsync(c => c.Id == cityId);
        if (!cityExists)
            throw new BusinessException("City not found.");

        if (await _db.Districts.AnyAsync(d => d.CityId == cityId && d.Name == clean))
            throw new BusinessException("A district with this name already exists in that city.");

        var district = new District { CityId = cityId, Name = clean, IsActive = true };
        _db.Districts.Add(district);
        await _db.SaveChangesAsync();
        return district.Id;
    }

    public async Task RenameDistrictAsync(int id, string name)
    {
        var clean = CleanName(name);

        var district = await _db.Districts.FirstOrDefaultAsync(d => d.Id == id)
            ?? throw new BusinessException("District not found.");

        if (await _db.Districts.AnyAsync(d =>
                d.Id != id && d.CityId == district.CityId && d.Name == clean))
            throw new BusinessException("A district with this name already exists in that city.");

        district.Name = clean;
        await _db.SaveChangesAsync();
    }

    public async Task SetDistrictActiveAsync(int id, bool isActive)
    {
        var district = await _db.Districts.FirstOrDefaultAsync(d => d.Id == id)
            ?? throw new BusinessException("District not found.");

        district.IsActive = isActive;
        await _db.SaveChangesAsync();
    }

    public async Task<int> CreateProfessionAsync(string name)
    {
        var clean = CleanName(name);

        if (await _db.Professions.AnyAsync(p => p.Name == clean))
            throw new BusinessException("A profession with this name already exists.");

        var profession = new Profession { Name = clean, IsActive = true };
        _db.Professions.Add(profession);
        await _db.SaveChangesAsync();
        return profession.Id;
    }

    public async Task RenameProfessionAsync(int id, string name)
    {
        var clean = CleanName(name);

        var profession = await _db.Professions.FirstOrDefaultAsync(p => p.Id == id)
            ?? throw new BusinessException("Profession not found.");

        if (await _db.Professions.AnyAsync(p => p.Id != id && p.Name == clean))
            throw new BusinessException("A profession with this name already exists.");

        profession.Name = clean;
        await _db.SaveChangesAsync();
    }

    public async Task SetProfessionActiveAsync(int id, bool isActive)
    {
        var profession = await _db.Professions.FirstOrDefaultAsync(p => p.Id == id)
            ?? throw new BusinessException("Profession not found.");

        profession.IsActive = isActive;
        await _db.SaveChangesAsync();
    }

    private static string CleanName(string name)
    {
        if (string.IsNullOrWhiteSpace(name))
            throw new BusinessException("Name is required.");

        var clean = name.Trim();
        if (clean.Length > 100)
            throw new BusinessException("Name cannot exceed 100 characters.");

        return clean;
    }
}
