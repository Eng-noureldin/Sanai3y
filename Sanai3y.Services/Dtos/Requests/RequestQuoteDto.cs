using Sanai3y.Data.Enums;

namespace Sanai3y.Services.Dtos.Requests;

/// <summary>
/// A quote as shown on the request details page. Carries the worker's public
/// rating details so the customer's quotes table renders in one call, and a
/// flag so the worker view knows which quote is theirs to edit or withdraw.
/// </summary>
public class RequestQuoteDto
{
    public int Id { get; set; }
    public string WorkerId { get; set; } = string.Empty;
    public string WorkerName { get; set; } = string.Empty;
    public decimal WorkerAvgRating { get; set; }
    public int WorkerRatingCount { get; set; }
    public int WorkerCompletedJobs { get; set; }
    public decimal Price { get; set; }
    public int DurationDays { get; set; }
    public string Note { get; set; } = string.Empty;
    public QuoteStatus Status { get; set; }
    public DateTime CreatedAt { get; set; }
    public bool IsMine { get; set; }
}
