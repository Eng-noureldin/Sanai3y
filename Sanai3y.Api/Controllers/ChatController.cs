using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Sanai3y.Services.Chat;
using Sanai3y.Services.Dtos.Chat;

namespace Sanai3y.Api.Controllers;

[ApiController]
[Route("api")]
[Authorize]
public class ChatController : ControllerBase
{
    private readonly IChatService _chatService;

    public ChatController(IChatService chatService)
    {
        _chatService = chatService;
    }

    [HttpPost("requests/{requestId:int}/chat")]
    public async Task<IActionResult> StartConversation(
        int requestId,
        [FromBody] StartConversationDto? dto)
    {
        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (string.IsNullOrWhiteSpace(userId))
            return Unauthorized();

        var conversationId = await _chatService.GetOrCreateConversationAsync(
            requestId,
            userId,
            dto?.WorkerId);

        return Ok(new { conversationId });
    }

    [HttpGet("chats/{conversationId:int}/messages")]
    public async Task<IActionResult> GetMessages(int conversationId)
    {
        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (string.IsNullOrWhiteSpace(userId))
            return Unauthorized();

        var messages = await _chatService.GetMessagesAsync(conversationId, userId);
        return Ok(messages);
    }
}
