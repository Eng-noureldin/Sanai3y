using Microsoft.AspNetCore.Mvc;

namespace Sanai3y.Api.Controllers.Pages;

/// <summary>Account pages: /account/login and /account/register. Both are public.</summary>
[Route("account")]
public class AccountController : PageControllerBase
{
    [HttpGet("login")]
    public IActionResult Login() => View();

    [HttpGet("register")]
    public IActionResult Register() => View();
}
