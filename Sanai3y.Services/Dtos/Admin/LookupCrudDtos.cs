using System.ComponentModel.DataAnnotations;

namespace Sanai3y.Services.Dtos.Admin;

/// <summary>Creates a city, profession or district. A district also carries its parent city.</summary>
public class CreateLookupDto
{
    [Required]
    [MaxLength(100)]
    public string Name { get; set; } = string.Empty;

    /// <summary>Required only when creating a district.</summary>
    public int? CityId { get; set; }
}

/// <summary>Renames a city, profession or district.</summary>
public class RenameLookupDto
{
    [Required]
    [MaxLength(100)]
    public string Name { get; set; } = string.Empty;
}

/// <summary>Turns a lookup on or off (inactive lookups are hidden from public endpoints).</summary>
public class ToggleLookupDto
{
    public bool IsActive { get; set; }
}
