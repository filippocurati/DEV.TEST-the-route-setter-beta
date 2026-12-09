using System.Globalization;
using System.Text.Json;
using HoldsSplitter.Core.Export;
using HoldsSplitter.Core.Geometry;
using HoldsSplitter.Core.Holds;
using HoldsSplitter.Core.Imaging;
using HoldsSplitter.Core.Ply;
using HoldsSplitter.Core.Reconstruction;
using HoldsSplitter.Core.Regions;
using HoldsSplitter.Core.Sessions;
using SharpGLTF.Schema2;

namespace HoldsSplitter.Core.Tests;

/// <summary>
/// Modello sintetico analizzato, estratto e "ricostruito" dal finto worker con "conferma e dividi", senza export.
/// </summary>
public sealed class ReviewFixture : IDisposable
{
    /// <summary>Esegue analisi, estrazione e ricostruzione finta.</summary>
    public ReviewFixture()
    {
        Analyzed = new AnalyzedSyntheticFixture();
        Worker = new FakeWorker();
        Result = SessionPipeline.ExtractAndReconstructAsync(Analyzed.Session, null, false, Worker, TimeSpan.FromMinutes(1), 2).GetAwaiter().GetResult();
    }

    /// <summary>Modello analizzato.</summary>
    public AnalyzedSyntheticFixture Analyzed { get; }

    /// <summary>Finto worker.</summary>
    public FakeWorker Worker { get; }

    /// <summary>Esito di "conferma e dividi".</summary>
    public ExtractAndReconstructResult Result { get; }

    /// <summary>Regioni attuali.</summary>
    public RegionsDocument Regions => JsonFiles.Read<RegionsDocument>(Path.Combine(Analyzed.Session.AnalysisDirectory, RegionWorkspace.RegionsFile));

    /// <summary>Cartella di una presa.</summary>
    public string HoldDirectory(int id) => HoldCatalog.HoldDirectory(Analyzed.Session.Directory, id);

    /// <summary>Documento di una presa.</summary>
    public HoldDocument Hold(int id) => JsonFiles.Read<HoldDocument>(Path.Combine(HoldDirectory(id), HoldDocument.FileNames.Hold));

    /// <summary>Identificativo della presa a forma di L.</summary>
    public int LShapeId => Regions.Regions.Single(region => Analyzed.SyntheticIndexOf(Hold(region.Id)) == AnalyzedSyntheticFixture.LShapeIndex).Id;

    /// <inheritdoc />
    public void Dispose() => Analyzed.Dispose();
}

/// <summary>
/// Revisione delle prese (fase 3): "conferma e dividi", elenco, ritocchi, modello del visualizzatore e sistema di
/// riferimento del clic, anteprime, export con anteprima.
/// </summary>
public sealed class HoldReviewTests(ReviewFixture fixture) : IClassFixture<ReviewFixture>
{
    /// <summary>Valori di riferimento condivisi con <c>web/tests/viewFrame.test.ts</c>: millimetri della presa e metri della vista.</summary>
    public static readonly (Vec3d HoldMm, Vec3d ViewM)[] FrameReference =
    [
        (new Vec3d(12.5, -40, 7.25), new Vec3d(0.0125, -0.04, 0.00725)),
        (new Vec3d(-3, 25, 0), new Vec3d(-0.003, 0.025, 0)),
    ];

    [Fact]
    public void ConfirmAndSplitExtractsAndReconstructsEverything()
    {
        Assert.Equal(fixture.Analyzed.Synthetic.ExpectedRegions, fixture.Result.Extracted.Count);
        Assert.Equal(fixture.Result.Extracted.Order(), fixture.Result.Reconstructed.Order());
        var list = HoldCatalog.List(fixture.Analyzed.Session.Directory, fixture.Regions);
        Assert.All(list.Holds, hold =>
        {
            Assert.True(hold.Extracted && hold.UpToDate && hold.HasReconstruction);
            Assert.NotNull(hold.AutoStatus);
            Assert.False(hold.PendingChanges);
            Assert.Equal(3, hold.SizeMm!.Length);
            Assert.NotNull(hold.ReconstructedAreaRatio);
            Assert.NotNull(hold.FinalColorSrgb);
        });
        Assert.Equal(0, list.ToExtract);
        Assert.Equal(0, list.ToReconstruct);
        Assert.Equal(list.Holds.Count(hold => hold.Status == HoldStatus.Valid), list.Exportable);
    }

    [Fact]
    public void ViewFrameIsTheHoldFrameInMeters()
    {
        foreach (var (holdMm, viewM) in FrameReference)
        {
            var view = HoldViewFrame.HoldMmToView(holdMm);
            Assert.Equal(viewM.X, view.X, 12);
            Assert.Equal(viewM.Y, view.Y, 12);
            Assert.Equal(viewM.Z, view.Z, 12);
            var back = HoldViewFrame.ViewToHoldMm(viewM);
            Assert.Equal(holdMm.X, back.X, 9);
            Assert.Equal(holdMm.Y, back.Y, 9);
            Assert.Equal(holdMm.Z, back.Z, 9);
        }
    }

    [Fact]
    public void ViewGlbHasScanColorsAndSameGeometryAsReconstruction()
    {
        var id = fixture.LShapeId;
        var directory = fixture.HoldDirectory(id);
        var path = HoldCatalog.EnsureView(directory);
        Assert.NotNull(path);
        var recon = PlyReader.Read(Path.Combine(directory, HoldDocument.FileNames.Recon));
        var model = ModelRoot.Load(path!);
        Assert.All(model.LogicalNodes, node => Assert.Equal(System.Numerics.Matrix4x4.Identity, node.LocalMatrix));
        var primitive = model.LogicalMeshes.Single().Primitives.Single();
        var positions = primitive.GetVertexAccessor("POSITION").AsVector3Array().ToArray();
        Assert.Equal(recon.VertexCount, positions.Length);
        for (var v = 0; v < recon.VertexCount; v++)
        {
            var expected = HoldViewFrame.HoldMmToView(new Vec3d(recon.Positions[v * 3], recon.Positions[v * 3 + 1], recon.Positions[v * 3 + 2]));
            Assert.Equal(expected.X, positions[v].X, 6);
            Assert.Equal(expected.Y, positions[v].Y, 6);
            Assert.Equal(expected.Z, positions[v].Z, 6);
        }

        // Colori di scansione in lineare; materiale bianco (il colore finale lo applica il visualizzatore).
        var colors = primitive.GetVertexAccessor("COLOR_0").AsVector4Array().ToArray();
        Assert.Equal(Raster.ColorSpace.SrgbByteToLinear(recon.Colors![0]), colors[0].X, 5);
        Assert.Equal(System.Numerics.Vector4.One, primitive.Material.FindChannel("BaseColor")!.Value.Color);
        Assert.Equal(recon.Triangles, primitive.GetIndices().Select(index => (int)index).ToArray());

        // Il modello non viene riscritto se la ricostruzione non cambia.
        var written = File.GetLastWriteTimeUtc(path!);
        Assert.Equal(path, HoldCatalog.EnsureView(directory));
        Assert.Equal(written, File.GetLastWriteTimeUtc(path!));
    }

    /// <summary>
    /// Un clic sul modello del visualizzatore diventa il centro di una correzione nel riferimento della presa: i punti
    /// della sommità della L, convertiti con <see cref="HoldViewFrame.ViewToHoldMm"/>, cadono tutti dentro la L vera
    /// del modello sintetico; con una specchiatura no. La correzione "riempi" sulla punta del braccio lungo arriva al
    /// worker in quel punto.
    /// </summary>
    [Fact]
    public void FillClickedOnViewLandsOnTheRightPartOfTheLShape()
    {
        var id = fixture.LShapeId;
        var directory = fixture.HoldDirectory(id);
        var hold = fixture.Hold(id);
        var model = ModelRoot.Load(HoldCatalog.EnsureView(directory)!);
        var top = model.LogicalMeshes.Single().Primitives.Single().GetVertexAccessor("POSITION").AsVector3Array()
            .Where(p => p.Z > 0.015)
            .Select(p => new Vec3d(p.X, p.Y, p.Z))
            .ToList();
        Assert.True(top.Count > 20);
        var lShape = fixture.Analyzed.Synthetic.Holds[AnalyzedSyntheticFixture.LShapeIndex];

        Vec3d ToSynthetic(Vec3d holdMm) => fixture.Analyzed.EstimatedToSynthetic(
            hold.OriginPanelMm[0] + holdMm.X, hold.OriginPanelMm[1] + holdMm.Y, holdMm.Z);

        double InsideFraction(Func<Vec3d, Vec3d> toHold) =>
            top.Count(point =>
            {
                // Il prisma del finto worker segue la griglia di 2 mm: i vertici del bordo possono stare fino a 2 mm fuori.
                var synthetic = ToSynthetic(toHold(point));
                return Enumerable.Range(-1, 3).Any(dx => Enumerable.Range(-1, 3).Any(dy => lShape.Height(synthetic.X + dx * 2.0, synthetic.Y + dy * 2.0) > 0));
            }) / (double)top.Count;

        var direct = InsideFraction(HoldViewFrame.ViewToHoldMm);
        var mirroredX = InsideFraction(point => HoldViewFrame.ViewToHoldMm(point with { X = -point.X }));
        var mirroredY = InsideFraction(point => HoldViewFrame.ViewToHoldMm(point with { Y = -point.Y }));
        var swapped = InsideFraction(point => HoldViewFrame.ViewToHoldMm(new Vec3d(point.Y, point.X, point.Z)));
        Assert.True(direct > 0.95, $"punti della sommità dentro la L: {direct:0.00}");
        Assert.True(mirroredX < 0.85 && mirroredY < 0.85 && swapped < 0.85, $"il controllo non distingue: {mirroredX:0.00} {mirroredY:0.00} {swapped:0.00}");

        // "Clic" sul punto della sommità più vicino alla punta del braccio lungo (x = 330, y = 140 nel sintetico).
        var tip = new Vec3d(326, 140, 20);
        var clicked = top.MinBy(point =>
        {
            var synthetic = ToSynthetic(HoldViewFrame.ViewToHoldMm(point));
            return (synthetic.X - tip.X) * (synthetic.X - tip.X) + (synthetic.Y - tip.Y) * (synthetic.Y - tip.Y);
        });
        var center = HoldViewFrame.ViewToHoldMm(clicked);
        var applied = HoldCatalog.ApplyPatch(directory, new HoldPatch
        {
            Corrections = [new LocalCorrection { Mode = "fill", Center = [center.X, center.Y, center.Z], RadiusMm = 5 }],
        });
        try
        {
            var parameters = HoldReconstructor.BuildParams(applied);
            var correction = Assert.Single((IEnumerable<Dictionary<string, object>>)parameters["corrections"]!);
            var sent = (double[])correction["center"];
            var landed = ToSynthetic(new Vec3d(sent[0], sent[1], sent[2]));
            Assert.InRange(landed.X, 318, 332);
            Assert.InRange(landed.Y, 132, 148);
            Assert.InRange(landed.Z, 15, 25);

            // Il punto speculare rispetto al centro della L cade fuori dalla presa: un errore di segno si vedrebbe.
            var mirroredLanding = ToSynthetic(new Vec3d(sent[0], -sent[1], sent[2]));
            Assert.Equal(0, lShape.Height(mirroredLanding.X, mirroredLanding.Y));
        }
        finally
        {
            HoldCatalog.ApplyPatch(directory, new HoldPatch { Corrections = [] });
        }
    }

    [Fact]
    public void PatchValidatesAndMarksPendingChanges()
    {
        var region = fixture.Regions.Regions[0];
        var directory = fixture.HoldDirectory(region.Id);
        var before = fixture.Hold(region.Id);
        try
        {
            Assert.Throws<ArgumentException>(() => HoldCatalog.ApplyPatch(directory, new HoldPatch { Name = "  " }));
            Assert.Throws<ArgumentException>(() => HoldCatalog.ApplyPatch(directory, new HoldPatch { CutHeightMm = 0.1 }));
            Assert.Throws<ArgumentException>(() => HoldCatalog.ApplyPatch(directory, new HoldPatch { CutHeightMm = double.NaN }));
            Assert.Throws<ArgumentException>(() => HoldCatalog.ApplyPatch(directory, new HoldPatch { SmoothingIterations = -1 }));
            Assert.Throws<ArgumentException>(() => HoldCatalog.ApplyPatch(directory, new HoldPatch { TargetTriangles = 40_000 }));
            Assert.Throws<ArgumentException>(() => HoldCatalog.ApplyPatch(directory, new HoldPatch { Status = "bella" }));
            Assert.Throws<ArgumentException>(() => HoldCatalog.ApplyPatch(directory, new HoldPatch
            {
                Corrections = [new LocalCorrection { Mode = "scolpisci", Center = [0, 0, 0], RadiusMm = 3 }],
            }));
            Assert.Throws<ArgumentException>(() => HoldCatalog.ApplyPatch(directory, new HoldPatch
            {
                Corrections = [new LocalCorrection { Mode = "fill", Center = [0, 0], RadiusMm = 3 }],
            }));
            Assert.Throws<ArgumentException>(() => HoldCatalog.ApplyPatch(directory, new HoldPatch
            {
                Corrections = [new LocalCorrection { Mode = "smooth", Center = [0, 0, 0], RadiusMm = 100 }],
            }));
            var unchanged = fixture.Hold(region.Id);
            Assert.Equal(before.Name, unchanged.Name);
            Assert.True(unchanged.Reconstruction.SameAs(before.Reconstruction));

            var patched = HoldCatalog.ApplyPatch(directory, new HoldPatch
            {
                Name = " Tacca blu ",
                CutHeightMm = 2.25,
                SmoothingIterations = 5,
                TargetTriangles = 18_000,
                Corrections = [new LocalCorrection { Mode = "smooth", Center = [1.234, -5.678, 9.999], RadiusMm = 4.5 }],
            });
            Assert.Equal("Tacca blu", patched.Name);
            Assert.Equal(new[] { 1.23, -5.68, 10.0 }, patched.Reconstruction.Corrections[0].Center);
            var summary = HoldCatalog.Describe(fixture.Analyzed.Session.Directory, region);
            Assert.True(summary.PendingChanges);
            Assert.Equal(18_000, summary.Settings!.TargetTriangles);

            // Stato scelto dall'utente e ritorno allo stato automatico.
            HoldCatalog.ApplyPatch(directory, new HoldPatch { Status = "discarded" });
            Assert.Equal(HoldStatus.Discarded, fixture.Hold(region.Id).Status);
            Assert.True(fixture.Hold(region.Id).StatusSetByUser);
            Assert.False(HoldCatalog.Describe(fixture.Analyzed.Session.Directory, region).Exportable);
            HoldCatalog.ApplyPatch(directory, new HoldPatch { Status = "auto" });
            Assert.Equal(before.AutoStatus, fixture.Hold(region.Id).Status);
            Assert.False(fixture.Hold(region.Id).StatusSetByUser);
        }
        finally
        {
            JsonFiles.WriteAtomic(Path.Combine(directory, HoldDocument.FileNames.Hold), before);
        }
    }

    [Fact]
    public async Task RebuildAppliesSettingsKeepsUserStatusAndInvalidatesPreview()
    {
        using var directory = new TempDirectory();
        var session = SessionPipeline.Analyze(AnalyzedSyntheticFixture.Request(fixture.Analyzed.GlbPath, directory.File("session")), directory.Path);
        var worker = new FakeWorker();
        await SessionPipeline.ExtractAndReconstructAsync(session, null, false, worker, TimeSpan.FromMinutes(1), 2);
        var regions = JsonFiles.Read<RegionsDocument>(Path.Combine(session.AnalysisDirectory, RegionWorkspace.RegionsFile));
        var id = regions.Regions[0].Id;
        var holdDirectory = HoldCatalog.HoldDirectory(session.Directory, id);

        HoldCatalog.SavePreview(holdDirectory, PreviewPng(transparentBackground: true));
        Assert.True(HoldCatalog.Describe(session.Directory, regions.Regions[0]).HasPreview);
        HoldCatalog.ApplyPatch(holdDirectory, new HoldPatch { Status = "toReview", CutHeightMm = 3 });
        worker.Behaviors[id] = new FakeBehavior(ReconstructedAreaRatio: 0.01);
        var (outcomes, skipped) = await SessionPipeline.ReconstructAsync(session, [id], worker, TimeSpan.FromMinutes(1), 1);
        Assert.Empty(skipped);
        var summary = HoldCatalog.Describe(session.Directory, regions.Regions[0]);
        Assert.Equal(HoldStatus.ToReview, summary.Status);
        Assert.True(summary.StatusSetByUser);
        Assert.False(summary.PendingChanges);
        Assert.False(summary.HasPreview);
        Assert.False(File.Exists(Path.Combine(holdDirectory, HoldDocument.FileNames.View)));
        var parameters = JsonDocument.Parse(File.ReadAllText(Path.Combine(holdDirectory, HoldDocument.FileNames.Params))).RootElement;
        Assert.Equal(3, parameters.GetProperty("cutHeightMm").GetDouble());
        Assert.Single(outcomes);
    }

    [Fact]
    public async Task CanceledRebuildKeepsThePreviousReconstruction()
    {
        using var directory = new TempDirectory();
        var session = SessionPipeline.Analyze(AnalyzedSyntheticFixture.Request(fixture.Analyzed.GlbPath, directory.File("session")), directory.Path);
        await SessionPipeline.ExtractAndReconstructAsync(session, null, false, new FakeWorker(), TimeSpan.FromMinutes(1), 2);
        var regions = JsonFiles.Read<RegionsDocument>(Path.Combine(session.AnalysisDirectory, RegionWorkspace.RegionsFile));
        var id = regions.Regions[0].Id;
        var holdDirectory = HoldCatalog.HoldDirectory(session.Directory, id);
        var reconBefore = File.ReadAllBytes(Path.Combine(holdDirectory, HoldDocument.FileNames.Recon));
        var holdBefore = File.ReadAllText(Path.Combine(holdDirectory, HoldDocument.FileNames.Hold));

        using var cancel = new CancellationTokenSource();
        var slow = new FakeWorker { Delay = TimeSpan.FromMinutes(5) };
        var task = SessionPipeline.ReconstructAsync(session, [id], slow, TimeSpan.FromMinutes(10), 1, null, cancel.Token);
        await slow.Started.Task.WaitAsync(TimeSpan.FromSeconds(30));
        cancel.Cancel();
        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => task);

        Assert.Equal(reconBefore, File.ReadAllBytes(Path.Combine(holdDirectory, HoldDocument.FileNames.Recon)));
        Assert.Equal(holdBefore, File.ReadAllText(Path.Combine(holdDirectory, HoldDocument.FileNames.Hold)));
        Assert.False(File.Exists(Path.Combine(holdDirectory, HoldReconstructor.NewReconFile)));
        Assert.Equal(StageState.Interrupted, SessionStore.Open(session.Directory).GetStage(Stages.Reconstruction).State);
    }

    [Fact]
    public async Task ReturnToIdentificationReextractsOnlyChangedRegions()
    {
        using var directory = new TempDirectory();
        var session = SessionPipeline.Analyze(AnalyzedSyntheticFixture.Request(fixture.Analyzed.GlbPath, directory.File("session")), directory.Path);
        var worker = new FakeWorker();
        await SessionPipeline.ExtractAndReconstructAsync(session, null, false, worker, TimeSpan.FromMinutes(1), 2);
        var workspace = RegionWorkspace.Load(session.AnalysisDirectory);
        var ids = workspace.Document.Regions.Select(region => region.Id).ToList();
        var kept = ids[0];
        var keptDirectory = HoldCatalog.HoldDirectory(session.Directory, kept);
        HoldCatalog.ApplyPatch(keptDirectory, new HoldPatch { Name = "Da conservare", Status = "discarded", SmoothingIterations = 7 });
        var keptBefore = File.ReadAllText(Path.Combine(keptDirectory, HoldDocument.FileNames.Hold));
        var reconstructedBefore = worker.Requests.Count;

        // Modifica delle regioni: una eliminata, una divisa in due (nuovi identificativi).
        var deleted = ids[1];
        workspace.Delete(deleted);
        var split = ids[2];
        var bounds = workspace.Document.Regions.Single(region => region.Id == split).BoundsMm;
        var middle = (bounds[0] + bounds[2]) / 2;
        var parts = workspace.Split(split, [new PointMm(middle, bounds[1] - 5), new PointMm(middle, bounds[3] + 5)]);
        Assert.Equal(2, parts.Count);

        var result = await SessionPipeline.ExtractAndReconstructAsync(session, null, false, worker, TimeSpan.FromMinutes(1), 2);
        Assert.Equal(parts.Order(), result.Extracted.Order());
        Assert.Equal(parts.Order(), result.Reconstructed.Order());
        Assert.Equal(reconstructedBefore + 2, worker.Requests.Count);

        // La presa non cambiata conserva nome, stato scelto e parametri (il file non è stato toccato).
        Assert.Equal(keptBefore, File.ReadAllText(Path.Combine(keptDirectory, HoldDocument.FileNames.Hold)));

        // Le prese delle regioni eliminate o divise non compaiono più e non si esportano.
        var regions = JsonFiles.Read<RegionsDocument>(Path.Combine(session.AnalysisDirectory, RegionWorkspace.RegionsFile));
        var list = HoldCatalog.List(session.Directory, regions);
        Assert.DoesNotContain(list.Holds, hold => hold.Id == deleted || hold.Id == split);
        Assert.True(Directory.Exists(HoldCatalog.HoldDirectory(session.Directory, deleted)), "i file della presa eliminata restano su disco");
        foreach (var hold in new[] { deleted, split })
        {
            HoldCatalog.ApplyPatch(HoldCatalog.HoldDirectory(session.Directory, hold), new HoldPatch { Status = "valid" });
        }

        var export = SessionPipeline.Export(session, directory.File("target"), includeToReview: false);
        Assert.DoesNotContain(export.Exported, entry => entry.HoldId == deleted || entry.HoldId == split || entry.HoldId == kept);
        Assert.NotEmpty(export.Exported);
    }

    [Fact]
    public async Task ExportCopiesTheCurrentPreview()
    {
        using var directory = new TempDirectory();
        var session = SessionPipeline.Analyze(AnalyzedSyntheticFixture.Request(fixture.Analyzed.GlbPath, directory.File("session")), directory.Path);
        await SessionPipeline.ExtractAndReconstructAsync(session, null, false, new FakeWorker(), TimeSpan.FromMinutes(1), 2);
        var regions = JsonFiles.Read<RegionsDocument>(Path.Combine(session.AnalysisDirectory, RegionWorkspace.RegionsFile));
        var valid = regions.Regions.Where(region => HoldCatalog.Describe(session.Directory, region).Status == HoldStatus.Valid).Select(region => region.Id).ToList();
        Assert.True(valid.Count >= 2);
        var withPreview = valid[0];
        var png = PreviewPng(transparentBackground: true);
        HoldCatalog.SavePreview(HoldCatalog.HoldDirectory(session.Directory, withPreview), png);

        var target = directory.File("holds");
        Directory.CreateDirectory(Path.Combine(target, "Hold4"));
        var export = SessionPipeline.Export(session, target, includeToReview: false);
        Assert.Equal(valid.Order(), export.Exported.Select(entry => entry.HoldId).Order());
        Assert.Equal(Enumerable.Range(5, valid.Count), export.Exported.Select(entry => entry.Number));
        foreach (var entry in export.Exported)
        {
            var files = Directory.GetFiles(entry.Folder).Select(Path.GetFileName).Order().ToArray();
            if (entry.HoldId == withPreview)
            {
                Assert.Equal(new[] { $"PREV_hold{entry.Number}.png", $"hold{entry.Number}.glb" }, files);
                Assert.Equal(png, File.ReadAllBytes(Path.Combine(entry.Folder, entry.Preview!)));
                Assert.True(PreviewValidator.Validate(File.ReadAllBytes(Path.Combine(entry.Folder, entry.Preview!))).Ok);
            }
            else
            {
                Assert.Equal(new[] { $"hold{entry.Number}.glb" }, files);
                Assert.Null(entry.Preview);
                Assert.Contains(entry.Warnings, warning => warning.Contains("anteprima", StringComparison.Ordinal));
            }
        }

        var exportJson = JsonFiles.Read<ExportDocument>(Path.Combine(session.Directory, "export.json"));
        Assert.Contains(exportJson.Entries, entry => entry.HoldId == withPreview && entry.Preview == $"PREV_hold{entry.Number}.png");
    }

    [Fact]
    public void PreviewRequiresReconstruction()
    {
        using var directory = new TempDirectory();
        var holdDirectory = directory.File("holds-1");
        Directory.CreateDirectory(holdDirectory);
        JsonFiles.WriteAtomic(Path.Combine(holdDirectory, HoldDocument.FileNames.Hold), new HoldDocument { RegionId = 1 });
        Assert.Throws<InvalidOperationException>(() => HoldCatalog.SavePreview(holdDirectory, PreviewPng(true)));
        var directoryOfL = fixture.HoldDirectory(fixture.LShapeId);
        Assert.Throws<ArgumentException>(() => HoldCatalog.SavePreview(directoryOfL, PreviewPng(transparentBackground: false)));
    }

    /// <summary>Anteprima 1280×720 di prova: un rettangolo colorato al centro, fondo trasparente oppure opaco.</summary>
    public static byte[] PreviewPng(bool transparentBackground, int width = 1280, int height = 720)
    {
        var rgba = new byte[width * height * 4];
        for (var y = 0; y < height; y++)
        {
            for (var x = 0; x < width; x++)
            {
                var k = (y * width + x) * 4;
                var inside = x > width / 3 && x < 2 * width / 3 && y > height / 4 && y < 3 * height / 4;
                rgba[k] = inside ? (byte)200 : (byte)30;
                rgba[k + 1] = inside ? (byte)40 : (byte)30;
                rgba[k + 2] = 40;
                rgba[k + 3] = inside || !transparentBackground ? (byte)255 : (byte)0;
            }
        }

        return PngWriter.EncodeRgba(width, height, rgba);
    }
}

/// <summary>
/// Lettura e controllo delle anteprime PNG (§6.10).
/// </summary>
public sealed class PreviewPngTests
{
    [Fact]
    public void AcceptsTransparentRgbaOfTheRightSize()
    {
        var check = PreviewValidator.Validate(HoldReviewTests.PreviewPng(transparentBackground: true));
        Assert.True(check.Ok, check.Error);
        Assert.InRange(check.TransparentFraction, 0.7, 0.9);
    }

    [Fact]
    public void RejectsOpaqueWrongSizeEmptyAndNonPng()
    {
        Assert.Contains("opaco", PreviewValidator.Validate(HoldReviewTests.PreviewPng(transparentBackground: false)).Error);
        Assert.Contains("1280×720", PreviewValidator.Validate(HoldReviewTests.PreviewPng(true, 640, 360)).Error);
        Assert.Contains("non è un'immagine PNG", PreviewValidator.Validate("ciao"u8.ToArray()).Error);
        Assert.NotNull(PreviewValidator.Validate([]).Error);
        var empty = PngWriter.EncodeRgba(1280, 720, new byte[1280 * 720 * 4]);
        Assert.Contains("completamente trasparente", PreviewValidator.Validate(empty).Error);

        // PNG RGB senza canale alfa.
        using var directory = new TempDirectory();
        var rgbPath = directory.File("rgb.png");
        PngWriter.WriteRgb(rgbPath, 1280, 720, new byte[1280 * 720 * 3]);
        Assert.Contains("canale alfa", PreviewValidator.Validate(File.ReadAllBytes(rgbPath)).Error);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(1)]
    [InlineData(2)]
    [InlineData(3)]
    [InlineData(4)]
    public void DecodesEveryRowFilter(int filter)
    {
        // Immagine 7×5 RGBA con valori pseudocasuali, codificata con il filtro indicato su ogni riga.
        const int width = 7, height = 5;
        var random = new Random(filter + 11);
        var rgba = new byte[width * height * 4];
        random.NextBytes(rgba);
        var bytes = EncodeWithFilter(width, height, rgba, filter);
        var image = PngReader.Decode(bytes);
        Assert.Equal(width, image.Width);
        Assert.Equal(height, image.Height);
        Assert.True(image.HasAlpha);
        Assert.Equal(rgba, image.Rgba);
    }

    private static byte[] EncodeWithFilter(int width, int height, byte[] rgba, int filter)
    {
        var stride = width * 4;
        using var raw = new MemoryStream();
        for (var y = 0; y < height; y++)
        {
            raw.WriteByte((byte)filter);
            for (var x = 0; x < stride; x++)
            {
                int value = rgba[y * stride + x];
                int left = x >= 4 ? rgba[y * stride + x - 4] : 0;
                int up = y > 0 ? rgba[(y - 1) * stride + x] : 0;
                int upLeft = y > 0 && x >= 4 ? rgba[(y - 1) * stride + x - 4] : 0;
                var predictor = filter switch
                {
                    1 => left,
                    2 => up,
                    3 => (left + up) >> 1,
                    4 => Paeth(left, up, upLeft),
                    _ => 0,
                };
                raw.WriteByte((byte)(value - predictor));
            }
        }

        using var compressed = new MemoryStream();
        using (var zlib = new System.IO.Compression.ZLibStream(compressed, System.IO.Compression.CompressionLevel.Fastest, leaveOpen: true))
        {
            zlib.Write(raw.ToArray());
        }

        using var file = new MemoryStream();
        file.Write([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]);
        var header = new byte[13];
        System.Buffers.Binary.BinaryPrimitives.WriteInt32BigEndian(header, width);
        System.Buffers.Binary.BinaryPrimitives.WriteInt32BigEndian(header.AsSpan(4), height);
        header[8] = 8;
        header[9] = 6;
        Chunk(file, "IHDR", header);
        Chunk(file, "IDAT", compressed.ToArray());
        Chunk(file, "IEND", []);
        return file.ToArray();
    }

    private static void Chunk(Stream stream, string type, byte[] data)
    {
        var word = new byte[4];
        System.Buffers.Binary.BinaryPrimitives.WriteInt32BigEndian(word, data.Length);
        stream.Write(word);
        stream.Write(System.Text.Encoding.ASCII.GetBytes(type));
        stream.Write(data);
        stream.Write(new byte[4]); // il lettore non controlla il CRC
    }

    private static int Paeth(int a, int b, int c)
    {
        var p = a + b - c;
        var pa = Math.Abs(p - a);
        var pb = Math.Abs(p - b);
        var pc = Math.Abs(p - c);
        return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
    }
}
