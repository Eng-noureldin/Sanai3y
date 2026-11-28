
using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Sanai3y.Services.Dtos.Workers;
using Sanai3y.Services.Workers;

namespace Sanai3y.Api.Controllers;

[ApiController]
[Route("api/workers")]
public class WorkersController : ControllerBase
{
    private readonly IWorkerService _workerService;

    public WorkersController(IWorkerService workerService)
    {
        _workerService = workerService;
    }

    [HttpGet]
    public async Task<IActionResult> GetWorkers(
        [FromQuery] WorkerQueryDto query)
    {
        var result = await _workerService.GetWorkersAsync(query);
        return Ok(result);
    }

    [HttpGet("{id}")]
    public async Task<IActionResult> GetWorkerDetails(string id)
    {
        var worker = await _workerService.GetWorkerDetailsAsync(id);

        if (worker == null)
        {
            return NotFound(new
            {
                message = "Worker not found."
            });
        }

        return Ok(worker);
    }

    [Authorize(Roles = "Worker")]
    [HttpGet("me")]
    public async Task<IActionResult> GetMyProfile()
    {
        var workerId = User.FindFirstValue(ClaimTypes.NameIdentifier);

        if (workerId is null)
            return Unauthorized();

        var profile = await _workerService.GetProfileAsync(workerId);

        if (profile is null)
            return NotFound(new
            {
                message = "Worker profile not found."
            });

        return Ok(profile);
    }

    [Authorize(Roles = "Worker")]
    [HttpPut("me")]
    public async Task<IActionResult> UpdateMyProfile(
        [FromBody] UpdateWorkerProfileDto dto)
    {
        var workerId = User.FindFirstValue(ClaimTypes.NameIdentifier);

        if (workerId is null)
            return Unauthorized();

        await _workerService.UpdateProfileAsync(workerId, dto);

        return Ok(new
        {
            message = "Worker profile updated successfully."
        });
    }

    [Authorize(Roles = "Worker")]
    [HttpPost("me/verification")]
    [Consumes("multipart/form-data")]
    public async Task<IActionResult> UploadVerification(
        [FromForm] WorkerVerificationDto dto)
    {
        var workerId = User.FindFirstValue(ClaimTypes.NameIdentifier);

        if (workerId is null)
            return Unauthorized();

        await _workerService.UploadVerificationAsync(workerId, dto);

        return Ok(new
        {
            message = "Verification documents uploaded successfully."
        });
    }
}
