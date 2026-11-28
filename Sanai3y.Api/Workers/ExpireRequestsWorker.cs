using Microsoft.EntityFrameworkCore;
using Sanai3y.Data;
using Sanai3y.Data.Enums;

namespace Sanai3y.Api.Workers;

public class ExpireRequestsWorker : BackgroundService
{
    private readonly IServiceScopeFactory _scopeFactory;
    private readonly ILogger<ExpireRequestsWorker> _logger;

    public ExpireRequestsWorker(IServiceScopeFactory scopeFactory, ILogger<ExpireRequestsWorker> logger)
    {
        _scopeFactory = scopeFactory;
        _logger = logger;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                using var scope = _scopeFactory.CreateScope();
                var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
                var now = DateTime.UtcNow;

                var expiredCount = await db.JobRequests
                    .Where(r => r.Status == RequestStatus.Open && r.ExpiresAt <= now)
                    .ExecuteUpdateAsync(
                        s => s.SetProperty(r => r.Status, RequestStatus.Expired),
                        stoppingToken);

                if (expiredCount > 0)
                    _logger.LogInformation("Expired {Count} open job requests.", expiredCount);
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                _logger.LogError(ex, "Error occurred while expiring job requests.");
            }

            await Task.Delay(TimeSpan.FromHours(1), stoppingToken);
        }
    }
}