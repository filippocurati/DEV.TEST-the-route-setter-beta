using System.Collections.Concurrent;
using HoldsSplitter.Core.Ply;
using HoldsSplitter.Core.Reconstruction;

namespace HoldsSplitter.Core.Tests;

/// <summary>Comportamento del finto worker per una presa.</summary>
public sealed record FakeBehavior(int ExitCode = 0, double ReconstructedAreaRatio = 0.02, bool WriteMesh = true, bool TimedOut = false, bool ChecksPassed = true);

/// <summary>
/// Finto worker di ricostruzione: al posto di Python estrude un prisma chiuso dalle celle alte della mesh grezza,
/// scrive <c>recon.ply</c> e <c>metrics.json</c> come il vero worker.
/// </summary>
public sealed class FakeWorker : IReconstructionWorker
{
    /// <summary>Comportamenti per identificativo di presa; le altre usano quello predefinito.</summary>
    public ConcurrentDictionary<int, FakeBehavior> Behaviors { get; } = new();

    /// <summary>Richieste ricevute.</summary>
    public ConcurrentBag<WorkerRequest> Requests { get; } = [];

    /// <summary>Attesa prima di scrivere i risultati (rispetta l'annullamento); serve a provare l'interruzione.</summary>
    public TimeSpan Delay { get; set; } = TimeSpan.Zero;

    /// <summary>Completato alla prima richiesta ricevuta.</summary>
    public TaskCompletionSource Started { get; private set; } = new(TaskCreationOptions.RunContinuationsAsynchronously);

    /// <summary>Ricomincia ad attendere la prossima richiesta.</summary>
    public void ResetStarted() => Started = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);

    /// <inheritdoc />
    public async Task<WorkerResult> RunAsync(WorkerRequest request, IProgress<PipelineProgress>? progress, CancellationToken cancellationToken)
    {
        Requests.Add(request);
        Started.TrySetResult();
        if (Delay > TimeSpan.Zero)
        {
            await Task.Delay(Delay, cancellationToken);
        }

        var holdId = int.Parse(Path.GetFileName(Path.GetDirectoryName(request.InputPly)!), System.Globalization.CultureInfo.InvariantCulture);
        var behavior = Behaviors.GetValueOrDefault(holdId) ?? new FakeBehavior();
        if (behavior.TimedOut)
        {
            return new WorkerResult(-1, true, TimeSpan.FromSeconds(1), 10, "tempo scaduto");
        }

        progress?.Report(new PipelineProgress("ricostruzione", 0.5, "prisma"));
        var raw = PlyReader.Read(request.InputPly);
        var top = 0f;
        for (var v = 0; v < raw.VertexCount; v++)
        {
            top = Math.Max(top, raw.Positions[v * 3 + 2]);
        }

        var cells = PrismBuilder.CellsAbove(raw, 3.0, 2.0);
        var mesh = PrismBuilder.Build(cells, 2.0, 0, 0, top, [200, 40, 40]);
        if (behavior.WriteMesh)
        {
            PlyWriter.Write(request.OutputPly, mesh);
        }

        var metrics = new ReconstructionMetrics
        {
            ChecksPassed = behavior.ChecksPassed,
            Checks = new Dictionary<string, bool> { ["closedAndConsistent"] = behavior.ChecksPassed },
            FailedChecks = behavior.ChecksPassed ? [] : ["closedAndConsistent"],
            ReconstructedAreaRatio = behavior.ReconstructedAreaRatio,
            Triangles = mesh.TriangleCount,
            VolumeMm3 = Geometry.MeshChecks.SignedVolume(mesh.Positions, mesh.Triangles),
            MeanColorLinear = [0.58, 0.02, 0.02],
            PeakMemoryMb = 42,
        };
        JsonFiles.WriteAtomic(request.MetricsJson, metrics);
        return new WorkerResult(behavior.ExitCode, false, TimeSpan.FromMilliseconds(5), 12, behavior.ExitCode == 0 ? string.Empty : "errore finto");
    }
}
