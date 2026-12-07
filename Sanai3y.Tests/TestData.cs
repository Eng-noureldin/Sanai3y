using Sanai3y.Data;
using Sanai3y.Data.Entities;
using Sanai3y.Data.Enums;

namespace Sanai3y.Tests;

/// <summary>
/// Builds the small graph every quote test needs: one city, district, profession,
/// one customer, two approved workers, one Open request and one Pending quote each.
/// </summary>
public static class TestData
{
    public static readonly DateTime Now = new(2026, 12, 7, 10, 0, 0, DateTimeKind.Utc);

    public static async Task<(string customerId, string workerAId, string workerBId,
                              int quoteAId, int quoteBId, int requestId)>
        CreateOpenRequestWithTwoQuotesAsync(AppDbContext db)
    {
        var city = new City { Name = "Test City", IsActive = true };
        var district = new District { Name = "Test District", IsActive = true, City = city };
        var profession = new Profession { Name = "Test Plumbing", IsActive = true };

        db.Cities.Add(city);
        db.Districts.Add(district);
        db.Professions.Add(profession);
        await db.SaveChangesAsync();

        var customer = NewUser("customer@test.local", "Test Customer", UserRole.Customer);
        var workerA = NewUser("worker.a@test.local", "Worker A", UserRole.Worker);
        var workerB = NewUser("worker.b@test.local", "Worker B", UserRole.Worker);

        db.Users.AddRange(customer, workerA, workerB);
        await db.SaveChangesAsync();

        db.WorkerProfiles.AddRange(
            NewWorkerProfile(workerA, city, profession, district),
            NewWorkerProfile(workerB, city, profession, district));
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

    private static User NewUser(string email, string fullName, UserRole role) => new()
    {
        UserName = email,
        Email = email,
        FullName = fullName,
        Role = role,
        CreatedAt = Now
    };

    private static WorkerProfile NewWorkerProfile(
        User worker, City city, Profession profession, District district)
    {
        var profile = new WorkerProfile
        {
            UserId = worker.Id,
            CityId = city.Id,
            Bio = "Test worker",
            ExperienceYears = 5,
            IsAvailable = true,
            VerificationStatus = VerificationStatus.Approved,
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
