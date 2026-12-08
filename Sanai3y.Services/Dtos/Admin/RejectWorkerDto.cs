using System.ComponentModel.DataAnnotations;

namespace Sanai3y.Services.Dtos.Admin;

/// <summary>Reason supplied when an admin rejects a worker's verification.</summary>
public class RejectWorkerDto
{
    [Required]
    [MaxLength(500)]
    public string Reason { get; set; } = string.Empty;
}
