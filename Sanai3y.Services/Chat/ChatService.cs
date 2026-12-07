using Microsoft.EntityFrameworkCore;
using Sanai3y.Data;
using Sanai3y.Data.Entities;
using Sanai3y.Data.Enums;
using Sanai3y.Services.Common;
using Sanai3y.Services.Dtos.Chat;
using Sanai3y.Services.Notifications;

namespace Sanai3y.Services.Chat;

public class ChatService : IChatService
{
    private readonly AppDbContext _db;
    private readonly INotificationService _notifications;

    public ChatService(AppDbContext db, INotificationService notifications)
    {
        _db = db;
        _notifications = notifications;
    }

    public async Task<int> GetOrCreateConversationAsync(
        int requestId,
        string currentUserId,
        string? workerId = null)
    {
        var request = await _db.JobRequests
            .Include(r => r.Quotes)
            .Include(r => r.AcceptedQuote)
            .FirstOrDefaultAsync(r => r.Id == requestId);

        if (request is null)
            throw new BusinessException("Job request not found.");

        string customerId;
        string targetWorkerId;

        if (request.CustomerId == currentUserId)
        {
            customerId = request.CustomerId;
            if (string.IsNullOrWhiteSpace(workerId))
                throw new BusinessException("WorkerId is required when a customer starts a chat.");

            targetWorkerId = workerId;

            var workerHasQuoted = request.Quotes.Any(q => q.WorkerId == targetWorkerId);
            var isAcceptedWorker = request.AcceptedQuote?.WorkerId == targetWorkerId;

            if (!workerHasQuoted && !isAcceptedWorker)
                throw new BusinessException("You can only chat with a worker who quoted on your request.");

            if (request.Status == RequestStatus.Agreed && !isAcceptedWorker)
                throw new BusinessException("You can only chat with the accepted worker after a quote is accepted.");

            if (request.Status is RequestStatus.Cancelled or RequestStatus.Expired)
                throw new BusinessException("Chat is unavailable for this request.");
        }
        else
        {
            customerId = request.CustomerId;
            targetWorkerId = currentUserId;

            var isAcceptedWorker = request.AcceptedQuote?.WorkerId == targetWorkerId;
            var hasQuoted = request.Quotes.Any(q => q.WorkerId == targetWorkerId);

            if (request.Status == RequestStatus.Open)
            {
                var canStart = await _db.WorkerProfiles.AnyAsync(w =>
                    w.UserId == targetWorkerId &&
                    w.VerificationStatus == VerificationStatus.Approved &&
                    !w.User.IsBlocked &&
                    w.Professions.Any(p => p.ProfessionId == request.ProfessionId) &&
                    w.Districts.Any(d => d.DistrictId == request.DistrictId));

                if (!canStart || request.ExpiresAt <= DateTime.UtcNow)
                    throw new BusinessException("Only an approved matching worker can start a chat on an open request.");
            }
            else if (request.Status == RequestStatus.Agreed)
            {
                if (!isAcceptedWorker)
                    throw new BusinessException("Only the accepted worker can chat on this request.");
            }
            else if (!hasQuoted && !isAcceptedWorker)
            {
                throw new BusinessException("You are not allowed to start this conversation.");
            }
        }

        var existing = await _db.Conversations.FirstOrDefaultAsync(c =>
            c.JobRequestId == requestId &&
            c.CustomerId == customerId &&
            c.WorkerId == targetWorkerId);

        if (existing is not null)
            return existing.Id;

        var conversation = new Conversation
        {
            JobRequestId = requestId,
            CustomerId = customerId,
            WorkerId = targetWorkerId,
            CreatedAt = DateTime.UtcNow
        };

        _db.Conversations.Add(conversation);

        try
        {
            await _db.SaveChangesAsync();
            return conversation.Id;
        }
        catch (DbUpdateException)
        {
            // Handles two participants creating the same conversation at nearly the same time.
            var created = await _db.Conversations.FirstOrDefaultAsync(c =>
                c.JobRequestId == requestId &&
                c.CustomerId == customerId &&
                c.WorkerId == targetWorkerId);

            if (created is not null)
                return created.Id;

            throw;
        }
    }

    public async Task<MessageDto> SendAsync(int conversationId, string senderId, string body)
    {
        if (string.IsNullOrWhiteSpace(body))
            throw new BusinessException("Message cannot be empty.");

        body = body.Trim();

        if (body.Length > 1000)
            throw new BusinessException("Message cannot exceed 1000 characters.");

        var conversation = await _db.Conversations
            .Include(c => c.Customer)
            .Include(c => c.Worker).ThenInclude(w => w.User)
            .FirstOrDefaultAsync(c => c.Id == conversationId);

        if (conversation is null)
            throw new BusinessException("Conversation not found.");

        if (!conversation.HasMember(senderId))
            throw new BusinessException("You are not a member of this conversation.");

        var message = new Message
        {
            ConversationId = conversationId,
            SenderId = senderId,
            Body = body,
            SentAt = DateTime.UtcNow
        };

        _db.Messages.Add(message);
        await _db.SaveChangesAsync();

        var senderName = senderId == conversation.CustomerId
            ? conversation.Customer.FullName
            : conversation.Worker.User.FullName;

        // Notify the other member after the message is committed.
        var recipientId = senderId == conversation.CustomerId
            ? conversation.Worker.UserId
            : conversation.CustomerId;

        await BestEffort.RunAsync(() => _notifications.NotifyAsync(
            recipientId,
            $"New message from {senderName}.",
            $"/chats/{conversationId}"));

        return new MessageDto
        {
            Id = message.Id,
            ConversationId = message.ConversationId,
            SenderId = message.SenderId,
            SenderName = senderName,
            Body = message.Body,
            SentAt = message.SentAt
        };
    }

    public async Task<List<MessageDto>> GetMessagesAsync(int conversationId, string userId)
    {
        var conversation = await _db.Conversations
            .AsNoTracking()
            .FirstOrDefaultAsync(c => c.Id == conversationId);

        if (conversation is null)
            throw new BusinessException("Conversation not found.");

        if (!conversation.HasMember(userId))
            throw new BusinessException("You are not allowed to view this conversation.");

        return await _db.Messages
            .AsNoTracking()
            .Where(m => m.ConversationId == conversationId)
            .OrderBy(m => m.SentAt)
            .ThenBy(m => m.Id)
            .Select(m => new MessageDto
            {
                Id = m.Id,
                ConversationId = m.ConversationId,
                SenderId = m.SenderId,
                SenderName = m.Sender.FullName,
                Body = m.Body,
                SentAt = m.SentAt
            })
            .ToListAsync();
    }

    public async Task<bool> IsMemberAsync(int conversationId, string userId)
    {
        return await _db.Conversations.AnyAsync(c =>
            c.Id == conversationId &&
            (c.CustomerId == userId || c.WorkerId == userId));
    }
}
