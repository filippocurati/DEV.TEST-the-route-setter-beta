using System.Globalization;
using HoldsSplitter.Core.Holds;
using HoldsSplitter.Core.Ply;
using HoldsSplitter.Core.Regions;
using HoldsSplitter.Core.Sessions;

namespace HoldsSplitter.Core.Tests;

/// <summary>
/// Estrazione delle prese (§6.7, §10.2): regioni giuste, riferimento della presa, forma a L non specchiata,
/// estrazione ripetuta solo per le regioni cambiate.
/// </summary>
public sealed class ExtractionTests(AnalyzedSyntheticFixture fixture) : IClassFixture<AnalyzedSyntheticFixture>
{
    // xunit crea un'istanza per test: il risultato della prima estrazione va conservato per fixture.
    private static readonly System.Runtime.CompilerServices.ConditionalWeakTable<AnalyzedSyntheticFixture, IReadOnlyList<ExtractionResult>> FirstExtraction = new();

    private IReadOnlyList<ExtractionResult> ExtractAll()
    {
        lock (FirstExtraction)
        {
            if (!FirstExtraction.TryGetValue(fixture, out var results))
            {
                results = SessionPipeline.Extract(fixture.Session, null);
                FirstExtraction.Add(fixture, results);
            }

            return results;
        }
    }

    private (HoldDocument Hold, PlyMesh Raw) LoadHold(int id)
    {
        var directory = Path.Combine(fixture.Session.HoldsDirectory, id.ToString(CultureInfo.InvariantCulture));
        return (JsonFiles.Read<HoldDocument>(Path.Combine(directory, HoldDocument.FileNames.Hold)), PlyReader.Read(Path.Combine(directory, HoldDocument.FileNames.Raw)));
    }

    private int HoldIndexOf(HoldDocument hold) => fixture.SyntheticIndexOf(hold);

    [Fact]
    public void TrianglesEndUpInTheRightRegion()
    {
        var results = ExtractAll();
        Assert.Equal(fixture.Synthetic.ExpectedRegions, results.Count);
        var seen = new HashSet<int>();
        foreach (var result in results)
        {
            Assert.True(result.Extracted);
            var (hold, raw) = LoadHold(result.RegionId);
            Assert.Equal(result.Triangles, raw.TriangleCount);
            Assert.True(raw.TriangleCount > 1000);
            var index = HoldIndexOf(hold);
            Assert.True(seen.Add(index), "due regioni sulla stessa presa");
            var synthetic = fixture.Synthetic.Holds[index];
            var high = 0;
            for (var v = 0; v < raw.VertexCount; v++)
            {
                var z = raw.Positions[v * 3 + 2];
                Assert.True(z > -2, "vertice sotto il limite di −2 mm");
                if (z < 6)
                {
                    continue;
                }

                high++;
                var p = fixture.EstimatedToSynthetic(raw.Positions[v * 3] + hold.OriginPanelMm[0], raw.Positions[v * 3 + 1] + hold.OriginPanelMm[1], z);
                var inside = Enumerable.Range(-1, 3).Any(dx => Enumerable.Range(-1, 3).Any(dy => synthetic.Height(p.X + dx * 1.5, p.Y + dy * 1.5) > 0));
                Assert.True(inside, $"{synthetic.Name}: punto alto fuori dalla presa ({p.X:0.0}, {p.Y:0.0})");
            }

            Assert.True(high > 100, $"{synthetic.Name}: troppo pochi punti alti");
            foreach (var t in raw.Triangles)
            {
                Assert.InRange(t, 0, raw.VertexCount - 1);
            }
        }
    }

    [Fact]
    public void CoordinatesAreInTheHoldFrame()
    {
        ExtractAll();
        foreach (var region in fixture.Workspace.Document.Regions)
        {
            var (hold, raw) = LoadHold(region.Id);
            var synthetic = fixture.Synthetic.Holds[HoldIndexOf(hold)];
            Assert.Equal(0, hold.OriginPanelMm[2]);
            Assert.Equal((region.BoundsMm[0] + region.BoundsMm[2]) / 2, hold.OriginPanelMm[0], 6);
            Assert.Equal((region.BoundsMm[1] + region.BoundsMm[3]) / 2, hold.OriginPanelMm[1], 6);
            // Origine al centro dell'ingombro in pianta: i punti sopra la soglia sono centrati sullo zero.
            var xs = new List<float>();
            var ys = new List<float>();
            var maxZ = float.MinValue;
            for (var v = 0; v < raw.VertexCount; v++)
            {
                if (raw.Positions[v * 3 + 2] > 4.5)
                {
                    xs.Add(raw.Positions[v * 3]);
                    ys.Add(raw.Positions[v * 3 + 1]);
                }

                maxZ = Math.Max(maxZ, raw.Positions[v * 3 + 2]);
            }

            Assert.InRange((xs.Min() + xs.Max()) / 2, -1.5, 1.5);
            Assert.InRange((ys.Min() + ys.Max()) / 2, -1.5, 1.5);
            var expectedTop = Enumerable.Range(0, 400).SelectMany(i => Enumerable.Range(0, 300).Select(j => synthetic.Height(i * 1.5, j))).Max();
            Assert.InRange(maxZ, expectedTop - 1.5, expectedTop + 1.0);
            Assert.NotEmpty(hold.Contour);
            Assert.NotEmpty(hold.ExtractionContour);
            Assert.Equal(region.Fingerprint, hold.MaskFingerprint);
        }
    }

    [Fact]
    public void LShapeIsNotMirrored()
    {
        ExtractAll();
        var lIndex = 2;
        var region = fixture.Workspace.Document.Regions.Single(r => HoldIndexOf(LoadHold(r.Id).Hold) == lIndex);
        var (_, raw) = LoadHold(region.Id);
        var points = new List<(double X, double Y)>();
        for (var v = 0; v < raw.VertexCount; v++)
        {
            if (raw.Positions[v * 3 + 2] > 10)
            {
                points.Add((raw.Positions[v * 3], raw.Positions[v * 3 + 1]));
            }
        }

        var reference = ShapeAssertions.SyntheticLFootprint(fixture.Synthetic.Holds[lIndex], 10);
        var direct = ShapeAssertions.BestIou(points, reference, mirror: false);
        var mirrored = ShapeAssertions.BestIou(points, reference, mirror: true);
        Assert.True(direct > 0.75, $"sovrapposizione con la L vera {direct:0.00}");
        Assert.True(direct > mirrored + 0.15, $"la L risulta specchiata: diretta {direct:0.00}, specchiata {mirrored:0.00}");
    }

    [Fact]
    public void RepeatedExtractionOnlyProcessesChangedRegions()
    {
        // Sessione separata, per non interferire con gli altri test della classe.
        using var directory = new TempDirectory();
        var session = SessionPipeline.Analyze(AnalyzedSyntheticFixture.Request(fixture.GlbPath, directory.File("session")), directory.Path);
        var first = SessionPipeline.Extract(session, null);
        Assert.All(first, result => Assert.True(result.Extracted));

        var second = SessionPipeline.Extract(session, null);
        Assert.All(second, result => Assert.False(result.Extracted));

        var workspace = RegionWorkspace.Load(session.AnalysisDirectory);
        var target = workspace.Document.Regions.MaxBy(region => region.AreaMm2)!;
        var midX = (target.BoundsMm[0] + target.BoundsMm[2]) / 2;
        var parts = workspace.Split(target.Id, [new PointMm(midX, target.BoundsMm[1] - 3), new PointMm(midX, target.BoundsMm[3] + 3)]);

        var third = SessionPipeline.Extract(session, null);
        Assert.Equal(parts.Order(), third.Where(result => result.Extracted).Select(result => result.RegionId).Order());
        Assert.Equal(first.Count - 1, third.Count(result => !result.Extracted));

        // --only limita l'estrazione alle regioni indicate; --force la ripete anche se aggiornata.
        var forced = SessionPipeline.Extract(session, [parts[0]], force: true);
        Assert.Equal([parts[0]], forced.Where(result => result.Extracted).Select(result => result.RegionId));
        Assert.Single(forced);
    }

    [Fact]
    public void ExpandRegionsAssignsMarginToNearestRegion()
    {
        var labels = new LabelMap(20, 5, 1.0);
        labels.Labels[2 * 20 + 2] = 1;
        labels.Labels[2 * 20 + 9] = 2;
        var expanded = HoldExtractor.ExpandRegions(labels, 3);
        Assert.Equal(1, expanded[2 * 20 + 5]);
        Assert.Equal(2, expanded[2 * 20 + 6]);
        Assert.Equal(2, expanded[2 * 20 + 12]);
        Assert.Equal(0, expanded[2 * 20 + 13]);
        Assert.Equal(1, expanded[0 * 20 + 2]);
    }
}
