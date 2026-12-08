namespace Sanai3y.Services.Dtos.Admin;

/// <summary>A review row on the admin reviews page, including hidden ones.</summary>
public class AdminReviewDto
{
    public int Id { get; set; }
    public int JobRequestId { get; set; }
    public string CustomerName { get; set; } = string.Empty;
    public string WorkerName { get; set; } = string.Empty;
    public string? WorkerId { get; set; }
    public int Stars { get; set; }
    public string? Comment { get; set; }
    public bool IsHidden { get; set; }
    public DateTime CreatedAt { get; set; }
}
