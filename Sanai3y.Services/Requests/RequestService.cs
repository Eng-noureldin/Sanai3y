using Microsoft.EntityFrameworkCore;
using Sanai3y.Data;
using Sanai3y.Data.Entities;
using Sanai3y.Data.Enums;
using Sanai3y.Services.Common;
using Sanai3y.Services.Dtos.Requests;
using Sanai3y.Services.Files;
using Sanai3y.Services.Notifications;

namespace Sanai3y.Services.Requests;

public class RequestService : IRequestService
{
    private readonly AppDbContext _db;
    private readonly IFileService _fileService;
    private readonly INotificationService _notifications;

    public RequestService(
        AppDbContext db,
        IFileService fileService,
        INotificationService notifications)
    {
        _db = db;
        _fileService = fileService;
        _notifications = notifications;
    }

    public async Task<int> CreateAsync(string customerId, CreateRequestDto dto)
    {
        if ((dto.Photos?.Count ?? 0) > 3)
            throw new BusinessException("You can upload up to 3 photos.");

        var professionExists = await _db.Professions
            .AnyAsync(p => p.Id == dto.ProfessionId && p.IsActive);
        if (!professionExists)
            throw new BusinessException("Invalid profession.");

        var districtExists = await _db.Districts
            .AnyAsync(d => d.Id == dto.DistrictId && d.IsActive);
        if (!districtExists)
            throw new BusinessException("Invalid district.");

        var now = DateTime.UtcNow;
        var request = new JobRequest
        {
            CustomerId = customerId,
            ProfessionId = dto.ProfessionId,
            DistrictId = dto.DistrictId,
            Description = dto.Description.Trim(),
            Status = RequestStatus.Open,
            CreatedAt = now,
            ExpiresAt = now.AddDays(7)
        };

        var savedUrls = new List<string>();
        List<string> workerIds;

        await using (var transaction = await _db.Database.BeginTransactionAsync())
        {
            try
            {
                if (dto.Photos != null)
                {
                    foreach (var file in dto.Photos)
                    {
                        var url = await _fileService.SaveImageAsync(file, false);
                        savedUrls.Add(url);
                        request.Photos.Add(new RequestPhoto { Url = url });
                    }
                }

                _db.JobRequests.Add(request);
                // First save generates the real identity Id for request.Id
                await _db.SaveChangesAsync();

                // PRO-05 / D6: Only notify Approved, unblocked, and Available workers
                workerIds = await _db.WorkerProfiles
                    .Where(w => w.VerificationStatus == VerificationStatus.Approved
                             && !w.User.IsBlocked
                             && w.IsAvailable
                             && w.Professions.Any(p => p.ProfessionId == dto.ProfessionId)
                             && w.Districts.Any(d => d.DistrictId == dto.DistrictId))
                    .Select(w => w.UserId)
                    .ToListAsync();

                await transaction.CommitAsync();
            }
            catch
            {
                await transaction.RollbackAsync();
                foreach (var url in savedUrls)
                    await _fileService.DeleteAsync(url, false);
                throw;
            }
        }

        // Notify after the commit: a failed push must not roll back the saved request.
        foreach (var workerId in workerIds)
        {
            await BestEffort.RunAsync(() => _notifications.NotifyAsync(
                workerId,
                "New job request in your area",
                $"/requests/{request.Id}"));
        }

        return request.Id;
    }
    public async Task<List<RequestListItemDto>> GetMyRequestsAsync(string customerId, int page, int pageSize)
    {
        page = Math.Max(page, 1);
        pageSize = Math.Clamp(pageSize, 1, 50);
        var now = DateTime.UtcNow;

        return await _db.JobRequests
            .Where(r => r.CustomerId == customerId)
            .OrderByDescending(r => r.CreatedAt)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(r => new RequestListItemDto
            {
                Id = r.Id,
                Description = r.Description,
                ProfessionName = r.Profession.Name,
                DistrictName = r.District.Name,
                Status = (r.Status == RequestStatus.Open && r.ExpiresAt <= now)
                    ? RequestStatus.Expired.ToString()
                    : r.Status.ToString(),
                QuotesCount = r.Quotes.Count,
                CreatedAt = r.CreatedAt,
                ExpiresAt = r.ExpiresAt
            })
            .ToListAsync();
    }

    public async Task<List<RequestListItemDto>> GetNearbyForWorkerAsync(string workerId, int page, int pageSize)
    {
        page = Math.Max(page, 1);
        pageSize = Math.Clamp(pageSize, 1, 50);

        var workerState = await _db.WorkerProfiles
            .AsNoTracking()
            .Where(w => w.UserId == workerId)
            .Select(w => new
            {
                w.VerificationStatus,
                w.User.IsBlocked
            })
            .FirstOrDefaultAsync();

        if (workerState == null || workerState.VerificationStatus != VerificationStatus.Approved || workerState.IsBlocked)
            throw new BusinessException("Your account is not approved to view requests.");

        var professionIds = await _db.WorkerProfessions
            .Where(wp => wp.WorkerId == workerId && wp.Profession.IsActive)
            .Select(wp => wp.ProfessionId)
            .ToListAsync();

        var districtIds = await _db.WorkerDistricts
            .Where(wd => wd.WorkerId == workerId && wd.District.IsActive)
            .Select(wd => wd.DistrictId)
            .ToListAsync();

        var now = DateTime.UtcNow;

        return await _db.JobRequests
            .Where(r => r.Status == RequestStatus.Open
                     && r.ExpiresAt > now
                     && professionIds.Contains(r.ProfessionId)
                     && districtIds.Contains(r.DistrictId))
            .OrderByDescending(r => r.CreatedAt)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(r => new RequestListItemDto
            {
                Id = r.Id,
                Description = r.Description,
                ProfessionName = r.Profession.Name,
                DistrictName = r.District.Name,
                Status = r.Status.ToString(),
                QuotesCount = r.Quotes.Count,
                CreatedAt = r.CreatedAt,
                ExpiresAt = r.ExpiresAt
            })
            .ToListAsync();
    }

    public async Task<RequestDetailsDto> GetDetailsAsync(int id, string userId)
    {
        var request = await _db.JobRequests
            .Include(r => r.Customer)
            .Include(r => r.Profession)
            .Include(r => r.District)
            .Include(r => r.Photos)
            .Include(r => r.Quotes)
            .Include(r => r.AcceptedQuote).ThenInclude(q => q!.Worker).ThenInclude(w => w.User)
            .Include(r => r.Review)
            .FirstOrDefaultAsync(r => r.Id == id);

        if (request == null)
            throw new BusinessException("Request not found.");

        var acceptedWorker = request.AcceptedQuote?.Worker.User;

        var isCustomer = userId == request.CustomerId;
        var isAcceptedWorker = acceptedWorker != null && userId == acceptedWorker.Id;
        var hasQuoted = request.Quotes.Any(q => q.WorkerId == userId);

        var viewer = await _db.Users
            .AsNoTracking()
            .Include(u => u.WorkerProfile).ThenInclude(wp => wp!.Professions)
            .Include(u => u.WorkerProfile).ThenInclude(wp => wp!.Districts)
            .FirstOrDefaultAsync(u => u.Id == userId);

        var isAdmin = viewer?.Role == UserRole.Admin;

        var now = DateTime.UtcNow;
        var isMatchingWorker = viewer?.WorkerProfile != null
            && viewer.WorkerProfile.CanWork()
            && request.IsOpen(now)
            && viewer.WorkerProfile.Professions.Any(p => p.ProfessionId == request.ProfessionId)
            && viewer.WorkerProfile.Districts.Any(d => d.DistrictId == request.DistrictId);

        if (!isCustomer && !isAcceptedWorker && !hasQuoted && !isAdmin && !isMatchingWorker)
            throw new BusinessException("You are not allowed to view this request.");

        var isParticipantOrAdmin = isCustomer || isAcceptedWorker || hasQuoted || isAdmin;
        var effectiveStatus = (request.Status == RequestStatus.Open && request.ExpiresAt <= now)
            ? RequestStatus.Expired.ToString()
            : request.Status.ToString();

        var dto = new RequestDetailsDto
        {
            Id = request.Id,
            Description = request.Description,
            ProfessionName = request.Profession.Name,
            DistrictName = request.District.Name,
            Status = effectiveStatus,
            CreatedAt = request.CreatedAt,
            ExpiresAt = request.ExpiresAt,
            CompletedAt = isParticipantOrAdmin ? request.CompletedAt : null,
            CancelReason = isParticipantOrAdmin ? request.CancelReason : null,
            PhotoUrls = request.Photos.Select(p => p.Url).ToList(),
            CustomerName = request.Customer.FullName,
            WorkerName = isParticipantOrAdmin ? acceptedWorker?.FullName : null,
            HasReview = request.Review != null
        };

        // Quotes are paged into the details response so the quotes table renders
        // in one call, with the worker's public rating shown next to each price.
        dto.Quotes = await _db.Quotes
            .AsNoTracking()
            .Where(q => q.JobRequestId == request.Id)
            .OrderBy(q => q.Price)
            .ThenBy(q => q.Id)
            .Select(q => new RequestQuoteDto
            {
                Id = q.Id,
                WorkerId = q.WorkerId,
                WorkerName = q.Worker.User.FullName,
                WorkerAvgRating = q.Worker.AvgRating,
                WorkerRatingCount = q.Worker.RatingCount,
                WorkerCompletedJobs = q.Worker.CompletedJobsCount,
                Price = q.Price,
                DurationDays = q.DurationDays,
                Note = q.Note,
                Status = q.Status,
                CreatedAt = q.CreatedAt,
                IsMine = q.WorkerId == userId
            })
            .ToListAsync();

        var agreedOrCompleted = request.Status == RequestStatus.Agreed
                             || request.Status == RequestStatus.Completed;

        if (agreedOrCompleted && (isCustomer || isAcceptedWorker))
        {
            dto.CustomerPhone = request.Customer.PhoneNumber;
            dto.AcceptedWorkerPhone = acceptedWorker?.PhoneNumber;
        }

        return dto;
    }

    public async Task CancelAsync(int id, string userId, string? reason)
    {
        var request = await _db.JobRequests
            .Include(r => r.AcceptedQuote)
            .FirstOrDefaultAsync(r => r.Id == id);

        if (request == null)
            throw new BusinessException("Request not found.");

        var isCustomer = request.CustomerId == userId;
        var now = DateTime.UtcNow;
        string? notifyUserId = null;

        if (request.Status == RequestStatus.Open)
        {
            if (request.ExpiresAt <= now)
                throw new BusinessException("This request has expired.");

            if (!isCustomer)
                throw new BusinessException("Only the request owner can cancel an open request.");
        }
        else if (request.Status == RequestStatus.Agreed)
        {
            var isAcceptedWorker = request.AcceptedQuote != null
                                && request.AcceptedQuote.WorkerId == userId;

            if (!isCustomer && !isAcceptedWorker)
                throw new BusinessException("You are not allowed to cancel this request.");

            if (string.IsNullOrWhiteSpace(reason))
                throw new BusinessException("A cancellation reason is required.");

            // D3: Close the accepted quote and notify the other party
            if (request.AcceptedQuote != null)
            {
                request.AcceptedQuote.Status = QuoteStatus.Withdrawn;

                notifyUserId = isCustomer
                    ? request.AcceptedQuote.WorkerId
                    : request.CustomerId;
            }
        }
        else
        {
            throw new BusinessException("This request can no longer be cancelled.");
        }

        request.Status = RequestStatus.Cancelled;
        request.CancelReason = reason?.Trim();

        try
        {
            await _db.SaveChangesAsync();
        }
        catch (DbUpdateConcurrencyException)
        {
            throw new BusinessException("This request was already updated. Please refresh.");
        }

        // Notify the other party after the commit.
        if (notifyUserId != null)
        {
            await BestEffort.RunAsync(() => _notifications.NotifyAsync(
                notifyUserId,
                "An agreed job request was cancelled.",
                $"/requests/{request.Id}"));
        }
    }

    public async Task CompleteAsync(int id, string customerId)
    {
        var request = await _db.JobRequests
            .Include(r => r.AcceptedQuote)
            .FirstOrDefaultAsync(r => r.Id == id);

        if (request == null)
            throw new BusinessException("Request not found.");

        if (request.CustomerId != customerId)
            throw new BusinessException("Only the request owner can complete it.");

        if (request.Status != RequestStatus.Agreed)
            throw new BusinessException("Only an agreed request can be completed.");

        var now = DateTime.UtcNow;
        request.Status = RequestStatus.Completed;
        request.CompletedAt = now;

        var workerId = request.AcceptedQuote?.WorkerId;

        await using var transaction = await _db.Database.BeginTransactionAsync();
        try
        {
            await _db.SaveChangesAsync();

            // Atomic increment inside the same transaction
            if (workerId != null)
            {
                await _db.WorkerProfiles
                    .Where(w => w.UserId == workerId)
                    .ExecuteUpdateAsync(s => s.SetProperty(
                        w => w.CompletedJobsCount,
                        w => w.CompletedJobsCount + 1));
            }

            await transaction.CommitAsync();
        }
        catch (DbUpdateConcurrencyException)
        {
            await transaction.RollbackAsync();
            throw new BusinessException("This request was already updated. Please refresh.");
        }
        catch
        {
            await transaction.RollbackAsync();
            throw;
        }

        // Notify after the commit so a failed push cannot roll back the completion.
        if (workerId != null)
        {
            await BestEffort.RunAsync(() => _notifications.NotifyAsync(
                workerId,
                "Your job was marked as completed by the customer.",
                $"/requests/{request.Id}"));
        }
    }
}