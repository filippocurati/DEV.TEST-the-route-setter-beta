using HoldsSplitter.Core.Raster;
using HoldsSplitter.Core.Regions;

namespace HoldsSplitter.Core.Tests;

/// <summary>
/// Identificazione consapevole dei buchi con le prese lucide (<see cref="GlossyHoleMerger"/>) e "aggiungi" che
/// incorpora le regioni contenute nel poligono. Raster costruiti a mano: pannello misurato a quota 0, prese a 20 mm,
/// celle senza dati dove la scansione manca.
/// </summary>
public sealed class GlossyHoleMergeTests : IDisposable
{
    private const double Cell = 0.5;
    private readonly TempDirectory _directory = new();

    /// <inheritdoc />
    public void Dispose() => _directory.Dispose();

    /// <summary>Raster di 150 × 100 mm con il pannello misurato ovunque.</summary>
    private static AnalysisRaster Panel(double widthMm = 150, double heightMm = 100)
    {
        var raster = new AnalysisRaster((int)(widthMm / Cell), (int)(heightMm / Cell), Cell);
        Array.Fill(raster.Count, 3);
        Array.Fill(raster.HeightMm, 0f);
        return raster;
    }

    /// <summary>Rettangolo [x0, x1) × [y0, y1) in mm a quota <paramref name="height"/>; <c>null</c> = senza dati.</summary>
    private static void Fill(AnalysisRaster raster, double x0, double y0, double x1, double y1, float? height)
    {
        for (var j = (int)Math.Round(y0 / Cell); j < (int)Math.Round(y1 / Cell); j++)
        {
            for (var i = (int)Math.Round(x0 / Cell); i < (int)Math.Round(x1 / Cell); i++)
            {
                var cell = j * raster.Width + i;
                raster.Count[cell] = height is null ? 0 : 3;
                raster.HeightMm[cell] = height ?? float.NaN;
            }
        }
    }

    /// <summary>
    /// "Lingotto": due facce grip misurate (y 20–35 e 65–80 mm) e una fascia lucida senza dati in mezzo che scende
    /// fino al pannello alle due estremità, con qualche macchia di dati isolata (alta e bassa) dentro la fascia.
    /// </summary>
    private static AnalysisRaster Ingot(double x0 = 30, double x1 = 120)
    {
        var raster = Panel();
        Fill(raster, x0, 20, x1, 35, 20);
        Fill(raster, x0, 65, x1, 80, 20);
        Fill(raster, x0, 35, x1, 65, null);
        Fill(raster, 60, 50, 60.5, 50.5, 25);
        Fill(raster, 80, 40, 80.5, 40.5, 1);
        Fill(raster, 100, 55, 101, 56, 22);
        return raster;
    }

    private static LabelMap Detect(AnalysisRaster raster, bool glossy, out IReadOnlyList<HoleMerge> merges)
    {
        var nextId = 1;
        return RegionDetector.Detect(raster, new RegionParameters(), ref nextId, glossy, out merges);
    }

    private static int RegionCount(LabelMap labels) => labels.Labels.Where(label => label != 0).Distinct().Count();

    [Fact]
    public void IngotWithGlossyBandBecomesOneRegion()
    {
        var raster = Ingot();
        Assert.Equal(2, RegionCount(Detect(raster, glossy: false, out var none)));
        Assert.Empty(none);

        var labels = Detect(raster, glossy: true, out var merges);
        Assert.Equal(1, RegionCount(labels));
        var merge = Assert.Single(merges);
        Assert.Equal(2, merge.Parts);
        Assert.Equal(1, merge.Label);
        Assert.InRange(merge.RegionBoundaryFraction, GlossyHoleMerger.MinRegionBoundaryFraction, 1);

        // La fascia senza dati è assorbita nella regione (anche le macchie di dati dentro la fascia).
        var w = raster.Width;
        foreach (var (x, y) in new[] { (75.0, 50.0), (60.2, 50.2), (80.2, 40.2), (32.0, 50.0), (118.0, 60.0) })
        {
            Assert.Equal(merge.Label, labels.Labels[(int)(y / Cell) * w + (int)(x / Cell)]);
        }

        Assert.Equal(0, labels.Labels[(int)(50 / Cell) * w + (int)(10 / Cell)]);
    }

    [Fact]
    public void NarrowGapBetweenTwoHoldsDoesNotMerge()
    {
        // Due prese distinte separate da uno spazio senza dati di 3 mm, chiuso dal pannello alle estremità:
        // il contorno dello spazio è quasi tutto regione, ma è più stretto della larghezza minima.
        var raster = Panel();
        Fill(raster, 30, 20, 60, 80, 20);
        Fill(raster, 63, 20, 93, 80, 20);
        Fill(raster, 60, 22, 63, 78, null);
        var labels = Detect(raster, glossy: true, out var merges);
        Assert.Empty(merges);
        Assert.Equal(2, RegionCount(labels));
    }

    [Fact]
    public void HoleMostlySurroundedByPanelDoesNotMerge()
    {
        // Un'ampia zona senza dati con due prese piccole sul bordo: il contorno è soprattutto pannello.
        var raster = Panel();
        Fill(raster, 20, 20, 120, 80, null);
        Fill(raster, 40, 4, 65, 20, 20);
        Fill(raster, 80, 80, 105, 96, 20);
        var labels = Detect(raster, glossy: true, out var merges);
        Assert.Empty(merges);
        Assert.Equal(2, RegionCount(labels));
    }

    [Fact]
    public void HoleOnRasterBorderDoesNotMerge()
    {
        // Lingotto tagliato dal bordo destro del raster: la fascia senza dati arriva al bordo.
        var raster = Ingot(x0: 60, x1: 150);
        var labels = Detect(raster, glossy: true, out var merges);
        Assert.Empty(merges);
        Assert.Equal(2, RegionCount(labels));
    }

    [Fact]
    public void ThinChannelToOutsideNoDataDoesNotPreventMerge()
    {
        // La fascia è collegata da un canale senza dati largo 1,5 mm a una zona senza dati sul bordo del raster:
        // l'apertura taglia il canale, la fascia viene valutata da sola e la zona esterna resta sfondo.
        var raster = Ingot();
        Fill(raster, 120, 49, 135, 50.5, null);
        Fill(raster, 135, 0, 150, 100, null);
        var labels = Detect(raster, glossy: true, out var merges);
        Assert.Single(merges);
        Assert.Equal(1, RegionCount(labels));
        Assert.Equal(0, labels.Labels[(int)(50 / Cell) * raster.Width + (int)(145 / Cell)]);
    }

    [Fact]
    public void OversizedHoleDoesNotMerge()
    {
        // Quattro facce sottili e separate attorno a un buco circa 4,5 volte più grande di loro: il contorno è tutto
        // regione, ma il buco è troppo grande rispetto alle regioni che unirebbe.
        var raster = Panel();
        Fill(raster, 30, 10, 120, 14, 20);
        Fill(raster, 30, 86, 120, 90, 20);
        Fill(raster, 25, 14, 30, 86, 20);
        Fill(raster, 120, 14, 125, 86, 20);
        Fill(raster, 30, 14, 120, 86, null);
        Assert.Equal(4, RegionCount(Detect(raster, glossy: false, out _)));
        var labels = Detect(raster, glossy: true, out var merges);
        Assert.Empty(merges);
        Assert.Equal(4, RegionCount(labels));
    }

    [Fact]
    public void AutoMergeIsSavedAndKeptUntilTheRegionChanges()
    {
        var raster = Ingot();
        Fill(raster, 128, 20, 146, 40, 20); // presa separata
        var workspace = RegionWorkspace.Detect(_directory.Path, raster, new RegionParameters(), expectedHolds: null, mergeGlossyHoles: true);
        Assert.True(workspace.Document.MergeGlossyHoles);
        Assert.Contains("unite attraverso buchi senza dati", workspace.Document.LastOperation);
        var merged = Assert.Single(workspace.Document.Regions, region => region.AutoMerge is not null);
        Assert.Equal(2, merged.AutoMerge!.Parts);
        Assert.InRange(merged.AutoMerge.HoleAreaMm2, 90 * 30 * 0.8, 90 * 30 * 1.05);
        Assert.Contains("da verificare", Assert.Single(workspace.AutoMergeNotices()));

        // Salvato in regions.json e conservato da un'operazione su un'altra regione.
        var other = workspace.Document.Regions.Single(region => region.Id != merged.Id);
        workspace.Delete(other.Id);
        var saved = JsonFiles.Read<RegionsDocument>(Path.Combine(_directory.Path, RegionWorkspace.RegionsFile));
        Assert.True(saved.MergeGlossyHoles);
        Assert.NotNull(saved.Regions.Single().AutoMerge);

        // Dividere la regione unita toglie il segno; annullare lo rimette.
        var line = new[] { new PointMm(75, 0), new PointMm(75, 100) };
        workspace.Split(merged.Id, line);
        Assert.All(workspace.Document.Regions, region => Assert.Null(region.AutoMerge));
        Assert.True(workspace.Undo());
        Assert.NotNull(workspace.Document.Regions.Single(region => region.Id == merged.Id).AutoMerge);
    }

    [Fact]
    public void RecomputeMergesOnlyWithGlossyHolds()
    {
        var raster = Ingot();
        var workspace = RegionWorkspace.Detect(_directory.Path, raster, new RegionParameters(), expectedHolds: 1);
        Assert.Equal(2, workspace.Document.Regions.Count);
        Assert.False(workspace.Document.MergeGlossyHoles);

        var merges = workspace.Recompute(new RegionParameters(), mergeGlossyHoles: true);
        Assert.Single(merges);
        var region = Assert.Single(workspace.Document.Regions);
        Assert.Equal(merges[0].Label, region.Id);
        Assert.NotNull(region.AutoMerge);
        Assert.Equal("Trovate 1 regioni, come atteso.", workspace.Document.ExpectedComparison);

        Assert.True(workspace.Undo());
        Assert.Equal(2, workspace.Document.Regions.Count);
        Assert.All(workspace.Document.Regions, item => Assert.Null(item.AutoMerge));
    }

    [Fact]
    public void AddIncorporatesContainedRegionsAndReportsPartialOnes()
    {
        // Tre prese: due da racchiudere per intero, una toccata solo in parte dal poligono.
        var raster = Panel();
        Fill(raster, 20, 20, 40, 40, 20);
        Fill(raster, 50, 20, 70, 40, 20);
        Fill(raster, 75, 20, 95, 40, 20);
        var workspace = RegionWorkspace.Detect(_directory.Path, raster, new RegionParameters(), expectedHolds: null);
        Assert.Equal(3, workspace.Document.Regions.Count);
        var (a, b, c) = (workspace.Document.Regions[0], workspace.Document.Regions[1], workspace.Document.Regions[2]);
        var before = (ushort[])workspace.Labels.Labels.Clone();

        var polygon = new[] { new PointMm(15, 15), new PointMm(80, 15), new PointMm(80, 45), new PointMm(15, 45) };
        var result = workspace.AddPolygon(polygon);
        Assert.Equal(new[] { a.Id, b.Id }, result.Incorporated);
        Assert.Equal(new[] { c.Id }, result.PartiallyCovered);
        var notice = Assert.Single(result.Notices);
        Assert.Contains($"La regione {c.Id} resta separata", notice);
        Assert.Contains("solo il 2", notice);
        Assert.Contains("incorporate", workspace.Document.LastOperation);

        Assert.Equal(2, workspace.Document.Regions.Count);
        var added = workspace.Document.Regions.Single(region => region.Id == result.Id);
        Assert.True(added.Cells > a.Cells + b.Cells);
        Assert.Equal(c.Fingerprint, workspace.Document.Regions.Single(region => region.Id == c.Id).Fingerprint);

        Assert.True(workspace.Undo());
        Assert.Equal(before, workspace.Labels.Labels);
        Assert.Equal(3, workspace.Document.Regions.Count);
    }

    [Fact]
    public void AddExtendingARegionAlsoIncorporatesContainedOnes()
    {
        // Estensione di a con un poligono che racchiude b quasi per intero (oltre il 90%).
        var raster = Panel();
        Fill(raster, 20, 20, 40, 40, 20);
        Fill(raster, 50, 20, 70, 40, 20);
        var workspace = RegionWorkspace.Detect(_directory.Path, raster, new RegionParameters(), expectedHolds: null);
        var (a, b) = (workspace.Document.Regions[0], workspace.Document.Regions[1]);

        // Il poligono copre b dal 2% in poi (98% dentro) ed estende a.
        var polygon = new[] { new PointMm(38, 20.4), new PointMm(75, 20.4), new PointMm(75, 45), new PointMm(38, 45) };
        var result = workspace.AddPolygon(polygon, a.Id);
        Assert.Equal(new[] { b.Id }, result.Incorporated);
        Assert.Empty(result.Notices);
        var region = Assert.Single(workspace.Document.Regions);
        Assert.Equal(result.Id, region.Id);
        Assert.True(region.Cells >= a.Cells + b.Cells, "la regione incorporata entra per intero, anche la parte fuori dal poligono");
    }
}
