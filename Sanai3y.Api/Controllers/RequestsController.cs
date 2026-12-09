using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Sanai3y.Api.Controllers;

/// <summary>
/// Customer request pages. The [Authorize] attributes on these actions redirect
/// guests to the login page; the matching API actions remain the real guard.
/// </summary>
[Route("requests")]
public class RequestsController : Controller
{
    [Authorize(Roles = "Customer")]
    [HttpGet("create")]
    public IActionResult Create()
    {
        return View();
    }

    [Authorize(Roles = "Customer")]
    [HttpGet("mine")]
    public IActionResult Mine()
    {
        return View();
    }

    [Authorize(Roles = "Customer,Worker")]
    [HttpGet("{id:int}")]
    public IActionResult Details(int id)
    {
        ViewData["RequestId"] = id;
        return View();
    }
}
