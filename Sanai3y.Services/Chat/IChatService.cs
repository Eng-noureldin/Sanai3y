using Sanai3y.Services.Dtos.Chat;

namespace Sanai3y.Services.Chat;

public interface IChatService
{
    Task<int> GetOrCreateConversationAsync(
        int requestId,
        string currentUserId,
        string? workerId = null);

    Task<MessageDto> SendAsync(int conversationId, string senderId, string body);

    Task<List<MessageDto>> GetMessagesAsync(int conversationId, string userId);

    Task<bool> IsMemberAsync(int conversationId, string userId);
}
