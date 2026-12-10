using Microsoft.AspNetCore.Mvc;

namespace Sanai3y.Api.Controllers.Pages;

/// <summary>
/// Public page controller for the MVC front end. Razor views live in Views/Home/.
/// Data is loaded client-side with fetch (wwwroot/js/api.js); this action only selects the view.
/// </summary>
public class HomeController : PageControllerBase
{
    [HttpGet]
    public IActionResult Index()
    {
        return View();
    }

    [ResponseCache(Duration = 0, Location = ResponseCacheLocation.None, NoStore = true)]
    public IActionResult Error()
    {
        return View();
    }
}
