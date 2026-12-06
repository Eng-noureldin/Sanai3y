using Sanai3y.Services.Dtos.Notifications;

namespace Sanai3y.Services.Notifications;

public interface INotificationPublisher
{
    Task PublishAsync(string userId, NotificationDto notification);
}
