using Sanai3y.Services.Common;
using Sanai3y.Services.Dtos.Workers;

namespace Sanai3y.Services.Workers;

public interface IWorkerService
{
    Task<PagedResult<WorkerListItemDto>> GetWorkersAsync(WorkerQueryDto query);

    Task<WorkerDetailsDto?> GetWorkerDetailsAsync(string id);

    Task<WorkerProfileDto?> GetProfileAsync(string workerId);

    Task<bool> UpdateProfileAsync(
        string workerId,
        UpdateWorkerProfileDto dto);

    Task UploadVerificationAsync(
        string workerId,
        WorkerVerificationDto dto);
}