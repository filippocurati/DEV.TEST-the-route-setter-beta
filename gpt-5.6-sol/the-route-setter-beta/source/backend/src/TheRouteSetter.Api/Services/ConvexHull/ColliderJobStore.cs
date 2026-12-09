using System.Collections.Concurrent;

namespace TheRouteSetter.Api.Services.ConvexHull;

/// <summary>
/// Implementa una coda concorrente in memoria per l'elaborazione progressiva dei collider.
/// </summary>
public sealed class ColliderJobStore : IColliderJobStore
{
    private readonly ConcurrentQueue<ColliderJob> jobs = new();
    private readonly ConcurrentDictionary<string, JobState> states = new(StringComparer.Ordinal);
    private bool initialDiscoveryCompleted;

    /// <inheritdoc />
    public ColliderProcessingStatus GetStatus(string holdId, bool colliderFileExists)
    {
        var discoveryCompleted = Volatile.Read(ref initialDiscoveryCompleted);
        return states.TryGetValue(holdId, out var state)
            ? state.Status
            : discoveryCompleted ? ColliderProcessingStatus.Failed
            : colliderFileExists ? ColliderProcessingStatus.Ready : ColliderProcessingStatus.Missing;
    }

    /// <inheritdoc />
    public string? GetFailureReason(string holdId)
    {
        var discoveryCompleted = Volatile.Read(ref initialDiscoveryCompleted);
        if (states.TryGetValue(holdId, out var state))
        {
            return state.Status == ColliderProcessingStatus.Failed
                ? state.FailureReason ?? ColliderFailureReasons.Internal
                : null;
        }

        return discoveryCompleted ? ColliderFailureReasons.NotDiscoveredAtStartup : null;
    }

    /// <inheritdoc />
    public void CompleteInitialDiscovery() => Volatile.Write(ref initialDiscoveryCompleted, true);

    /// <inheritdoc />
    public void SetStatus(string holdId, ColliderProcessingStatus status)
    {
        states[holdId] = new JobState(status, null);
    }

    /// <inheritdoc />
    public void SetFailed(string holdId, string reason)
    {
        states[holdId] = new JobState(ColliderProcessingStatus.Failed, reason);
    }

    /// <inheritdoc />
    public void SetPending(string holdId, string modelPath)
    {
        states[holdId] = new JobState(ColliderProcessingStatus.Pending, null);
        jobs.Enqueue(new ColliderJob(holdId, modelPath));
    }

    /// <inheritdoc />
    public bool TryDequeue(out ColliderJob? job) => jobs.TryDequeue(out job);

    /// <summary>Stato e motivo sostituiti insieme, cosi la lettura resta coerente.</summary>
    private sealed record JobState(ColliderProcessingStatus Status, string? FailureReason);
}
