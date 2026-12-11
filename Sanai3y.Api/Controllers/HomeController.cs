using Microsoft.AspNetCore.Mvc;

namespace Sanai3y.Api.Controllers;

/// <summary>
/// Public page controller for the MVC front end. Razor views live in Views/Home/.
/// Data is loaded client-side with fetch (wwwroot/js/api.js); this action only selects the view.
/// </summary>
public class HomeController : Controller
{
    [HttpGet]
    public IActionResult Index()
    {
        return View();
    }

    // Friendly error page for browser requests. The status-code middleware sets ViewData["Code"];
    // a direct visit without one falls back to a generic 500 message.
    [HttpGet]
    [ResponseCache(Duration = 0, Location = ResponseCacheLocation.None, NoStore = true)]
    public IActionResult Error(int? code)
    {
        ViewData["Code"] = code ?? 500;
        return View();
    }
}
