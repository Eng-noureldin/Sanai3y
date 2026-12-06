using Microsoft.EntityFrameworkCore;
using Sanai3y.Data;
using Sanai3y.Data.Entities;
using Sanai3y.Data.Enums;
using Sanai3y.Services.Common;
using Sanai3y.Services.Dtos.Reviews;

namespace Sanai3y.Services.Reviews;

public class ReviewService : IReviewService
{
    private readonly AppDbContext _db;

    public ReviewService(AppDbContext db)
    {
        _db = db;
    }

    public async Task<int> CreateAsync(
        int jobRequestId,
        string customerId,
        CreateReviewDto dto)
    {
        if (dto.Stars is < 1 or > 5)
            throw new BusinessException("Stars must be between 1 and 5.");

        if (dto.Comment?.Length > 500)
            throw new BusinessException("Comment cannot exceed 500 characters.");

        var request = await _db.JobRequests
            .Include(r => r.AcceptedQuote)
            .FirstOrDefaultAsync(r => r.Id == jobRequestId);

        if (request is null)
            throw new BusinessException("Job request not found.");

        if (request.CustomerId != customerId)
            throw new BusinessException("Only the request owner can review the worker.");

        if (request.Status != RequestStatus.Completed)
            throw new BusinessException("You can only review completed requests.");

        if (request.AcceptedQuote is null)
            throw new BusinessException("No accepted worker was found for this request.");

        var alreadyReviewed = await _db.Reviews
            .AnyAsync(r => r.JobRequestId == jobRequestId);

        if (alreadyReviewed)
            throw new BusinessException("This request has already been reviewed.");

        var worker = await _db.WorkerProfiles
            .FirstOrDefaultAsync(w => w.UserId == request.AcceptedQuote.WorkerId);

        if (worker is null)
            throw new BusinessException("Worker profile not found.");

        var review = new Review
        {
            JobRequestId = jobRequestId,
            CustomerId = customerId,
            WorkerId = worker.UserId,
            Stars = dto.Stars,
            Comment = string.IsNullOrWhiteSpace(dto.Comment)
                ? null
                : dto.Comment.Trim(),
            CreatedAt = DateTime.UtcNow
        };

        var newRatingCount = worker.RatingCount + 1;
        worker.AvgRating =
            ((worker.AvgRating * worker.RatingCount) + dto.Stars) / newRatingCount;
        worker.RatingCount = newRatingCount;

        _db.Reviews.Add(review);
        await _db.SaveChangesAsync();

        return review.Id;
    }

    public async Task<PagedResult<ReviewDto>> GetWorkerReviewsAsync(
        string workerId,
        int page,
        int pageSize)
    {
        page = Math.Max(page, 1);
        pageSize = Math.Clamp(pageSize, 1, 50);

        var workerExists = await _db.WorkerProfiles
            .AnyAsync(w => w.UserId == workerId);

        if (!workerExists)
            throw new BusinessException("Worker not found.");

        var query = _db.Reviews
            .AsNoTracking()
            .Where(r => r.WorkerId == workerId && !r.IsHidden);

        var totalCount = await query.CountAsync();

        var items = await query
            .OrderByDescending(r => r.CreatedAt)
            .ThenByDescending(r => r.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(r => new ReviewDto
            {
                Id = r.Id,
                JobRequestId = r.JobRequestId,
                CustomerName = r.Customer.FullName,
                Stars = r.Stars,
                Comment = r.Comment,
                CreatedAt = r.CreatedAt
            })
            .ToListAsync();

        return new PagedResult<ReviewDto>
        {
            Items = items,
            Page = page,
            PageSize = pageSize,
            TotalCount = totalCount
        };
    }
}
