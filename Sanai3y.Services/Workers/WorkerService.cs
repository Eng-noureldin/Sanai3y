using Microsoft.EntityFrameworkCore;
using Sanai3y.Data;
using Sanai3y.Data.Entities;
using Sanai3y.Data.Enums;
using Sanai3y.Services.Common;
using Sanai3y.Services.Dtos.Workers;
using Sanai3y.Services.Files;

namespace Sanai3y.Services.Workers;

public class WorkerService : IWorkerService
{
    private readonly AppDbContext _context;
    private readonly IFileService _fileService;

    public WorkerService(
        AppDbContext context,
        IFileService fileService)
    {
        _context = context;
        _fileService = fileService;
    }

    public async Task<PagedResult<WorkerListItemDto>> GetWorkersAsync(
        WorkerQueryDto query)
    {
        var page = Math.Max(query.Page, 1);
        var pageSize = Math.Clamp(query.PageSize, 1, 50);

        var workersQuery = _context.WorkerProfiles
            .AsNoTracking()
            .Where(w =>
                w.VerificationStatus == VerificationStatus.Approved &&
                !w.User.IsBlocked);

        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            workersQuery = workersQuery.Where(w =>
                w.User.FullName.Contains(query.Search));
        }

        if (query.CityId.HasValue)
        {
            workersQuery = workersQuery.Where(w =>
                w.CityId == query.CityId.Value);
        }

        if (query.DistrictId.HasValue)
        {
            workersQuery = workersQuery.Where(w =>
                w.Districts.Any(d =>
                    d.DistrictId == query.DistrictId.Value));
        }

        if (query.ProfessionId.HasValue)
        {
            workersQuery = workersQuery.Where(w =>
                w.Professions.Any(p =>
                    p.ProfessionId == query.ProfessionId.Value));
        }

        if (query.MinRating.HasValue)
        {
            workersQuery = workersQuery.Where(w =>
                w.AvgRating >= query.MinRating.Value);
        }

        // PRO-05 / UC-03: Hide busy workers by default unless caller explicitly filters by IsAvailable
        if (query.IsAvailable.HasValue)
        {
            workersQuery = workersQuery.Where(w =>
                w.IsAvailable == query.IsAvailable.Value);
        }
        else
        {
            workersQuery = workersQuery.Where(w => w.IsAvailable);
        }

        var totalCount = await workersQuery.CountAsync();

        var workers = await workersQuery
            .OrderByDescending(w => w.AvgRating)
            .ThenBy(w => w.UserId)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(w => new WorkerListItemDto
            {
                Id = w.UserId,
                FullName = w.User.FullName,
                PhotoUrl = w.PhotoUrl,
                CityName = w.City.Name,
                Professions = w.Professions
                    .Select(p => p.Profession.Name)
                    .ToList(),
                ExperienceYears = w.ExperienceYears,
                AvgRating = w.AvgRating,
                RatingCount = w.RatingCount,
                CompletedJobsCount = w.CompletedJobsCount,
                IsAvailable = w.IsAvailable
            })
            .ToListAsync();

        return new PagedResult<WorkerListItemDto>
        {
            Items = workers,
            Page = page,
            PageSize = pageSize,
            TotalCount = totalCount
        };
    }

    public async Task<WorkerDetailsDto?> GetWorkerDetailsAsync(string id)
    {
        var worker = await _context.WorkerProfiles
            .AsNoTracking()
            .Where(w =>
                w.UserId == id &&
                w.VerificationStatus == VerificationStatus.Approved &&
                !w.User.IsBlocked)
            .Select(w => new WorkerDetailsDto
            {
                Id = w.UserId,
                FullName = w.User.FullName,
                PhotoUrl = w.PhotoUrl,
                Bio = w.Bio,

                CityName = w.City.Name,

                Districts = w.Districts
                    .Select(d => d.District.Name)
                    .ToList(),

                Professions = w.Professions
                    .Select(p => p.Profession.Name)
                    .ToList(),

                ExperienceYears = w.ExperienceYears,
                AvgRating = w.AvgRating,
                RatingCount = w.RatingCount,
                CompletedJobsCount = w.CompletedJobsCount,
                IsAvailable = w.IsAvailable
            })
            .FirstOrDefaultAsync();

        if (worker == null)
            return null;

        worker.Reviews = await _context.Reviews
            .AsNoTracking()
            .Where(r =>
                r.WorkerId == id &&
                !r.IsHidden)
            .OrderByDescending(r => r.CreatedAt)
            .Select(r => new WorkerReviewDto
            {
                CustomerName = r.Customer.FullName,
                Stars = r.Stars,
                Comment = r.Comment,
                CreatedAt = r.CreatedAt
            })
            .ToListAsync();

        return worker;
    }

    public async Task<WorkerProfileDto?> GetProfileAsync(string workerId)
    {
        return await _context.WorkerProfiles
            .AsNoTracking()
            .Where(w =>
                w.UserId == workerId &&
                !w.User.IsBlocked)
            .Select(w => new WorkerProfileDto
            {
                Id = w.UserId,
                FullName = w.User.FullName,
                PhotoUrl = w.PhotoUrl,
                Bio = w.Bio,

                CityName = w.City.Name,

                Districts = w.Districts
                    .Select(d => d.District.Name)
                    .ToList(),

                Professions = w.Professions
                    .Select(p => p.Profession.Name)
                    .ToList(),

                CityId = w.CityId,
                DistrictIds = w.Districts
                    .Select(d => d.DistrictId)
                    .ToList(),
                ProfessionIds = w.Professions
                    .Select(p => p.ProfessionId)
                    .ToList(),

                ExperienceYears = w.ExperienceYears,
                AvgRating = w.AvgRating,
                RatingCount = w.RatingCount,
                CompletedJobsCount = w.CompletedJobsCount,
                IsAvailable = w.IsAvailable,

                VerificationStatus = w.VerificationStatus.ToString(),
                RejectReason = w.RejectReason
            })
            .FirstOrDefaultAsync();
    }

    public async Task<bool> UpdateProfileAsync(string workerId, UpdateWorkerProfileDto dto)
    {
        var worker = await _context.WorkerProfiles
            .Include(w => w.User)
            .Include(w => w.Districts)
            .Include(w => w.Professions)
            .FirstOrDefaultAsync(w => w.UserId == workerId);

        if (worker is null || worker.User.IsBlocked)
            throw new BusinessException("Worker profile not found.");

        if (string.IsNullOrWhiteSpace(dto.FullName))
            throw new BusinessException("Full name is required.");

        var districtIds = dto.DistrictIds.Distinct().ToList();
        if (districtIds.Count == 0)
            throw new BusinessException("At least one district is required.");

        var professionIds = dto.ProfessionIds.Distinct().ToList();
        if (professionIds.Count == 0 || professionIds.Count > 3)
            throw new BusinessException("Select between 1 and 3 professions.");

        var cityExists = await _context.Cities
            .AnyAsync(c => c.Id == dto.CityId && c.IsActive);

        if (!cityExists)
            throw new BusinessException("Selected city does not exist or is inactive.");

        var validDistrictCount = await _context.Districts
            .CountAsync(d => districtIds.Contains(d.Id) && d.CityId == dto.CityId && d.IsActive);

        if (validDistrictCount != districtIds.Count)
            throw new BusinessException("One or more selected districts are invalid or inactive.");

        var validProfessionCount = await _context.Professions
            .CountAsync(p => professionIds.Contains(p.Id) && p.IsActive);

        if (validProfessionCount != professionIds.Count)
            throw new BusinessException("One or more selected professions are invalid or inactive.");

        worker.User.FullName = dto.FullName.Trim();
        worker.CityId = dto.CityId;
        worker.Bio = dto.Bio?.Trim() ?? string.Empty;
        worker.ExperienceYears = dto.ExperienceYears;
        worker.IsAvailable = dto.IsAvailable;

        if (dto.PhotoUrl != null)
            worker.PhotoUrl = dto.PhotoUrl;

        // Diff-based update to avoid duplicate key exceptions on SaveChanges
        var districtsToRemove = worker.Districts.Where(d => !districtIds.Contains(d.DistrictId)).ToList();
        _context.WorkerDistricts.RemoveRange(districtsToRemove);

        var existingDistrictIds = worker.Districts.Select(d => d.DistrictId).ToHashSet();
        foreach (var id in districtIds.Where(id => !existingDistrictIds.Contains(id)))
        {
            worker.Districts.Add(new WorkerDistrict { WorkerId = workerId, DistrictId = id });
        }

        var professionsToRemove = worker.Professions.Where(p => !professionIds.Contains(p.ProfessionId)).ToList();
        _context.WorkerProfessions.RemoveRange(professionsToRemove);

        var existingProfessionIds = worker.Professions.Select(p => p.ProfessionId).ToHashSet();
        foreach (var id in professionIds.Where(id => !existingProfessionIds.Contains(id)))
        {
            worker.Professions.Add(new WorkerProfession { WorkerId = workerId, ProfessionId = id });
        }

        await _context.SaveChangesAsync();
        return true;
    }

    public async Task UploadVerificationAsync(
        string workerId,
        WorkerVerificationDto dto)
    {
        var worker = await _context.WorkerProfiles
            .Include(w => w.User)
            .FirstOrDefaultAsync(w => w.UserId == workerId);

        if (worker is null || worker.User.IsBlocked)
            throw new BusinessException("Worker profile not found.");

        if (worker.VerificationStatus is VerificationStatus.Pending or VerificationStatus.Approved)
            throw new BusinessException("Your verification is already submitted or approved.");

        var oldIdPhotoPath = worker.IdPhotoPath;
        var oldSelfiePath = worker.SelfiePath;

        string? newIdPhotoPath = null;
        string? newSelfiePath = null;

        try
        {
            newIdPhotoPath = await _fileService.SaveImageAsync(
                dto.IdPhoto,
                isPrivate: true);

            newSelfiePath = await _fileService.SaveImageAsync(
                dto.Selfie,
                isPrivate: true);

            worker.IdPhotoPath = newIdPhotoPath;
            worker.SelfiePath = newSelfiePath;
            worker.VerificationStatus = VerificationStatus.Pending;
            worker.RejectReason = null;

            await _context.SaveChangesAsync();
        }
        catch
        {
            if (newIdPhotoPath != null)
                await _fileService.DeleteAsync(newIdPhotoPath, isPrivate: true);
            if (newSelfiePath != null)
                await _fileService.DeleteAsync(newSelfiePath, isPrivate: true);
            throw;
        }

        // Clean up previous rejected documents after DB commit succeeds
        if (!string.IsNullOrWhiteSpace(oldIdPhotoPath))
            await _fileService.DeleteAsync(oldIdPhotoPath, isPrivate: true);
        if (!string.IsNullOrWhiteSpace(oldSelfiePath))
            await _fileService.DeleteAsync(oldSelfiePath, isPrivate: true);
    }
}