using System.ComponentModel.DataAnnotations;

namespace Sanai3y.Services.Dtos.Chat;

public class StartConversationDto
{
    // Required when the customer starts a chat from one of the worker's quotes.
    // A worker can leave it null; the service uses the request owner.
    public string? WorkerId { get; set; }
}
