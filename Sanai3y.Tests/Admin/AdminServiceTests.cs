using Microsoft.EntityFrameworkCore;
using Sanai3y.Data;
using Sanai3y.Data.Entities;
using Sanai3y.Data.Enums;
using Sanai3y.Services.Common;
using Xunit;

namespace Sanai3y.Tests.Admin;

/// <summary>
/// Behaviour tests for the admin module against a real SQL Server database.
/// Every test seeds its own users so they can run against the shared fixture.
/// </summary>
[Collection(nameof(SqlServerCollection))]
public class AdminServiceTests
{
    private readonly TestDb _db;

    public AdminServiceTests(SqlServerFixture fixture) => _db = fixture.Db;

    [Fact]
    public async Task ApproveWorkerAsync_MovesPendingToApproved()
    {
        await using var db = _db.CreateContext();
        var workerId = await TestData.CreateWorkerAsync(db, VerificationStatus.Pending);

        var admin = TestServices.Admin(_db.CreateContext());
        await admin.ApproveWorkerAsync(workerId);

        await using var verify = _db.CreateContext();
        var worker = await verify.WorkerProfiles.SingleAsync(w => w.UserId == workerId);
        Assert.Equal(VerificationStatus.Approved, worker.VerificationStatus);
        Assert.Null(worker.RejectReason);
    }

    [Fact]
    public async Task ApproveWorkerAsync_AlreadyApproved_Throws()
    {
        await using var db = _db.CreateContext();
        var workerId = await TestData.CreateWorkerAsync(db, VerificationStatus.Approved);

        var admin = TestServices.Admin(_db.CreateContext());
        var ex = await Assert.ThrowsAsync<BusinessException>(
            () => admin.ApproveWorkerAsync(workerId));

        Assert.Contains("already approved", ex.Message, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task RejectWorkerAsync_RequiresReason()
    {
        await using var db = _db.CreateContext();
        var workerId = await TestData.CreateWorkerAsync(db, VerificationStatus.Pending);

        var admin = TestServices.Admin(_db.CreateContext());
        var ex = await Assert.ThrowsAsync<BusinessException>(
            () => admin.RejectWorkerAsync(workerId, "   "));

        Assert.Contains("reason", ex.Message, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task RejectWorkerAsync_SetsRejectedAndReason()
    {
        await using var db = _db.CreateContext();
        var workerId = await TestData.CreateWorkerAsync(db, VerificationStatus.Pending);

        var admin = TestServices.Admin(_db.CreateContext());
        await admin.RejectWorkerAsync(workerId, "Blurry ID photo");

        await using var verify = _db.CreateContext();
        var worker = await verify.WorkerProfiles.SingleAsync(w => w.UserId == workerId);
        Assert.Equal(VerificationStatus.Rejected, worker.VerificationStatus);
        Assert.Equal("Blurry ID photo", worker.RejectReason);
    }

    [Fact]
    public async Task SetBlockedAsync_BlocksAndUnblocks()
    {
        await using var db = _db.CreateContext();
        var userId = await TestData.CreateCustomerAsync(db);

        var admin = TestServices.Admin(_db.CreateContext());
        await admin.SetBlockedAsync(userId, true);

        await using (var verify = _db.CreateContext())
            Assert.True((await verify.Users.SingleAsync(u => u.Id == userId)).IsBlocked);

        await admin.SetBlockedAsync(userId, false);

        await using (var verify = _db.CreateContext())
            Assert.False((await verify.Users.SingleAsync(u => u.Id == userId)).IsBlocked);
    }

    [Fact]
    public async Task SetBlockedAsync_CannotBlockAdmin()
    {
        await using var db = _db.CreateContext();
        var adminUser = new User
        {
            UserName = "admin.blocked@test.local",
            Email = "admin.blocked@test.local",
            FullName = "Admin",
            Role = UserRole.Admin,
            CreatedAt = TestData.Now
        };
        db.Users.Add(adminUser);
        await db.SaveChangesAsync();

        var admin = TestServices.Admin(_db.CreateContext());
        var ex = await Assert.ThrowsAsync<BusinessException>(
            () => admin.SetBlockedAsync(adminUser.Id, true));

        Assert.Contains("Administrators cannot be blocked", ex.Message, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task HideReviewAsync_RecalculatesRatingToVisibleReviewsOnly()
    {
        // Seed a worker plus two reviews (5 and 1). Average = 3.0.
        await using var db = _db.CreateContext();
        var workerId = await SeedWorkerWithTwoReviewsAsync(db);

        await using (var verify = _db.CreateContext())
        {
            var worker = await verify.WorkerProfiles.SingleAsync(w => w.UserId == workerId);
            Assert.Equal(2, worker.RatingCount);
            Assert.Equal(3.0m, worker.AvgRating);
        }

        var hiddenId = await _db.CreateContext().Reviews
            .Where(r => r.WorkerId == workerId && r.Stars == 1)
            .Select(r => r.Id)
            .SingleAsync();

        var admin = TestServices.Admin(_db.CreateContext());
        await admin.HideReviewAsync(hiddenId);

        await using var after = _db.CreateContext();
        var afterWorker = await after.WorkerProfiles.SingleAsync(w => w.UserId == workerId);
        Assert.Equal(1, afterWorker.RatingCount);
        Assert.Equal(5.0m, afterWorker.AvgRating);
        Assert.True((await after.Reviews.SingleAsync(r => r.Id == hiddenId)).IsHidden);
    }

    [Fact]
    public async Task GetStatsAsync_CountsMatchTheDatabase()
    {
        var admin = TestServices.Admin(_db.CreateContext());
        var stats = await admin.GetStatsAsync();

        await using var verify = _db.CreateContext();

        Assert.Equal(await verify.Users.CountAsync(), stats.TotalUsers);
        Assert.Equal(await verify.Users.CountAsync(u => u.Role == UserRole.Customer), stats.TotalCustomers);
        Assert.Equal(await verify.Users.CountAsync(u => u.Role == UserRole.Worker), stats.TotalWorkers);
        Assert.Equal(await verify.JobRequests.CountAsync(), stats.TotalRequests);
        Assert.Equal(
            stats.TotalRequests,
            stats.OpenRequests + stats.AgreedRequests + stats.CompletedRequests
            + stats.CancelledRequests + stats.ExpiredRequests);
    }

    [Fact]
    public async Task CreateCityAsync_DuplicateName_Throws()
    {
        var name = "Unique City " + Guid.NewGuid().ToString("N")[..8];

        var admin = TestServices.Admin(_db.CreateContext());
        await admin.CreateCityAsync(name);

        var ex = await Assert.ThrowsAsync<BusinessException>(
            () => TestServices.Admin(_db.CreateContext()).CreateCityAsync("  " + name + "  "));

        Assert.Contains("already exists", ex.Message, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task CreateAndDeactivateCity_HidesItFromPublicLookups()
    {
        var name = "City To Toggle " + Guid.NewGuid().ToString("N")[..8];

        var admin = TestServices.Admin(_db.CreateContext());
        var id = await admin.CreateCityAsync(name);

        await using (var check = _db.CreateContext())
            Assert.True((await check.Cities.SingleAsync(c => c.Id == id)).IsActive);

        await admin.SetCityActiveAsync(id, false);

        await using var verify = _db.CreateContext();
        Assert.False((await verify.Cities.SingleAsync(c => c.Id == id)).IsActive);
    }

    [Fact]
    public async Task CreateDistrictAsync_RequiresExistingCity()
    {
        var admin = TestServices.Admin(_db.CreateContext());
        var ex = await Assert.ThrowsAsync<BusinessException>(
            () => admin.CreateDistrictAsync(999_999, "Nowhere"));

        Assert.Contains("City not found", ex.Message, StringComparison.OrdinalIgnoreCase);
    }

    private static async Task<string> SeedWorkerWithTwoReviewsAsync(AppDbContext db)
    {
        var (city, district, profession) = await TestData.CreateLookupsAsync(db);

        var customer = new User
        {
            UserName = $"rev.c.{Guid.NewGuid():N}@test.local",
            Email = $"rev.c.{Guid.NewGuid():N}@test.local",
            FullName = "Review Customer",
            Role = UserRole.Customer,
            CreatedAt = TestData.Now
        };
        var worker = new User
        {
            UserName = $"rev.w.{Guid.NewGuid():N}@test.local",
            Email = $"rev.w.{Guid.NewGuid():N}@test.local",
            FullName = "Review Worker",
            Role = UserRole.Worker,
            CreatedAt = TestData.Now
        };
        db.Users.AddRange(customer, worker);
        await db.SaveChangesAsync();

        db.WorkerProfiles.Add(new WorkerProfile
        {
            UserId = worker.Id,
            CityId = city.Id,
            Bio = "x",
            VerificationStatus = VerificationStatus.Approved,
            RatingCount = 2,
            AvgRating = 3.0m
        });
        await db.SaveChangesAsync();

        for (var i = 0; i < 2; i++)
        {
            var request = new JobRequest
            {
                CustomerId = customer.Id,
                ProfessionId = profession.Id,
                DistrictId = district.Id,
                Description = "A completed request used for a review test.",
                Status = RequestStatus.Completed,
                CreatedAt = TestData.Now,
                ExpiresAt = TestData.Now.AddDays(7),
                CompletedAt = TestData.Now
            };
            db.JobRequests.Add(request);
            await db.SaveChangesAsync();

            db.Reviews.Add(new Review
            {
                JobRequestId = request.Id,
                CustomerId = customer.Id,
                WorkerId = worker.Id,
                Stars = i == 0 ? 5 : 1,
                Comment = "test",
                CreatedAt = TestData.Now
            });
            await db.SaveChangesAsync();
        }

        return worker.Id;
    }
}
