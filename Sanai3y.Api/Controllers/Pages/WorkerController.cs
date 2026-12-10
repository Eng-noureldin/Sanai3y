using Microsoft.AspNetCore.Mvc;

namespace Sanai3y.Api.Controllers.Pages;

/// <summary>
/// Worker-only pages: /worker/profile, /worker/verification, /worker/requests.
/// The Worker role is enforced by the views (ViewData["RequireRole"]) and, for real, by the /api actions.
/// </summary>
[Route("worker")]
public class WorkerController : PageControllerBase
{
    [HttpGet("profile")]
    public IActionResult Profile() => View();

    [HttpGet("verification")]
    public IActionResult Verification() => View();

    [HttpGet("requests")]
    public IActionResult Nearby() => View();
}
