using Microsoft.AspNetCore.SignalR;
using Sanai3y.Services.Dtos.Notifications;
using Sanai3y.Services.Notifications;

namespace Sanai3y.Api.Hubs;

public class SignalRNotificationPublisher : INotificationPublisher
{
    private readonly IHubContext<ChatHub> _hub;

    public SignalRNotificationPublisher(IHubContext<ChatHub> hub)
    {
        _hub = hub;
    }

    public Task PublishAsync(string userId, NotificationDto notification)
    {
        return _hub.Clients.Group(NotificationGroups.UserGroup(userId))
            .SendAsync("ReceiveNotification", notification);
    }
}
