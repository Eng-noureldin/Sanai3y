using Microsoft.EntityFrameworkCore;
using Sanai3y.Data;
using Sanai3y.Services.Dtos.Notifications;
using Sanai3y.Services.Notifications;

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
/// Builds the services under test with their real dependencies, minus SignalR.
/// </summary>
public static class TestServices
{
    public static NotificationService Notifications(AppDbContext db) =>
        new(db, new NoOpNotificationPublisher());

    public static Services.Quotes.QuoteService Quotes(AppDbContext db) =>
        new(db, Notifications(db));
}
