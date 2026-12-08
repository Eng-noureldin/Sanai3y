using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Sanai3y.Services.Admin;
using Sanai3y.Services.Dtos.Admin;

namespace Sanai3y.Api.Controllers;

/// <summary>
/// Admin-only endpoints (AI Context §12). Every action requires the Admin role; the service
/// enforces the business rules and throws BusinessException for 400 responses.
/// </summary>
[ApiController]
[Authorize(Roles = "Admin")]
public class AdminController : ControllerBase
{
    private readonly IAdminService _adminService;

    public AdminController(IAdminService adminService)
    {
        _adminService = adminService;
    }

    // ---------- Workers / verification ----------

    [HttpGet("api/admin/workers/pending")]
    public async Task<IActionResult> GetPendingWorkers(
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 10)
    {
        var result = await _adminService.GetPendingWorkersAsync(page, pageSize);
        return Ok(result);
    }

    [HttpGet("api/admin/workers/{workerId}/documents/{type}")]
    public async Task<IActionResult> GetWorkerDocument(string workerId, string type)
    {
        var (stream, contentType) = await _adminService.GetWorkerDocumentAsync(workerId, type);
        return File(stream, contentType);
    }

    [HttpPost("api/admin/workers/{workerId}/approve")]
    public async Task<IActionResult> ApproveWorker(string workerId)
    {
        await _adminService.ApproveWorkerAsync(workerId);
        return NoContent();
    }

    [HttpPost("api/admin/workers/{workerId}/reject")]
    public async Task<IActionResult> RejectWorker(string workerId, [FromBody] RejectWorkerDto dto)
    {
        await _adminService.RejectWorkerAsync(workerId, dto.Reason);
        return NoContent();
    }

    // ---------- Users ----------

    [HttpGet("api/admin/users")]
    public async Task<IActionResult> GetUsers(
        [FromQuery] string? search,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 10)
    {
        var result = await _adminService.GetUsersAsync(search, page, pageSize);
        return Ok(result);
    }

    [HttpPost("api/admin/users/{userId}/block")]
    public async Task<IActionResult> BlockUser(string userId)
    {
        await _adminService.SetBlockedAsync(userId, true);
        return NoContent();
    }

    [HttpPost("api/admin/users/{userId}/unblock")]
    public async Task<IActionResult> UnblockUser(string userId)
    {
        await _adminService.SetBlockedAsync(userId, false);
        return NoContent();
    }

    // ---------- Reviews ----------

    [HttpGet("api/admin/reviews")]
    public async Task<IActionResult> GetReviews(
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 10)
    {
        var result = await _adminService.GetReviewsAsync(page, pageSize);
        return Ok(result);
    }

    [HttpPost("api/admin/reviews/{reviewId:int}/hide")]
    public async Task<IActionResult> HideReview(int reviewId)
    {
        await _adminService.HideReviewAsync(reviewId);
        return NoContent();
    }

    // ---------- Dashboard ----------

    [HttpGet("api/admin/stats")]
    public async Task<IActionResult> GetStats()
    {
        var stats = await _adminService.GetStatsAsync();
        return Ok(stats);
    }

    // ---------- Lookups (write side) ----------

    [HttpGet("api/admin/lookups/cities")]
    public async Task<IActionResult> GetCities()
        => Ok(await _adminService.GetCitiesForAdminAsync());

    [HttpPost("api/admin/lookups/cities")]
    public async Task<IActionResult> CreateCity([FromBody] CreateLookupDto dto)
    {
        var id = await _adminService.CreateCityAsync(dto.Name);
        return CreatedAtAction(nameof(GetCities), new { id }, new { id });
    }

    [HttpPut("api/admin/lookups/cities/{id:int}")]
    public async Task<IActionResult> RenameCity(int id, [FromBody] RenameLookupDto dto)
    {
        await _adminService.RenameCityAsync(id, dto.Name);
        return NoContent();
    }

    [HttpPost("api/admin/lookups/cities/{id:int}/active")]
    public async Task<IActionResult> SetCityActive(int id, [FromBody] ToggleLookupDto dto)
    {
        await _adminService.SetCityActiveAsync(id, dto.IsActive);
        return NoContent();
    }

    [HttpGet("api/admin/lookups/districts")]
    public async Task<IActionResult> GetDistricts()
        => Ok(await _adminService.GetDistrictsForAdminAsync());

    [HttpPost("api/admin/lookups/districts")]
    public async Task<IActionResult> CreateDistrict([FromBody] CreateLookupDto dto)
    {
        if (dto.CityId is null)
            return BadRequest(new { message = "A city must be selected for the district." });

        var id = await _adminService.CreateDistrictAsync(dto.CityId.Value, dto.Name);
        return CreatedAtAction(nameof(GetDistricts), new { id }, new { id });
    }

    [HttpPut("api/admin/lookups/districts/{id:int}")]
    public async Task<IActionResult> RenameDistrict(int id, [FromBody] RenameLookupDto dto)
    {
        await _adminService.RenameDistrictAsync(id, dto.Name);
        return NoContent();
    }

    [HttpPost("api/admin/lookups/districts/{id:int}/active")]
    public async Task<IActionResult> SetDistrictActive(int id, [FromBody] ToggleLookupDto dto)
    {
        await _adminService.SetDistrictActiveAsync(id, dto.IsActive);
        return NoContent();
    }

    [HttpGet("api/admin/lookups/professions")]
    public async Task<IActionResult> GetProfessions()
        => Ok(await _adminService.GetProfessionsForAdminAsync());

    [HttpPost("api/admin/lookups/professions")]
    public async Task<IActionResult> CreateProfession([FromBody] CreateLookupDto dto)
    {
        var id = await _adminService.CreateProfessionAsync(dto.Name);
        return CreatedAtAction(nameof(GetProfessions), new { id }, new { id });
    }

    [HttpPut("api/admin/lookups/professions/{id:int}")]
    public async Task<IActionResult> RenameProfession(int id, [FromBody] RenameLookupDto dto)
    {
        await _adminService.RenameProfessionAsync(id, dto.Name);
        return NoContent();
    }

    [HttpPost("api/admin/lookups/professions/{id:int}/active")]
    public async Task<IActionResult> SetProfessionActive(int id, [FromBody] ToggleLookupDto dto)
    {
        await _adminService.SetProfessionActiveAsync(id, dto.IsActive);
        return NoContent();
    }
}
