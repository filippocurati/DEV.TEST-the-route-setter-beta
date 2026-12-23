using System.Numerics;
using System.Text.Json;
using HoldsSplitter.Core.Export;
using HoldsSplitter.Core.Holds;
using HoldsSplitter.Core.Panel;
using HoldsSplitter.Core.Photos;
using HoldsSplitter.Core.Ply;
using HoldsSplitter.Core.Reconstruction;
using HoldsSplitter.Core.Zones;
using SharpGLTF.Schema2;

namespace HoldsSplitter.Core.Tests;

/// <summary>
/// Foto e riporti dalla foto lato C#: camera e proiezione, documenti (compatibilità con i <c>hold.json</c> vecchi),
/// forme nelle messe a punto, <c>params.json</c>, stato automatico, riporti di zona e colore con il finto worker,
/// aspetto finale ed export.
/// </summary>
public sealed class PhotoTransferTests
{
    private static PhotoShapeSetting Shape(string id, string shape = PhotoShapeSetting.ShapeFlat) => new()
    {
        Id = id,
        PhotoId = "p1",
        Shape = shape,
        ContourPx = [[10, 10], [200, 10], [200, 150]],
        Camera = FakePhotoWorker.CameraAbove(100, 100),
        CreatedAt = DateTimeOffset.UnixEpoch,
    };

    [Fact]
    public void CameraProjectionFollowsTheDocumentedFormula()
    {
        var camera = FakePhotoWorker.CameraAbove(100, 50);
        camera.K1 = -0.02;
        Assert.True(camera.IsValid());
        var (u, v, depth) = camera.Project(130, 70, 10);

        // Formula del README: x_c = R·X + t, distorsione radiale, pixel.
        var (xc, yc, zc) = (130 - 100.0, -(70 - 50.0), 800 - 10.0);
        var (xp, yp) = (xc / zc, yc / zc);
        var r2 = xp * xp + yp * yp;
        var d = 1 + camera.K1 * r2;
        Assert.Equal(camera.Fx * xp * d + camera.Cx, u, 9);
        Assert.Equal(camera.Fy * yp * d + camera.Cy, v, 9);
        Assert.Equal(zc, depth, 9);
        Assert.Equal([100, 50, 800], camera.Center());
        Assert.False(new PhotoCamera { Width = 10, Height = 10, Fx = 1, Fy = 1, Rotation = [[1, 0, 0], [0, 2, 0], [0, 0, 1]] }.IsValid());
    }

    [Fact]
    public void HoldProjectionMatricesMatchTheExactFormula()
    {
        var hold = new HoldDocument { OriginPanelMm = [120, 80, 0], RawBoundsMm = [-20, -15, 0, 20, 15, 30] };
        double[] surface = [0.4, 0.002, -0.001, 1e-6, 0, 2e-6];
        var camera = FakePhotoWorker.CameraAbove(150, 60);
        var projection = HoldPhotoProjection.Compute("p1", camera, hold, surface);
        Assert.True(projection.InFront);
        Assert.Equal(1.0, projection.InsideImageFraction, 3);
        Assert.True(projection.ApproximationMaxErrorPx < 0.5, $"scarto {projection.ApproximationMaxErrorPx}");
        Assert.True(projection.ViewCos > 0.95);
        Assert.InRange(projection.MmPerPx, 780 / 3500.0, 790 / 3500.0);

        // Vertice di view.glb (metri) → pixel: formula esatta e matrice per view.glb.
        double[] v = [0.01, -0.005, 0.012];
        var hx = v[0] * 1000;
        var hy = v[1] * 1000;
        var hz = v[2] * 1000;
        var x = hx + 120;
        var y = hy + 80;
        var z = hz + surface[0] + surface[1] * x + surface[2] * y + surface[3] * x * x + surface[4] * x * y + surface[5] * y * y;
        var (u, w, _) = camera.Project(x, y, z);
        var p = projection.ProjectionViewGlb;
        var h = p[2][0] * v[0] + p[2][1] * v[1] + p[2][2] * v[2] + p[2][3];
        Assert.Equal(u, (p[0][0] * v[0] + p[0][1] * v[1] + p[0][2] * v[2] + p[0][3]) / h, 0);
        Assert.Equal(w, (p[1][0] * v[0] + p[1][1] * v[1] + p[1][2] * v[2] + p[1][3]) / h, 0);
        Assert.True(projection.HoldRectPx[0] < u && u < projection.HoldRectPx[2] && projection.HoldRectPx[1] < w && w < projection.HoldRectPx[3]);
    }

    [Fact]
    public void OldHoldDocumentsLoadAndSettingsWithoutShapesAreUnchanged()
    {
        const string old = """{"schemaVersion":1,"regionId":3,"name":"Presa 3","reconstruction":{"cutHeightMm":1.5,"voxelMm":0.4,"targetTriangles":20000,"maxTriangles":30000,"smoothingIterations":0,"corrections":[]}}""";
        var hold = JsonSerializer.Deserialize<HoldDocument>(old, JsonFiles.Options)!;
        Assert.Null(hold.Reconstruction.PhotoShapes);
        Assert.Empty(hold.Reconstruction.PhotoShapesOrEmpty);
        var written = JsonSerializer.Serialize(hold, JsonFiles.Options);
        Assert.DoesNotContain("photoShapes", written, StringComparison.Ordinal);
        Assert.True(hold.Reconstruction.SameAs(hold.Reconstruction.Clone()));
        var parameters = HoldReconstructor.BuildParams(hold);
        Assert.False(parameters.ContainsKey("photoShapes"));
        Assert.False(parameters.ContainsKey("panelTransform"));
    }

    [Fact]
    public void ShapesAreSettingsWithDifferencesParamsAndPatch()
    {
        var run = new ReconstructionSettings { GlossyFillEnabled = false };
        var current = run.Clone();
        current.PhotoShapes = [Shape("r1")];
        Assert.False(current.SameAs(run));
        var differences = current.DifferencesFrom(run, false);
        Assert.Equal(["forme dalla foto: 0 → 1 (aggiunte r1 faccia piana)"], differences);
        Assert.Empty(current.DifferencesFrom(current.Clone(), false));

        // La copia è indipendente.
        var copy = current.Clone();
        copy.PhotoShapes![0].ContourPx[0][0] = 99;
        Assert.Equal(10, current.PhotoShapes[0].ContourPx[0][0]);
        Assert.Contains("cambiate r1", copy.DifferencesFrom(current, false)[0], StringComparison.Ordinal);

        // params.json: forme con camera e passaggio presa → pannello.
        var hold = new HoldDocument { RegionId = 4, OriginPanelMm = [10, 20, 0], Reconstruction = current };
        var parameters = HoldReconstructor.BuildParams(hold, false, [1, 2, 3, 4, 5, 6]);
        var json = JsonSerializer.SerializeToElement(parameters, JsonFiles.Options);
        var shape = json.GetProperty("photoShapes")[0];
        Assert.Equal("piana", shape.GetProperty("shape").GetString());
        Assert.Equal(3500, shape.GetProperty("camera").GetProperty("fx").GetDouble());
        Assert.Equal(3, shape.GetProperty("contourPx").GetArrayLength());
        Assert.Equal(10, json.GetProperty("panelTransform").GetProperty("originMm")[0].GetDouble());
        Assert.Equal(6, json.GetProperty("panelTransform").GetProperty("surface").GetArrayLength());

        // Ritocco: tipo e margine di forme esistenti, ordine, rimozione; id sconosciuto rifiutato.
        var shapes = new List<PhotoShapeSetting> { Shape("r1"), Shape("r2") };
        var edited = HoldCatalog.ValidatePhotoShapes(shapes, [new PhotoShapePatch { Id = "r2", Shape = "curva", EdgeMarginMm = 2 }, new PhotoShapePatch { Id = "r1" }])!;
        Assert.Equal(["r2", "r1"], edited.Select(item => item.Id));
        Assert.Equal("curva", edited[0].Shape);
        Assert.Equal(2, edited[0].EdgeMarginMm);
        Assert.Null(HoldCatalog.ValidatePhotoShapes(shapes, []));
        Assert.Throws<ArgumentException>(() => HoldCatalog.ValidatePhotoShapes(shapes, [new PhotoShapePatch { Id = "r9" }]));
        Assert.Throws<ArgumentException>(() => HoldCatalog.ValidatePhotoShapes(shapes, [new PhotoShapePatch { Id = "r1" }, new PhotoShapePatch { Id = "r1" }]));
        Assert.Throws<ArgumentException>(() => HoldCatalog.ValidatePhotoShapes(shapes, [new PhotoShapePatch { Id = "r1", Shape = "raccordo" }]));
        Assert.Throws<ArgumentException>(() => HoldCatalog.ValidatePhotoShapes(shapes, [new PhotoShapePatch { Id = "r1", EdgeMarginMm = 11 }]));
    }

    [Fact]
    public void WantedShapeSurfaceDoesNotMakeTheHoldToReview()
    {
        var hold = new HoldDocument();
        var run = new ReconstructionRun { ExitCode = 0 };
        var metrics = new ReconstructionMetrics
        {
            ChecksPassed = true,
            ReconstructedAreaRatio = 0.30,
            PhotoShapes = new PhotoShapesMetrics
            {
                Enabled = true,
                Applied = true,
                ReconstructedAreaRatioOutsideIntended = 0.05,
                Shapes = [new PhotoShapeMetrics { Id = "r1", Shape = "piana", Applied = true, AreaMm2 = 1200, FitRmsMm = 0.3, Warnings = ["dati buoni scarsi"] },
                          new PhotoShapeMetrics { Id = "r2", Shape = "curva", Applied = false, Message = "dati buoni insufficienti" }],
            },
        };
        var (status, reasons, notes) = HoldReconstructor.DecideStatus(hold, run, metrics, true);
        Assert.Equal(HoldStatus.Valid, status);
        Assert.Empty(reasons);
        Assert.Contains(notes, note => note.Contains("forma dalla foto r1 (faccia piana)", StringComparison.Ordinal) && note.Contains("dati buoni scarsi", StringComparison.Ordinal));
        Assert.Contains(notes, note => note.Contains("r2", StringComparison.Ordinal) && note.Contains("non applicata", StringComparison.Ordinal));

        metrics.PhotoShapes.ReconstructedAreaRatioOutsideIntended = 0.2;
        var (again, reasonsAgain, _) = HoldReconstructor.DecideStatus(hold, run, metrics, true);
        Assert.Equal(HoldStatus.ToReview, again);
        Assert.Contains("fuori dalle superfici volute", reasonsAgain[0], StringComparison.Ordinal);
    }

    /// <summary>Sessione minima: analisi (panel.json), una foto allineata, una presa ricostruita.</summary>
    private static (string Session, string Hold) Scene(TempDirectory temp)
    {
        var session = temp.Path;
        Directory.CreateDirectory(Path.Combine(session, "analysis"));
        JsonFiles.WriteAtomic(Path.Combine(session, "analysis", "panel.json"), new PanelDocument { CellMm = 1, RasterWidth = 400, RasterHeight = 300, Surface = new double[6] });
        var photos = new PhotosDocument
        {
            NextNumber = 2,
            Photos =
            [
                new PhotoEntry
                {
                    Id = "p1", FileName = "p1.jpg", PreviewFileName = "p1.preview.jpg", Width = FakePhotoWorker.Width, Height = FakePhotoWorker.Height,
                    Status = PhotoStatuses.Aligned, Camera = FakePhotoWorker.CameraAbove(200, 150), PanelFingerprint = PhotoStore.PanelFingerprint(session),
                },
            ],
        };
        PhotoStore.Save(session, photos);
        File.WriteAllBytes(Path.Combine(session, "photos", "p1.jpg"), [1, 2, 3]);
        var hold = Path.Combine(session, "holds", "1");
        Directory.CreateDirectory(hold);
        JsonFiles.WriteAtomic(Path.Combine(hold, HoldDocument.FileNames.Hold), new HoldDocument { RegionId = 1, Name = "Presa 1", OriginPanelMm = [200, 150, 0] });
        WriteRecon(hold, 128);
        return (session, hold);
    }

    private static void WriteRecon(string hold, byte gray)
    {
        var mesh = ZoneTestMeshes.Dome(15, 6, 16, (_, _) => new Vector3(gray / 255f));
        PlyWriter.Write(Path.Combine(hold, HoldDocument.FileNames.Recon), mesh);
        JsonFiles.WriteAtomic(Path.Combine(hold, HoldDocument.FileNames.Metrics), new ReconstructionMetrics { ChecksPassed = true, MeanColorLinear = [0.2, 0.2, 0.2] });
    }

    private static List<double[]> Square() => [[100, 100], [3000, 100], [3000, 2500], [100, 2500]];

    [Fact]
    public async Task ColorAndShapeTransfersAndAppearance()
    {
        using var temp = new TempDirectory();
        var (session, hold) = Scene(temp);
        var worker = new FakePhotoWorker();

        // Validazione.
        await Assert.ThrowsAsync<ArgumentException>(() => PhotoTransfers.AddAsync(session, hold, new NewTransferRequest { PhotoId = "p1", Kind = "raccordo", ContourPx = Square() }, false, worker, default));
        await Assert.ThrowsAsync<ArgumentException>(() => PhotoTransfers.AddAsync(session, hold, new NewTransferRequest { PhotoId = "p1", Kind = "colore", ContourPx = [[1, 1], [2, 2]] }, false, worker, default));
        await Assert.ThrowsAsync<ArgumentException>(() => PhotoTransfers.AddAsync(session, hold, new NewTransferRequest { PhotoId = "p1", Kind = "colore", ContourPx = [[1, 1], [99999, 1], [5, 5]] }, false, worker, default));
        await Assert.ThrowsAsync<KeyNotFoundException>(() => PhotoTransfers.AddAsync(session, hold, new NewTransferRequest { PhotoId = "p7", Kind = "colore", ContourPx = Square() }, false, worker, default));
        await Assert.ThrowsAsync<InvalidOperationException>(() => PhotoTransfers.AddAsync(session, hold, new NewTransferRequest { PhotoId = "p1", Kind = "zona", Zone = "lucido", ContourPx = Square() }, false, worker, default));

        // Colore su una selezione: un materiale in più per i triangoli scelti, con il colore campionato.
        var added = await PhotoTransfers.AddAsync(session, hold, new NewTransferRequest { PhotoId = "p1", Kind = "colore", ContourPx = Square() }, false, worker, default);
        Assert.Equal("r1", added.Transfer!.Id);
        Assert.Equal(new[] { 200, 50, 40 }, added.Transfer.ColorSrgb);
        Assert.Equal("foto", added.Transfer.ColorSource);
        var (appearance, labels) = PhotoTransfers.FinalAppearance(hold, glossyEnabled: false);
        Assert.Null(labels);
        Assert.Equal(2, appearance.Materials.Count);
        Assert.Equal("grip-foto-r1", appearance.Materials[1].Name);
        Assert.Equal(ColorSpaceLinear(200), appearance.Materials[1].BaseColorLinear.X, 4);
        Assert.Equal(appearance.Materials[1].Zone, appearance.TriangleMaterial![0]);
        Assert.Equal(0, appearance.TriangleMaterial[1]);
        var key = PhotoTransfers.AppearanceKey(hold, false);
        Assert.StartsWith("|foto:", key, StringComparison.Ordinal);

        // Colore di tutta la zona grip, indicato dall'utente: cambia il materiale grip.
        await PhotoTransfers.AddAsync(session, hold, new NewTransferRequest { PhotoId = "p1", Kind = "colore", Scope = ColorScopes.GripZone, ColorSrgb = [10, 200, 30], ContourPx = Square() }, false, worker, default);
        (appearance, _) = PhotoTransfers.FinalAppearance(hold, false);
        Assert.Equal(ColorSpaceLinear(200), appearance.Materials[0].BaseColorLinear.Y, 4);
        Assert.NotEqual(key, PhotoTransfers.AppearanceKey(hold, false));

        // Export: due primitive con i materiali dell'aspetto.
        var glb = Path.Combine(hold, "prova.glb");
        var mesh = PlyReader.Read(Path.Combine(hold, HoldDocument.FileNames.Recon));
        var parts = HoldExporter.WriteGlb(glb, mesh, appearance.Materials, appearance.TriangleMaterial, "prova");
        Assert.Equal(mesh.TriangleCount, parts.Sum());
        var model = ModelRoot.Load(glb);
        Assert.Equal(["grip", "grip-foto-r1"], model.LogicalMaterials.Select(material => material.Name));

        // Forma: va nei parametri di ricostruzione (messa a punto), con la camera della foto copiata.
        var shape = await PhotoTransfers.AddAsync(session, hold, new NewTransferRequest { PhotoId = "p1", Kind = "forma", Shape = "curva", EdgeMarginMm = 2, ContourPx = Square() }, false, worker, default);
        Assert.Equal("r3", shape.Shape!.Id);
        var document = JsonFiles.Read<HoldDocument>(Path.Combine(hold, HoldDocument.FileNames.Hold));
        Assert.Single(document.Reconstruction.PhotoShapesOrEmpty);
        Assert.Equal(3500, document.Reconstruction.PhotoShapes![0].Camera.Fx);
        Assert.Contains("forme dalla foto", document.Reconstruction.DifferencesFrom(new ReconstructionSettings { GlossyFillEnabled = false }, false)[0], StringComparison.Ordinal);

        // Ricostruzione cambiata: il colore su selezione va riapplicato (export bloccato), poi riapplicato torna valido.
        WriteRecon(hold, 90);
        Assert.Equal(["r1"], PhotoTransfers.StaleSelectionColors(hold));
        (appearance, _) = PhotoTransfers.FinalAppearance(hold, false);
        Assert.Equal(["r1"], appearance.StaleColorTransfers);
        var reapplied = await PhotoTransfers.ReapplyAsync(session, hold, updateCameras: false, PhotoTransfers.ZonesBaseChoice.Auto, false, worker, default);
        Assert.Equal(["r1", "r2"], reapplied.Applied);
        Assert.Empty(PhotoTransfers.StaleSelectionColors(hold));

        // Eliminazione: forma (dai parametri) e colore.
        Assert.Equal((true, false), await PhotoTransfers.DeleteAsync(hold, "r3", false));
        Assert.Null(JsonFiles.Read<HoldDocument>(Path.Combine(hold, HoldDocument.FileNames.Hold)).Reconstruction.PhotoShapes);
        Assert.Equal((true, false), await PhotoTransfers.DeleteAsync(hold, "r1", false));
        Assert.Equal((false, false), await PhotoTransfers.DeleteAsync(hold, "r1", false));
    }

    [Fact]
    public async Task ZoneTransfersWriteZonesAndKeepManualEdits()
    {
        using var temp = new TempDirectory();
        var (session, hold) = Scene(temp);
        var worker = new FakePhotoWorker();
        var added = await PhotoTransfers.AddAsync(session, hold, new NewTransferRequest { PhotoId = "p1", Kind = "zona", Zone = "lucido", ContourPx = Square() }, true, worker, default);
        Assert.True(added.ZonesUpdated);
        var zones = HoldZones.Read(hold);
        Assert.Equal(ZonesState.Valid, zones.State);
        Assert.Equal(HoldZones.Sources.Photo, zones.Document!.Source);
        Assert.Equal(1, zones.Document.Labels[0]);
        Assert.Equal(0, zones.Document.Labels[1]);

        // Eliminato l'unico riporto, le zone tornano quelle di partenza (nessuna: finitura unica).
        var (_, zonesUpdated) = await PhotoTransfers.DeleteAsync(hold, "r1", true);
        Assert.True(zonesUpdated);
        Assert.Equal(ZonesState.None, HoldZones.Read(hold).State);

        // Zone ritoccate a mano: sono la base dei riporti successivi e non vengono toccate eliminando un riporto.
        var labels = new int[zones.Document.TriangleCount];
        labels[1] = 1;
        HoldZones.Save(hold, HoldZones.ReconFingerprint(hold), labels, HoldZones.Sources.Manual);
        await PhotoTransfers.AddAsync(session, hold, new NewTransferRequest { PhotoId = "p1", Kind = "zona", Zone = "lucido", ContourPx = Square() }, true, worker, default);
        zones = HoldZones.Read(hold);
        Assert.Equal(1, zones.Document!.Labels[0]);
        Assert.Equal(1, zones.Document.Labels[1]);
        HoldZones.Save(hold, HoldZones.ReconFingerprint(hold), zones.Document.Labels, HoldZones.Sources.Manual);
        var (_, untouched) = await PhotoTransfers.DeleteAsync(hold, "r2", true);
        Assert.False(untouched);
        Assert.Equal(1, HoldZones.Read(hold).Document!.Labels[0]);

        // Nuova ricostruzione e riapplica: zone ricalcolate sulla mesh nuova.
        await PhotoTransfers.AddAsync(session, hold, new NewTransferRequest { PhotoId = "p1", Kind = "zona", Zone = "lucido", ContourPx = Square() }, true, worker, default);
        WriteRecon(hold, 60);
        Assert.Equal(ZonesState.Stale, HoldZones.Read(hold).State);
        var result = await PhotoTransfers.ReapplyAsync(session, hold, true, PhotoTransfers.ZonesBaseChoice.Grip, true, worker, default);
        Assert.True(result.ZonesUpdated);
        zones = HoldZones.Read(hold);
        Assert.Equal(ZonesState.Valid, zones.State);
        Assert.Equal(1, zones.Document!.Labels[3]);
        Assert.Equal(0, zones.Document.Labels[1]);

        // Partenza ritoccata a mano, poi nuova ricostruzione e riapplica "auto": le etichette vecchie non valgono sui
        // triangoli nuovi, quindi la partenza è la proposta automatica sulla mesh nuova (non tutto grip).
        var manual = new int[zones.Document.TriangleCount];
        manual[1] = 1;
        HoldZones.Save(hold, HoldZones.ReconFingerprint(hold), manual, HoldZones.Sources.Manual);
        await PhotoTransfers.ReapplyAsync(session, hold, false, PhotoTransfers.ZonesBaseChoice.Auto, true, worker, default);
        var twoColors = ZoneTestMeshes.Dome(15, 6, 16, (p, _) => p.X > 0 ? ZoneTestMeshes.Srgb(230, 60, 40) : ZoneTestMeshes.Srgb(40, 80, 220));
        PlyWriter.Write(Path.Combine(hold, HoldDocument.FileNames.Recon), twoColors);
        var proposal = HoldZones.Propose(hold).Labels;
        Assert.NotNull(proposal);
        await PhotoTransfers.ReapplyAsync(session, hold, false, PhotoTransfers.ZonesBaseChoice.Auto, true, worker, default);
        zones = HoldZones.Read(hold);
        Assert.Equal(ZonesState.Valid, zones.State);
        for (var t = 0; t < proposal!.Length; t++)
        {
            Assert.Equal(t % 3 == 0 ? 1 : proposal[t], zones.Document!.Labels[t]);
        }
    }

    private static float ColorSpaceLinear(int srgb) => Raster.ColorSpace.SrgbByteToLinear((byte)srgb);
}
