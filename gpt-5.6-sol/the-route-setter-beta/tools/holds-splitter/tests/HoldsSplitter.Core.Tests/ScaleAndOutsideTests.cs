using HoldsSplitter.Core.Panel;
using HoldsSplitter.Core.Regions;
using HoldsSplitter.Core.Sessions;
using HoldsSplitter.Core.Synthetic;
using Xunit.Abstractions;

namespace HoldsSplitter.Core.Tests;

/// <summary>
/// Scala dal lato corto (--scale-from short) e diagnostica dei dati di prese fuori dal rettangolo del pannello.
/// </summary>
public sealed class ScaleAndOutsideTests(ITestOutputHelper output) : IDisposable
{
    /// <summary>Scala vera del modello sintetico: 1 unità = 30 mm.</summary>
    private const double TrueMmPerUnit = 30;

    private readonly TempDirectory _directory = new();

    public void Dispose() => _directory.Dispose();

    private PanelDocument Analyze(SyntheticPanelOptions options, ScaleSide scaleFrom, string name)
    {
        var glb = _directory.File(name + ".glb");
        SyntheticPanelGenerator.Generate(glb, options);
        var request = AnalyzedSyntheticFixture.Request(glb, _directory.File(name)) with { ScaleFrom = scaleFrom };
        var session = SessionPipeline.Analyze(request, _directory.Path);
        Assert.Equal(scaleFrom, SessionStore.Open(session.Directory).Document.Parameters.ScaleFrom);
        var panel = JsonFiles.Read<PanelDocument>(Path.Combine(session.AnalysisDirectory, "panel.json"));
        output.WriteLine(FormattableString.Invariant(
            $"{name}: scala {panel.MmPerUnit:0.####} ({panel.ScaleSource}), alternativa {panel.AlternativeMmPerUnit:0.####} ({panel.AlternativeScaleDifferencePercent:+0.00;-0.00}%), pannello {panel.LongMm:0.0}×{panel.ShortMm:0.0}"));
        foreach (var side in panel.OutsideData!.Sides)
        {
            output.WriteLine(FormattableString.Invariant(
                $"  {side.Side}: {side.Vertices} vertici, {side.VerticesBeyondWarningDistance} oltre 2 mm ({side.AreaBeyondWarningDistanceMm2} mm²), max {side.MaxDistanceMm} mm, avviso {side.Warned}"));
        }

        foreach (var warning in panel.Warnings)
        {
            output.WriteLine("  AVVISO: " + warning);
        }

        return panel;
    }

    [Fact]
    public void ShortSideScaleIsRightWhenTheScanIsCroppedOnTheLongSide()
    {
        // Manca una fascia di 30 mm lungo un lato corto: il lato lungo misurato è il 5% più corto del vero.
        var options = new SyntheticPanelOptions { CropMaxXMm = 570 };

        var fromLong = Analyze(options, ScaleSide.Long, "lungo");
        Assert.Equal(PanelDocument.ScaleSources.LongSide, fromLong.ScaleSource);
        Assert.True(fromLong.MmPerUnit / TrueMmPerUnit - 1 > 0.03, $"scala dal lato lungo {fromLong.MmPerUnit:0.###}");
        Assert.Equal(PanelDocument.ScaleSources.ShortSide, fromLong.AlternativeScaleSource);
        Assert.InRange(fromLong.AlternativeMmPerUnit / TrueMmPerUnit, 0.99, 1.01);
        Assert.Equal((fromLong.AlternativeMmPerUnit / fromLong.MmPerUnit - 1) * 100, fromLong.AlternativeScaleDifferencePercent, 6);
        var aspectWarning = Assert.Single(fromLong.Warnings, warning => warning.Contains("proporzione"));
        Assert.Contains("Dal lato corto la scala sarebbe", aspectWarning);

        var fromShort = Analyze(options, ScaleSide.Short, "corto");
        Assert.Equal(PanelDocument.ScaleSources.ShortSide, fromShort.ScaleSource);
        Assert.InRange(fromShort.MmPerUnit / TrueMmPerUnit, 0.99, 1.01);
        Assert.InRange(fromShort.ShortMm, 299.99, 300.01);
        Assert.InRange(fromShort.LongMm, 565, 575);
        Assert.Equal(fromLong.MmPerUnit, fromShort.AlternativeMmPerUnit, 6);
        var shortWarning = Assert.Single(fromShort.Warnings, warning => warning.Contains("proporzione"));
        Assert.Contains("Dal lato lungo la scala sarebbe", shortWarning);
        Assert.Contains("il lato lungo risulterebbe", shortWarning);
    }

    [Fact]
    public void NoisyBandHoldAddsOneRegionOnly()
    {
        // Opzione del lingotto con fascia lucida rumorosa e buco senza dati: una regione in più, il resto invariato.
        int CountRegions(SyntheticPanelOptions options, string name)
        {
            var glb = _directory.File(name + ".glb");
            var synthetic = SyntheticPanelGenerator.Generate(glb, options);
            Assert.True(synthetic.TriangleCount < 150_000, $"{synthetic.TriangleCount} triangoli");
            var session = SessionPipeline.Analyze(AnalyzedSyntheticFixture.Request(glb, _directory.File(name)), _directory.Path);
            var regions = JsonFiles.Read<RegionsDocument>(Path.Combine(session.AnalysisDirectory, RegionWorkspace.RegionsFile));
            output.WriteLine($"{name}: {synthetic.TriangleCount} triangoli, {regions.Regions.Count} regioni");
            return regions.Regions.Count;
        }

        Assert.Equal(CountRegions(new SyntheticPanelOptions(), "senza-fascia") + 1, CountRegions(new SyntheticPanelOptions { IncludeNoisyBandHold = true }, "con-fascia"));
    }

    [Fact]
    public void BaseModelHasNoOutsideDataAndReportsTheAlternativeScale()
    {
        var panel = Analyze(new SyntheticPanelOptions(), ScaleSide.Long, "base");
        Assert.NotNull(panel.OutsideData);
        Assert.Equal(["sinistro", "destro", "inferiore", "superiore"], panel.OutsideData!.Sides.Select(side => side.Side));
        Assert.All(panel.OutsideData.Sides, side => Assert.False(side.Warned));
        Assert.DoesNotContain(panel.Warnings, warning => warning.Contains("oltre il bordo"));
        Assert.DoesNotContain(panel.Warnings, warning => warning.Contains("proporzione"));
        Assert.InRange(Math.Abs(panel.AlternativeScaleDifferencePercent), 0, 3);
    }

    [Fact]
    public void WarnsWhenAHoldProtrudesBeyondTheRectangle()
    {
        const double protrusion = 15;
        var panel = Analyze(new SyntheticPanelOptions { ProtrudingHoldMm = protrusion }, ScaleSide.Long, "sporgente");
        var outside = panel.OutsideData!;
        var right = outside.Sides.Single(side => side.Side == "destro");
        Assert.True(right.Warned);
        Assert.True(right.VerticesBeyondWarningDistance > 0);
        // Le pareti inclinate (3:1) arretrano di 4/3 mm alla soglia di 4 mm.
        Assert.InRange(right.MaxDistanceMm, protrusion - 3, protrusion + 1);

        // Il rettangolo resta quello del pannello: la presa sporgente non sposta il bordo.
        Assert.InRange(panel.MmPerUnit / TrueMmPerUnit, 0.99, 1.01);
        Assert.InRange(panel.ShortMm, 297, 303);
        Assert.InRange(panel.AlternativeMmPerUnit / TrueMmPerUnit, 0.99, 1.01);
        Assert.All(outside.Sides.Where(side => side.Side != "destro"), side => Assert.False(side.Warned));
        var warning = Assert.Single(panel.Warnings, text => text.Contains("oltre il bordo"));
        Assert.Contains("bordo destro", warning);
        Assert.Contains("il rettangolo potrebbe essere stretto o la presa sporge dal pannello", warning);

        // Il raster non si allarga: le convenzioni del §5.2 restano quelle del rettangolo.
        Assert.Equal((int)Math.Ceiling(panel.LongMm / panel.CellMm - 1e-9), panel.RasterWidth);
    }

    [Fact]
    public void RectangleIgnoresSparselySampledStrip()
    {
        // Fascia di 60 mm a un'estremità del lato lungo con circa 10 volte meno vertici.
        var options = new SyntheticPanelOptions { SparseLeftStripMm = 60 };
        var panel = Analyze(options, ScaleSide.Long, "rada");
        Assert.InRange(panel.MmPerUnit / TrueMmPerUnit, 0.99, 1.01);
        Assert.InRange(panel.AlternativeMmPerUnit / TrueMmPerUnit, 0.99, 1.01);
        Assert.InRange(panel.ShortMm, 297, 303);
        Assert.InRange(panel.MeasuredLongUnits * TrueMmPerUnit, 594, 606);
        Assert.DoesNotContain(panel.Warnings, warning => warning.Contains("proporzione"));

        // Il rettangolo copre anche la fascia rada: la semisfera (centro X = 90) resta a 90 mm dal bordo sinistro.
        var fromShort = Analyze(options, ScaleSide.Short, "rada-corto");
        Assert.InRange(fromShort.MmPerUnit / TrueMmPerUnit, 0.99, 1.01);
    }
}
