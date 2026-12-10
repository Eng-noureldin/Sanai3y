using Microsoft.AspNetCore.Mvc;

namespace Sanai3y.Api.Controllers.Pages;

/// <summary>
/// Admin pages: /admin, /admin/workers, /admin/users, /admin/lookups, /admin/reviews.
/// The Admin role is enforced by the views (ViewData["RequireRole"] = "Admin") and, for real,
/// by [Authorize(Roles = "Admin")] on the /api/admin actions.
/// (The API has its own AdminController under /api/admin; this one is attribute-routed under /admin.)
/// </summary>
[Route("admin")]
public class AdminController : PageControllerBase
{
    [HttpGet("")]
    public IActionResult Index() => View();

    [HttpGet("workers")]
    public IActionResult Workers() => View();

    [HttpGet("users")]
    public IActionResult Users() => View();

    [HttpGet("lookups")]
    public IActionResult Lookups() => View();

    [HttpGet("reviews")]
    public IActionResult Reviews() => View();
}
