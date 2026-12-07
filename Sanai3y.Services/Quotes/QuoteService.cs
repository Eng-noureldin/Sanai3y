using Microsoft.EntityFrameworkCore;
using Sanai3y.Data;
using Sanai3y.Data.Entities;
using Sanai3y.Data.Enums;
using Sanai3y.Services.Common;
using Sanai3y.Services.Dtos.Quotes;
using Sanai3y.Services.Notifications;

namespace Sanai3y.Services.Quotes;

public class QuoteService : IQuoteService
{
    private readonly AppDbContext _db;
    private readonly INotificationService _notifications;

    public QuoteService(AppDbContext db, INotificationService notifications)
    {
        _db = db;
        _notifications = notifications;
    }

    // Worker submits one quote for an Open request that matches their profession and district.
    public async Task<QuoteDto> SubmitAsync(string workerId, int requestId, CreateQuoteDto dto)
    {
        await EnsureWorkerCanWorkAsync(workerId);

        var request = await _db.JobRequests.FirstOrDefaultAsync(r => r.Id == requestId)
            ?? throw new BusinessException("Request not found.");

        if (!request.IsOpen(DateTime.UtcNow))
            throw new BusinessException("This request is no longer open.");

        var matchesProfession = await _db.WorkerProfessions
            .AnyAsync(wp => wp.WorkerId == workerId && wp.ProfessionId == request.ProfessionId);

        var matchesDistrict = await _db.WorkerDistricts
            .AnyAsync(wd => wd.WorkerId == workerId && wd.DistrictId == request.DistrictId);

        if (!matchesProfession || !matchesDistrict)
            throw new BusinessException("This request is outside your professions or districts.");

        // Withdrawn quotes still count, because of the unique (JobRequestId, WorkerId) index.
        var alreadyQuoted = await _db.Quotes
            .AnyAsync(q => q.JobRequestId == requestId && q.WorkerId == workerId);

        if (alreadyQuoted)
            throw new BusinessException("You have already sent a quote for this request.");

        var quote = new Quote
        {
            JobRequestId = requestId,
            WorkerId = workerId,
            Price = dto.Price,
            DurationDays = dto.DurationDays,
            Note = dto.Note?.Trim() ?? string.Empty,
            Status = QuoteStatus.Pending,
            CreatedAt = DateTime.UtcNow
        };

        _db.Quotes.Add(quote);
        await _db.SaveChangesAsync();

        // Notify the customer after the quote is committed.
        await BestEffort.RunAsync(() => _notifications.NotifyAsync(
            request.CustomerId,
            "You received a new quote for your request.",
            $"/requests/{requestId}"));

        return ToDto(quote);
    }

    // Worker edits their own quote while it is Pending and the request is still Open.
    public async Task<QuoteDto> UpdateAsync(string workerId, int quoteId, UpdateQuoteDto dto)
    {
        await EnsureWorkerCanWorkAsync(workerId);

        var quote = await _db.Quotes
            .Include(q => q.JobRequest)
            .FirstOrDefaultAsync(q => q.Id == quoteId)
            ?? throw new BusinessException("Quote not found.");

        if (quote.WorkerId != workerId)
            throw new BusinessException("This is not your quote.");

        if (!quote.IsPending())
            throw new BusinessException("Only a pending quote can be changed.");

        if (!quote.JobRequest.IsOpen(DateTime.UtcNow))
            throw new BusinessException("This request is no longer open.");

        quote.Price = dto.Price;
        quote.DurationDays = dto.DurationDays;
        quote.Note = dto.Note?.Trim() ?? string.Empty;

        await _db.SaveChangesAsync();
        return ToDto(quote);
    }

    // Worker withdraws their own pending quote while the request is still Open.
    public async Task<QuoteDto> WithdrawAsync(string workerId, int quoteId)
    {
        await EnsureWorkerCanWorkAsync(workerId);

        var quote = await _db.Quotes
            .Include(q => q.JobRequest)
            .FirstOrDefaultAsync(q => q.Id == quoteId)
            ?? throw new BusinessException("Quote not found.");

        if (quote.WorkerId != workerId)
            throw new BusinessException("This is not your quote.");

        if (!quote.IsPending())
            throw new BusinessException("Only a pending quote can be withdrawn.");

        if (!quote.JobRequest.IsOpen(DateTime.UtcNow))
            throw new BusinessException("This request is no longer open.");

        quote.Status = QuoteStatus.Withdrawn;

        await _db.SaveChangesAsync();
        return ToDto(quote);
    }

    // Customer accepts exactly one quote. Other pending quotes become Rejected.
    // RowVersion on JobRequest protects against two accepts happening at the same time.
    public async Task<QuoteDto> AcceptAsync(string customerId, int quoteId)
    {
        var quote = await _db.Quotes
            .Include(q => q.JobRequest).ThenInclude(r => r.Quotes)
            .FirstOrDefaultAsync(q => q.Id == quoteId)
            ?? throw new BusinessException("Quote not found.");

        var request = quote.JobRequest;

        if (request.CustomerId != customerId)
            throw new BusinessException("This is not your request.");

        if (!request.IsOpen(DateTime.UtcNow))
            throw new BusinessException("This request is no longer open.");

        if (!quote.IsPending())
            throw new BusinessException("This quote can no longer be accepted.");

        quote.Status = QuoteStatus.Accepted;

        var rejectedWorkerIds = new List<string>();

        foreach (var other in request.Quotes.Where(q => q.Id != quoteId && q.IsPending()))
        {
            other.Status = QuoteStatus.Rejected;
            rejectedWorkerIds.Add(other.WorkerId);
        }

        request.Status = RequestStatus.Agreed;
        request.AcceptedQuoteId = quote.Id;

        try
        {
            await _db.SaveChangesAsync();
        }
        catch (DbUpdateConcurrencyException)
        {
            throw new BusinessException("This request was already updated. Please refresh.");
        }

        // Notify after the commit: the accepted worker, then every rejected one.
        await BestEffort.RunAsync(() => _notifications.NotifyAsync(
            quote.WorkerId,
            "Your quote was accepted",
            $"/requests/{request.Id}"));

        foreach (var rejectedWorkerId in rejectedWorkerIds)
        {
            await BestEffort.RunAsync(() => _notifications.NotifyAsync(
                rejectedWorkerId,
                "The customer chose another quote",
                $"/requests/{request.Id}"));
        }

        return ToDto(quote);
    }

    private async Task EnsureWorkerCanWorkAsync(string workerId)
    {
        var worker = await _db.WorkerProfiles
            .Include(w => w.User)
            .FirstOrDefaultAsync(w => w.UserId == workerId)
            ?? throw new BusinessException("Worker profile not found.");

        if (!worker.CanWork())
            throw new BusinessException("Your account is not approved to do this.");
    }

    private static QuoteDto ToDto(Quote quote) => new()
    {
        Id = quote.Id,
        JobRequestId = quote.JobRequestId,
        WorkerId = quote.WorkerId,
        Price = quote.Price,
        DurationDays = quote.DurationDays,
        Note = quote.Note,
        Status = quote.Status,
        CreatedAt = quote.CreatedAt
    };
}
