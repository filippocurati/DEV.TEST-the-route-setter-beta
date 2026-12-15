using System.Text.Json;
using HoldsSplitter.Core.Export;
using HoldsSplitter.Core.Holds;
using HoldsSplitter.Core.Ply;
using HoldsSplitter.Core.Reconstruction;
using HoldsSplitter.Core.Regions;
using HoldsSplitter.Core.Sessions;
using SharpGLTF.Schema2;

namespace HoldsSplitter.Core.Tests;

/// <summary>
/// Passo "zona lucida come superficie tesa" collegato al C#: parametri per presa, predefinito della sessione, messe a
/// punto non applicate, "annulla le modifiche", params.json, proprietà <c>filled</c> e stato automatico.
/// </summary>
public sealed class GlossyFillSettingsTests(ReviewFixture fixture) : IClassFixture<ReviewFixture>
{
    private static ReconstructionSettings Run(bool enabled, GlossyFillSettings? glossy = null) =>
        new() { GlossyFill = glossy, GlossyFillEnabled = enabled };

    [Fact]
    public void AutoModeFollowsTheSessionAndExplicitModesDoNot()
    {
        var auto = new ReconstructionSettings();
        Assert.True(auto.GlossyFillActive(sessionGlossy: true));
        Assert.False(auto.GlossyFillActive(sessionGlossy: false));
        var on = new ReconstructionSettings { GlossyFill = new GlossyFillSettings { Mode = GlossyFillSettings.ModeOn } };
        Assert.True(on.GlossyFillActive(false));
        var off = new ReconstructionSettings { GlossyFill = new GlossyFillSettings { Mode = GlossyFillSettings.ModeOff } };
        Assert.False(off.GlossyFillActive(true));

        // Parametri di una ricostruzione: vale il valore registrato, non la sessione di oggi; senza valore (ricostruzioni
        // precedenti al passo) il passo era spento.
        Assert.True(Run(true).GlossyFillUsed);
        Assert.False(Run(false).GlossyFillUsed);
        Assert.False(new ReconstructionSettings().GlossyFillUsed);
    }

    [Fact]
    public void DifferencesListTheEffectiveChanges()
    {
        var current = new ReconstructionSettings();
        // Modo auto, sessione con prese lucide, ultima ricostruzione con il passo acceso: nulla da applicare.
        Assert.Empty(current.DifferencesFrom(Run(true), sessionGlossy: true));

        // "Prese lucide" spento dopo la ricostruzione: il modo auto ora spegne il passo.
        var off = Assert.Single(current.DifferencesFrom(Run(true), sessionGlossy: false));
        Assert.Contains("accesa → spenta", off);
        Assert.Contains("prese lucide", off);

        // Ricostruzione precedente al passo (nessun valore registrato) in una sessione con prese lucide: da rigenerare.
        var legacy = new ReconstructionSettings();
        Assert.Single(current.DifferencesFrom(legacy, sessionGlossy: true));
        Assert.Empty(current.DifferencesFrom(legacy, sessionGlossy: false));

        // Isole, soglia e finestra contano solo con il passo acceso in entrambe.
        var changed = new ReconstructionSettings
        {
            CutHeightMm = 2,
            TargetTriangles = 25_000,
            GlossyFill = new GlossyFillSettings { Islands = "discard", CoverageThreshold = 0.4, CoverageWindowMm = 7, Surface = "biharmonic" },
        };
        var list = changed.DifferencesFrom(Run(true), sessionGlossy: true);
        Assert.Equal(6, list.Count);
        Assert.Contains("superficie della zona lucida: piana o tesa → curva o bombata", list);
        Assert.Contains("altezza del taglio: 1,5 → 2,0 mm", list);
        Assert.Contains("triangoli: 20.000 → 25.000", list);
        Assert.Contains("isole della zona lucida: tenute se coerenti → scartate", list);
        Assert.Contains("soglia di copertura della zona lucida: 0,50 → 0,40", list);
        Assert.Contains("finestra di copertura della zona lucida: 5 → 7 mm", list);
        Assert.Equal(2, changed.DifferencesFrom(Run(false), sessionGlossy: false).Count);

        Assert.Equal(new[] { "parametri dell'ultima ricostruzione non registrati" }, current.DifferencesFrom(null, true));
    }

    [Fact]
    public void DecideStatusExcludesTheFilledAreaAndReportsItAsANote()
    {
        var hold = new HoldDocument();
        var ok = new ReconstructionRun { ExitCode = 0 };
        var filled = new ReconstructionMetrics
        {
            ChecksPassed = true,
            ReconstructedAreaRatio = 0.32,
            GlossyFill = new GlossyFillMetrics { Enabled = true, Applied = true, AreaMm2 = 1234, FilledSurfaceAreaRatio = 0.21, ReconstructedAreaRatioOutsideFill = 0.06 },
        };
        var (status, reasons, notes) = HoldReconstructor.DecideStatus(hold, ok, filled, true);
        Assert.Equal(HoldStatus.Valid, status);
        Assert.Empty(reasons);
        var note = Assert.Single(notes);
        Assert.Contains("21,0%", note);
        Assert.Contains("1.234 mm²", note);

        filled.GlossyFill!.ReconstructedAreaRatioOutsideFill = 0.2;
        (status, reasons, _) = HoldReconstructor.DecideStatus(hold, ok, filled, true);
        Assert.Equal(HoldStatus.ToReview, status);
        Assert.Contains("fuori dalla zona lucida 20,0%", Assert.Single(reasons));

        // Passo acceso ma nessuna zona: vale la regola di sempre, con una nota.
        var notApplied = new ReconstructionMetrics { ChecksPassed = true, ReconstructedAreaRatio = 0.3, GlossyFill = new GlossyFillMetrics { Enabled = true, Applied = false } };
        (status, reasons, notes) = HoldReconstructor.DecideStatus(hold, ok, notApplied, true);
        Assert.Equal(HoldStatus.ToReview, status);
        Assert.Contains("superficie ricostruita 30,0%", Assert.Single(reasons));
        Assert.Contains("nessuna zona", Assert.Single(notes));

        // Metriche senza il blocco (worker precedente): nessuna nota.
        (_, _, notes) = HoldReconstructor.DecideStatus(hold, ok, new ReconstructionMetrics { ChecksPassed = true }, true);
        Assert.Empty(notes);
    }

    [Fact]
    public void PatchValidatesTheGlossyFillSettings()
    {
        var region = fixture.Regions.Regions[0];
        var directory = fixture.HoldDirectory(region.Id);
        var before = fixture.Hold(region.Id);
        try
        {
            Assert.Throws<ArgumentException>(() => HoldCatalog.ApplyPatch(directory, new HoldPatch { GlossyFill = new GlossyFillPatch { Mode = "sempre" } }));
            Assert.Throws<ArgumentException>(() => HoldCatalog.ApplyPatch(directory, new HoldPatch { GlossyFill = new GlossyFillPatch { Islands = "tutte" } }));
            Assert.Throws<ArgumentException>(() => HoldCatalog.ApplyPatch(directory, new HoldPatch { GlossyFill = new GlossyFillPatch { CoverageThreshold = 0.95 } }));
            Assert.Throws<ArgumentException>(() => HoldCatalog.ApplyPatch(directory, new HoldPatch { GlossyFill = new GlossyFillPatch { CoverageThreshold = double.NaN } }));
            Assert.Throws<ArgumentException>(() => HoldCatalog.ApplyPatch(directory, new HoldPatch { GlossyFill = new GlossyFillPatch { CoverageWindowMm = 2 } }));
            Assert.Throws<ArgumentException>(() => HoldCatalog.ApplyPatch(directory, new HoldPatch { GlossyFill = new GlossyFillPatch { CoverageWindowMm = 16 } }));
            Assert.Throws<ArgumentException>(() => HoldCatalog.ApplyPatch(directory, new HoldPatch { GlossyFill = new GlossyFillPatch { Surface = "sferica" } }));
            Assert.Null(fixture.Hold(region.Id).Reconstruction.GlossyFill);

            var patched = HoldCatalog.ApplyPatch(directory, new HoldPatch { GlossyFill = new GlossyFillPatch { Mode = "on", Islands = "keep", CoverageThreshold = 0.333, CoverageWindowMm = 6.04, Surface = "biharmonic" } });
            Assert.Equal("biharmonic", patched.Reconstruction.GlossyFill!.Surface);
            Assert.Equal("on", patched.Reconstruction.GlossyFill!.Mode);
            Assert.Equal("keep", patched.Reconstruction.GlossyFill.Islands);
            Assert.Equal(0.33, patched.Reconstruction.GlossyFill.CoverageThreshold);
            Assert.Equal(6.0, patched.Reconstruction.GlossyFill.CoverageWindowMm);

            // Solo le chiavi indicate cambiano.
            patched = HoldCatalog.ApplyPatch(directory, new HoldPatch { GlossyFill = new GlossyFillPatch { Mode = "auto" } });
            Assert.Equal("keep", patched.Reconstruction.GlossyFill!.Islands);

            // La sessione del fixture non ha prese lucide e la ricostruzione è senza passo: modo on → da rigenerare.
            HoldCatalog.ApplyPatch(directory, new HoldPatch { GlossyFill = new GlossyFillPatch { Mode = "on" } });
            var summary = HoldCatalog.Describe(fixture.Analyzed.Session.Directory, region);
            Assert.True(summary.PendingChanges);
            Assert.True(summary.GlossyFillActive);
            Assert.Contains(summary.PendingChangeList, item => item.StartsWith("zona lucida come superficie tesa: spenta → accesa", StringComparison.Ordinal));

            // "Annulla le modifiche": tornano i parametri dell'ultima ricostruzione (passo spento).
            HoldCatalog.ApplyPatch(directory, new HoldPatch { RevertToLastReconstruction = true });
            summary = HoldCatalog.Describe(fixture.Analyzed.Session.Directory, region);
            Assert.False(summary.PendingChanges);
            Assert.False(summary.GlossyFillActive);
        }
        finally
        {
            JsonFiles.WriteAtomic(Path.Combine(directory, HoldDocument.FileNames.Hold), before);
        }
    }

    [Fact]
    public async Task SessionDefaultDrivesTheStepAndToggleOnlyMarksHoldsToRebuild()
    {
        using var directory = new TempDirectory();
        var session = SessionPipeline.Analyze(AnalyzedSyntheticFixture.Request(fixture.Analyzed.GlbPath, directory.File("session")), directory.Path);
        session.Document.User.HasGlossyHolds = true;
        session.Save();
        var worker = new FakeWorker();
        await SessionPipeline.ExtractAndReconstructAsync(session, null, false, worker, TimeSpan.FromMinutes(1), 2);
        var regions = JsonFiles.Read<RegionsDocument>(Path.Combine(session.AnalysisDirectory, RegionWorkspace.RegionsFile));
        var first = regions.Regions[0];
        var second = regions.Regions[1];
        var holdDirectory = HoldCatalog.HoldDirectory(session.Directory, first.Id);

        // Predefinito della sessione: passo acceso, con i valori predefiniti, registrato in reconstructedWith.
        var parameters = JsonDocument.Parse(File.ReadAllText(Path.Combine(holdDirectory, HoldDocument.FileNames.Params))).RootElement;
        var glossy = parameters.GetProperty("glossyFill");
        Assert.True(glossy.GetProperty("enabled").GetBoolean());
        Assert.Equal("coherent", glossy.GetProperty("islands").GetString());
        Assert.Equal(0.5, glossy.GetProperty("coverageThreshold").GetDouble());
        Assert.Equal(5.0, glossy.GetProperty("coverageWindowMm").GetDouble());
        Assert.Equal("membrane", glossy.GetProperty("surface").GetString());
        var hold = JsonFiles.Read<HoldDocument>(Path.Combine(holdDirectory, HoldDocument.FileNames.Hold));
        Assert.True(hold.ReconstructedWith!.GlossyFillEnabled);
        Assert.Null(hold.Reconstruction.GlossyFillEnabled);
        Assert.Contains(hold.StatusNotes, note => note.StartsWith("zona lucida resa superficie tesa", StringComparison.Ordinal));

        // recon.ply ha "filled", view.glb l'attributo _FILLED accanto a _RECONSTRUCTED.
        var recon = PlyReader.Read(Path.Combine(holdDirectory, HoldDocument.FileNames.Recon));
        Assert.Contains(recon.ExtraByteProperties["filled"], flag => flag == 1);
        var view = HoldCatalog.EnsureView(holdDirectory)!;
        var primitive = ModelRoot.Load(view).LogicalMeshes[0].Primitives[0];
        var filled = primitive.GetVertexAccessor("_FILLED").AsScalarArray();
        Assert.Equal(recon.VertexCount, filled.Count);
        Assert.Equal(recon.ExtraByteProperties["filled"].Count(flag => flag == 1), filled.Count(value => value > 0.5f));

        // Scelta esplicita per una presa: resta accesa anche spegnendo "prese lucide".
        HoldCatalog.ApplyPatch(HoldCatalog.HoldDirectory(session.Directory, second.Id), new HoldPatch { GlossyFill = new GlossyFillPatch { Mode = "on" } });
        Assert.False(HoldCatalog.Describe(session.Directory, second, glossyEnabled: true).PendingChanges);

        // "Prese lucide" spento: nessuna ricostruzione, solo "da rigenerare" per le prese in modo auto.
        var requests = worker.Requests.Count;
        var list = HoldCatalog.List(session.Directory, regions, glossyEnabled: false);
        Assert.Equal(requests, worker.Requests.Count);
        var firstSummary = list.Holds.Single(item => item.Id == first.Id);
        Assert.True(firstSummary.PendingChanges);
        Assert.False(firstSummary.GlossyFillActive);
        Assert.False(list.Holds.Single(item => item.Id == second.Id).PendingChanges);

        // "Annulla le modifiche" con la sessione cambiata: il passo resta come nell'ultima ricostruzione, ora esplicito.
        var reverted = HoldCatalog.ApplyPatch(holdDirectory, new HoldPatch { RevertToLastReconstruction = true }, sessionGlossy: false);
        Assert.Equal("on", reverted.Reconstruction.GlossyFill!.Mode);
        Assert.False(HoldCatalog.Describe(session.Directory, first, glossyEnabled: false).PendingChanges);

        // Rigenerata con il passo spento: params.json senza zona lucida, recon.ply senza "filled".
        HoldCatalog.ApplyPatch(holdDirectory, new HoldPatch { GlossyFill = new GlossyFillPatch { Mode = "off" } });
        session.Document.User.HasGlossyHolds = false;
        session.Save();
        await SessionPipeline.ReconstructAsync(SessionStore.Open(session.Directory), [first.Id], worker, TimeSpan.FromMinutes(1), 1);
        parameters = JsonDocument.Parse(File.ReadAllText(Path.Combine(holdDirectory, HoldDocument.FileNames.Params))).RootElement;
        Assert.Equal(JsonValueKind.Null, parameters.GetProperty("glossyFill").ValueKind);
        Assert.False(PlyReader.Read(Path.Combine(holdDirectory, HoldDocument.FileNames.Recon)).ExtraByteProperties.ContainsKey("filled"));
        Assert.False(JsonFiles.Read<HoldDocument>(Path.Combine(holdDirectory, HoldDocument.FileNames.Hold)).ReconstructedWith!.GlossyFillEnabled);
        Assert.Empty(JsonFiles.Read<HoldDocument>(Path.Combine(holdDirectory, HoldDocument.FileNames.Hold)).StatusNotes);
        HoldCatalog.EnsureView(holdDirectory);
        Assert.Null(ModelRoot.Load(Path.Combine(holdDirectory, HoldDocument.FileNames.View)).LogicalMeshes[0].Primitives[0].GetVertexAccessor("_FILLED"));
    }

    [Fact]
    public void OldReconPlyWithoutFilledStillMakesTheView()
    {
        using var directory = new TempDirectory();
        var mesh = new PlyMesh
        {
            Positions = [0, 0, 0, 10, 0, 0, 0, 10, 0, 0, 0, 5],
            Triangles = [0, 2, 1, 0, 1, 3, 1, 2, 3, 2, 0, 3],
            Colors = new byte[12],
            ExtraByteProperties = { ["reconstructed"] = [1, 1, 1, 0] },
        };
        var path = directory.File("view.glb");
        HoldExporter.WriteViewGlb(path, mesh);
        var primitive = ModelRoot.Load(path).LogicalMeshes[0].Primitives[0];
        Assert.NotNull(primitive.GetVertexAccessor("_RECONSTRUCTED"));
        Assert.Null(primitive.GetVertexAccessor("_FILLED"));
    }
}
