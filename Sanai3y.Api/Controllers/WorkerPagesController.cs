using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Sanai3y.Api.Controllers;

/// <summary>
/// Worker-only pages: own profile, verification upload and nearby requests.
/// Guarded by [Authorize] so guests are redirected to login before the view renders.
/// </summary>
[Authorize(Roles = "Worker")]
[Route("worker")]
public class WorkerPagesController : Controller
{
    [HttpGet("profile")]
    public IActionResult Profile()
    {
        return View("~/Views/Worker/Profile.cshtml");
    }

    [HttpGet("verification")]
    public IActionResult Verification()
    {
        return View("~/Views/Worker/Verification.cshtml");
    }

    [HttpGet("requests")]
    public IActionResult Nearby()
    {
        return View("~/Views/Worker/Nearby.cshtml");
    }
}
