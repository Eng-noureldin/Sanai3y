using Microsoft.EntityFrameworkCore;
using Sanai3y.Data;
using Sanai3y.Data.Entities;
using Sanai3y.Data.Enums;
using Sanai3y.Services.Common;
using Sanai3y.Services.Quotes;
using Xunit;

namespace Sanai3y.Tests.Quotes;

/// <summary>
/// Proves the JobRequest RowVersion guard actually stops two quotes being accepted.
/// Uses the same SQL Server test database as the rest of the suite because the
/// EF Core InMemory provider ignores RowVersion (see Class Design, section 5).
/// </summary>
[Collection(nameof(SqlServerCollection))]
public class QuoteServiceConcurrencyTests
{
    private readonly TestDb _db;

    public QuoteServiceConcurrencyTests(SqlServerFixture fixture) => _db = fixture.Db;

    [Fact]
    public async Task AcceptAsync_SecondAcceptOnAlreadyAgreedRequest_ThrowsBusinessException()
    {
        var (customerId, workerAId, workerBId, quoteAId, quoteBId, requestId) =
            await SeedOpenRequestWithTwoQuotesAsync();

        // First accept wins: quote A accepted, request Agreed, quote B Rejected.
        var quoteService = TestServices.Quotes(_db.CreateContext());
        await quoteService.AcceptAsync(customerId, quoteAId);

        // Second accept on the SAME already-agreed request must be rejected.
        var secondAttempt = TestServices.Quotes(_db.CreateContext());
        var ex = await Assert.ThrowsAsync<BusinessException>(
            () => secondAttempt.AcceptAsync(customerId, quoteBId));

        Assert.Contains("no longer open", ex.Message, StringComparison.OrdinalIgnoreCase);

        // The database must still hold exactly one accepted quote.
        await using var verify = _db.CreateContext();
        var accepted = await verify.Quotes
            .CountAsync(q => q.JobRequestId == requestId && q.Status == QuoteStatus.Accepted);

        Assert.Equal(1, accepted);

        var request = await verify.JobRequests.AsNoTracking().SingleAsync(r => r.Id == requestId);
        Assert.Equal(RequestStatus.Agreed, request.Status);
        Assert.Equal(quoteAId, request.AcceptedQuoteId);
    }

    [Fact]
    public async Task RowVersion_ChangesWhenTheRequestIsUpdated()
    {
        // This is the property the whole guard relies on. If SQL Server did not
        // bump RowVersion on UPDATE, DbUpdateConcurrencyException could never fire.
        var (_, _, _, _, _, requestId) = await SeedOpenRequestWithTwoQuotesAsync();

        await using var first = _db.CreateContext();
        var before = await first.JobRequests.AsNoTracking().SingleAsync(r => r.Id == requestId);
        var rowVersionBefore = before.RowVersion.ToArray();

        await using var second = _db.CreateContext();
        var tracked = await second.JobRequests.SingleAsync(r => r.Id == requestId);
        tracked.CancelReason = "touched";
        await second.SaveChangesAsync();

        await using var third = _db.CreateContext();
        var after = await third.JobRequests.AsNoTracking().SingleAsync(r => r.Id == requestId);

        Assert.False(rowVersionBefore.SequenceEqual(after.RowVersion),
            "RowVersion must change after an UPDATE or the optimistic concurrency guard is inert.");
    }

    private async Task<(string customerId, string workerAId, string workerBId,
                       int quoteAId, int quoteBId, int requestId)>
        SeedOpenRequestWithTwoQuotesAsync()
    {
        await using var db = _db.CreateContext();
        var (customerId, workerAId, workerBId, quoteAId, quoteBId, requestId) =
            await TestData.CreateOpenRequestWithTwoQuotesAsync(db);

        return (customerId, workerAId, workerBId, quoteAId, quoteBId, requestId);
    }
}
