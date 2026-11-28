using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Http;

namespace Sanai3y.Services.Dtos.Requests;

public class CreateRequestDto
{
    [Required]
    public int ProfessionId { get; set; }

    [Required]
    public int DistrictId { get; set; }

    [Required]
    [StringLength(1000, MinimumLength = 20, ErrorMessage = "Description must be between 20 and 1000 characters.")]
    public string Description { get; set; } = string.Empty;

    public IFormFileCollection? Photos { get; set; }
}