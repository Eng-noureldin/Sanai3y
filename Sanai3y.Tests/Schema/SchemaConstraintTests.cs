using Microsoft.EntityFrameworkCore;
using Sanai3y.Data;
using Sanai3y.Data.Entities;
using Sanai3y.Data.Enums;
using Xunit;

namespace Sanai3y.Tests.Schema;

/// <summary>
/// Proves the schema now enforces the ERD rules at the database level (check constraints)
/// and that worker profiles expose the raw lookup ids the edit form needs.
/// </summary>
[Collection(nameof(SqlServerCollection))]
public class SchemaConstraintTests
{
    private readonly TestDb _db;

    public SchemaConstraintTests(SqlServerFixture fixture) => _db = fixture.Db;

    [Fact]
    public async Task Review_WithStarsOutOfRange_IsRejectedByCheckConstraint()
    {
        var requestId = await SeedCompletedRequestAsync();
        var (customerId, workerId) = await ReviewParticipantsAsync(requestId);

        await using var db = _db.CreateContext();
        db.Reviews.Add(new Review
        {
            JobRequestId = requestId,
            CustomerId = customerId,
            WorkerId = workerId,
            Stars = 6,
            Comment = "invalid",
            CreatedAt = TestData.Now
        });

        await Assert.ThrowsAsync<DbUpdateException>(() => db.SaveChangesAsync());
    }

    [Fact]
    public async Task Quote_WithNonPositivePrice_IsRejectedByCheckConstraint()
    {
        var requestId = await SeedCompletedRequestAsync();
        var workerId = await CreateApprovedWorkerAsync();

        await using var db = _db.CreateContext();
        db.Quotes.Add(new Quote
        {
            JobRequestId = requestId,
            WorkerId = workerId,
            Price = 0m,
            DurationDays = 1,
            Note = "free",
            Status = QuoteStatus.Pending,
            CreatedAt = TestData.Now
        });

        await Assert.ThrowsAsync<DbUpdateException>(() => db.SaveChangesAsync());
    }

    [Fact]
    public async Task Quote_WithNonPositiveDuration_IsRejectedByCheckConstraint()
    {
        var requestId = await SeedCompletedRequestAsync();
        var workerId = await CreateApprovedWorkerAsync();

        await using var db = _db.CreateContext();
        db.Quotes.Add(new Quote
        {
            JobRequestId = requestId,
            WorkerId = workerId,
            Price = 100m,
            DurationDays = 0,
            Note = "zero days",
            Status = QuoteStatus.Pending,
            CreatedAt = TestData.Now
        });

        await Assert.ThrowsAsync<DbUpdateException>(() => db.SaveChangesAsync());
    }

    [Fact]
    public async Task WorkerProfileDto_ExposesRawLookupIds()
    {
        await using var db = _db.CreateContext();
        var (city, district, profession) = await TestData.CreateLookupsAsync(db);

        var worker = new User
        {
            UserName = $"profile.{Guid.NewGuid():N}@test.local",
            Email = $"profile.{Guid.NewGuid():N}@test.local",
            FullName = "Profile Worker",
            Role = UserRole.Worker,
            CreatedAt = TestData.Now
        };
        db.Users.Add(worker);
        await db.SaveChangesAsync();

        var profile = new WorkerProfile
        {
            UserId = worker.Id,
            CityId = city.Id,
            Bio = "x",
            ExperienceYears = 3,
            VerificationStatus = VerificationStatus.Approved
        };
        profile.Professions.Add(new WorkerProfession { ProfessionId = profession.Id, WorkerId = worker.Id });
        profile.Districts.Add(new WorkerDistrict { DistrictId = district.Id, WorkerId = worker.Id });
        db.WorkerProfiles.Add(profile);
        await db.SaveChangesAsync();

        var service = TestServices.Workers(_db.CreateContext());
        var dto = await service.GetProfileAsync(worker.Id);

        Assert.NotNull(dto);
        Assert.Equal(city.Id, dto!.CityId);
        Assert.Equal(new[] { district.Id }, dto.DistrictIds);
        Assert.Equal(new[] { profession.Id }, dto.ProfessionIds);
    }

    /// <summary>Creates a Completed request with an accepted quote; returns the request id.</summary>
    private async Task<int> SeedCompletedRequestAsync()
    {
        await using var db = _db.CreateContext();
        var (city, district, profession) = await TestData.CreateLookupsAsync(db);

        var customer = NewUser("schema.c", UserRole.Customer);
        var worker = NewUser("schema.w", UserRole.Worker);
        db.Users.AddRange(customer, worker);
        await db.SaveChangesAsync();

        db.WorkerProfiles.Add(new WorkerProfile
        {
            UserId = worker.Id,
            CityId = city.Id,
            Bio = "x",
            VerificationStatus = VerificationStatus.Approved
        });
        await db.SaveChangesAsync();

        var request = new JobRequest
        {
            CustomerId = customer.Id,
            ProfessionId = profession.Id,
            DistrictId = district.Id,
            Description = "A completed request used to test schema constraints.",
            Status = RequestStatus.Completed,
            CreatedAt = TestData.Now,
            ExpiresAt = TestData.Now.AddDays(7),
            CompletedAt = TestData.Now
        };
        db.JobRequests.Add(request);
        await db.SaveChangesAsync();

        var quote = new Quote
        {
            JobRequestId = request.Id,
            WorkerId = worker.Id,
            Price = 100m,
            DurationDays = 1,
            Note = "Accepted",
            Status = QuoteStatus.Accepted,
            CreatedAt = TestData.Now
        };
        db.Quotes.Add(quote);
        await db.SaveChangesAsync();

        request.AcceptedQuoteId = quote.Id;
        await db.SaveChangesAsync();

        return request.Id;
    }

    private async Task<(string CustomerId, string WorkerId)> ReviewParticipantsAsync(int requestId)
    {
        await using var db = _db.CreateContext();
        var request = await db.JobRequests.AsNoTracking().SingleAsync(r => r.Id == requestId);
        var quote = await db.Quotes.AsNoTracking().SingleAsync(q => q.JobRequestId == requestId);
        return (request.CustomerId, quote.WorkerId);
    }

    /// <summary>
    /// Creates an approved worker with a profile so quote rows satisfy the WorkerProfiles FK.
    /// Returns the new worker's user id.
    /// </summary>
    private async Task<string> CreateApprovedWorkerAsync()
    {
        await using var db = _db.CreateContext();
        var (city, _, _) = await TestData.CreateLookupsAsync(db);

        var worker = NewUser("schema.q", UserRole.Worker);
        db.Users.Add(worker);
        await db.SaveChangesAsync();

        db.WorkerProfiles.Add(new WorkerProfile
        {
            UserId = worker.Id,
            CityId = city.Id,
            Bio = "x",
            VerificationStatus = VerificationStatus.Approved
        });
        await db.SaveChangesAsync();

        return worker.Id;
    }

    private static User NewUser(string prefix, UserRole role) => new()
    {
        UserName = $"{prefix}.{Guid.NewGuid():N}@test.local",
        Email = $"{prefix}.{Guid.NewGuid():N}@test.local",
        FullName = "Schema Test User",
        Role = role,
        CreatedAt = TestData.Now
    };
}
