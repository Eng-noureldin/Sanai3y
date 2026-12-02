using System.ComponentModel.DataAnnotations;

namespace Sanai3y.Services.Dtos.Reviews;

public class CreateReviewDto
{
    [Range(1, 5, ErrorMessage = "Stars must be between 1 and 5.")]
    public int Stars { get; set; }

    [StringLength(500, ErrorMessage = "Comment cannot exceed 500 characters.")]
    public string? Comment { get; set; }
}
