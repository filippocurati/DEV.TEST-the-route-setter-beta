using HoldsSplitter.Core.Geometry;
using HoldsSplitter.Core.Glb;
using HoldsSplitter.Core.Panel;
using HoldsSplitter.Core.Raster;
using HoldsSplitter.Core.Regions;
using HoldsSplitter.Core.Synthetic;

namespace HoldsSplitter.Core.Tests;

/// <summary>
/// Stima del pannello, raster e superficie, identificazione delle regioni (§10.2) sul modello sintetico di base.
/// </summary>
public sealed class AnalysisTests(AnalyzedSyntheticFixture fixture) : IClassFixture<AnalyzedSyntheticFixture>
{
    [Fact]
    public void PanelNormalIsWithinHalfDegree()
    {
        var normal = Vec3d.FromArray(fixture.Panel.AxisZ);
        var angle = Math.Acos(Math.Clamp(Vec3d.Dot(normal, fixture.Synthetic.NormalFile), -1, 1)) * 180 / Math.PI;
        Assert.True(angle < 0.5, $"normale a {angle:0.000}° da quella vera");
    }

    [Fact]
    public void SidesAndScaleAreWithinOnePercent()
    {
        var unitsPerMm = fixture.Synthetic.Options.UnitsPerMm;
        Assert.InRange(fixture.Panel.MeasuredLongUnits / (600 * unitsPerMm), 0.99, 1.01);
        Assert.InRange(fixture.Panel.MeasuredShortUnits / (300 * unitsPerMm), 0.99, 1.01);
        Assert.InRange(fixture.Panel.MmPerUnit * unitsPerMm, 0.99, 1.01);
        Assert.InRange(fixture.Panel.ShortMm, 297, 303);
        Assert.Equal(600, fixture.Panel.LongMm, 6);

        // L'asse X è il lato lungo: parallelo (a meno del verso) all'asse X vero.
        var axisX = Vec3d.FromArray(fixture.Panel.AxisX);
        Assert.True(Math.Abs(Vec3d.Dot(axisX, fixture.Synthetic.AxisXFile)) > Math.Cos(0.5 * Math.PI / 180));
        Assert.DoesNotContain(fixture.Panel.Warnings, warning => warning.Contains("proporzione", StringComparison.Ordinal));
    }

    [Fact]
    public void FrameIsRightHanded()
    {
        var x = Vec3d.FromArray(fixture.Panel.AxisX);
        var y = Vec3d.FromArray(fixture.Panel.AxisY);
        var z = Vec3d.FromArray(fixture.Panel.AxisZ);
        Assert.True(fixture.Panel.Determinant > 0);
        Assert.True(Vec3d.Dot(Vec3d.Cross(x, y), z) > 0.999);
        Assert.Equal(0, Vec3d.Dot(x, y), 9);
        // La normale punta verso le prese: un punto in cima alla semisfera ha altezza positiva.
        var top = fixture.Synthetic.PanelMmToFile.Apply(new Vec3d(90, 150, fixture.Synthetic.Surface(90, 150) + 25));
        Assert.InRange(fixture.Frame.FileToPanel(top).Z, 23.5, 26.5);
    }

    [Fact]
    public void WarnsWhenDeclaredAspectDiffers()
    {
        using var reader = new GlbStreamReader(fixture.GlbPath);
        var estimate = PanelEstimator.Estimate(reader, 600, 250);
        var warning = Assert.Single(estimate.Document.Warnings, text => text.Contains("proporzione", StringComparison.Ordinal));
        Assert.Contains("2,400:1", warning); // virgola decimale nei testi per l'utente
        Assert.Contains("lato corto risulterebbe", warning);
        var reference = PanelEstimator.Estimate(reader, 600, 300);
        Assert.DoesNotContain(reference.Document.Warnings, text => text.Contains("proporzione", StringComparison.Ordinal));
    }

    [Fact]
    public void SameResultWithNodeTransform()
    {
        using var directory = new TempDirectory();
        var path = directory.File("node.glb");
        SyntheticPanelGenerator.Generate(path, new SyntheticPanelOptions { UseNodeTransform = true });
        using var reader = new GlbStreamReader(path);
        var estimate = PanelEstimator.Estimate(reader, 600, 300);
        Assert.Equal(fixture.Panel.MeasuredLongUnits, estimate.Document.MeasuredLongUnits, 2);
        Assert.True(Math.Abs(Vec3d.Dot(Vec3d.FromArray(estimate.Document.AxisZ), fixture.Synthetic.NormalFile)) > 0.9999);
    }

    [Fact]
    public void PanelResidualIsWithinOneMillimetreDespiteCurvature()
    {
        var raster = fixture.Workspace.Raster;
        var checkedCells = 0;
        var worst = 0.0;
        for (var j = 0; j < raster.Height; j += 2)
        {
            for (var i = 0; i < raster.Width; i += 2)
            {
                var cell = j * raster.Width + i;
                if (raster.Count[cell] == 0)
                {
                    continue;
                }

                var p = fixture.EstimatedToSynthetic(raster.CenterX(i), raster.CenterY(j));
                if (p.X < 3 || p.Y < 3 || p.X > 597 || p.Y > 297 || NearRelief(p.X, p.Y))
                {
                    continue;
                }

                worst = Math.Max(worst, Math.Abs(raster.HeightMm[cell]));
                checkedCells++;
            }
        }

        Assert.True(checkedCells > 2000, $"solo {checkedCells} celle di pannello controllate");
        Assert.True(worst <= 1.0, $"scarto massimo del pannello {worst:0.00} mm");
        Assert.True(fixture.Panel.SurfaceRmsMm < 0.5);
    }

    [Fact]
    public void FindsExpectedRegionsWithTouchingHoldsFused()
    {
        var regions = fixture.Workspace.Document.Regions;
        Assert.Equal(fixture.Synthetic.ExpectedRegions, regions.Count);
        Assert.Equal("Trovate 5 regioni, come atteso.", fixture.Workspace.Document.ExpectedComparison);
        var matched = regions.Select(MatchHold).ToList();
        Assert.Equal(Enumerable.Range(0, fixture.Synthetic.Holds.Count), matched.Order());
        Assert.All(regions, region => Assert.False(region.TouchesBorder));
    }

    [Fact]
    public void RegionBoundsAreWithinOneAndHalfMillimetres()
    {
        var minHeight = fixture.Workspace.Document.Parameters.MinHeightMm;
        foreach (var region in fixture.Workspace.Document.Regions)
        {
            var hold = fixture.Synthetic.Holds[MatchHold(region)];
            var expected = hold.BoundsAtHeight(minHeight);
            var actual = fixture.EstimatedBoundsToSynthetic(region.BoundsMm);
            Assert.True(Math.Abs(actual.X0 - expected.X0) <= 1.5, $"{hold.Name}: x0 {actual.X0:0.00} invece di {expected.X0:0.00}");
            Assert.True(Math.Abs(actual.Y0 - expected.Y0) <= 1.5, $"{hold.Name}: y0 {actual.Y0:0.00} invece di {expected.Y0:0.00}");
            Assert.True(Math.Abs(actual.X1 - expected.X1) <= 1.5, $"{hold.Name}: x1 {actual.X1:0.00} invece di {expected.X1:0.00}");
            Assert.True(Math.Abs(actual.Y1 - expected.Y1) <= 1.5, $"{hold.Name}: y1 {actual.Y1:0.00} invece di {expected.Y1:0.00}");
        }
    }

    [Fact]
    public void NoiseAndScrewHeadsAreDiscarded()
    {
        // Punta (112, 110), nervatura (175–205, 108) e teste di vite non appartengono a nessuna regione.
        var labels = fixture.Workspace.Labels;
        foreach (var (x, y) in new[] { (112.0, 110.0), (190.0, 108.0), (30.0, 30.0), (300.0, 60.0), (570.0, 270.0) })
        {
            Assert.Equal(0, LabelAtSynthetic(x, y));
        }

        Assert.Equal(labels.Width * labels.Height, labels.Labels.Length);
    }

    [Fact]
    public void EnclosedMissingZoneIsAssignedToItsRegion()
    {
        var dome = fixture.Workspace.Document.Regions.Single(region => MatchHold(region) == 4);
        Assert.True(dome.NoDataFraction > 0.03, "la cupola deve avere celle senza dati");
        Assert.Equal(dome.Id, LabelAtSynthetic(540, 150));
        Assert.Equal(dome.Id, LabelAtSynthetic(544, 152));
    }

    [Fact]
    public void WritesImagesAndBinaryRasters()
    {
        var analysis = fixture.Session.AnalysisDirectory;
        foreach (var name in new[] { "orthophoto.png", "hillshade.png", "labels-preview.png" })
        {
            var bytes = File.ReadAllBytes(Path.Combine(analysis, name));
            Assert.Equal(new byte[] { 0x89, 0x50, 0x4E, 0x47 }, bytes.Take(4));
            Assert.Equal(fixture.Panel.RasterWidth, System.Buffers.Binary.BinaryPrimitives.ReadInt32BigEndian(bytes.AsSpan(16)));
            Assert.Equal(fixture.Panel.RasterHeight, System.Buffers.Binary.BinaryPrimitives.ReadInt32BigEndian(bytes.AsSpan(20)));
        }

        var cells = fixture.Panel.RasterWidth * fixture.Panel.RasterHeight;
        Assert.Equal(cells * 4, new FileInfo(Path.Combine(analysis, "height.bin")).Length);
        Assert.Equal(cells * 4, new FileInfo(Path.Combine(analysis, "count.bin")).Length);
        Assert.Equal(cells * 2, new FileInfo(Path.Combine(analysis, "labels.bin")).Length);
        var raster = AnalysisRaster.Load(analysis, fixture.Panel.RasterWidth, fixture.Panel.RasterHeight, fixture.Panel.CellMm);
        Assert.Contains(raster.HeightMm, float.IsNaN);
    }

    [Fact]
    public void OrthophotoRowZeroIsTopOfPanel()
    {
        // Riga 0 dell'immagine = j = H−1: il pixel (i, 0) dell'immagine viene dalla cella (i, H−1).
        var raster = fixture.Workspace.Raster;
        var pixels = Imaging.RasterImages.Orthophoto(raster);
        var w = raster.Width;
        for (var i = 0; i < w; i += 37)
        {
            var cell = (raster.Height - 1) * w + i;
            if (raster.Count[cell] > 0)
            {
                Assert.Equal(raster.ColorSrgb[cell * 3], pixels[i * 3]);
            }
        }
    }

    private int LabelAtSynthetic(double x, double y)
    {
        // Ricerca della cella del raster stimato che corrisponde al punto del pannello sintetico.
        var file = fixture.Synthetic.PanelMmToFile.Apply(new Vec3d(x, y, fixture.Synthetic.Surface(x, y)));
        var panel = fixture.Frame.FileToPanel(file);
        var labels = fixture.Workspace.Labels;
        var i = (int)Math.Floor(panel.X / labels.CellMm);
        var j = (int)Math.Floor(panel.Y / labels.CellMm);
        return labels.Labels[j * labels.Width + i];
    }

    private int MatchHold(RegionInfo region)
    {
        var bounds = fixture.EstimatedBoundsToSynthetic(region.BoundsMm);
        var index = fixture.HoldAt((bounds.X0 + bounds.X1) / 2, (bounds.Y0 + bounds.Y1) / 2);
        if (index < 0)
        {
            // Forma a L: il centro dell'ingombro può cadere fuori dalla presa.
            index = fixture.HoldAt(bounds.X0 + 5, bounds.Y0 + 5);
        }

        Assert.True(index >= 0, $"la regione {region.Id} non corrisponde a nessuna presa");
        return index;
    }

    private bool NearRelief(double x, double y)
    {
        for (var dx = -4.0; dx <= 4; dx += 2)
        {
            for (var dy = -4.0; dy <= 4; dy += 2)
            {
                if (fixture.HoldAt(x + dx, y + dy) >= 0)
                {
                    return true;
                }
            }
        }

        // Dettagli piccoli: viti, punta, nervatura.
        (double X, double Y, double R)[] features = [(30, 30, 9), (570, 30, 9), (30, 270, 9), (570, 270, 9), (300, 60, 9), (112, 110, 8)];
        return features.Any(f => (x - f.X) * (x - f.X) + (y - f.Y) * (y - f.Y) < f.R * f.R) ||
               (x > 171 && x < 209 && y > 104 && y < 112);
    }
}
