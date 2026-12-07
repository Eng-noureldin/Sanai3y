namespace Sanai3y.Services.Common;

/// <summary>
/// Runs a side effect after data has been committed, and never lets it fail the caller.
/// Notifications are pushed after the transaction commits, so a SignalR failure must
/// not turn a successful save into an error (AI Context File, rule 10).
/// </summary>
public static class BestEffort
{
    public static async Task RunAsync(Func<Task> action, Action<Exception>? onError = null)
    {
        try
        {
            await action();
        }
        catch (Exception ex)
        {
            onError?.Invoke(ex);
        }
    }
}
