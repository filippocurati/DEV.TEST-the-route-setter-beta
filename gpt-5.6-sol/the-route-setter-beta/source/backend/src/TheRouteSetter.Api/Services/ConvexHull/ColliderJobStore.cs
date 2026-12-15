using System.Collections.Concurrent;
using System.Threading.Channels;

namespace TheRouteSetter.Api.Services.ConvexHull;

/// <summary>
/// Implementa una coda concorrente in memoria per l'elaborazione progressiva dei collider.
/// </summary>
public sealed class ColliderJobStore : IColliderJobStore
{
    private readonly Channel<ColliderJob> jobs = Channel.CreateUnbounded<ColliderJob>();
    private readonly ConcurrentDictionary<string, JobState> states = new(StringComparer.Ordinal);
    private long lastSequence;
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
        states[holdId] = new JobState(status, null, 0);
    }

    /// <inheritdoc />
    public void SetFailed(string holdId, string reason)
    {
        states[holdId] = new JobState(ColliderProcessingStatus.Failed, reason, 0);
    }

    /// <inheritdoc />
    public void SetPending(string holdId, string modelPath)
    {
        var job = new ColliderJob(holdId, modelPath) { Sequence = Interlocked.Increment(ref lastSequence) };
        states[holdId] = new JobState(ColliderProcessingStatus.Pending, null, job.Sequence);
        jobs.Writer.TryWrite(job);
    }

    /// <inheritdoc />
    public bool TryDequeue(out ColliderJob? job) => jobs.Reader.TryRead(out job);

    /// <inheritdoc />
    public async Task WaitForJobAsync(CancellationToken cancellationToken) =>
        await jobs.Reader.WaitToReadAsync(cancellationToken);

    /// <inheritdoc />
    public bool IsCurrent(ColliderJob job) =>
        states.TryGetValue(job.HoldId, out var state) && IsPendingFor(state, job);

    /// <inheritdoc />
    public bool TryComplete(ColliderJob job, ColliderProcessingStatus status, string? failureReason = null)
    {
        // Confronto e sostituzione atomici: un nuovo accodamento o una rimozione concorrente prevalgono.
        while (states.TryGetValue(job.HoldId, out var current) && IsPendingFor(current, job))
        {
            if (states.TryUpdate(job.HoldId, new JobState(status, failureReason, job.Sequence), current))
            {
                return true;
            }
        }

        return false;
    }

    /// <inheritdoc />
    public void Remove(string holdId) => states.TryRemove(holdId, out _);

    /// <summary>Uno stato appartiene al lavoro solo se e ancora in attesa con lo stesso progressivo.</summary>
    private static bool IsPendingFor(JobState state, ColliderJob job) =>
        job.Sequence != 0 && state.Sequence == job.Sequence && state.Status == ColliderProcessingStatus.Pending;

    /// <summary>Stato, motivo e progressivo del lavoro sostituiti insieme, cosi la lettura resta coerente.</summary>
    private sealed record JobState(ColliderProcessingStatus Status, string? FailureReason, long Sequence);
}
