using System.Globalization;
using System.Numerics;
using System.Text;
using System.Text.Json;
using HoldsSplitter.Core.Export;
using HoldsSplitter.Core.Geometry;
using HoldsSplitter.Core.Holds;
using HoldsSplitter.Core.Reconstruction;
using HoldsSplitter.Core.Sessions;
using SharpGLTF.Schema2;

namespace HoldsSplitter.Core.Tests;

/// <summary>
/// Modello sintetico analizzato, estratto e "ricostruito" dal finto worker, poi esportato una volta.
/// </summary>
public sealed class ReconstructedSyntheticFixture : IDisposable
{
    /// <summary>Esegue estrazione, ricostruzione finta ed export.</summary>
    public ReconstructedSyntheticFixture()
    {
        Analyzed = new AnalyzedSyntheticFixture();
        SessionPipeline.Extract(Analyzed.Session, null);
        Worker = new FakeWorker();
        (Outcomes, _) = SessionPipeline.ReconstructAsync(Analyzed.Session, null, Worker, TimeSpan.FromMinutes(1), 2).GetAwaiter().GetResult();
        TargetDirectory = Analyzed.Directory.File("holds-target");
        Export = SessionPipeline.Export(Analyzed.Session, TargetDirectory, includeToReview: true);
    }

    /// <summary>Modello analizzato.</summary>
    public AnalyzedSyntheticFixture Analyzed { get; }

    /// <summary>Finto worker usato.</summary>
    public FakeWorker Worker { get; }

    /// <summary>Esiti della ricostruzione.</summary>
    public IReadOnlyList<ReconstructionOutcome> Outcomes { get; }

    /// <summary>Cartella di destinazione dell'export.</summary>
    public string TargetDirectory { get; }

    /// <summary>Risultato dell'export.</summary>
    public ExportResult Export { get; }

    /// <summary>Documento di una presa.</summary>
    public HoldDocument Hold(int id) =>
        JsonFiles.Read<HoldDocument>(Path.Combine(Analyzed.Session.HoldsDirectory, id.ToString(CultureInfo.InvariantCulture), HoldDocument.FileNames.Hold));

    /// <inheritdoc />
    public void Dispose() => Analyzed.Dispose();
}

/// <summary>
/// Ricostruzione con worker finto (stato automatico) ed export (§6.8, §6.10, §5.3, §10.2).
/// </summary>
public sealed class ReconstructionExportTests(ReconstructedSyntheticFixture fixture) : IClassFixture<ReconstructedSyntheticFixture>
{
    private static JsonElement ReadGltfJson(string path)
    {
        var bytes = File.ReadAllBytes(path);
        Assert.Equal(0x46546C67u, BitConverter.ToUInt32(bytes, 0));
        Assert.Equal(2u, BitConverter.ToUInt32(bytes, 4));
        var length = (int)BitConverter.ToUInt32(bytes, 12);
        Assert.Equal(0x4E4F534Au, BitConverter.ToUInt32(bytes, 16));
        return JsonDocument.Parse(Encoding.UTF8.GetString(bytes, 20, length).TrimEnd(' ', '\0')).RootElement.Clone();
    }

    [Fact]
    public void ReconstructionAssignsStatusAndWritesParams()
    {
        Assert.Equal(fixture.Analyzed.Synthetic.ExpectedRegions, fixture.Outcomes.Count);
        Assert.Equal(StageState.Completed, fixture.Analyzed.Session.GetStage(Stages.Reconstruction).State);
        foreach (var outcome in fixture.Outcomes)
        {
            var hold = fixture.Hold(outcome.RegionId);
            var expected = hold.NoDataFraction > HoldReconstructor.MaxNoDataFraction || hold.TouchesBorder ? HoldStatus.ToReview : HoldStatus.Valid;
            Assert.Equal(expected, hold.Status);
            Assert.NotNull(hold.LastReconstruction);
            Assert.Equal(42, hold.LastReconstruction!.PeakMemoryMb);

            var directory = Path.Combine(fixture.Analyzed.Session.HoldsDirectory, outcome.RegionId.ToString(CultureInfo.InvariantCulture));
            var parameters = JsonDocument.Parse(File.ReadAllText(Path.Combine(directory, HoldDocument.FileNames.Params))).RootElement;
            Assert.Equal(outcome.RegionId, parameters.GetProperty("holdId").GetInt32());
            Assert.Equal(1.5, parameters.GetProperty("cutHeightMm").GetDouble());
            Assert.True(parameters.GetProperty("contour").GetArrayLength() > 0);
        }

        // La presa a cupola ha una zona mancante: oltre il 10% di celle senza dati, quindi da rivedere.
        Assert.Contains(fixture.Outcomes, outcome => outcome.Status == HoldStatus.Valid);
    }

    [Fact]
    public async Task StatusFollowsWorkerResults()
    {
        using var directory = new TempDirectory();
        var session = SessionPipeline.Analyze(AnalyzedSyntheticFixture.Request(fixture.Analyzed.GlbPath, directory.File("session")), directory.Path);
        SessionPipeline.Extract(session, null);
        var ids = session.Document.Stages.Count > 0
            ? JsonFiles.Read<HoldsSplitter.Core.Regions.RegionsDocument>(Path.Combine(session.AnalysisDirectory, "regions.json")).Regions.Select(region => region.Id).ToList()
            : [];
        Assert.Equal(5, ids.Count);

        // Una presa con stato scelto dall'utente lo conserva.
        var userHoldPath = Path.Combine(session.HoldsDirectory, ids[4].ToString(CultureInfo.InvariantCulture), HoldDocument.FileNames.Hold);
        var userHold = JsonFiles.Read<HoldDocument>(userHoldPath);
        userHold.Status = HoldStatus.Valid;
        userHold.StatusSetByUser = true;
        JsonFiles.WriteAtomic(userHoldPath, userHold);

        var worker = new FakeWorker();
        worker.Behaviors[ids[0]] = new FakeBehavior(ExitCode: 2, ChecksPassed: false);
        worker.Behaviors[ids[1]] = new FakeBehavior(ReconstructedAreaRatio: 0.3);
        worker.Behaviors[ids[2]] = new FakeBehavior(TimedOut: true);
        worker.Behaviors[ids[3]] = new FakeBehavior(ExitCode: 1, WriteMesh: false);
        worker.Behaviors[ids[4]] = new FakeBehavior(ReconstructedAreaRatio: 0.5);
        var (outcomes, skipped) = await SessionPipeline.ReconstructAsync(session, null, worker, TimeSpan.FromMinutes(1), 3);
        Assert.Empty(skipped);
        var byId = outcomes.ToDictionary(outcome => outcome.RegionId);
        Assert.Equal(HoldStatus.ToReview, byId[ids[0]].Status);
        Assert.Equal(HoldStatus.ToReview, byId[ids[1]].Status);
        Assert.Equal(HoldStatus.Failed, byId[ids[2]].Status);
        Assert.True(byId[ids[2]].Run.TimedOut);
        Assert.Equal(HoldStatus.Failed, byId[ids[3]].Status);
        Assert.Equal(HoldStatus.Valid, byId[ids[4]].Status);

        // Una presa scartata non viene ricostruita; --only su una regione inesistente viene segnalato.
        var discardedPath = Path.Combine(session.HoldsDirectory, ids[0].ToString(CultureInfo.InvariantCulture), HoldDocument.FileNames.Hold);
        var discarded = JsonFiles.Read<HoldDocument>(discardedPath);
        discarded.Status = HoldStatus.Discarded;
        discarded.StatusSetByUser = true;
        JsonFiles.WriteAtomic(discardedPath, discarded);
        var (again, skippedAgain) = await SessionPipeline.ReconstructAsync(session, [ids[0], 999], new FakeWorker(), TimeSpan.FromMinutes(1), 1);
        Assert.Empty(again);
        Assert.Equal(2, skippedAgain.Count);

        // Export: solo le valide, salvo richiesta esplicita.
        var target = directory.File("target");
        var export = SessionPipeline.Export(session, target, includeToReview: false);
        Assert.Equal([ids[4]], export.Exported.Select(entry => entry.HoldId));
        Assert.Equal(4, export.Skipped.Count);
    }

    [Fact]
    public void DecideStatusRules()
    {
        var hold = new HoldDocument();
        var ok = new ReconstructionRun { ExitCode = 0 };
        var metrics = new ReconstructionMetrics { ChecksPassed = true, ReconstructedAreaRatio = 0.05 };
        Assert.Equal(HoldStatus.Valid, HoldReconstructor.DecideStatus(hold, ok, metrics, true).Status);
        Assert.Equal(HoldStatus.Failed, HoldReconstructor.DecideStatus(hold, ok, metrics, false).Status);
        Assert.Equal(HoldStatus.Failed, HoldReconstructor.DecideStatus(hold, ok, null, true).Status);
        Assert.Equal(HoldStatus.Failed, HoldReconstructor.DecideStatus(hold, new ReconstructionRun { ExitCode = 3 }, metrics, true).Status);
        Assert.Equal(HoldStatus.ToReview, HoldReconstructor.DecideStatus(hold, new ReconstructionRun { ExitCode = 2 }, metrics, true).Status);
        Assert.Equal(HoldStatus.ToReview, HoldReconstructor.DecideStatus(hold, ok, new ReconstructionMetrics { ChecksPassed = true, ReconstructedAreaRatio = 0.16 }, true).Status);
        Assert.Equal(HoldStatus.ToReview, HoldReconstructor.DecideStatus(new HoldDocument { NoDataFraction = 0.2 }, ok, metrics, true).Status);
        Assert.Equal(HoldStatus.ToReview, HoldReconstructor.DecideStatus(new HoldDocument { TouchesBorder = true }, ok, metrics, true).Status);
    }

    [Theory]
    [InlineData("{\"progress\": 0.25, \"message\": \"Campionamento\"}", true, 0.25, "Campionamento")]
    [InlineData("{\"progress\": 1}", true, 1.0, "")]
    [InlineData("{\"altro\": 1}", false, 0.0, "")]
    [InlineData("testo libero", false, 0.0, "")]
    [InlineData("{non json", false, 0.0, "")]
    public void ParsesWorkerProgressLines(string line, bool parsed, double fraction, string message)
    {
        Assert.Equal(parsed, PythonWorkerLauncher.TryParseProgress(line, out var f, out var m));
        Assert.Equal(fraction, f);
        Assert.Equal(message, m);
    }

    [Fact]
    public void ExportFollowsConventions()
    {
        Assert.Equal(fixture.Outcomes.Count, fixture.Export.Exported.Count);
        foreach (var entry in fixture.Export.Exported)
        {
            var path = Path.Combine(entry.Folder, $"hold{entry.Number}.glb");
            Assert.True(File.Exists(path));
            Assert.Equal($"Hold{entry.Number}", Path.GetFileName(entry.Folder));
            Assert.Equal(["hold" + entry.Number + ".glb"], Directory.GetFiles(entry.Folder).Select(Path.GetFileName));

            var json = ReadGltfJson(path);
            Assert.Equal(1, json.GetProperty("meshes").GetArrayLength());
            var primitives = json.GetProperty("meshes")[0].GetProperty("primitives");
            Assert.Equal(1, primitives.GetArrayLength());
            var attributes = primitives[0].GetProperty("attributes");
            Assert.True(attributes.TryGetProperty("POSITION", out _));
            Assert.True(attributes.TryGetProperty("NORMAL", out _));
            Assert.True(attributes.TryGetProperty("COLOR_0", out _));
            Assert.False(json.TryGetProperty("textures", out _));
            Assert.False(json.TryGetProperty("images", out _));
            foreach (var node in json.GetProperty("nodes").EnumerateArray())
            {
                foreach (var name in new[] { "matrix", "translation", "rotation", "scale" })
                {
                    Assert.False(node.TryGetProperty(name, out _), $"il nodo ha '{name}'");
                }
            }

            var materials = json.GetProperty("materials");
            Assert.Equal(1, materials.GetArrayLength());
            var pbr = materials[0].GetProperty("pbrMetallicRoughness");
            Assert.Equal(0, pbr.GetProperty("metallicFactor").GetDouble());
            Assert.Equal(0.9, pbr.GetProperty("roughnessFactor").GetDouble(), 5);
            var baseColor = pbr.GetProperty("baseColorFactor").EnumerateArray().Select(value => value.GetDouble()).ToArray();
            Assert.Equal(new[] { 0.58, 0.02, 0.02, 1.0 }, baseColor.Select(value => Math.Round(value, 4)).ToArray());

            var model = ModelRoot.Load(path);
            var primitive = model.LogicalMeshes[0].Primitives[0];
            var positions = primitive.GetVertexAccessor("POSITION").AsVector3Array().ToArray();
            var normals = primitive.GetVertexAccessor("NORMAL").AsVector3Array().ToArray();
            var colorAccessor = primitive.GetVertexAccessor("COLOR_0");
            var colors = colorAccessor.Dimensions == DimensionType.VEC4
                ? colorAccessor.AsVector4Array().ToArray()
                : colorAccessor.AsVector3Array().Select(c => new Vector4(c, 1)).ToArray();
            Assert.All(colors, color => Assert.Equal(Vector4.One, color));
            var indices = primitive.GetIndices().Select(index => (int)index).ToArray();

            // Metri, base a Z = 0 come quota minima, mesh chiusa con volume positivo (normali verso l'esterno).
            Assert.Equal(0, positions.Min(p => p.Z), 6);
            var size = new Vector3(positions.Max(p => p.X) - positions.Min(p => p.X), positions.Max(p => p.Y) - positions.Min(p => p.Y), positions.Max(p => p.Z));
            Assert.InRange(size.X, 0.02, 0.1);
            Assert.InRange(size.Y, 0.02, 0.1);
            Assert.InRange(size.Z, 0.01, 0.03);
            Assert.True(MeshChecks.IsClosedAndConsistent(indices));
            var flat = positions.SelectMany(p => new[] { p.X, p.Y, p.Z }).ToArray();
            Assert.True(MeshChecks.SignedVolume(flat, indices) > 0);

            // Origine al centro dell'ingombro in pianta.
            Assert.InRange((positions.Min(p => p.X) + positions.Max(p => p.X)) / 2, -0.003, 0.003);
            Assert.InRange((positions.Min(p => p.Y) + positions.Max(p => p.Y)) / 2, -0.003, 0.003);

            // Normali verso l'esterno: sulla faccia superiore puntano verso +Z.
            var topIndex = Array.IndexOf(positions, positions.MaxBy(p => p.Z));
            Assert.True(normals[topIndex].Z > 0);
            Assert.True(entry.Warnings.Count > 0, "un prisma finto ha meno di 15.000 triangoli: atteso un avviso");
        }

        var exportJson = JsonFiles.Read<ExportDocument>(Path.Combine(fixture.Analyzed.Session.Directory, "export.json"));
        Assert.True(exportJson.Entries.Count >= fixture.Export.Exported.Count);
        Assert.False(Directory.EnumerateFiles(fixture.Analyzed.Session.HoldsDirectory, "export.glb", SearchOption.AllDirectories).Any());
    }

    [Fact]
    public void ExportedLShapeIsNotMirrored()
    {
        var entry = fixture.Export.Exported.Single(e => fixture.Analyzed.SyntheticIndexOf(fixture.Hold(e.HoldId)) == AnalyzedSyntheticFixture.LShapeIndex);
        var model = ModelRoot.Load(Path.Combine(entry.Folder, $"hold{entry.Number}.glb"));
        var points = model.LogicalMeshes[0].Primitives[0].GetVertexAccessor("POSITION").AsVector3Array()
            .Where(p => p.Z > 0.010)
            .Select(p => (X: (double)p.X * 1000, Y: (double)p.Y * 1000))
            .ToList();

        // I vertici del prisma stanno sugli spigoli delle celle: si rasterizza l'interno delle celle.
        var filled = new List<(double X, double Y)>();
        var cells = points.Select(p => ((int)Math.Round(p.X / 2), (int)Math.Round(p.Y / 2))).ToHashSet();
        foreach (var (i, j) in cells)
        {
            if (cells.Contains((i + 1, j)) && cells.Contains((i, j + 1)) && cells.Contains((i + 1, j + 1)))
            {
                for (var dx = 0.25; dx < 2; dx += 0.5)
                {
                    for (var dy = 0.25; dy < 2; dy += 0.5)
                    {
                        filled.Add((i * 2 + dx, j * 2 + dy));
                    }
                }
            }
        }

        var reference = ShapeAssertions.SyntheticLFootprint(fixture.Analyzed.Synthetic.Holds[AnalyzedSyntheticFixture.LShapeIndex], 3);
        var direct = ShapeAssertions.BestIou(filled, reference, mirror: false);
        var mirrored = ShapeAssertions.BestIou(filled, reference, mirror: true);
        Assert.True(direct > 0.7, $"sovrapposizione con la L vera {direct:0.00}");
        Assert.True(direct > mirrored + 0.15, $"la L esportata risulta specchiata: diretta {direct:0.00}, specchiata {mirrored:0.00}");
    }

    [Fact]
    public void NumberingNeverOverwrites()
    {
        using var directory = new TempDirectory();
        var target = directory.File("Holds");
        Directory.CreateDirectory(Path.Combine(target, "Hold3"));
        Directory.CreateDirectory(Path.Combine(target, "Hold7"));
        File.WriteAllText(Path.Combine(target, "Hold7", "hold7.glb"), "esistente");
        Directory.CreateDirectory(Path.Combine(target, "Holdx"));
        Directory.CreateDirectory(Path.Combine(target, "Hold12b"));
        File.WriteAllText(Path.Combine(target, "Hold20"), "un file, non una cartella");
        Assert.Equal(8, HoldExporter.NextHoldNumber(target));

        var regions = JsonFiles.Read<HoldsSplitter.Core.Regions.RegionsDocument>(Path.Combine(fixture.Analyzed.Session.AnalysisDirectory, "regions.json"));
        var first = HoldExporter.Export(fixture.Analyzed.Session.Directory, regions, target, includeToReview: true);
        Assert.Equal(Enumerable.Range(8, first.Exported.Count), first.Exported.Select(entry => entry.Number));
        var second = HoldExporter.Export(fixture.Analyzed.Session.Directory, regions, target, includeToReview: true);
        Assert.Equal(Enumerable.Range(8 + first.Exported.Count, second.Exported.Count), second.Exported.Select(entry => entry.Number));
        Assert.Equal("esistente", File.ReadAllText(Path.Combine(target, "Hold7", "hold7.glb")));
        Assert.Empty(Directory.GetFiles(Path.Combine(target, "Hold3")));
    }

    [Fact]
    public void VerifyRejectsOpenMeshes()
    {
        using var directory = new TempDirectory();
        var mesh = PrismBuilder.Build([(0, 0), (1, 0)], 10, -10, -5, 8, [100, 100, 100]);
        var open = new Ply.PlyMesh { Positions = mesh.Positions, Colors = mesh.Colors, Triangles = mesh.Triangles[..^3] };
        var path = directory.File("open.glb");
        HoldExporter.WriteGlb(path, open, Vector4.One, "aperta");
        var (errors, _, _, _) = HoldExporter.Verify(path, 30_000);
        Assert.NotEmpty(errors);

        var closedPath = directory.File("closed.glb");
        HoldExporter.WriteGlb(closedPath, mesh, Vector4.One, "chiusa");
        var (closedErrors, warnings, size, triangles) = HoldExporter.Verify(closedPath, 30_000);
        Assert.Empty(closedErrors);
        Assert.NotEmpty(warnings);
        Assert.Equal(mesh.TriangleCount, triangles);
        Assert.Equal(0.02, size[0], 6);
        Assert.Equal(0.01, size[1], 6);
        Assert.Equal(0.008, size[2], 6);
    }
}
