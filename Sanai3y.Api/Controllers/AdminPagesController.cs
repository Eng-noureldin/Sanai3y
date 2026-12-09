using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Sanai3y.Api.Controllers;

/// <summary>
/// Admin pages. Every action is guarded by [Authorize(Roles = "Admin")]; the data
/// comes from the /api/admin endpoints through wwwroot/js/admin.js.
/// </summary>
[Authorize(Roles = "Admin")]
[Route("admin")]
public class AdminPagesController : Controller
{
    [HttpGet("")]
    public IActionResult Index()
    {
        return View("~/Views/Admin/Index.cshtml");
    }

    [HttpGet("workers")]
    public IActionResult Workers()
    {
        return View("~/Views/Admin/Workers.cshtml");
    }

    [HttpGet("users")]
    public IActionResult Users()
    {
        return View("~/Views/Admin/Users.cshtml");
    }

    [HttpGet("lookups")]
    public IActionResult Lookups()
    {
        return View("~/Views/Admin/Lookups.cshtml");
    }

    [HttpGet("reviews")]
    public IActionResult Reviews()
    {
        return View("~/Views/Admin/Reviews.cshtml");
    }
}
