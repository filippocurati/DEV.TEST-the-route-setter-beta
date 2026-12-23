using System.Text.Json;
using HoldsSplitter.Core.Holds;
using HoldsSplitter.Core.Ply;
using HoldsSplitter.Core.Photos;
using HoldsSplitter.Core.Reconstruction;
using HoldsSplitter.Core.Smoothing;

namespace HoldsSplitter.Core.Tests;

/// <summary>
/// Gomma e levigatura della presa nei documenti: tratti (appartenenza, compattazione, modifiche e limiti), messe a punto
/// della gomma (differenze, annulla, params.json, stato), hold.json vecchi, quadro unico delle levigature e chiave
/// dell'aspetto.
/// </summary>
public sealed class EraserAndSmoothingSettingsTests
{
    private static BrushStrokeInput Input(double radius, params double[][] points) => new() { RadiusMm = radius, Points = points.Select(p => (double[]?)p).ToList() };

    [Fact]
    public void StrokeVolumeIsTheUnionOfCapsules()
    {
        var stroke = new BrushStroke { RadiusMm = 2, Points = [[0, 0, 0], [10, 0, 0], [10, 10, 0]] };
        Assert.True(BrushStrokes.Contains(stroke, 5, 1.99, 0));
        Assert.False(BrushStrokes.Contains(stroke, 5, 2.01, 0));
        Assert.True(BrushStrokes.Contains(stroke, 11.9, 5, 0));
        Assert.False(BrushStrokes.Contains(stroke, 5, 5, 0));
        var dot = new BrushStroke { RadiusMm = 1, Points = [[1, 1, 1]] };
        Assert.True(BrushStrokes.Contains(dot, 1, 1, 2));
        Assert.False(BrushStrokes.Contains(dot, 1, 1, 2.01));

        // La griglia di Inside dà lo stesso risultato della prova diretta.
        var random = new Random(4);
        var points = Enumerable.Range(0, 3000 * 3).Select(_ => random.NextDouble() * 60 - 30).ToArray();
        var strokes = new List<BrushStroke> { stroke, new() { Kind = BrushStroke.KindProtect, RadiusMm = 5, Points = [[-10, -10, 3]] } };
        var inside = BrushStrokes.Inside(points, strokes);
        var protect = BrushStrokes.Inside(points, strokes, BrushStroke.KindProtect);
        for (var i = 0; i < 3000; i++)
        {
            var (x, y, z) = (points[i * 3], points[i * 3 + 1], points[i * 3 + 2]);
            Assert.Equal(strokes.Any(s => BrushStrokes.Contains(s, x, y, z)), inside[i]);
            Assert.Equal(BrushStrokes.Contains(strokes[1], x, y, z), protect[i]);
        }
    }

    [Fact]
    public void CompactionDropsCollinearPointsWithinTolerance()
    {
        var points = Enumerable.Range(0, 200).Select(i => new[] { i * 0.1, 0.001 * Math.Sin(i), 5.0 }).ToList();
        points.Add([20, 5, 5]);
        var compact = BrushStrokes.Compact(points, 2);
        Assert.True(compact.Count <= 4, $"{compact.Count} punti");
        Assert.Equal(points[0].Select(v => Math.Round(v, 2)), compact[0]);
        Assert.Equal(new double[] { 20, 5, 5 }, compact[^1]);
        // Ogni punto originale resta entro la tolleranza (5% del raggio) dalla spezzata compattata.
        foreach (var p in points)
        {
            var best = Enumerable.Range(0, compact.Count - 1).Min(k => BrushStrokes.SegmentDistanceSquared(compact[k], compact[k + 1], p[0], p[1], p[2]));
            Assert.True(Math.Sqrt(best) <= 0.1 + 0.01);
        }
    }

    [Fact]
    public void PatchAssignsNeverReusedIdsAndValidates()
    {
        var next = 1;
        var strokes = BrushStrokes.ApplyPatch([], new BrushStrokesPatch { Add = [Input(2, [0, 0, 5]), Input(1.5, [1, 1, 5], [3, 1, 5])] },
            BrushStrokes.EraserLimits, "g", false, ref next, "Gomma");
        Assert.Equal(["g1", "g2"], strokes.Select(s => s.Id));
        Assert.Equal(3, next);
        strokes = BrushStrokes.ApplyPatch(strokes, new BrushStrokesPatch { Remove = ["g2"], Add = [Input(3, [2, 2, 2])] },
            BrushStrokes.EraserLimits, "g", false, ref next, "Gomma");
        Assert.Equal(["g1", "g3"], strokes.Select(s => s.Id));
        strokes = BrushStrokes.ApplyPatch(strokes, new BrushStrokesPatch { Clear = true, Add = [Input(1, [0, 0, 1])] },
            BrushStrokes.EraserLimits, "g", false, ref next, "Gomma");
        Assert.Equal(["g4"], strokes.Select(s => s.Id));
        Assert.Null(strokes[0].Kind);

        void Rejected(BrushStrokesPatch patch, string fragment, BrushStrokeLimits? limits = null, bool kind = false)
        {
            var n = next;
            var error = Assert.Throws<ArgumentException>(() => BrushStrokes.ApplyPatch(strokes, patch, limits ?? BrushStrokes.EraserLimits, kind ? "m" : "g", kind, ref n, "Gomma"));
            Assert.Contains(fragment, error.Message);
            Assert.Equal(next, n);
        }

        Rejected(new BrushStrokesPatch { Add = [Input(0.1, [0, 0, 0])] }, "raggio");
        Rejected(new BrushStrokesPatch { Add = [Input(31, [0, 0, 0])] }, "raggio");
        Rejected(new BrushStrokesPatch { Add = [Input(1)] }, "almeno un punto");
        Rejected(new BrushStrokesPatch { Add = [new BrushStrokeInput { RadiusMm = 1, Points = [[0, 0]] }] }, "[x, y, z]");
        Rejected(new BrushStrokesPatch { Add = [Input(1, [0, 0, 5000])] }, "[x, y, z]");
        Rejected(new BrushStrokesPatch { Add = [Input(1, [double.NaN, 0, 0])] }, "[x, y, z]");
        Rejected(new BrushStrokesPatch { Remove = ["g99"] }, "inesistente");
        Rejected(new BrushStrokesPatch { Add = [Input(1, [0, 0, 0])] }, "tipo", BrushStrokes.SmoothingMaskLimits, kind: true);
        var zigzag = Enumerable.Range(0, 2100).Select(i => new[] { i * 0.4, i % 2 * 5.0, 0 }).ToArray();
        Rejected(new BrushStrokesPatch { Add = [Input(1, zigzag)] }, "punti per tratto");
        var many = Enumerable.Range(0, 301).Select(i => (BrushStrokeInput?)Input(1, [i, 0, 0])).ToList();
        Rejected(new BrushStrokesPatch { Add = many }, "300 tratti");
    }

    [Fact]
    public void OldHoldJsonLoadsAndNewFieldsStayOutUntilUsed()
    {
        const string old = """
            { "schemaVersion": 1, "regionId": 7, "name": "Presa 7", "status": "valid",
              "reconstruction": { "cutHeightMm": 1.5, "smoothingIterations": 3, "targetTriangles": 20000, "corrections": [] } }
            """;
        var hold = JsonSerializer.Deserialize<HoldDocument>(old, JsonFiles.Options)!;
        Assert.Null(hold.Reconstruction.EraserStrokes);
        Assert.Empty(hold.Reconstruction.EraserStrokesOrEmpty);
        Assert.Null(hold.ShapeSmoothing);
        Assert.Equal(1, hold.EraserNextNumber);
        var written = JsonSerializer.Serialize(hold, JsonFiles.Options);
        Assert.DoesNotContain("eraserStrokes", written);
        Assert.DoesNotContain("shapeSmoothing", written);
        var parameters = JsonSerializer.Serialize(HoldReconstructor.BuildParams(hold), JsonFiles.Options);
        Assert.DoesNotContain("eraserStrokes", parameters);
    }

    [Fact]
    public void EraserStrokesAreReconstructionSettings()
    {
        var run = new ReconstructionSettings();
        var current = run.Clone();
        Assert.True(current.SameAs(run));
        current.EraserStrokes = [new BrushStroke { Id = "g1", RadiusMm = 2, Points = [[0, 0, 3]] }];
        Assert.False(current.SameAs(run));
        Assert.Equal(["gomma: 0 → 1 tratti (aggiunto g1)"], current.DifferencesFrom(run, sessionGlossy: false));
        var clone = current.Clone();
        clone.EraserStrokes![0].Points[0][2] = 4;
        Assert.Equal(3, current.EraserStrokes[0].Points[0][2]);

        var hold = new HoldDocument { Reconstruction = current, ReconstructedWith = run };
        var parameters = JsonSerializer.Serialize(HoldReconstructor.BuildParams(hold), JsonFiles.Options);
        Assert.Contains("\"eraserStrokes\"", parameters);
        Assert.Contains("\"radiusMm\": 2", parameters);

        // "Annulla le modifiche": tornano i tratti dell'ultima ricostruzione (nessuno).
        Assert.Empty(HoldCatalog.RevertedSettings(hold, sessionGlossy: false).EraserStrokesOrEmpty);
        var withStrokes = new HoldDocument { Reconstruction = new ReconstructionSettings(), ReconstructedWith = current };
        Assert.Equal("g1", Assert.Single(HoldCatalog.RevertedSettings(withStrokes, false).EraserStrokesOrEmpty).Id);
    }

    [Fact]
    public void ErasedAndClosedPartDoesNotTriggerReviewAndIsANote()
    {
        var metrics = new ReconstructionMetrics
        {
            ChecksPassed = true,
            ReconstructedAreaRatio = 0.3,
            Eraser = new EraserMetrics
            {
                Enabled = true, Applied = true, RemovedPoints = 1234, RemovedAreaMm2 = 210, RemovedAreaRatio = 0.08,
                FootprintBeforeMm2 = 1500, FootprintAfterMm2 = 1300, ErasedSurfaceAreaRatio = 0.25, ReconstructedAreaRatioOutsideIntended = 0.04,
            },
        };
        Assert.Equal(0.04, metrics.ReconstructedAreaRatioForStatus);
        var (status, reasons, notes) = HoldReconstructor.DecideStatus(new HoldDocument(), new ReconstructionRun { ExitCode = 0 }, metrics, meshWritten: true);
        Assert.Equal(HoldStatus.Valid, status);
        Assert.Empty(reasons);
        Assert.Contains(notes, note => note.StartsWith("gomma: tolti 1.234 punti", StringComparison.Ordinal) && note.Contains("1.500 → 1.300 mm²"));

        metrics.Eraser.ReconstructedAreaRatioOutsideIntended = 0.2;
        (status, reasons, _) = HoldReconstructor.DecideStatus(new HoldDocument(), new ReconstructionRun { ExitCode = 0 }, metrics, meshWritten: true);
        Assert.Equal(HoldStatus.ToReview, status);
        Assert.Contains("fuori dalle superfici volute", Assert.Single(reasons));

        var nothing = new ReconstructionMetrics { ChecksPassed = true, ReconstructedAreaRatio = 0.02, Eraser = new EraserMetrics { Enabled = true, Applied = false } };
        (_, _, notes) = HoldReconstructor.DecideStatus(new HoldDocument(), new ReconstructionRun { ExitCode = 0 }, nothing, meshWritten: true);
        Assert.Contains("gomma: nessun punto della scansione dentro i tratti", notes);
    }

    [Fact]
    public void SmoothingPanelReadsAndWritesEverySmoothingFromOnePlace()
    {
        using var temp = new TempDirectory();
        var directory = temp.Path;
        var mesh = SmoothingTestMeshes.NoisyBox(20, 16, 10, 1, 0.1);
        PlyWriter.Write(Path.Combine(directory, HoldDocument.FileNames.Recon), mesh);
        var settings = new ReconstructionSettings
        {
            SmoothingIterations = 3,
            Corrections =
            [
                new LocalCorrection { Mode = "fill", Center = [1, 2, 3], RadiusMm = 4 },
                new LocalCorrection { Mode = "smooth", Center = [5, 5, 9], RadiusMm = 3 },
            ],
        };
        var hold = new HoldDocument
        {
            RegionId = 3,
            Reconstruction = settings,
            ReconstructedWith = settings.Clone(),
            LastReconstruction = new ReconstructionRun { ExitCode = 0, FinishedAt = DateTimeOffset.UtcNow },
        };
        var holdPath = Path.Combine(directory, HoldDocument.FileNames.Hold);
        JsonFiles.WriteAtomic(holdPath, hold);

        // Prima di qualunque modifica: nessuna levigatura della presa, chiave dell'aspetto invariata.
        Assert.Equal(string.Empty, SmoothingPanel.AppearanceSuffix(directory));
        var overview = SmoothingPanel.Read(directory, glossyEnabled: false);
        Assert.Equal(["lisciaQui", "ricostruzione", "presa", "zonaLucida"], overview.Order);
        Assert.Equal(3, overview.Reconstruction.Iterations);
        Assert.Equal(SmoothingApplies.Rebuild, overview.Reconstruction.Applies);
        Assert.False(overview.Reconstruction.Pending);
        Assert.Single(overview.LocalSmooth.Corrections);
        Assert.Equal(1, overview.LocalSmooth.FillCorrections);
        Assert.Equal(0, overview.Hold.Level);
        Assert.Equal(SmoothingApplies.Immediately, overview.Hold.Applies);
        Assert.Null(overview.Hold.Metrics);
        Assert.False(overview.Glossy.Available);
        Assert.Contains("Prese lucide", overview.Glossy.Reason);
        var untouched = File.ReadAllText(holdPath);

        // Valori non validi: nulla cambia.
        Assert.Throws<ArgumentException>(() => SmoothingPanel.Apply(directory, new SmoothingPatch { Hold = new HoldSmoothingPatch { Level = 101 } }, false));
        Assert.Throws<ArgumentException>(() => SmoothingPanel.Apply(directory, new SmoothingPatch { Reconstruction = new ReconstructionSmoothingPatch { Iterations = 51 }, Hold = new HoldSmoothingPatch { Level = 10 } }, false));
        Assert.Throws<InvalidOperationException>(() => SmoothingPanel.Apply(directory, new SmoothingPatch { Hold = new HoldSmoothingPatch { Level = 10 }, Glossy = new GlossySmoothingPatch { Iterations = 5 } }, false));
        Assert.Equal(untouched, File.ReadAllText(holdPath));

        // Messe a punto della ricostruzione: non cambiano la forma subito, risultano "da rigenerare".
        Assert.False(SmoothingPanel.Apply(directory, new SmoothingPatch
        {
            Reconstruction = new ReconstructionSmoothingPatch { Iterations = 5 },
            LocalSmooth = [new LocalSmoothInput { Center = [1, 1, 9], RadiusMm = 2 }, new LocalSmoothInput { Center = [2, 2, 9], RadiusMm = 2.5 }],
        }, false));
        overview = SmoothingPanel.Read(directory, false);
        Assert.True(overview.Reconstruction.Pending);
        Assert.Equal(2, overview.LocalSmooth.Corrections.Count);
        Assert.True(overview.LocalSmooth.Pending);
        var saved = JsonFiles.Read<HoldDocument>(holdPath);
        Assert.Equal(5, saved.Reconstruction.SmoothingIterations);
        Assert.Equal(3, saved.Reconstruction.Corrections.Count);
        Assert.Equal("fill", saved.Reconstruction.Corrections[0].Mode);

        // Levigatura della presa: si applica subito, cambia la chiave dell'aspetto, ha le misure.
        Assert.True(SmoothingPanel.Apply(directory, new SmoothingPatch
        {
            Hold = new HoldSmoothingPatch
            {
                Level = 40,
                EdgeSensitivity = 30,
                Strokes = new BrushStrokesPatch { Add = [new BrushStrokeInput { Kind = BrushStroke.KindProtect, RadiusMm = 3, Points = [[5, 5, 10]] }] },
            },
        }, false));
        overview = SmoothingPanel.Read(directory, false);
        Assert.Equal(40, overview.Hold.Level);
        Assert.Equal(30, overview.Hold.EdgeSensitivity);
        Assert.Equal("m1", Assert.Single(overview.Hold.Strokes).Id);
        Assert.NotEmpty(overview.Hold.Key);
        Assert.NotNull(overview.Hold.Metrics);
        Assert.True(overview.Hold.Metrics!.MaskedVertices > 0);
        Assert.Equal(1.5, overview.Hold.FixedBelowZMm);
        Assert.Equal($"|leviga:{overview.Hold.Key}", SmoothingPanel.AppearanceSuffix(directory));
        Assert.EndsWith(SmoothingPanel.AppearanceSuffix(directory), PhotoTransfers.AppearanceKey(directory, false));

        // La forma dell'export è quella levigata: stessi triangoli, vertici spostati.
        var smoothed = SmoothingPanel.ApplyHoldSmoothing(mesh, JsonFiles.Read<HoldDocument>(holdPath));
        Assert.NotSame(mesh, smoothed);
        Assert.Same(mesh.Triangles, smoothed.Triangles);

        // Stesso valore: la forma non cambia. Livello 0: si spegne e la chiave torna vuota.
        Assert.False(SmoothingPanel.Apply(directory, new SmoothingPatch { Hold = new HoldSmoothingPatch { Level = 40 } }, false));
        Assert.True(SmoothingPanel.Apply(directory, new SmoothingPatch { Hold = new HoldSmoothingPatch { Level = 0 } }, false));
        Assert.Equal(string.Empty, SmoothingPanel.AppearanceSuffix(directory));
        Assert.Same(mesh, SmoothingPanel.ApplyHoldSmoothing(mesh, JsonFiles.Read<HoldDocument>(holdPath)));
        // I tratti dell'area e la sensibilità restano salvati per la prossima accensione.
        Assert.Single(JsonFiles.Read<HoldDocument>(holdPath).ShapeSmoothing!.Strokes);
    }
}
