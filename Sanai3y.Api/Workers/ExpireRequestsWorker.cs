using Microsoft.EntityFrameworkCore;
using Sanai3y.Data;
using Sanai3y.Data.Enums;
using Sanai3y.Services.Common;
using Sanai3y.Services.Notifications;

namespace Sanai3y.Api.Workers;

/// <summary>
/// Hourly sweep that moves Open requests past their ExpiresAt to Expired and notifies each customer
/// (AI Context rule 10). Notifications are sent after the UPDATE commits, through INotificationService,
/// so a push failure never undoes an expiry.
/// </summary>
public class ExpireRequestsWorker : BackgroundService
{
    private static readonly TimeSpan Interval = TimeSpan.FromHours(1);

    // Give the app (seed, first requests) time to settle before the first sweep in Development.
    private static readonly TimeSpan StartupDelay = TimeSpan.FromSeconds(30);

    private readonly IServiceScopeFactory _scopeFactory;
    private readonly ILogger<ExpireRequestsWorker> _logger;

    public ExpireRequestsWorker(IServiceScopeFactory scopeFactory, ILogger<ExpireRequestsWorker> logger)
    {
        _scopeFactory = scopeFactory;
        _logger = logger;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        try
        {
            await Task.Delay(StartupDelay, stoppingToken);
        }
        catch (OperationCanceledException)
        {
            return;
        }

        while (!stoppingToken.IsCancellationRequested)
        {
            await SweepAsync(stoppingToken);

            try
            {
                await Task.Delay(Interval, stoppingToken);
            }
            catch (OperationCanceledException)
            {
                break;
            }
        }
    }

    private async Task SweepAsync(CancellationToken stoppingToken)
    {
        try
        {
            using var scope = _scopeFactory.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var notifications = scope.ServiceProvider.GetRequiredService<INotificationService>();

            var now = DateTime.UtcNow;

            // Collect the ids and customers before updating.
            var expiring = await db.JobRequests
                .AsNoTracking()
                .Where(r => r.Status == RequestStatus.Open && r.ExpiresAt <= now)
                .Select(r => new { r.Id, r.CustomerId })
                .ToListAsync(stoppingToken);

            if (expiring.Count == 0)
                return;

            var ids = expiring.Select(r => r.Id).ToList();

            // Conditional update: only rows still Open expire (a concurrent accept is unaffected).
            var expiredCount = await db.JobRequests
                .Where(r => ids.Contains(r.Id) && r.Status == RequestStatus.Open)
                .ExecuteUpdateAsync(
                    s => s.SetProperty(r => r.Status, RequestStatus.Expired),
                    stoppingToken);

            if (expiredCount == 0)
                return;

            _logger.LogInformation("Expired {Count} open job requests.", expiredCount);

            // Notify only the customers whose request actually expired, after the update committed.
            foreach (var request in expiring)
            {
                await BestEffort.RunAsync(
                    () => notifications.NotifyAsync(
                        request.CustomerId,
                        "Your job request expired without an accepted quote.",
                        $"/requests/{request.Id}"),
                    ex => _logger.LogWarning(
                        ex, "Failed to notify customer {CustomerId} about expired request {RequestId}.",
                        request.CustomerId, request.Id));
            }
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            _logger.LogError(ex, "Error occurred while expiring job requests.");
        }
    }
}
