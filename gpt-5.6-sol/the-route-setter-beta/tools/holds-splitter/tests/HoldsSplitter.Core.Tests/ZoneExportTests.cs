using System.Globalization;
using System.Numerics;
using System.Text;
using System.Text.Json;
using HoldsSplitter.Core.Export;
using HoldsSplitter.Core.Geometry;
using HoldsSplitter.Core.Holds;
using HoldsSplitter.Core.Ply;
using HoldsSplitter.Core.Reconstruction;
using HoldsSplitter.Core.Regions;
using HoldsSplitter.Core.Sessions;
using HoldsSplitter.Core.Zones;
using SharpGLTF.Schema2;
using Xunit.Abstractions;

namespace HoldsSplitter.Core.Tests;

/// <summary>
/// Modello sintetico analizzato, estratto e ricostruito dal finto worker con il trasferimento dei colori di scansione,
/// in una sessione con le prese lucide attive.
/// </summary>
public sealed class ZonesFixture : IDisposable
{
    /// <summary>Esegue analisi, estrazione e ricostruzione finta.</summary>
    public ZonesFixture()
    {
        Analyzed = new AnalyzedSyntheticFixture();
        SessionPipeline.Extract(Analyzed.Session, null);
        Worker = new FakeWorker { TransferScanColors = true };
        SessionPipeline.ReconstructAsync(Analyzed.Session, null, Worker, TimeSpan.FromMinutes(1), 2).GetAwaiter().GetResult();
        Analyzed.Session.Document.User.HasGlossyHolds = true;
        Analyzed.Session.Save();
        Regions = JsonFiles.Read<RegionsDocument>(Path.Combine(Analyzed.Session.AnalysisDirectory, RegionWorkspace.RegionsFile));
    }

    /// <summary>Modello analizzato.</summary>
    public AnalyzedSyntheticFixture Analyzed { get; }

    /// <summary>Finto worker con trasferimento dei colori.</summary>
    public FakeWorker Worker { get; }

    /// <summary>Regioni attuali.</summary>
    public RegionsDocument Regions { get; }

    /// <summary>Cartella di una presa.</summary>
    public string Directory(int id) => HoldCatalog.HoldDirectory(Analyzed.Session.Directory, id);

    /// <summary>Identificativo della presa corrispondente alla presa sintetica di indice <paramref name="syntheticIndex"/>.</summary>
    public int IdOf(int syntheticIndex) => Regions.Regions
        .Single(region => Analyzed.SyntheticIndexOf(JsonFiles.Read<HoldDocument>(Path.Combine(Directory(region.Id), HoldDocument.FileNames.Hold))) == syntheticIndex)
        .Id;

    /// <inheritdoc />
    public void Dispose() => Analyzed.Dispose();
}

/// <summary>
/// Zone sul modello sintetico (§6.9, §10.2 "Zone" ed "Export"): proposta sulla presa a due colori e non sulle prese a
/// colore unico; ordine dei triangoli di <c>view.glb</c>; salvataggio, zone non più valide dopo una nuova ricostruzione,
/// anteprima da rigenerare; export con due primitive e due materiali.
/// </summary>
public sealed class ZoneExportTests(ZonesFixture fixture, ITestOutputHelper output) : IClassFixture<ZonesFixture>
{
    private const int Hemisphere = 0;
    private const int TwoColorBox = 1;
    private const int LShape = 2;
    private const int TouchingPair = 3;

    [Fact]
    public void ProposalOnTheTwoColorHoldOnly()
    {
        foreach (var index in new[] { Hemisphere, TwoColorBox, LShape })
        {
            var proposal = HoldZones.Propose(fixture.Directory(fixture.IdOf(index)));
            output.WriteLine($"presa sintetica {index}: proposta={proposal.Proposed} separazione={proposal.Separation} valle={proposal.ValleyRatio} quote={string.Join("/", proposal.AreaFractions)} — {proposal.Message}");
            Assert.Equal(index == TwoColorBox, proposal.Proposed);
        }

        // Parallelepipedo: ripiano rosso vivo e fianchi rosso scuro; il lucido proposto è il più scuro, cioè i fianchi.
        var box = HoldZones.Propose(fixture.Directory(fixture.IdOf(TwoColorBox)));
        var mesh = PlyReader.Read(Path.Combine(fixture.Directory(fixture.IdOf(TwoColorBox)), HoldDocument.FileNames.Recon));
        var topCenter = Enumerable.Range(0, mesh.TriangleCount).First(t =>
        {
            var v = mesh.Triangles[t * 3];
            return mesh.Positions[v * 3 + 2] > 20 && Math.Abs(mesh.Positions[v * 3]) < 4 && Math.Abs(mesh.Positions[v * 3 + 1]) < 4;
        });
        Assert.Equal(0, box.Labels![topCenter]);
        Assert.True(box.CentersLab[1][0] < box.CentersLab[0][0]);
        // Le quote che decidono la proposta sono sulla superficie misurata; sul prisma del finto worker le pareti
        // verticali (con la base ricostruita) seguono le etichette vicine e restano fuori dal conteggio.
        Assert.All(box.SampleFractions, fraction => Assert.True(fraction >= 0.10));
        Assert.Equal(1, box.AreaFractions.Sum(), 3);
    }

    [Fact]
    public void ViewModelKeepsTriangleOrderAndCount()
    {
        var directory = fixture.Directory(fixture.IdOf(TwoColorBox));
        var recon = PlyReader.Read(Path.Combine(directory, HoldDocument.FileNames.Recon));
        var view = HoldCatalog.EnsureView(directory)!;
        var model = ModelRoot.Load(view);
        var primitive = Assert.Single(Assert.Single(model.LogicalMeshes).Primitives);
        var indices = primitive.GetIndices().Select(index => (int)index).ToArray();
        var positions = primitive.GetVertexAccessor("POSITION").AsVector3Array();

        // Stesso numero di triangoli e stessi vertici, nello stesso ordine: il triangolo i del visualizzatore è
        // l'etichetta i di zones.json.
        Assert.Equal(recon.TriangleCount * 3, indices.Length);
        for (var k = 0; k < indices.Length; k++)
        {
            var reconVertex = recon.Triangles[k];
            var viewVertex = positions[indices[k]];
            Assert.Equal(recon.Positions[reconVertex * 3] / 1000, viewVertex.X, 6);
            Assert.Equal(recon.Positions[reconVertex * 3 + 1] / 1000, viewVertex.Y, 6);
            Assert.Equal(recon.Positions[reconVertex * 3 + 2] / 1000, viewVertex.Z, 6);
        }

        Assert.Equal(recon.Triangles, indices);
    }

    [Fact]
    public void SaveRejectsWrongInput()
    {
        var directory = fixture.Directory(fixture.IdOf(Hemisphere));
        var fingerprint = HoldZones.ReconFingerprint(directory)!;
        var triangles = PlyReader.Read(Path.Combine(directory, HoldDocument.FileNames.Recon)).TriangleCount;
        Assert.Throws<InvalidOperationException>(() => HoldZones.Save(directory, "0000", new int[triangles]));
        Assert.Throws<ArgumentException>(() => HoldZones.Save(directory, fingerprint, new int[triangles - 1]));
        var invalid = new int[triangles];
        invalid[3] = 2;
        Assert.Throws<ArgumentException>(() => HoldZones.Save(directory, fingerprint, invalid));
        Assert.Equal(ZonesState.None, HoldZones.Read(directory).State);
    }

    [Fact]
    public async Task ZonesLifecycleAndTwoMaterialExport()
    {
        var session = fixture.Analyzed.Session;
        var boxId = fixture.IdOf(TwoColorBox);
        var boxDirectory = fixture.Directory(boxId);
        var boxRegion = fixture.Regions.Regions.Single(region => region.Id == boxId);
        MarkValid(boxDirectory);

        // Prima delle zone: anteprima a finitura unica aggiornata.
        HoldCatalog.SavePreview(boxDirectory, HoldReviewTests.PreviewPng(transparentBackground: true), glossyEnabled: true);
        Assert.True(HoldCatalog.Describe(session.Directory, boxRegion, glossyEnabled: true).HasPreview);

        // Salvataggio della proposta: l'anteprima non è più aggiornata, le zone sono usate.
        var proposal = HoldZones.Propose(boxDirectory);
        var saved = HoldZones.Save(boxDirectory, HoldZones.ReconFingerprint(boxDirectory), proposal.Labels, HoldZones.Sources.Proposal);
        Assert.Equal(HoldZones.Sources.Proposal, saved.Source);
        var summary = HoldCatalog.Describe(session.Directory, boxRegion, glossyEnabled: true);
        Assert.False(summary.HasPreview);
        Assert.True(summary.Zones!.Used);
        Assert.Equal(ZonesState.Valid, summary.Zones.State);
        Assert.True(summary.Exportable);

        // Con le prese lucide disattivate le zone restano su disco ma non si usano: vale l'anteprima a finitura unica.
        var withoutGlossy = HoldCatalog.Describe(session.Directory, boxRegion, glossyEnabled: false);
        Assert.False(withoutGlossy.Zones!.Used);
        Assert.True(withoutGlossy.HasPreview);
        HoldCatalog.SavePreview(boxDirectory, HoldReviewTests.PreviewPng(transparentBackground: true), glossyEnabled: true);
        Assert.True(HoldCatalog.Describe(session.Directory, boxRegion, glossyEnabled: true).HasPreview);
        Assert.False(HoldCatalog.Describe(session.Directory, boxRegion, glossyEnabled: false).HasPreview);

        // Forma a L tutta lucida: una sola primitiva con il materiale lucido.
        var lId = fixture.IdOf(LShape);
        var lDirectory = fixture.Directory(lId);
        MarkValid(lDirectory);
        var lTriangles = PlyReader.Read(Path.Combine(lDirectory, HoldDocument.FileNames.Recon)).TriangleCount;
        HoldZones.Save(lDirectory, HoldZones.ReconFingerprint(lDirectory), Enumerable.Repeat(1, lTriangles).ToArray());

        // Export dalla sessione (come la riga di comando): prese lucide attive.
        var target = fixture.Analyzed.Directory.File("export-zone");
        var result = SessionPipeline.Export(session, target, includeToReview: true);
        var boxEntry = result.Exported.Single(entry => entry.HoldId == boxId);
        Assert.Equal(HoldExporter.Finishes.Zones, boxEntry.Finish);
        Assert.Equal(["grip", "lucido"], boxEntry.Materials.Select(material => material.Name));
        Assert.NotNull(boxEntry.Preview);
        VerifyTwoMaterialGlb(Path.Combine(boxEntry.Folder, $"hold{boxEntry.Number}.glb"), boxDirectory, saved.Labels);

        var lEntry = result.Exported.Single(entry => entry.HoldId == lId);
        var lModel = ModelRoot.Load(Path.Combine(lEntry.Folder, $"hold{lEntry.Number}.glb"));
        var lPrimitive = Assert.Single(lModel.LogicalMeshes[0].Primitives);
        Assert.Equal("lucido", lPrimitive.Material.Name);
        Assert.Equal(0.25f, lPrimitive.Material.FindChannel("MetallicRoughness")!.Value.GetFactor("RoughnessFactor"), 5);
        Assert.Single(lModel.LogicalMaterials);

        // Prese lucide disattivate: tutto a finitura unica, zone ignorate ma conservate.
        session.Document.User.HasGlossyHolds = false;
        session.Save();
        try
        {
            var single = SessionPipeline.Export(session, fixture.Analyzed.Directory.File("export-unica"), includeToReview: true);
            var singleBox = single.Exported.Single(entry => entry.HoldId == boxId);
            Assert.Equal(HoldExporter.Finishes.Single, singleBox.Finish);
            var singleModel = ModelRoot.Load(Path.Combine(singleBox.Folder, $"hold{singleBox.Number}.glb"));
            Assert.Single(singleModel.LogicalMeshes[0].Primitives);
            Assert.Equal(0.9f, singleModel.LogicalMaterials[0].FindChannel("MetallicRoughness")!.Value.GetFactor("RoughnessFactor"), 5);
            Assert.True(File.Exists(Path.Combine(boxDirectory, HoldZones.FileName)));
        }
        finally
        {
            session.Document.User.HasGlossyHolds = true;
            session.Save();
        }

        // Coppia a contatto: zone salvate, poi nuova ricostruzione (colori diversi, quindi recon.ply diverso): le zone
        // non valgono più. Si usa una presa diversa dal parallelepipedo, che gli altri test leggono.
        var pairId = fixture.IdOf(TouchingPair);
        var pairDirectory = fixture.Directory(pairId);
        var pairRegion = fixture.Regions.Regions.Single(region => region.Id == pairId);
        var pairTriangles = PlyReader.Read(Path.Combine(pairDirectory, HoldDocument.FileNames.Recon)).TriangleCount;
        var pairLabels = Enumerable.Range(0, pairTriangles).Select(t => t % 2).ToArray();
        var pairSaved = HoldZones.Save(pairDirectory, HoldZones.ReconFingerprint(pairDirectory), pairLabels);
        var stale = await HoldReconstructor.ReconstructOneAsync(session.Directory, pairId, new FakeWorker(), TimeSpan.FromMinutes(1), null, CancellationToken.None);
        Assert.NotNull(stale.Metrics);
        MarkValid(pairDirectory);
        Assert.Equal(ZonesState.Stale, HoldZones.Read(pairDirectory).State);
        var staleSummary = HoldCatalog.Describe(session.Directory, pairRegion, glossyEnabled: true);
        Assert.Equal(ZonesState.Stale, staleSummary.Zones!.State);
        Assert.False(staleSummary.Zones.Used);
        Assert.False(staleSummary.Exportable);
        Assert.True(HoldCatalog.Describe(session.Directory, pairRegion, glossyEnabled: false).Exportable);
        Assert.Throws<InvalidOperationException>(() => HoldZones.Save(pairDirectory, pairSaved.ReconFingerprint, pairSaved.Labels));

        // L'export non la usa in silenzio: la esclude con il motivo, finché le zone non sono rifatte o rimosse.
        var excluded = SessionPipeline.Export(session, fixture.Analyzed.Directory.File("export-esclusa"), includeToReview: true);
        Assert.DoesNotContain(excluded.Exported, entry => entry.HoldId == pairId);
        Assert.Contains(excluded.Skipped, text => text.StartsWith($"{pairId}:", StringComparison.Ordinal) && text.Contains("non più valide", StringComparison.Ordinal));
        Assert.True(HoldZones.Delete(pairDirectory));
        var afterDelete = SessionPipeline.Export(session, fixture.Analyzed.Directory.File("export-rimosse"), includeToReview: true);
        Assert.Equal(HoldExporter.Finishes.Single, afterDelete.Exported.Single(entry => entry.HoldId == pairId).Finish);
    }

    [Fact]
    public void TwoMaterialExportWithGlossySmoothing()
    {
        // Cupola con zona mancante (usata solo da questo test): lucido sopra metà altezza, levigatura 15 passate.
        var session = fixture.Analyzed.Session;
        var id = fixture.IdOf(DomeWithHole);
        var directory = fixture.Directory(id);
        MarkValid(directory);
        var reconPath = Path.Combine(directory, HoldDocument.FileNames.Recon);
        var recon = PlyReader.Read(reconPath);
        var top = Enumerable.Range(0, recon.VertexCount).Max(v => recon.Positions[v * 3 + 2]);

        // Il prisma del finto worker ha il ripiano piatto e regolare, su cui la levigatura non ha nulla da fare: il
        // ripiano diventa rumoroso (±0,8 mm), come la parte lucida di una scansione, prima di disegnare le zone.
        for (var v = 0; v < recon.VertexCount; v++)
        {
            if (recon.Positions[v * 3 + 2] == top)
            {
                recon.Positions[v * 3 + 2] = top + ((v * 37 % 11) - 5) / 5f * 0.8f;
            }
        }

        PlyWriter.Write(reconPath, recon);
        recon = PlyReader.Read(reconPath);
        var reconBytes = File.ReadAllBytes(reconPath);
        var labels = ZoneTestMeshes.TruthLabels(recon, p => p.Z > top / 2);
        Assert.Contains(1, labels);
        Assert.Contains(0, labels);
        var plain = HoldZones.Save(directory, HoldZones.ReconFingerprint(directory), labels);
        Assert.Throws<ArgumentException>(() => HoldZones.Save(directory, HoldZones.ReconFingerprint(directory), labels, null, 101));
        Assert.Throws<ArgumentException>(() => HoldZones.Save(directory, HoldZones.ReconFingerprint(directory), labels, null, 5, "media"));
        var strongDocument = HoldZones.Save(directory, HoldZones.ReconFingerprint(directory), labels, null, 15, ZoneSmoothing.Strengths.Strong);
        Assert.Equal(ZoneSmoothing.Strengths.Strong, strongDocument.GlossySmoothingStrength);
        var saved = HoldZones.Save(directory, HoldZones.ReconFingerprint(directory), labels, null, 15);
        Assert.Equal(15, saved.GlossySmoothingIterations);
        Assert.Equal(ZoneSmoothing.Strengths.Normal, saved.GlossySmoothingStrength);
        Assert.NotEqual(plain.Revision, saved.Revision);
        Assert.NotEqual(strongDocument.Revision, saved.Revision);
        Assert.Equal(15, HoldCatalog.Describe(session.Directory, fixture.Regions.Regions.Single(region => region.Id == id), glossyEnabled: true).Zones!.GlossySmoothingIterations);

        var result = SessionPipeline.Export(session, fixture.Analyzed.Directory.File("export-levigata"), includeToReview: true);
        var entry = result.Exported.Single(item => item.HoldId == id);
        Assert.Equal(HoldExporter.Finishes.Zones, entry.Finish);
        Assert.Equal(15, entry.GlossySmoothingIterations);
        Assert.Equal(ZoneSmoothing.Strengths.Normal, entry.GlossySmoothingStrength);

        // recon.ply non cambia: le zone restano valide.
        Assert.Equal(reconBytes, File.ReadAllBytes(reconPath));
        Assert.Equal(ZonesState.Valid, HoldZones.Read(directory).State);

        // Il GLB contiene la mesh levigata: grip identico a recon.ply, lucido spostato, base a Z = 0, chiusa.
        var model = ModelRoot.Load(Path.Combine(entry.Folder, $"hold{entry.Number}.glb"));
        var primitives = model.LogicalMeshes[0].Primitives;
        Assert.Equal(2, primitives.Count);
        var expected = ZoneSmoothing.Smooth(recon, labels, 15);
        static HashSet<Vector3> Meters(PlyMesh mesh) => Enumerable.Range(0, mesh.VertexCount)
            .Select(v => new Vector3(
                (float)(mesh.Positions[v * 3] * HoldViewFrame.MetersPerMillimeter),
                (float)(mesh.Positions[v * 3 + 1] * HoldViewFrame.MetersPerMillimeter),
                (float)(mesh.Positions[v * 3 + 2] * HoldViewFrame.MetersPerMillimeter)))
            .ToHashSet();
        var reconPositions = Meters(recon);
        var expectedPositions = Meters(expected);
        var grip = primitives[0].GetVertexAccessor("POSITION").AsVector3Array().ToArray();
        var glossy = primitives[1].GetVertexAccessor("POSITION").AsVector3Array().ToArray();
        Assert.All(grip, p => Assert.Contains(p, reconPositions));
        Assert.All(glossy, p => Assert.Contains(p, expectedPositions));
        var moved = glossy.Count(p => !reconPositions.Contains(p));
        output.WriteLine($"vertici lucidi spostati dalla levigatura: {moved} di {glossy.Length}");
        Assert.True(moved > 0);
        Assert.Equal(0, grip.Concat(glossy).Min(p => p.Z), 6);
        Assert.Empty(HoldExporter.Verify(Path.Combine(entry.Folder, $"hold{entry.Number}.glb"), 30_000).Errors);

        // Prese lucide disattivate: nessuna levigatura, GLB a finitura unica con la geometria di recon.ply.
        session.Document.User.HasGlossyHolds = false;
        session.Save();
        try
        {
            var single = SessionPipeline.Export(session, fixture.Analyzed.Directory.File("export-levigata-unica"), includeToReview: true);
            var singleEntry = single.Exported.Single(item => item.HoldId == id);
            Assert.Equal(0, singleEntry.GlossySmoothingIterations);
            var singleModel = ModelRoot.Load(Path.Combine(singleEntry.Folder, $"hold{singleEntry.Number}.glb"));
            Assert.All(Assert.Single(singleModel.LogicalMeshes[0].Primitives).GetVertexAccessor("POSITION").AsVector3Array(), p => Assert.Contains(p, reconPositions));
        }
        finally
        {
            session.Document.User.HasGlossyHolds = true;
            session.Save();
        }
    }

    private const int DomeWithHole = 4;

    private static void MarkValid(string directory)
    {
        var path = Path.Combine(directory, HoldDocument.FileNames.Hold);
        var hold = JsonFiles.Read<HoldDocument>(path);
        hold.Status = HoldStatus.Valid;
        hold.StatusSetByUser = true;
        JsonFiles.WriteAtomic(path, hold);
    }

    /// <summary>Rilettura del GLB a due materiali: §5.3 e §6.10.</summary>
    private void VerifyTwoMaterialGlb(string path, string holdDirectory, int[] labels)
    {
        var recon = PlyReader.Read(Path.Combine(holdDirectory, HoldDocument.FileNames.Recon));
        var model = ModelRoot.Load(path);
        var mesh = Assert.Single(model.LogicalMeshes);
        Assert.Equal(2, mesh.Primitives.Count);
        Assert.Equal(2, model.LogicalMaterials.Count);
        Assert.Single(model.LogicalNodes);
        Assert.Equal(Matrix4x4.Identity, model.LogicalNodes[0].LocalMatrix);

        var means = ZoneMeshTools.ZoneMeanColors(recon, labels);
        var expected = new[] { (Name: "grip", Roughness: 0.9f, Color: means[0]!.Value), (Name: "lucido", Roughness: 0.25f, Color: means[1]!.Value * 0.85f) };
        var allPositions = new List<float>();
        var allIndices = new List<int>();
        var byPosition = new Dictionary<Vector3, List<(int Primitive, Vector3 Normal)>>();
        var triangleCounts = new int[2];
        for (var p = 0; p < 2; p++)
        {
            var primitive = mesh.Primitives[p];
            Assert.Equal(expected[p].Name, primitive.Material.Name);
            var channel = primitive.Material.FindChannel("MetallicRoughness")!.Value;
            Assert.Equal(0f, channel.GetFactor("MetallicFactor"));
            Assert.Equal(expected[p].Roughness, channel.GetFactor("RoughnessFactor"), 5);
            var color = primitive.Material.FindChannel("BaseColor")!.Value.Color;
            Assert.Equal(expected[p].Color.X, color.X, 4);
            Assert.Equal(expected[p].Color.Y, color.Y, 4);
            Assert.Equal(expected[p].Color.Z, color.Z, 4);
            Assert.Equal(1f, color.W);

            var positions = primitive.GetVertexAccessor("POSITION").AsVector3Array().ToArray();
            var normals = primitive.GetVertexAccessor("NORMAL").AsVector3Array().ToArray();
            var colors = primitive.GetVertexAccessor("COLOR_0").AsVector4Array().ToArray();
            Assert.All(colors, c => Assert.Equal(Vector4.One, c));
            var indices = primitive.GetIndices().Select(index => (int)index).ToArray();
            triangleCounts[p] = indices.Length / 3;
            var offset = allPositions.Count / 3;
            allPositions.AddRange(positions.SelectMany(v => new[] { v.X, v.Y, v.Z }));
            allIndices.AddRange(indices.Select(index => index + offset));
            for (var v = 0; v < positions.Length; v++)
            {
                if (!byPosition.TryGetValue(positions[v], out var list))
                {
                    byPosition[positions[v]] = list = [];
                }

                list.Add((p, normals[v]));
            }
        }

        // Triangoli divisi secondo le etichette, senza perderne.
        Assert.Equal(labels.Count(label => label == 0), triangleCounts[0]);
        Assert.Equal(labels.Count(label => label == 1), triangleCounts[1]);
        Assert.Equal(recon.TriangleCount, triangleCounts.Sum());

        // Vertici duplicati lungo il confine, con la stessa normale nelle due primitive.
        var shared = byPosition.Values.Where(list => list.Select(item => item.Primitive).Distinct().Count() == 2).ToList();
        Assert.NotEmpty(shared);
        Assert.All(shared, list => Assert.True(Vector3.Distance(list[0].Normal, list[1].Normal) < 1e-5, "normali diverse sul confine"));

        // Mesh complessivamente chiusa (vertici saldati per posizione), volume positivo, base a Z = 0.
        var welded = new Dictionary<(float, float, float), int>();
        var remapped = allIndices.Select(index =>
        {
            var key = (allPositions[index * 3], allPositions[index * 3 + 1], allPositions[index * 3 + 2]);
            if (!welded.TryGetValue(key, out var id))
            {
                welded[key] = id = welded.Count;
            }

            return id;
        }).ToArray();
        Assert.True(MeshChecks.IsClosedAndConsistent(remapped));
        Assert.True(MeshChecks.SignedVolume(allPositions, allIndices) > 0);
        Assert.Equal(0, Enumerable.Range(0, allPositions.Count / 3).Min(v => allPositions[v * 3 + 2]), 6);

        // Il blocco JSON del file contiene i fattori del §5.3.
        var bytes = File.ReadAllBytes(path);
        var json = JsonDocument.Parse(Encoding.UTF8.GetString(bytes, 20, (int)BitConverter.ToUInt32(bytes, 12)).TrimEnd(' ', '\0')).RootElement;
        var materials = json.GetProperty("materials");
        Assert.Equal(0.9, materials[0].GetProperty("pbrMetallicRoughness").GetProperty("roughnessFactor").GetDouble(), 5);
        Assert.Equal(0.25, materials[1].GetProperty("pbrMetallicRoughness").GetProperty("roughnessFactor").GetDouble(), 5);
        Assert.False(json.TryGetProperty("textures", out _));
        output.WriteLine(string.Create(CultureInfo.InvariantCulture,
            $"GLB a due materiali: {triangleCounts[0]} + {triangleCounts[1]} triangoli, {shared.Count} vertici di confine duplicati"));
    }
}
