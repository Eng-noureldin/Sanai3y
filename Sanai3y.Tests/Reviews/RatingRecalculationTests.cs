using Microsoft.EntityFrameworkCore;
using Sanai3y.Data;
using Sanai3y.Data.Entities;
using Sanai3y.Data.Enums;
using Sanai3y.Services.Dtos.Reviews;
using Xunit;

namespace Sanai3y.Tests.Reviews;

/// <summary>
/// Proves AI Context rule 6: after a review is created the worker's AvgRating is the mean of
/// visible reviews, rounded to one decimal.
/// </summary>
[Collection(nameof(SqlServerCollection))]
public class RatingRecalculationTests
{
    private readonly TestDb _db;

    public RatingRecalculationTests(SqlServerFixture fixture) => _db = fixture.Db;

    [Fact]
    public async Task CreatingReviews_AveragesStarsAndRoundsToOneDecimal()
    {
        await using var db = _db.CreateContext();

        var (city, district, profession) = await TestData.CreateLookupsAsync(db);

        var customer = NewUser("rating.c", "Rating Customer", UserRole.Customer);
        var worker = NewUser("rating.w", "Rating Worker", UserRole.Worker);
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

        // Three completed requests, each reviewed by the same customer.
        foreach (var stars in new[] { 5, 4, 4 })
        {
            var request = new JobRequest
            {
                CustomerId = customer.Id,
                ProfessionId = profession.Id,
                DistrictId = district.Id,
                Description = "Completed request awaiting a review.",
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

            var reviews = new Services.Reviews.ReviewService(_db.CreateContext());
            await reviews.CreateAsync(request.Id, customer.Id,
                new CreateReviewDto { Stars = stars, Comment = "ok" });
        }

        await using var verify = _db.CreateContext();
        var profile = await verify.WorkerProfiles.SingleAsync(w => w.UserId == worker.Id);

        // (5 + 4 + 4) / 3 = 4.333... -> 4.3
        Assert.Equal(3, profile.RatingCount);
        Assert.Equal(4.3m, profile.AvgRating);
    }

    private static User NewUser(string prefix, string fullName, UserRole role) => new()
    {
        UserName = $"{prefix}.{Guid.NewGuid():N}@test.local",
        Email = $"{prefix}.{Guid.NewGuid():N}@test.local",
        FullName = fullName,
        Role = role,
        CreatedAt = TestData.Now
    };
}
