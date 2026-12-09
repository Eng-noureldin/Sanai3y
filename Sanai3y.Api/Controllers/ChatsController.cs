using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Sanai3y.Api.Controllers;

/// <summary>
/// Conversation page. Messages load from GET /api/chats/{id}/messages and update
/// live over the /hubs/chat SignalR hub (wwwroot/js/chat.js).
/// </summary>
[Authorize]
[Route("chats")]
public class ChatsController : Controller
{
    [HttpGet("{id:int}")]
    public IActionResult Index(int id)
    {
        ViewData["ConversationId"] = id;
        return View("~/Views/Chats/Index.cshtml");
    }
}
