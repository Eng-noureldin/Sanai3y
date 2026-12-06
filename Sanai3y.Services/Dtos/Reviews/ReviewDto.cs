namespace Sanai3y.Services.Dtos.Reviews;

public class ReviewDto
{
    public int Id { get; set; }
    public int JobRequestId { get; set; }
    public string CustomerName { get; set; } = string.Empty;
    public int Stars { get; set; }
    public string? Comment { get; set; }
    public DateTime CreatedAt { get; set; }
}
