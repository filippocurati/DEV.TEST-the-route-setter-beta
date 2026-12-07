using System.Globalization;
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

        var export = SessionPipeline.Export(session, directory.File("target"), includeToReview: false);
        var entry = Assert.Single(export.Exported);
        Assert.Equal(1, entry.Number);
        Assert.True(File.Exists(Path.Combine(entry.Folder, "hold1.glb")));
        Assert.Empty(entry.Warnings);
        Assert.Equal(5, synthetic.Holds.Count);
    }

    private sealed class SynchronousProgress(Action<PipelineProgress> report) : IProgress<PipelineProgress>
    {
        public void Report(PipelineProgress value) => report(value);
    }
}
