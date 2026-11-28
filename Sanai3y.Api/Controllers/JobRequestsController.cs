using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Sanai3y.Services.Dtos.Requests;
using Sanai3y.Services.Requests;

namespace Sanai3y.Api.Controllers;

[ApiController]
[Route("api/requests")]
[Authorize]
public class JobRequestsController : ControllerBase
{
    private readonly IRequestService _requestService;

    public JobRequestsController(IRequestService requestService)
    {
        _requestService = requestService;
    }

    private string? GetUserId() => User.FindFirstValue(ClaimTypes.NameIdentifier);

    [HttpPost]
    [Authorize(Roles = "Customer")]
    [Consumes("multipart/form-data")]
    public async Task<IActionResult> Create([FromForm] CreateRequestDto dto)
    {
        var userId = GetUserId();
        if (userId is null) return Unauthorized();

        var id = await _requestService.CreateAsync(userId, dto);
        return Ok(new { id });
    }

    [HttpGet("mine")]
    [Authorize(Roles = "Customer")]
    public async Task<IActionResult> GetMine(int page = 1, int pageSize = 10)
    {
        var userId = GetUserId();
        if (userId is null) return Unauthorized();

        return Ok(await _requestService.GetMyRequestsAsync(userId, page, pageSize));
    }

    [HttpGet("nearby")]
    [Authorize(Roles = "Worker")]
    public async Task<IActionResult> GetNearby(int page = 1, int pageSize = 10)
    {
        var userId = GetUserId();
        if (userId is null) return Unauthorized();

        return Ok(await _requestService.GetNearbyForWorkerAsync(userId, page, pageSize));
    }

    [HttpGet("{id:int}")]
    public async Task<IActionResult> GetDetails(int id)
    {
        var userId = GetUserId();
        if (userId is null) return Unauthorized();

        return Ok(await _requestService.GetDetailsAsync(id, userId));
    }

    [HttpPost("{id:int}/cancel")]
    public async Task<IActionResult> Cancel(int id, [FromBody] CancelRequestDto? dto)
    {
        var userId = GetUserId();
        if (userId is null) return Unauthorized();

        await _requestService.CancelAsync(id, userId, dto?.Reason);
        return NoContent();
    }

    [HttpPost("{id:int}/complete")]
    [Authorize(Roles = "Customer")]
    public async Task<IActionResult> Complete(int id)
    {
        var userId = GetUserId();
        if (userId is null) return Unauthorized();

        await _requestService.CompleteAsync(id, userId);
        return NoContent();
    }
}