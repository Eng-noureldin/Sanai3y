using Sanai3y.Data;
using Sanai3y.Data.Entities;
using Sanai3y.Data.Enums;

namespace Sanai3y.Tests;

/// <summary>
/// Builds the small graph every service test needs: a city, district and profession, some users,
/// and optionally an Open request with two Pending quotes. Every call gets a unique suffix so that
/// multiple tests can seed into the shared SQL Server test database without clashing.
/// </summary>
public static class TestData
{
    public static readonly DateTime Now = new(2026, 12, 7, 10, 0, 0, DateTimeKind.Utc);

    public static async Task<(string customerId, string workerAId, string workerBId,
                              int quoteAId, int quoteBId, int requestId)>
        CreateOpenRequestWithTwoQuotesAsync(AppDbContext db)
    {
        var (city, district, profession) = await CreateLookupsAsync(db);

        var customer = NewUser("customer", "Test Customer", UserRole.Customer);
        var workerA = NewUser("worker.a", "Worker A", UserRole.Worker);
        var workerB = NewUser("worker.b", "Worker B", UserRole.Worker);

        db.Users.AddRange(customer, workerA, workerB);
        await db.SaveChangesAsync();

        db.WorkerProfiles.AddRange(
            NewWorkerProfile(workerA, city, profession, district, VerificationStatus.Approved),
            NewWorkerProfile(workerB, city, profession, district, VerificationStatus.Approved));
        await db.SaveChangesAsync();

        var request = new JobRequest
        {
            CustomerId = customer.Id,
            ProfessionId = profession.Id,
            DistrictId = district.Id,
            Description = "A test request long enough to satisfy validation.",
            Status = RequestStatus.Open,
            CreatedAt = Now,
            ExpiresAt = Now.AddDays(7)
        };

        db.JobRequests.Add(request);
        await db.SaveChangesAsync();

        var quoteA = NewQuote(request.Id, workerA.Id, 300m);
        var quoteB = NewQuote(request.Id, workerB.Id, 250m);

        db.Quotes.AddRange(quoteA, quoteB);
        await db.SaveChangesAsync();

        return (customer.Id, workerA.Id, workerB.Id, quoteA.Id, quoteB.Id, request.Id);
    }

    /// <summary>Creates a city, one district under it, and one profession. All active.</summary>
    public static async Task<(City city, District district, Profession profession)>
        CreateLookupsAsync(AppDbContext db)
    {
        var suffix = Unique();

        var city = new City { Name = "Test City " + suffix, IsActive = true };
        var district = new District { Name = "Test District " + suffix, IsActive = true, City = city };
        var profession = new Profession { Name = "Test Profession " + suffix, IsActive = true };

        db.Cities.Add(city);
        db.Districts.Add(district);
        db.Professions.Add(profession);
        await db.SaveChangesAsync();

        return (city, district, profession);
    }

    /// <summary>
    /// Creates a worker in the given verification state, with a city/district/profession,
    /// ready for approval/rejection tests. Returns the worker's user id.
    /// </summary>
    public static async Task<string> CreateWorkerAsync(
        AppDbContext db,
        VerificationStatus status = VerificationStatus.Pending)
    {
        var (city, district, profession) = await CreateLookupsAsync(db);

        var worker = NewUser("worker", "Pending Worker", UserRole.Worker);
        db.Users.Add(worker);
        await db.SaveChangesAsync();

        var profile = NewWorkerProfile(worker, city, profession, district, status);
        profile.IdPhotoPath = "test-id.jpg";
        profile.SelfiePath = "test-selfie.jpg";
        db.WorkerProfiles.Add(profile);
        await db.SaveChangesAsync();

        return worker.Id;
    }

    /// <summary>Creates a customer. Returns the user id.</summary>
    public static async Task<string> CreateCustomerAsync(AppDbContext db)
    {
        var customer = NewUser("customer", "Test Customer", UserRole.Customer);
        db.Users.Add(customer);
        await db.SaveChangesAsync();
        return customer.Id;
    }

    private static string Unique() => Guid.NewGuid().ToString("N")[..8];

    private static User NewUser(string prefix, string fullName, UserRole role) => new()
    {
        UserName = $"{prefix}.{Unique()}@test.local",
        Email = $"{prefix}.{Unique()}@test.local",
        FullName = fullName,
        Role = role,
        CreatedAt = Now
    };

    private static WorkerProfile NewWorkerProfile(
        User worker,
        City city,
        Profession profession,
        District district,
        VerificationStatus status)
    {
        var profile = new WorkerProfile
        {
            UserId = worker.Id,
            CityId = city.Id,
            Bio = "Test worker",
            ExperienceYears = 5,
            IsAvailable = true,
            VerificationStatus = status,
            CompletedJobsCount = 0,
            AvgRating = 0m,
            RatingCount = 0
        };

        profile.Professions.Add(new WorkerProfession { ProfessionId = profession.Id, WorkerId = worker.Id });
        profile.Districts.Add(new WorkerDistrict { DistrictId = district.Id, WorkerId = worker.Id });

        return profile;
    }

    private static Quote NewQuote(int requestId, string workerId, decimal price) => new()
    {
        JobRequestId = requestId,
        WorkerId = workerId,
        Price = price,
        DurationDays = 1,
        Note = "Test quote",
        Status = QuoteStatus.Pending,
        CreatedAt = Now
    };
}
