using Microsoft.AspNetCore.Mvc;

namespace Sanai3y.Api.Controllers.Pages;

/// <summary>
/// Request pages: /requests/create and /requests/mine (customer), /requests/{id} (customer or worker).
/// Roles are enforced by the views (ViewData["RequireRole"]) and, for real, by the /api actions.
/// </summary>
[Route("requests")]
public class RequestsController : PageControllerBase
{
    [HttpGet("create")]
    public IActionResult Create() => View();

    [HttpGet("mine")]
    public IActionResult Mine() => View();

    // Literal routes above win over this parameter route; the :int constraint keeps it strict.
    [HttpGet("{id:int}")]
    public IActionResult Details(int id)
    {
        ViewData["RequestId"] = id;
        return View();
    }
}
