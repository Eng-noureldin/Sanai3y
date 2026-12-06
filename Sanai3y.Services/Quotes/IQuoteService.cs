using Sanai3y.Services.Dtos.Quotes;

namespace Sanai3y.Services.Quotes;

public interface IQuoteService
{
    Task<QuoteDto> SubmitAsync(string workerId, int requestId, CreateQuoteDto dto);
    Task<QuoteDto> UpdateAsync(string workerId, int quoteId, UpdateQuoteDto dto);
    Task<QuoteDto> WithdrawAsync(string workerId, int quoteId);
    Task<QuoteDto> AcceptAsync(string customerId, int quoteId);
}
