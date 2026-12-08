using Microsoft.EntityFrameworkCore;
using Sanai3y.Data;
using Sanai3y.Data.Entities;

namespace Sanai3y.Services.Reviews;

/// <summary>
/// Recalculates a worker's AvgRating (rounded to 1 decimal, per AI Context rule 6) and RatingCount
/// from the worker's visible (non-hidden) reviews. Called after a review is created and after one is
/// hidden, so both paths stay consistent.
/// </summary>
public static class RatingCalculator
{
    public static async Task RecalculateAsync(AppDbContext db, string workerId)
    {
        var worker = await db.WorkerProfiles
            .FirstOrDefaultAsync(w => w.UserId == workerId);

        if (worker is null)
            return;

        var visible = db.Reviews
            .Where(r => r.WorkerId == workerId && !r.IsHidden);

        var count = await visible.CountAsync();

        if (count == 0)
        {
            worker.RatingCount = 0;
            worker.AvgRating = 0m;
            return;
        }

        var sum = await visible.SumAsync(r => (decimal)r.Stars);
        worker.RatingCount = count;
        worker.AvgRating = Math.Round(sum / count, 1, MidpointRounding.AwayFromZero);
    }
}
