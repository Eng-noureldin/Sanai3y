using Microsoft.EntityFrameworkCore;
using Sanai3y.Data;
using Sanai3y.Data.Entities;
using Sanai3y.Services.Common;
using Sanai3y.Services.Dtos.Notifications;

namespace Sanai3y.Services.Notifications;

public class NotificationService : INotificationService
{
    private readonly AppDbContext _db;
    private readonly INotificationPublisher _publisher;

    public NotificationService(AppDbContext db, INotificationPublisher publisher)
    {
        _db = db;
        _publisher = publisher;
    }

    public async Task<int> NotifyAsync(string userId, string text, string link)
    {
        if (string.IsNullOrWhiteSpace(text))
            throw new BusinessException("Notification text is required.");

        if (text.Length > 300)
            throw new BusinessException("Notification text cannot exceed 300 characters.");

        if (string.IsNullOrWhiteSpace(link))
            throw new BusinessException("Notification link is required.");

        if (link.Length > 200)
            throw new BusinessException("Notification link cannot exceed 200 characters.");

        var userExists = await _db.Users.AnyAsync(u => u.Id == userId);
        if (!userExists)
            throw new BusinessException("Notification recipient was not found.");

        var notification = new Notification
        {
            UserId = userId,
            Text = text.Trim(),
            Link = link.Trim(),
            IsRead = false,
            CreatedAt = DateTime.UtcNow
        };

        _db.Notifications.Add(notification);
        await _db.SaveChangesAsync();

        var dto = new NotificationDto
        {
            Id = notification.Id,
            Text = notification.Text,
            Link = notification.Link,
            IsRead = notification.IsRead,
            CreatedAt = notification.CreatedAt
        };

        await _publisher.PublishAsync(userId, dto);
        return notification.Id;
    }

    public async Task<List<NotificationDto>> GetMineAsync(string userId)
    {
        return await _db.Notifications
            .AsNoTracking()
            .Where(n => n.UserId == userId)
            .OrderByDescending(n => n.CreatedAt)
            .ThenByDescending(n => n.Id)
            .Select(n => new NotificationDto
            {
                Id = n.Id,
                Text = n.Text,
                Link = n.Link,
                IsRead = n.IsRead,
                CreatedAt = n.CreatedAt
            })
            .ToListAsync();
    }

    public async Task MarkReadAsync(string userId, int notificationId)
    {
        var notification = await _db.Notifications
            .FirstOrDefaultAsync(n => n.Id == notificationId && n.UserId == userId);

        if (notification is null)
            throw new BusinessException("Notification not found.");

        if (notification.IsRead)
            return;

        notification.IsRead = true;
        await _db.SaveChangesAsync();
    }
}
