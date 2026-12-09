using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Sanai3y.Data.Entities;
using Sanai3y.Data.Enums;

namespace Sanai3y.Data;

public static class DbSeeder
{
    // Minimal 1x1 white JPEG used for seeded verification documents and profile photos.
    // Real files are written to disk so the admin document viewer works against seed data.
    private static readonly byte[] PlaceholderJpeg =
    {
        0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46, 0x00, 0x01,
        0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00, 0xFF, 0xDB, 0x00, 0x43,
        0x00, 0x08, 0x06, 0x06, 0x07, 0x06, 0x05, 0x08, 0x07, 0x07, 0x07, 0x09,
        0x09, 0x08, 0x0A, 0x0C, 0x14, 0x0D, 0x0C, 0x0B, 0x0B, 0x0C, 0x19, 0x12,
        0x13, 0x0F, 0x14, 0x1D, 0x1A, 0x1F, 0x1E, 0x1D, 0x1A, 0x1C, 0x1C, 0x20,
        0x24, 0x2E, 0x27, 0x20, 0x22, 0x2C, 0x23, 0x1C, 0x1C, 0x28, 0x37, 0x29,
        0x2C, 0x30, 0x31, 0x34, 0x34, 0x34, 0x1F, 0x27, 0x39, 0x3D, 0x38, 0x32,
        0x3C, 0x2E, 0x33, 0x34, 0x32, 0xFF, 0xC0, 0x00, 0x0B, 0x08, 0x00, 0x01,
        0x00, 0x01, 0x01, 0x01, 0x11, 0x00, 0xFF, 0xC4, 0x00, 0x1F, 0x00, 0x00,
        0x01, 0x05, 0x01, 0x01, 0x01, 0x01, 0x01, 0x01, 0x00, 0x00, 0x00, 0x00,
        0x00, 0x00, 0x00, 0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07, 0x08,
        0x09, 0x0A, 0x0B, 0xFF, 0xC4, 0x00, 0xB5, 0x10, 0x00, 0x02, 0x01, 0x03,
        0x03, 0x02, 0x04, 0x03, 0x05, 0x05, 0x04, 0x04, 0x00, 0x00, 0x01, 0x7D,
        0x01, 0x02, 0x03, 0x00, 0x04, 0x11, 0x05, 0x12, 0x21, 0x31, 0x41, 0x06,
        0x13, 0x51, 0x61, 0x07, 0x22, 0x71, 0x14, 0x32, 0x81, 0x91, 0xA1, 0x08,
        0x23, 0x42, 0xB1, 0xC1, 0x15, 0x52, 0xD1, 0xF0, 0x24, 0x33, 0x62, 0x72,
        0x82, 0x09, 0x0A, 0x16, 0x17, 0x18, 0x19, 0x1A, 0x25, 0x26, 0x27, 0x28,
        0x29, 0x2A, 0x34, 0x35, 0x36, 0x37, 0x38, 0x39, 0x3A, 0x43, 0x44, 0x45,
        0x46, 0x47, 0x48, 0x49, 0x4A, 0x53, 0x54, 0x55, 0x56, 0x57, 0x58, 0x59,
        0x5A, 0x63, 0x64, 0x65, 0x66, 0x67, 0x68, 0x69, 0x6A, 0x73, 0x74, 0x75,
        0x76, 0x77, 0x78, 0x79, 0x7A, 0x83, 0x84, 0x85, 0x86, 0x87, 0x88, 0x89,
        0x8A, 0x92, 0x93, 0x94, 0x95, 0x96, 0x97, 0x98, 0x99, 0x9A, 0xA2, 0xA3,
        0xA4, 0xA5, 0xA6, 0xA7, 0xA8, 0xA9, 0xAA, 0xB2, 0xB3, 0xB4, 0xB5, 0xB6,
        0xB7, 0xB8, 0xB9, 0xBA, 0xC2, 0xC3, 0xC4, 0xC5, 0xC6, 0xC7, 0xC8, 0xC9,
        0xCA, 0xD2, 0xD3, 0xD4, 0xD5, 0xD6, 0xD7, 0xD8, 0xD9, 0xDA, 0xE1, 0xE2,
        0xE3, 0xE4, 0xE5, 0xE6, 0xE7, 0xE8, 0xE9, 0xEA, 0xF1, 0xF2, 0xF3, 0xF4,
        0xF5, 0xF6, 0xF7, 0xF8, 0xF9, 0xFA, 0xFF, 0xDA, 0x00, 0x08, 0x01, 0x01,
        0x00, 0x00, 0x3F, 0x00, 0xFB, 0xD5, 0xFF, 0xD9
    };

    public static async Task SeedAsync(
        AppDbContext context,
        UserManager<User> userManager,
        RoleManager<IdentityRole> roleManager,
        string? contentRootPath = null,
        string? webRootPath = null)
    {
        // Write the placeholder verification/profile images to disk so the admin document
        // viewer and worker photos work against seed data. Paths mirror FileService:
        // private files live in ContentRoot/PrivateUploads, public images in wwwroot/uploads.
        const string placeholderIdFile = "seed-placeholder-id.jpg";
        const string placeholderSelfieFile = "seed-placeholder-selfie.jpg";

        void WritePlaceholder(string folder, string fileName)
        {
            if (contentRootPath == null) return;
            Directory.CreateDirectory(folder);
            var path = Path.Combine(folder, fileName);
            if (!File.Exists(path))
                File.WriteAllBytes(path, PlaceholderJpeg);
        }

        WritePlaceholder(Path.Combine(contentRootPath ?? string.Empty, "PrivateUploads"), placeholderIdFile);
        WritePlaceholder(Path.Combine(contentRootPath ?? string.Empty, "PrivateUploads"), placeholderSelfieFile);
        WritePlaceholder(
            Path.Combine(webRootPath ?? Path.Combine(contentRootPath ?? string.Empty, "wwwroot"), "uploads"),
            placeholderIdFile);
        WritePlaceholder(
            Path.Combine(webRootPath ?? Path.Combine(contentRootPath ?? string.Empty, "wwwroot"), "uploads"),
            placeholderSelfieFile);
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
        //    Lookup names are display data shown directly in the UI, so they are seeded in Arabic.
        if (!await context.Cities.AnyAsync())
        {
            var newCairo = new City
            {
                Name = "القاهرة الجديدة",
                IsActive = true,
                Districts = new List<District>
                {
                    new() { Name = "التجمع الأول", IsActive = true },
                    new() { Name = "التجمع الخامس", IsActive = true },
                    new() { Name = "الرحاب", IsActive = true },
                    new() { Name = "مدينتي", IsActive = true }
                }
            };

            var nasrCity = new City
            {
                Name = "مدينة نصر",
                IsActive = false
            };

            await context.Cities.AddRangeAsync(newCairo, nasrCity);

            var professions = new List<Profession>
            {
                new() { Name = "سباكة", IsActive = true },
                new() { Name = "كهرباء", IsActive = true },
                new() { Name = "نجارة", IsActive = true },
                new() { Name = "تكييف وتبريد", IsActive = true },
                new() { Name = "دهانات", IsActive = true }
            };

            await context.Professions.AddRangeAsync(professions);
            await context.SaveChangesAsync();
        }

        var city = await context.Cities.Include(c => c.Districts).FirstAsync(c => c.Name == "القاهرة الجديدة");
        var firstSettlement = city.Districts.First(d => d.Name == "التجمع الأول");
        var fifthSettlement = city.Districts.First(d => d.Name == "التجمع الخامس");
        var elRehab = city.Districts.First(d => d.Name == "الرحاب");
        var madinaty = city.Districts.First(d => d.Name == "مدينتي");

        var plumbing = await context.Professions.FirstAsync(p => p.Name == "سباكة");
        var electrical = await context.Professions.FirstAsync(p => p.Name == "كهرباء");
        var carpentry = await context.Professions.FirstAsync(p => p.Name == "نجارة");
        var ac = await context.Professions.FirstAsync(p => p.Name == "تكييف وتبريد");
        var painting = await context.Professions.FirstAsync(p => p.Name == "دهانات");

        const string defaultPassword = "Demo@1234";

        // 3. Admin Account
        if (await userManager.FindByEmailAsync("admin@sanai3y.test") == null)
        {
            var admin = new User
            {
                UserName = "admin@sanai3y.test",
                Email = "admin@sanai3y.test",
                FullName = "مدير النظام",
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
                FullName = "منى أحمد",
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
                FullName = "كريم طه",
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
                Bio = $"فني {workerProfessions[0].Name} محترف في القاهرة الجديدة",
                ExperienceYears = 5,
                IsAvailable = isAvailable,
                VerificationStatus = status,
                IdPhotoPath = status != VerificationStatus.NotSubmitted ? placeholderIdFile : null,
                SelfiePath = status != VerificationStatus.NotSubmitted ? placeholderSelfieFile : null,
                PhotoUrl = status == VerificationStatus.Approved ? $"/uploads/{placeholderIdFile}" : null,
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
            "ahmed.plumber@sanai3y.test", "أحمد حسن", "01112345678",
            VerificationStatus.Approved, [plumbing], [fifthSettlement, elRehab],
            avgRating: 4.6m, ratingCount: 14, completedJobs: 18);

        var mahmoudPlumber = await SeedWorkerAsync(
            "mahmoud.plumber@sanai3y.test", "محمود عبد الله", "01172345678",
            VerificationStatus.Approved, [plumbing], [firstSettlement, fifthSettlement],
            avgRating: 4.3m, ratingCount: 6, completedJobs: 8);

        var sayedElectric = await SeedWorkerAsync(
            "sayed.electric@sanai3y.test", "سيد إبراهيم", "01122345678",
            VerificationStatus.Approved, [electrical], [firstSettlement, fifthSettlement]);

        var hanyCarpenter = await SeedWorkerAsync(
            "hany.carpenter@sanai3y.test", "هاني مصطفى", "01132345678",
            VerificationStatus.Approved, [carpentry], [madinaty]);

        await SeedWorkerAsync(
            "omar.ac@sanai3y.test", "عمر السيد", "01142345678",
            VerificationStatus.Approved, [ac, electrical], [fifthSettlement],
            isAvailable: false);

        // 6. Pending and Rejected Workers
        await SeedWorkerAsync(
            "tamer.painter@sanai3y.test", "تامر فؤاد", "01152345678",
            VerificationStatus.Pending, [painting], [fifthSettlement, elRehab]);

        await SeedWorkerAsync(
            "walid.plumber@sanai3y.test", "وليد سعيد", "01162345678",
            VerificationStatus.Rejected, [plumbing], [firstSettlement],
            rejectReason: "صورة البطاقة غير واضحة، يرجى إعادة رفعها.");

        // 7. Mona's Requests (one in each state: Open with 2 quotes, Agreed, Completed, Cancelled, Expired)
        if (!await context.JobRequests.AnyAsync(r => r.CustomerId == mona.Id))
        {
            // 1. Open Request (with 2 pending quotes for live acceptance demo)
            var openRequest = new JobRequest
            {
                CustomerId = mona.Id,
                ProfessionId = plumbing.Id,
                DistrictId = fifthSettlement.Id,
                Description = "تسريب مياه من حوض المطبخ أسفل الخزانة ويحتاج إلى تغيير المواسير.",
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
                    Note = "متاح اليوم، والسعر يشمل الأدوات والتجهيزات الأساسية.",
                    Status = QuoteStatus.Pending,
                    CreatedAt = DateTime.UtcNow.AddHours(-2)
                },
                new Quote
                {
                    JobRequestId = openRequest.Id,
                    WorkerId = mahmoudPlumber.Id,
                    Price = 250.00m,
                    DurationDays = 1,
                    Note = "يمكن إصلاح العطل في غضون ساعة واحدة.",
                    Status = QuoteStatus.Pending,
                    CreatedAt = DateTime.UtcNow.AddHours(-1)
                });

            // 2. Agreed Request (with Sayed — for phone reveal & chat demo)
            var agreedRequest = new JobRequest
            {
                CustomerId = mona.Id,
                ProfessionId = electrical.Id,
                DistrictId = firstSettlement.Id,
                Description = "مقابس الكهرباء في غرفة المعيشة لا تعمل بعد حدوث التماس كهربائي.",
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
                Note = "سأفحص لوحة القواطع وأستبدل المقابس التالفة.",
                Status = QuoteStatus.Accepted,
                CreatedAt = DateTime.UtcNow.AddDays(-1)
            };
            await context.Quotes.AddAsync(quoteAgreed);
            await context.SaveChangesAsync();

            agreedRequest.AcceptedQuoteId = quoteAgreed.Id;

            // 2a. Conversation for the agreed request, with two messages, so the chat demo
            //     has something to show (AI Context rule 8 / §12 chat endpoints).
            var conversation = new Conversation
            {
                JobRequestId = agreedRequest.Id,
                CustomerId = mona.Id,
                WorkerId = sayedElectric.Id,
                CreatedAt = DateTime.UtcNow.AddDays(-1)
            };
            await context.Conversations.AddAsync(conversation);
            await context.SaveChangesAsync();

            await context.Messages.AddRangeAsync(
                new Message
                {
                    ConversationId = conversation.Id,
                    SenderId = mona.Id,
                    Body = "أهلاً سيد، متى يمكنك الحضور لفحص مقابس غرفة المعيشة؟",
                    SentAt = DateTime.UtcNow.AddHours(-20)
                },
                new Message
                {
                    ConversationId = conversation.Id,
                    SenderId = sayedElectric.Id,
                    Body = "أهلاً منى، يمكنني الحضور غدًا الساعة 10 صباحًا.",
                    SentAt = DateTime.UtcNow.AddHours(-19)
                });

            // 3. Completed Request (with Hany — includes 5-star review)
            var completedRequest = new JobRequest
            {
                CustomerId = mona.Id,
                ProfessionId = carpentry.Id,
                DistrictId = madinaty.Id,
                Description = "إصلاح أبواب الدولاب وضبط المفصلات في غرفة النوم الرئيسية.",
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
                Note = "السعر يشمل مفصلات إغلاق هادئ عالية الجودة.",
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
                Comment = "عمل نجارة ممتاز ونظيف للغاية!",
                IsHidden = false,
                CreatedAt = DateTime.UtcNow.AddDays(-1)
            });

            // 4. Cancelled Request
            var cancelledRequest = new JobRequest
            {
                CustomerId = mona.Id,
                ProfessionId = painting.Id,
                DistrictId = elRehab.Id,
                Description = "دهان جدران وسقف غرفة نوم واحدة باللون الأوف وايت.",
                Status = RequestStatus.Cancelled,
                CancelReason = "تأجيل خطة التجديد.",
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
                Description = "التكييف لا يبرد جيدًا ويحتاج إلى فحص الشحن بالغاز.",
                Status = RequestStatus.Expired,
                CreatedAt = DateTime.UtcNow.AddDays(-14),
                ExpiresAt = DateTime.UtcNow.AddDays(-7)
            };
            await context.JobRequests.AddAsync(expiredRequest);

            // 6. Soon-expiring Open Request — ExpiresAt a few minutes out so the background
            //    worker can be demonstrated moving it to Expired on its next sweep.
            var expiringRequest = new JobRequest
            {
                CustomerId = mona.Id,
                ProfessionId = plumbing.Id,
                DistrictId = elRehab.Id,
                Description = "صنبور الحمام يقطر طوال الليل، وأرغب في إصلاحه اليوم.",
                Status = RequestStatus.Open,
                CreatedAt = DateTime.UtcNow.AddHours(-1),
                ExpiresAt = DateTime.UtcNow.AddMinutes(5)
            };
            await context.JobRequests.AddAsync(expiringRequest);

            await context.SaveChangesAsync();
        }
    }
}