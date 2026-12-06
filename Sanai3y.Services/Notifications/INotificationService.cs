using Sanai3y.Services.Dtos.Notifications;

namespace Sanai3y.Services.Notifications;

public interface INotificationService
{
    Task<int> NotifyAsync(string userId, string text, string link);

    Task<List<NotificationDto>> GetMineAsync(string userId);

    Task MarkReadAsync(string userId, int notificationId);
}
