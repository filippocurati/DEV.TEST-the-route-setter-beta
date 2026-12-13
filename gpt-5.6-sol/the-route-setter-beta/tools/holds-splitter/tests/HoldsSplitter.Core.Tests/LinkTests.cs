using System.Diagnostics;
using System.Globalization;
using HoldsSplitter.Core.Geometry;
using HoldsSplitter.Core.Holds;
using HoldsSplitter.Core.Ply;
using HoldsSplitter.Core.Reconstruction;
using HoldsSplitter.Core.Regions;
using HoldsSplitter.Core.Sessions;

namespace HoldsSplitter.Core.Tests;

/// <summary>
/// Test di collegamento (§10.5): lancia il vero worker Python su una presa sintetica piccola.
/// È nella categoria "Collegamento", esclusa dall'esecuzione predefinita (vedi <c>default.runsettings</c>);
/// si esegue a mano con <c>dotnet test --settings tests/link.runsettings</c>.
/// </summary>
public sealed class LinkTests
{
    /// <summary>Nome della categoria.</summary>
    public const string Category = "Collegamento";

    [Fact]
    [Trait("Category", Category)]
    public async Task RealWorkerReconstructsAndExportsSmallHold()
    {
        var paths = ToolPaths.Resolve(new HoldsSplitterOptions());
        Assert.True(File.Exists(paths.PythonPath), $"Python dell'ambiente virtuale non trovato: {paths.PythonPath}");

        using var analyzed = new AnalyzedSyntheticFixture();
        var directory = analyzed.Directory;
        var synthetic = analyzed.Synthetic;
        var session = analyzed.Session;

        // Si ricostruisce la semisfera (indice 0), piccola e senza zone mancanti.
        SessionPipeline.Extract(session, null);
        var smallest = analyzed.Workspace.Document.Regions.Single(region =>
            analyzed.SyntheticIndexOf(JsonFiles.Read<HoldDocument>(Path.Combine(session.HoldsDirectory, region.Id.ToString(CultureInfo.InvariantCulture), HoldDocument.FileNames.Hold))) == 0);

        var progressLines = 0;
        var progress = new SynchronousProgress(_ => Interlocked.Increment(ref progressLines));
        var (outcomes, skipped) = await SessionPipeline.ReconstructAsync(
            session, [smallest.Id], new PythonWorkerLauncher(paths), TimeSpan.FromMinutes(5), 1, progress);
        Assert.Empty(skipped);
        var outcome = Assert.Single(outcomes);
        Assert.True(outcome.Run.ExitCode == 0, $"codice di uscita {outcome.Run.ExitCode}: {outcome.Run.Message}");
        Assert.Equal(HoldStatus.Valid, outcome.Status);
        Assert.NotNull(outcome.Metrics);
        Assert.True(outcome.Metrics!.ChecksPassed);
        Assert.InRange(outcome.Metrics.Triangles, 15_000, 30_000);
        Assert.True(outcome.Run.PeakMemoryMb > 20, "memoria di picco del worker non rilevata");
        Assert.True(progressLines >= 3, "nessuna riga di avanzamento JSON ricevuta");

        var holdDirectory = Path.Combine(session.HoldsDirectory, smallest.Id.ToString(CultureInfo.InvariantCulture));
        var recon = PlyReader.Read(Path.Combine(holdDirectory, HoldDocument.FileNames.Recon));
        Assert.True(recon.ExtraByteProperties.ContainsKey("reconstructed"));
        Assert.True(Geometry.MeshChecks.IsClosedAndConsistent(recon.Triangles));

        // Misure della semisfera di raggio 25 mm entro pochi millimetri.
        var xs = Enumerable.Range(0, recon.VertexCount).Select(v => recon.Positions[v * 3]).ToArray();
        var zs = Enumerable.Range(0, recon.VertexCount).Select(v => recon.Positions[v * 3 + 2]).ToArray();
        Assert.Equal(0, zs.Min(), 3);
        Assert.InRange(zs.Max(), 23, 27);
        Assert.InRange(xs.Max() - xs.Min(), 47, 54);

        // Anteprima come la invierebbe il browser (fase 3): l'export la copia accanto al GLB.
        HoldCatalog.SavePreview(holdDirectory, HoldReviewTests.PreviewPng(transparentBackground: true));
        var export = SessionPipeline.Export(session, directory.File("target"), includeToReview: false);
        var entry = Assert.Single(export.Exported);
        Assert.Equal(1, entry.Number);
        Assert.True(File.Exists(Path.Combine(entry.Folder, "hold1.glb")));
        Assert.True(File.Exists(Path.Combine(entry.Folder, "PREV_hold1.png")));
        Assert.Empty(entry.Warnings);
        Assert.Equal(5, synthetic.Holds.Count);
    }

    /// <summary>
    /// Correzione "riempi" indicata come un clic sulla punta del braccio lungo della L (fase 3): il vero worker elimina
    /// la superficie misurata in quel punto e la ricostruisce, quindi i vertici marcati come ricostruiti stanno lì e
    /// non sulla punta del braccio corto.
    /// </summary>
    [Fact]
    [Trait("Category", Category)]
    public async Task RealWorkerFillsWhereTheUserClicked()
    {
        var paths = ToolPaths.Resolve(new HoldsSplitterOptions());
        using var analyzed = new AnalyzedSyntheticFixture();
        var session = analyzed.Session;
        SessionPipeline.Extract(session, null);
        var region = analyzed.Workspace.Document.Regions.Single(item =>
            analyzed.SyntheticIndexOf(JsonFiles.Read<HoldDocument>(Path.Combine(session.HoldsDirectory, item.Id.ToString(CultureInfo.InvariantCulture), HoldDocument.FileNames.Hold))) == AnalyzedSyntheticFixture.LShapeIndex);
        var holdDirectory = HoldCatalog.HoldDirectory(session.Directory, region.Id);
        var hold = JsonFiles.Read<HoldDocument>(Path.Combine(holdDirectory, HoldDocument.FileNames.Hold));
        var raw = PlyReader.Read(Path.Combine(holdDirectory, HoldDocument.FileNames.Raw));

        // Punto della sommità più vicino a un bersaglio del modello sintetico (mm della presa), come un clic sul modello.
        Vec3d TopPointNear(double x, double y)
        {
            var best = new Vec3d(0, 0, 0);
            var bestDistance = double.MaxValue;
            for (var v = 0; v < raw.VertexCount; v++)
            {
                var point = new Vec3d(raw.Positions[v * 3], raw.Positions[v * 3 + 1], raw.Positions[v * 3 + 2]);
                if (point.Z < 15) continue;
                var synthetic = analyzed.EstimatedToSynthetic(hold.OriginPanelMm[0] + point.X, hold.OriginPanelMm[1] + point.Y, point.Z);
                var distance = Math.Pow(synthetic.X - x, 2) + Math.Pow(synthetic.Y - y, 2);
                if (distance < bestDistance)
                {
                    bestDistance = distance;
                    best = point;
                }
            }

            return best;
        }

        var tip = TopPointNear(322, 140);
        var control = TopPointNear(280, 172);
        var clicked = HoldViewFrame.ViewToHoldMm(HoldViewFrame.HoldMmToView(tip));
        HoldCatalog.ApplyPatch(holdDirectory, new HoldPatch
        {
            Corrections = [new LocalCorrection { Mode = "fill", Center = [clicked.X, clicked.Y, clicked.Z], RadiusMm = 6 }],
        });

        var (outcomes, skipped) = await SessionPipeline.ReconstructAsync(session, [region.Id], new PythonWorkerLauncher(paths), TimeSpan.FromMinutes(5), 1);
        Assert.Empty(skipped);
        var outcome = Assert.Single(outcomes);
        Assert.True(outcome.Run.ExitCode == 0, $"codice di uscita {outcome.Run.ExitCode}: {outcome.Run.Message}");
        var recon = PlyReader.Read(Path.Combine(holdDirectory, HoldDocument.FileNames.Recon));
        var flags = recon.ExtraByteProperties["reconstructed"];

        double ReconstructedFractionNear(Vec3d center, double radius)
        {
            var near = 0;
            var flagged = 0;
            for (var v = 0; v < recon.VertexCount; v++)
            {
                var dx = recon.Positions[v * 3] - center.X;
                var dy = recon.Positions[v * 3 + 1] - center.Y;
                var dz = recon.Positions[v * 3 + 2] - center.Z;
                if (dx * dx + dy * dy + dz * dz < radius * radius)
                {
                    near++;
                    flagged += flags[v] > 0 ? 1 : 0;
                }
            }

            Assert.True(near > 0, "nessun vertice vicino al punto");
            return flagged / (double)near;
        }

        var atTip = ReconstructedFractionNear(tip, 3);
        var atControl = ReconstructedFractionNear(control, 3);
        Assert.True(atTip > 0.5, $"vertici ricostruiti vicino al punto cliccato: {atTip:0.00}");
        Assert.True(atControl < 0.2, $"vertici ricostruiti sulla punta dell'altro braccio: {atControl:0.00}");
    }

    /// <summary>L'annullamento di una ricostruzione termina davvero il processo Python (fase 3).</summary>
    [Fact]
    [Trait("Category", Category)]
    public async Task CancelKillsThePythonProcess()
    {
        var paths = ToolPaths.Resolve(new HoldsSplitterOptions());
        using var analyzed = new AnalyzedSyntheticFixture();
        var session = analyzed.Session;
        SessionPipeline.Extract(session, null);
        var id = analyzed.Workspace.Document.Regions[0].Id;
        var before = PythonProcessIds();
        var startedAt = DateTime.Now;
        using var cancel = new CancellationTokenSource();
        var firstProgress = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var progress = new SynchronousProgress(_ => firstProgress.TrySetResult());
        var task = SessionPipeline.ReconstructAsync(session, [id], new PythonWorkerLauncher(paths), TimeSpan.FromMinutes(5), 1, progress, cancel.Token);
        await firstProgress.Task.WaitAsync(TimeSpan.FromMinutes(2));
        var during = new List<int>();
        for (var attempt = 0; attempt < 100 && during.Count == 0; attempt++)
        {
            during = PythonProcessIds().Except(before).ToList();
            if (during.Count == 0) await Task.Delay(100);
        }

        Assert.NotEmpty(during);
        cancel.Cancel();
        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => task);

        var deadline = DateTime.UtcNow + TimeSpan.FromSeconds(10);
        List<int> alive;
        do
        {
            alive = during.Where(pid => IsAlive(pid, startedAt)).ToList();
            if (alive.Count == 0) break;
            await Task.Delay(200);
        }
        while (DateTime.UtcNow < deadline);
        Assert.Empty(alive);
        Assert.False(File.Exists(Path.Combine(HoldCatalog.HoldDirectory(session.Directory, id), HoldDocument.FileNames.Recon)));
    }

    private static HashSet<int> PythonProcessIds() =>
        Process.GetProcessesByName("python").Concat(Process.GetProcessesByName("pythonw")).Select(process => process.Id).ToHashSet();

    private static bool IsAlive(int pid, DateTime startedAfter)
    {
        try
        {
            using var process = Process.GetProcessById(pid);
            return !process.HasExited && process.StartTime >= startedAfter.AddSeconds(-1);
        }
        catch (ArgumentException)
        {
            return false;
        }
    }

    private sealed class SynchronousProgress(Action<PipelineProgress> report) : IProgress<PipelineProgress>
    {
        public void Report(PipelineProgress value) => report(value);
    }
}
