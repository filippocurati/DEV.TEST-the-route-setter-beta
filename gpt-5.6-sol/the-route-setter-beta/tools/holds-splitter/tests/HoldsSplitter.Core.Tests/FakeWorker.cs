using System.Collections.Concurrent;
using HoldsSplitter.Core.Ply;
using HoldsSplitter.Core.Reconstruction;

namespace HoldsSplitter.Core.Tests;

/// <summary>Comportamento del finto worker per una presa.</summary>
public sealed record FakeBehavior(int ExitCode = 0, double ReconstructedAreaRatio = 0.02, bool WriteMesh = true, bool TimedOut = false, bool ChecksPassed = true, double? ReconstructedAreaRatioOutsideFill = null);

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

    /// <summary>
    /// Se vero, ogni vertice del prisma prende il colore del vertice scansionato più vicino sopra la quota di taglio,
    /// come il passo 10 del worker: la presa a due colori del modello sintetico resta a due colori (zone, §6.9).
    /// </summary>
    public bool TransferScanColors { get; set; }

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
        if (TransferScanColors)
        {
            mesh = TransferColors(raw, mesh, 1.5f);
        }

        // Zona lucida come superficie tesa (params.json, "glossyFill"): come il vero worker, proprietà "filled" in
        // recon.ply e blocco "glossyFill" nelle metriche. Qui la "zona" è la fascia centrale del ripiano (terzo centrale in x).
        var glossyParams = ReadGlossyFill(request.ParamsJson);
        GlossyFillMetrics? glossyMetrics = null;
        if (glossyParams is not null)
        {
            var filled = FilledBand(mesh, top);
            var ratio = filled.Count(flag => flag != 0) / (double)Math.Max(1, filled.Length);
            mesh.ExtraByteProperties["filled"] = filled;
            LastGlossyFill = glossyParams;
            glossyMetrics = new GlossyFillMetrics
            {
                Enabled = true,
                Applied = ratio > 0,
                AreaMm2 = Math.Round(ratio * 1000, 1),
                FilledSurfaceAreaRatio = Math.Round(ratio, 5),
                FilledVertexRatio = Math.Round(ratio, 5),
                ReconstructedAreaRatioOutsideFill = behavior.ReconstructedAreaRatioOutsideFill ?? behavior.ReconstructedAreaRatio,
            };
        }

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
            GlossyFill = glossyMetrics,
        };
        JsonFiles.WriteAtomic(request.MetricsJson, metrics);
        return new WorkerResult(behavior.ExitCode, false, TimeSpan.FromMilliseconds(5), 12, behavior.ExitCode == 0 ? string.Empty : "errore finto");
    }

    /// <summary>Oggetto <c>glossyFill</c> dell'ultima richiesta con il passo acceso (per i test).</summary>
    public System.Text.Json.JsonElement? LastGlossyFill { get; private set; }

    /// <summary>Oggetto <c>glossyFill</c> di <c>params.json</c> se il passo è acceso, altrimenti <c>null</c>.</summary>
    private static System.Text.Json.JsonElement? ReadGlossyFill(string paramsPath)
    {
        if (!File.Exists(paramsPath))
        {
            return null;
        }

        using var document = System.Text.Json.JsonDocument.Parse(File.ReadAllText(paramsPath));
        if (!document.RootElement.TryGetProperty("glossyFill", out var glossy) || glossy.ValueKind != System.Text.Json.JsonValueKind.Object)
        {
            return null;
        }

        if (glossy.TryGetProperty("enabled", out var enabled) && enabled.ValueKind == System.Text.Json.JsonValueKind.False)
        {
            return null;
        }

        return glossy.Clone();
    }

    /// <summary>Vertici del ripiano del prisma nel terzo centrale in x: la finta "zona riempita".</summary>
    private static byte[] FilledBand(PlyMesh mesh, float top)
    {
        float minX = float.MaxValue, maxX = float.MinValue;
        for (var v = 0; v < mesh.VertexCount; v++)
        {
            minX = Math.Min(minX, mesh.Positions[v * 3]);
            maxX = Math.Max(maxX, mesh.Positions[v * 3]);
        }

        var third = (maxX - minX) / 3;
        var filled = new byte[mesh.VertexCount];
        for (var v = 0; v < mesh.VertexCount; v++)
        {
            var x = mesh.Positions[v * 3];
            filled[v] = mesh.Positions[v * 3 + 2] > top * 0.5f && x >= minX + third && x <= maxX - third ? (byte)1 : (byte)0;
        }

        return filled;
    }

    /// <summary>
    /// Colore del vertice grezzo più vicino in pianta tra quelli sopra <paramref name="cutHeightMm"/> (ricerca esaustiva):
    /// il ripiano del prisma riproduce così la pianta dei colori della scansione. I vertici della base (Z = 0) sono marcati
    /// <c>reconstructed</c>, come nel vero <c>recon.ply</c>.
    /// </summary>
    private static PlyMesh TransferColors(PlyMesh raw, PlyMesh mesh, float cutHeightMm)
    {
        var sources = Enumerable.Range(0, raw.VertexCount).Where(v => raw.Positions[v * 3 + 2] > cutHeightMm).ToArray();
        var colors = new byte[mesh.VertexCount * 3];
        var reconstructed = new byte[mesh.VertexCount];
        for (var v = 0; v < mesh.VertexCount; v++)
        {
            float x = mesh.Positions[v * 3], y = mesh.Positions[v * 3 + 1];
            reconstructed[v] = mesh.Positions[v * 3 + 2] < 1e-3f ? (byte)1 : (byte)0;
            var best = -1;
            var bestDistance = float.MaxValue;
            foreach (var s in sources)
            {
                var dx = raw.Positions[s * 3] - x;
                var dy = raw.Positions[s * 3 + 1] - y;
                var distance = dx * dx + dy * dy;
                if (distance < bestDistance)
                {
                    bestDistance = distance;
                    best = s;
                }
            }

            for (var c = 0; c < 3; c++)
            {
                colors[v * 3 + c] = best >= 0 && raw.Colors is { } source ? source[best * 3 + c] : (byte)128;
            }
        }

        return new PlyMesh
        {
            Positions = mesh.Positions,
            Colors = colors,
            Triangles = mesh.Triangles,
            ExtraByteProperties = { ["reconstructed"] = reconstructed },
        };
    }
}
