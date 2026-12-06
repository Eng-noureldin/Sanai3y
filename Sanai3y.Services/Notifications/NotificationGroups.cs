namespace Sanai3y.Services.Notifications;

/// <summary>
/// Provides shared SignalR group names for user-specific notifications.
/// </summary>
public static class NotificationGroups
{
    public static string UserGroup(string userId)
    {
        if (string.IsNullOrWhiteSpace(userId))
            throw new ArgumentException("User ID is required.", nameof(userId));

        return $"user_{userId}";
    }
}
