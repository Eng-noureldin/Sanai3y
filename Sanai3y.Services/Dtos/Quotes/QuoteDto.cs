using Sanai3y.Data.Enums;

namespace Sanai3y.Services.Dtos.Quotes;

public class QuoteDto
{
    public int Id { get; set; }
    public int JobRequestId { get; set; }
    public string WorkerId { get; set; } = string.Empty;
    public decimal Price { get; set; }
    public int DurationDays { get; set; }
    public string Note { get; set; } = string.Empty;
    public QuoteStatus Status { get; set; }
    public DateTime CreatedAt { get; set; }
}
