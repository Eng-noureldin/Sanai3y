using System.ComponentModel.DataAnnotations;

namespace Sanai3y.Services.Dtos.Requests;

public class CancelRequestDto
{
    [MaxLength(300, ErrorMessage = "Cancellation reason cannot exceed 300 characters.")]
    public string? Reason { get; set; }
}