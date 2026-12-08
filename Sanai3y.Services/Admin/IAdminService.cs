using Sanai3y.Services.Common;
using Sanai3y.Services.Dtos.Admin;

namespace Sanai3y.Services.Admin;

public interface IAdminService
{
    // Workers / verification
    Task<PagedResult<AdminWorkerDto>> GetPendingWorkersAsync(int page, int pageSize);
    Task<(Stream FileStream, string ContentType)> GetWorkerDocumentAsync(string workerId, string type);
    Task ApproveWorkerAsync(string workerId);
    Task RejectWorkerAsync(string workerId, string reason);

    // Users
    Task<PagedResult<AdminUserDto>> GetUsersAsync(string? search, int page, int pageSize);
    Task SetBlockedAsync(string userId, bool blocked);

    // Reviews
    Task<PagedResult<AdminReviewDto>> GetReviewsAsync(int page, int pageSize);
    Task HideReviewAsync(int reviewId);

    // Dashboard
    Task<AdminStatsDto> GetStatsAsync();

    // Lookups (write side)
    Task<IReadOnlyList<AdminLookupDto>> GetCitiesForAdminAsync();
    Task<IReadOnlyList<AdminLookupDto>> GetDistrictsForAdminAsync();
    Task<IReadOnlyList<AdminLookupDto>> GetProfessionsForAdminAsync();

    Task<int> CreateCityAsync(string name);
    Task RenameCityAsync(int id, string name);
    Task SetCityActiveAsync(int id, bool isActive);

    Task<int> CreateDistrictAsync(int cityId, string name);
    Task RenameDistrictAsync(int id, string name);
    Task SetDistrictActiveAsync(int id, bool isActive);

    Task<int> CreateProfessionAsync(string name);
    Task RenameProfessionAsync(int id, string name);
    Task SetProfessionActiveAsync(int id, bool isActive);
}
