using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Sanai3y.Data.Entities;
using Sanai3y.Data.Enums;

namespace Sanai3y.Data;

public static class DbSeeder
{
    public static async Task SeedAsync(AppDbContext context, UserManager<User> userManager, RoleManager<IdentityRole> roleManager)
    {
        // 1. Roles Seeding
        string[] roles = [nameof(UserRole.Admin), nameof(UserRole.Customer), nameof(UserRole.Worker)];
        foreach (var role in roles)
        {
            if (!await roleManager.RoleExistsAsync(role))
            {
                await roleManager.CreateAsync(new IdentityRole(role));
            }
        }

        // 2. Lookups (Cities, Districts, Professions)
        if (!await context.Cities.AnyAsync())
        {
            var newCairo = new City
            {
                Name = "New Cairo",
                IsActive = true,
                Districts = new List<District>
                {
                    new() { Name = "First Settlement", IsActive = true },
                    new() { Name = "Fifth Settlement", IsActive = true },
                    new() { Name = "El Rehab", IsActive = true },
                    new() { Name = "Madinaty", IsActive = true }
                }
            };

            var nasrCity = new City
            {
                Name = "Nasr City",
                IsActive = false
            };

            await context.Cities.AddRangeAsync(newCairo, nasrCity);

            var professions = new List<Profession>
            {
                new() { Name = "Plumbing", IsActive = true },
                new() { Name = "Electrical", IsActive = true },
                new() { Name = "Carpentry", IsActive = true },
                new() { Name = "AC repair", IsActive = true },
                new() { Name = "Painting", IsActive = true }
            };

            await context.Professions.AddRangeAsync(professions);
            await context.SaveChangesAsync();
        }

        var city = await context.Cities.Include(c => c.Districts).FirstAsync(c => c.Name == "New Cairo");
        var firstSettlement = city.Districts.First(d => d.Name == "First Settlement");
        var fifthSettlement = city.Districts.First(d => d.Name == "Fifth Settlement");
        var elRehab = city.Districts.First(d => d.Name == "El Rehab");
        var madinaty = city.Districts.First(d => d.Name == "Madinaty");

        var plumbing = await context.Professions.FirstAsync(p => p.Name == "Plumbing");
        var electrical = await context.Professions.FirstAsync(p => p.Name == "Electrical");
        var carpentry = await context.Professions.FirstAsync(p => p.Name == "Carpentry");
        var ac = await context.Professions.FirstAsync(p => p.Name == "AC repair");
        var painting = await context.Professions.FirstAsync(p => p.Name == "Painting");

        const string defaultPassword = "Demo@1234";

        // 3. Admin Account
        if (await userManager.FindByEmailAsync("admin@sanai3y.test") == null)
        {
            var admin = new User
            {
                UserName = "admin@sanai3y.test",
                Email = "admin@sanai3y.test",
                FullName = "System Admin",
                Role = UserRole.Admin,
                EmailConfirmed = true,
                CreatedAt = DateTime.UtcNow
            };
            await userManager.CreateAsync(admin, defaultPassword);
            await userManager.AddToRoleAsync(admin, nameof(UserRole.Admin));
        }

        // 4. Customers
        User? mona = await userManager.FindByEmailAsync("mona@sanai3y.test");
        if (mona == null)
        {
            mona = new User
            {
                UserName = "mona@sanai3y.test",
                Email = "mona@sanai3y.test",
                FullName = "Mona Ahmed",
                PhoneNumber = "01011112222",
                Role = UserRole.Customer,
                EmailConfirmed = true,
                CreatedAt = DateTime.UtcNow
            };
            await userManager.CreateAsync(mona, defaultPassword);
            await userManager.AddToRoleAsync(mona, nameof(UserRole.Customer));
        }

        if (await userManager.FindByEmailAsync("karim@sanai3y.test") == null)
        {
            var karim = new User
            {
                UserName = "karim@sanai3y.test",
                Email = "karim@sanai3y.test",
                FullName = "Karim Taha",
                PhoneNumber = "01033334444",
                Role = UserRole.Customer,
                EmailConfirmed = true,
                CreatedAt = DateTime.UtcNow
            };
            await userManager.CreateAsync(karim, defaultPassword);
            await userManager.AddToRoleAsync(karim, nameof(UserRole.Customer));
        }

        // Helper method to seed workers
        async Task<User> SeedWorkerAsync(
            string email,
            string fullName,
            string phone,
            VerificationStatus status,
            List<Profession> workerProfessions,
            List<District> workerDistricts,
            bool isAvailable = true,
            decimal avgRating = 4.6m,
            int ratingCount = 10,
            int completedJobs = 12,
            string? rejectReason = null)
        {
            var existing = await userManager.FindByEmailAsync(email);
            if (existing != null) return existing;

            var user = new User
            {
                UserName = email,
                Email = email,
                FullName = fullName,
                PhoneNumber = phone,
                Role = UserRole.Worker,
                EmailConfirmed = true,
                CreatedAt = DateTime.UtcNow
            };

            await userManager.CreateAsync(user, defaultPassword);
            await userManager.AddToRoleAsync(user, nameof(UserRole.Worker));

            var profile = new WorkerProfile
            {
                UserId = user.Id,
                CityId = city.Id,
                Bio = $"Professional {workerProfessions[0].Name} technician in New Cairo",
                ExperienceYears = 5,
                IsAvailable = isAvailable,
                VerificationStatus = status,
                IdPhotoPath = status != VerificationStatus.NotSubmitted ? "placeholder-id.jpg" : null,
                SelfiePath = status != VerificationStatus.NotSubmitted ? "placeholder-selfie.jpg" : null,
                RejectReason = rejectReason,
                CompletedJobsCount = status == VerificationStatus.Approved ? completedJobs : 0,
                AvgRating = status == VerificationStatus.Approved ? avgRating : 0.0m,
                RatingCount = status == VerificationStatus.Approved ? ratingCount : 0
            };

            foreach (var p in workerProfessions)
                profile.Professions.Add(new WorkerProfession { ProfessionId = p.Id, WorkerId = user.Id });

            foreach (var d in workerDistricts)
                profile.Districts.Add(new WorkerDistrict { DistrictId = d.Id, WorkerId = user.Id });

            await context.WorkerProfiles.AddAsync(profile);
            await context.SaveChangesAsync();
            return user;
        }

        // 5. Approved Workers (matching Developer Guide §4)
        var ahmedPlumber = await SeedWorkerAsync(
            "ahmed.plumber@sanai3y.test", "Ahmed Plumber", "01112345678",
            VerificationStatus.Approved, [plumbing], [fifthSettlement, elRehab],
            avgRating: 4.6m, ratingCount: 14, completedJobs: 18);

        var mahmoudPlumber = await SeedWorkerAsync(
            "mahmoud.plumber@sanai3y.test", "Mahmoud Plumber", "01172345678",
            VerificationStatus.Approved, [plumbing], [firstSettlement, fifthSettlement],
            avgRating: 4.3m, ratingCount: 6, completedJobs: 8);

        var sayedElectric = await SeedWorkerAsync(
            "sayed.electric@sanai3y.test", "Sayed Electrician", "01122345678",
            VerificationStatus.Approved, [electrical], [firstSettlement, fifthSettlement]);

        var hanyCarpenter = await SeedWorkerAsync(
            "hany.carpenter@sanai3y.test", "Hany Carpenter", "01132345678",
            VerificationStatus.Approved, [carpentry], [madinaty]);

        await SeedWorkerAsync(
            "omar.ac@sanai3y.test", "Omar AC", "01142345678",
            VerificationStatus.Approved, [ac, electrical], [fifthSettlement],
            isAvailable: false);

        // 6. Pending and Rejected Workers
        await SeedWorkerAsync(
            "tamer.painter@sanai3y.test", "Tamer Painter", "01152345678",
            VerificationStatus.Pending, [painting], [fifthSettlement, elRehab]);

        await SeedWorkerAsync(
            "walid.plumber@sanai3y.test", "Walid Plumber", "01162345678",
            VerificationStatus.Rejected, [plumbing], [firstSettlement],
            rejectReason: "ID photo is blurry");

        // 7. Mona's Requests (one in each state: Open with 2 quotes, Agreed, Completed, Cancelled, Expired)
        if (!await context.JobRequests.AnyAsync(r => r.CustomerId == mona.Id))
        {
            // 1. Open Request (with 2 pending quotes for live acceptance demo)
            var openRequest = new JobRequest
            {
                CustomerId = mona.Id,
                ProfessionId = plumbing.Id,
                DistrictId = fifthSettlement.Id,
                Description = "Kitchen sink leaking under the cabinet and needs pipe replacement.",
                Status = RequestStatus.Open,
                CreatedAt = DateTime.UtcNow,
                ExpiresAt = DateTime.UtcNow.AddDays(7)
            };
            await context.JobRequests.AddAsync(openRequest);
            await context.SaveChangesAsync();

            await context.Quotes.AddRangeAsync(
                new Quote
                {
                    JobRequestId = openRequest.Id,
                    WorkerId = ahmedPlumber.Id,
                    Price = 300.00m,
                    DurationDays = 1,
                    Note = "Available today, price includes basic fittings.",
                    Status = QuoteStatus.Pending,
                    CreatedAt = DateTime.UtcNow.AddHours(-2)
                },
                new Quote
                {
                    JobRequestId = openRequest.Id,
                    WorkerId = mahmoudPlumber.Id,
                    Price = 250.00m,
                    DurationDays = 1,
                    Note = "Can fix it within an hour.",
                    Status = QuoteStatus.Pending,
                    CreatedAt = DateTime.UtcNow.AddHours(-1)
                });

            // 2. Agreed Request (with Sayed — for phone reveal & chat demo)
            var agreedRequest = new JobRequest
            {
                CustomerId = mona.Id,
                ProfessionId = electrical.Id,
                DistrictId = firstSettlement.Id,
                Description = "Wall sockets not working in the living room after short circuit.",
                Status = RequestStatus.Agreed,
                CreatedAt = DateTime.UtcNow.AddDays(-2),
                ExpiresAt = DateTime.UtcNow.AddDays(5)
            };
            await context.JobRequests.AddAsync(agreedRequest);
            await context.SaveChangesAsync();

            var quoteAgreed = new Quote
            {
                JobRequestId = agreedRequest.Id,
                WorkerId = sayedElectric.Id,
                Price = 350.00m,
                DurationDays = 1,
                Note = "Will inspect the breaker panel and replace damaged outlets.",
                Status = QuoteStatus.Accepted,
                CreatedAt = DateTime.UtcNow.AddDays(-1)
            };
            await context.Quotes.AddAsync(quoteAgreed);
            await context.SaveChangesAsync();

            agreedRequest.AcceptedQuoteId = quoteAgreed.Id;

            // 3. Completed Request (with Hany — includes 5-star review)
            var completedRequest = new JobRequest
            {
                CustomerId = mona.Id,
                ProfessionId = carpentry.Id,
                DistrictId = madinaty.Id,
                Description = "Wardrobe door fixing and hinge alignment in master bedroom.",
                Status = RequestStatus.Completed,
                CreatedAt = DateTime.UtcNow.AddDays(-10),
                ExpiresAt = DateTime.UtcNow.AddDays(-3),
                CompletedAt = DateTime.UtcNow.AddDays(-2)
            };
            await context.JobRequests.AddAsync(completedRequest);
            await context.SaveChangesAsync();

            var quoteCompleted = new Quote
            {
                JobRequestId = completedRequest.Id,
                WorkerId = hanyCarpenter.Id,
                Price = 400.00m,
                DurationDays = 1,
                Note = "Heavy-duty soft-close hinges included.",
                Status = QuoteStatus.Accepted,
                CreatedAt = DateTime.UtcNow.AddDays(-9)
            };
            await context.Quotes.AddAsync(quoteCompleted);
            await context.SaveChangesAsync();

            completedRequest.AcceptedQuoteId = quoteCompleted.Id;

            await context.Reviews.AddAsync(new Review
            {
                JobRequestId = completedRequest.Id,
                CustomerId = mona.Id,
                WorkerId = hanyCarpenter.Id,
                Stars = 5,
                Comment = "Excellent and clean carpentry work!",
                IsHidden = false,
                CreatedAt = DateTime.UtcNow.AddDays(-1)
            });

            // 4. Cancelled Request
            var cancelledRequest = new JobRequest
            {
                CustomerId = mona.Id,
                ProfessionId = painting.Id,
                DistrictId = elRehab.Id,
                Description = "Paint one bedroom walls and ceiling in off-white.",
                Status = RequestStatus.Cancelled,
                CancelReason = "Postponed renovation plans.",
                CreatedAt = DateTime.UtcNow.AddDays(-4),
                ExpiresAt = DateTime.UtcNow.AddDays(3)
            };
            await context.JobRequests.AddAsync(cancelledRequest);

            // 5. Expired Request
            var expiredRequest = new JobRequest
            {
                CustomerId = mona.Id,
                ProfessionId = ac.Id,
                DistrictId = fifthSettlement.Id,
                Description = "AC not cooling properly and needs gas refill check.",
                Status = RequestStatus.Expired,
                CreatedAt = DateTime.UtcNow.AddDays(-14),
                ExpiresAt = DateTime.UtcNow.AddDays(-7)
            };
            await context.JobRequests.AddAsync(expiredRequest);

            await context.SaveChangesAsync();
        }
    }
}