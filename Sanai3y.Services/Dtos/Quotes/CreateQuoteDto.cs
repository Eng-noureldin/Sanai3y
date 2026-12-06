using System.ComponentModel.DataAnnotations;

namespace Sanai3y.Services.Dtos.Quotes;

public class CreateQuoteDto
{
    [Range(typeof(decimal), "1", "1000000", ErrorMessage = "Price must be between 1 and 1,000,000 EGP.")]
    public decimal Price { get; set; }

    [Range(1, 365, ErrorMessage = "Duration must be between 1 and 365 days.")]
    public int DurationDays { get; set; }

    [MaxLength(500)]
    public string? Note { get; set; }
}
