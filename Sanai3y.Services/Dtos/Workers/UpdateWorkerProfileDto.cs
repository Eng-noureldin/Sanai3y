using System.ComponentModel.DataAnnotations;

namespace Sanai3y.Services.Dtos.Workers;

public class UpdateWorkerProfileDto
{
    [Required]
    [StringLength(100)]
    public string FullName { get; set; } = string.Empty;

    [StringLength(500, ErrorMessage = "Bio cannot exceed 500 characters.")]
    public string Bio { get; set; } = string.Empty;

    [Range(1, int.MaxValue)]
    public int CityId { get; set; }

    [Required]
    [MinLength(1, ErrorMessage = "Select at least one district.")]
    public List<int> DistrictIds { get; set; } = new();

    [Required]
    [MinLength(1, ErrorMessage = "Select at least one profession.")]
    [MaxLength(3, ErrorMessage = "You can select up to 3 professions.")]
    public List<int> ProfessionIds { get; set; } = new();

    [Range(0, 60)]
    public int ExperienceYears { get; set; }

    public string? PhotoUrl { get; set; }

    public bool IsAvailable { get; set; }
}