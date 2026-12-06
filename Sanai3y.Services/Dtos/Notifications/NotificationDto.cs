namespace Sanai3y.Services.Dtos.Notifications;

public class NotificationDto
{
    public int Id { get; set; }
    public string Text { get; set; } = string.Empty;
    public string Link { get; set; } = string.Empty;
    public bool IsRead { get; set; }
    public DateTime CreatedAt { get; set; }
}
