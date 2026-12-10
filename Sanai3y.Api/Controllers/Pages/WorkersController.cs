using Microsoft.AspNetCore.Mvc;

namespace Sanai3y.Api.Controllers.Pages;

/// <summary>Public worker pages: /workers (search results) and /workers/{id} (profile).</summary>
[Route("workers")]
public class WorkersController : PageControllerBase
{
    [HttpGet("")]
    public IActionResult Index() => View();

    // Worker ids are Identity user ids (strings), so no :int constraint.
    [HttpGet("{id}")]
    public IActionResult Details(string id)
    {
        ViewData["WorkerId"] = id;
        return View();
    }
}
