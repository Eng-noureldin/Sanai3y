namespace Sanai3y.Services.Dtos.Admin;

/// <summary>A lookup row for the admin pages, carrying the active flag (and parent city for districts).</summary>
public class AdminLookupDto
{
    public int Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public bool IsActive { get; set; }

    /// <summary>Parent city id for districts; null for cities and professions.</summary>
    public int? CityId { get; set; }
    public string? CityName { get; set; }
}
