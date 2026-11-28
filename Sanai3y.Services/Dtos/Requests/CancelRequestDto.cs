using System.ComponentModel.DataAnnotations;

namespace Sanai3y.Services.Dtos.Requests;

public class CancelRequestDto
{
    [MaxLength(500, ErrorMessage = "Cancellation reason cannot exceed 500 characters.")]
    public string? Reason { get; set; }
}