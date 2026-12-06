using Sanai3y.Services.Common;
using Sanai3y.Services.Dtos.Reviews;

namespace Sanai3y.Services.Reviews;

public interface IReviewService
{
    Task<int> CreateAsync(int jobRequestId, string customerId, CreateReviewDto dto);

    Task<PagedResult<ReviewDto>> GetWorkerReviewsAsync(
        string workerId,
        int page,
        int pageSize);
}
