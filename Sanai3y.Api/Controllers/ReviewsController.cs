using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Sanai3y.Services.Dtos.Reviews;
using Sanai3y.Services.Reviews;

namespace Sanai3y.Api.Controllers;

[ApiController]
[Route("api")]
public class ReviewsController : ControllerBase
{
    private readonly IReviewService _reviewService;

    public ReviewsController(IReviewService reviewService)
    {
        _reviewService = reviewService;
    }

    // POST api/requests/{id}/review
    [HttpPost("requests/{jobRequestId:int}/review")]
    [Authorize(Roles = "Customer")]
    public async Task<IActionResult> Create(
        int jobRequestId,
        [FromBody] CreateReviewDto dto)
    {
        var customerId = User.FindFirstValue(ClaimTypes.NameIdentifier);

        if (string.IsNullOrWhiteSpace(customerId))
            return Unauthorized();

        var reviewId = await _reviewService.CreateAsync(jobRequestId, customerId, dto);

        return Ok(new { id = reviewId });
    }

    // GET api/workers/{id}/reviews
    [HttpGet("workers/{workerId}/reviews")]
    [AllowAnonymous]
    public async Task<IActionResult> GetWorkerReviews(
        string workerId,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 10)
    {
        var result = await _reviewService.GetWorkerReviewsAsync(
            workerId,
            page,
            pageSize);

        return Ok(result);
    }
}
