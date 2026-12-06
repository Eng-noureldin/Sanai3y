using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;
using Sanai3y.Services.Chat;
using Sanai3y.Services.Notifications;

namespace Sanai3y.Api.Hubs;

[Authorize]
public class ChatHub : Hub
{
    private readonly IChatService _chatService;

    public ChatHub(IChatService chatService)
    {
        _chatService = chatService;
    }

    public override async Task OnConnectedAsync()
    {
        var userId = Context.User?.FindFirstValue(ClaimTypes.NameIdentifier);

        if (!string.IsNullOrWhiteSpace(userId))
            await Groups.AddToGroupAsync(Context.ConnectionId, NotificationGroups.UserGroup(userId));

        await base.OnConnectedAsync();
    }

    public async Task JoinConversation(int conversationId)
    {
        var userId = Context.User?.FindFirstValue(ClaimTypes.NameIdentifier);

        if (string.IsNullOrWhiteSpace(userId) ||
            !await _chatService.IsMemberAsync(conversationId, userId))
        {
            throw new HubException("You are not allowed to join this conversation.");
        }

        await Groups.AddToGroupAsync(Context.ConnectionId, ConversationGroup(conversationId));
    }

    public async Task SendMessage(int conversationId, string text)
    {
        var userId = Context.User?.FindFirstValue(ClaimTypes.NameIdentifier);

        if (string.IsNullOrWhiteSpace(userId))
            throw new HubException("Authentication is required.");

        try
        {
            var message = await _chatService.SendAsync(conversationId, userId, text);
            await Clients.Group(ConversationGroup(conversationId))
                .SendAsync("ReceiveMessage", message);
        }
        catch (Exception ex) when (ex is not HubException)
        {
            throw new HubException(ex.Message);
        }
    }

    private static string ConversationGroup(int conversationId) => $"conversation_{conversationId}";
}
