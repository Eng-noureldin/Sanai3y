using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Sanai3y.Services.Dtos.Quotes;
using Sanai3y.Services.Quotes;

namespace Sanai3y.Api.Controllers;

[ApiController]
[Route("api")]
[Authorize]
public class QuotesController : ControllerBase
{
    private readonly IQuoteService _quotes;

    public QuotesController(IQuoteService quotes)
    {
        _quotes = quotes;
    }

    private string? GetUserId() => User.FindFirstValue(ClaimTypes.NameIdentifier);

    // POST api/requests/{id}/quotes
    [HttpPost("requests/{id:int}/quotes")]
    [Authorize(Roles = "Worker")]
    public async Task<IActionResult> Submit(int id, [FromBody] CreateQuoteDto dto)
    {
        var userId = GetUserId();
        if (userId is null) return Unauthorized();

        var quote = await _quotes.SubmitAsync(userId, id, dto);
        return Ok(quote);
    }

    // PUT api/quotes/{id}
    [HttpPut("quotes/{id:int}")]
    [Authorize(Roles = "Worker")]
    public async Task<IActionResult> Update(int id, [FromBody] UpdateQuoteDto dto)
    {
        var userId = GetUserId();
        if (userId is null) return Unauthorized();

        var quote = await _quotes.UpdateAsync(userId, id, dto);
        return Ok(quote);
    }

    // POST api/quotes/{id}/withdraw
    [HttpPost("quotes/{id:int}/withdraw")]
    [Authorize(Roles = "Worker")]
    public async Task<IActionResult> Withdraw(int id)
    {
        var userId = GetUserId();
        if (userId is null) return Unauthorized();

        var quote = await _quotes.WithdrawAsync(userId, id);
        return Ok(quote);
    }

    // POST api/quotes/{id}/accept
    [HttpPost("quotes/{id:int}/accept")]
    [Authorize(Roles = "Customer")]
    public async Task<IActionResult> Accept(int id)
    {
        var userId = GetUserId();
        if (userId is null) return Unauthorized();

        var quote = await _quotes.AcceptAsync(userId, id);
        return Ok(quote);
    }
}
