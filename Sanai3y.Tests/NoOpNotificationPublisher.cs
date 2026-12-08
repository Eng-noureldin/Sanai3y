using Sanai3y.Data;
using Sanai3y.Services.Dtos.Notifications;
using Sanai3y.Services.Files;
using Sanai3y.Services.Notifications;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Logging.Abstractions;

namespace Sanai3y.Tests;

/// <summary>
/// Stand-in for the SignalR publisher so service tests never need a hub.
/// Notifications are still persisted by NotificationService; the push is discarded.
/// </summary>
public sealed class NoOpNotificationPublisher : INotificationPublisher
{
    public Task PublishAsync(string userId, NotificationDto notification) => Task.CompletedTask;
}

/// <summary>
/// File service stub for tests that never touch uploads. Throws if a document is requested,
/// which is what an admin test hitting a seeded placeholder path would otherwise do.
/// </summary>
public sealed class StubFileService : IFileService
{
    public Task<string> SaveImageAsync(IFormFile file, bool isPrivate) =>
        Task.FromResult("stub.jpg");

    public Task<(Stream FileStream, string ContentType)> OpenPrivateAsync(string relativePath) =>
        Task.FromResult<(Stream, string)>((new MemoryStream(), "application/octet-stream"));

    public Task DeleteAsync(string relativePath, bool isPrivate) => Task.CompletedTask;
}

/// <summary>
/// Builds the services under test with their real dependencies, minus SignalR.
/// </summary>
public static class TestServices
{
    public static NotificationService Notifications(AppDbContext db) =>
        new(db, new NoOpNotificationPublisher());

    public static Services.Quotes.QuoteService Quotes(AppDbContext db) =>
        new(db, Notifications(db));

    public static Services.Admin.AdminService Admin(AppDbContext db) =>
        new(db, new StubFileService(), Notifications(db),
            NullLogger<Services.Admin.AdminService>.Instance);

    public static Services.Workers.WorkerService Workers(AppDbContext db) =>
        new(db, new StubFileService());
}
