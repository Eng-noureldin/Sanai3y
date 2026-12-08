namespace Sanai3y.Services.Dtos.Admin;

/// <summary>Counters for the admin dashboard.</summary>
public class AdminStatsDto
{
    public int TotalUsers { get; set; }
    public int TotalCustomers { get; set; }
    public int TotalWorkers { get; set; }

    public int PendingVerifications { get; set; }
    public int ApprovedWorkers { get; set; }
    public int BlockedUsers { get; set; }

    public int TotalRequests { get; set; }
    public int OpenRequests { get; set; }
    public int AgreedRequests { get; set; }
    public int CompletedRequests { get; set; }
    public int CancelledRequests { get; set; }
    public int ExpiredRequests { get; set; }

    public int TotalQuotes { get; set; }
    public int TotalReviews { get; set; }
}
