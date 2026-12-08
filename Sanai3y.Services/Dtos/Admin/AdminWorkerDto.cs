namespace Sanai3y.Services.Dtos.Admin;

/// <summary>
/// A worker waiting for verification (or one already reviewed), shown on the admin workers page.
/// The admin needs the profile facts and whether the ID photo / selfie were uploaded.
/// </summary>
public class AdminWorkerDto
{
    public string UserId { get; set; } = string.Empty;
    public string FullName { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string? PhoneNumber { get; set; }

    public string CityName { get; set; } = string.Empty;
    public List<string> Professions { get; set; } = new();
    public List<string> Districts { get; set; } = new();

    public int ExperienceYears { get; set; }
    public string? Bio { get; set; }

    public string VerificationStatus { get; set; } = string.Empty;
    public string? RejectReason { get; set; }

    public bool HasIdPhoto { get; set; }
    public bool HasSelfie { get; set; }
}
