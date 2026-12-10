using Microsoft.AspNetCore.Mvc;

namespace Sanai3y.Api.Controllers.Pages;

/// <summary>
/// Chat page: /chats/{id}. Any logged-in user; the API and the hub check conversation membership.
/// (The API has its own ChatController, so this one is named by its route only.)
/// </summary>
[Route("chats")]
public class ChatsController : PageControllerBase
{
    [HttpGet("{id:int}")]
    public IActionResult Index(int id)
    {
        ViewData["ConversationId"] = id;
        return View();
    }
}
