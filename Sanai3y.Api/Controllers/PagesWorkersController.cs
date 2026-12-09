using Microsoft.AspNetCore.Mvc;

namespace Sanai3y.Api.Controllers;

/// <summary>
/// Public worker directory pages. Search results and profiles are fetched from
/// GET /api/workers by wwwroot/js/workers.js; these actions only select the view.
/// </summary>
[Route("workers")]
public class PagesWorkersController : Controller
{
    [HttpGet("")]
    public IActionResult Index()
    {
        return View("~/Views/Workers/Index.cshtml");
    }

    [HttpGet("{id}")]
    public IActionResult Details(string id)
    {
        ViewData["WorkerId"] = id;
        return View("~/Views/Workers/Details.cshtml");
    }
}
