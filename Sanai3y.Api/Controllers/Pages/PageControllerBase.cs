using Microsoft.AspNetCore.Mvc;

namespace Sanai3y.Api.Controllers.Pages;

/// <summary>
/// Base class for every MVC page controller (Razor views).
/// Page actions only return View(); they hold no business logic and carry no [Authorize]:
/// the browser sends the JWT from localStorage only with fetch calls, so the page guard
/// is client-side (data-require-role + SanaiAuth) and the real protection stays on /api actions.
/// IgnoreApi keeps these actions out of Swagger.
/// </summary>
[ApiExplorerSettings(IgnoreApi = true)]
public abstract class PageControllerBase : Controller
{
}
