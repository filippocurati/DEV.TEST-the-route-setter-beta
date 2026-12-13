using HoldsSplitter.Core.Geometry;
using HoldsSplitter.Core.Glb;
using HoldsSplitter.Core.Panel;
using HoldsSplitter.Core.Regions;
using HoldsSplitter.Core.Sessions;

namespace HoldsSplitter.Core.Tests;

/// <summary>
/// Correzione del rettangolo del pannello con i quattro angoli (§6.2) e misura di scala tra due punti (§6.3).
/// </summary>
public sealed class PanelCorrectionTests(AnalyzedSyntheticFixture fixture) : IClassFixture<AnalyzedSyntheticFixture>, IDisposable
{
    private readonly TempDirectory _directory = new();

    /// <inheritdoc />
    public void Dispose() => _directory.Dispose();

    private PanelEstimate Automatic()
    {
        using var reader = new GlbStreamReader(fixture.GlbPath);
        return PanelEstimator.Estimate(reader, 600, 300);
    }

    [Fact]
    public void FitRectangleAcceptsCornersInAnyOrder()
    {
        var angle = 10 * Math.PI / 180;
        (double U, double V) Rotated(double x, double y) => (x * Math.Cos(angle) - y * Math.Sin(angle) + 5, x * Math.Sin(angle) + y * Math.Cos(angle) - 3);
        var corners = new[] { Rotated(200, 100), Rotated(0, 0), Rotated(0, 100), Rotated(200, 0) };

        var (direction, lowX, highX, lowY, highY) = PanelCorrector.FitRectangle(corners);
        Assert.Equal(Math.Cos(angle), direction.U, 9);
        Assert.Equal(Math.Sin(angle), direction.V, 9);
        Assert.Equal(200, highX - lowX, 6);
        Assert.Equal(100, highY - lowY, 6);
    }

    [Fact]
    public void CornersOfTheAutomaticRectangleGiveTheSameFrame()
    {
        var automatic = Automatic();
        var panel = automatic.Document;
        var corners = PanelCorrector.CornersToFile(panel,
            [new PointMm(0, 0), new PointMm(panel.LongMm, 0), new PointMm(panel.LongMm, panel.ShortMm), new PointMm(0, panel.ShortMm)]);
        var corrected = PanelCorrector.Apply(automatic, new PanelCorrection { CornersFile = corners }, ScaleSide.Long);

        Assert.Equal(PanelCorrector.UserCorners, corrected.Document.RectangleSource);
        Assert.Equal(panel.LongMm, corrected.Document.LongMm, 3);
        Assert.Equal(panel.ShortMm, corrected.Document.ShortMm, 3);
        Assert.True(Vec3d.Dot(Vec3d.FromArray(panel.AxisX), corrected.Frame.AxisX) > 0.999999);
        Assert.True((Vec3d.FromArray(panel.OriginFile) - corrected.Frame.OriginFile).Length * panel.MmPerUnit < 0.01);
        Assert.True(corrected.Frame.Determinant > 0);
    }

    [Fact]
    public void InsetCornersShrinkTheRectangleKeepingOrientation()
    {
        var automatic = Automatic();
        var panel = automatic.Document;

        // Rettangolo più piccolo di 20 mm per lato e ruotato di 2°, con gli angoli in ordine sparso.
        var cx = panel.LongMm / 2;
        var cy = panel.ShortMm / 2;
        var angle = 2 * Math.PI / 180;
        PointMm Corner(double dx, double dy) => new(cx + dx * Math.Cos(angle) - dy * Math.Sin(angle), cy + dx * Math.Sin(angle) + dy * Math.Cos(angle));
        var halfLong = panel.LongMm / 2 - 20;
        var halfShort = panel.ShortMm / 2 - 20;
        var corners = PanelCorrector.CornersToFile(panel,
            [Corner(halfLong, halfShort), Corner(-halfLong, -halfShort), Corner(-halfLong, halfShort), Corner(halfLong, -halfShort)]);
        var corrected = PanelCorrector.Apply(automatic, new PanelCorrection { CornersFile = corners }, ScaleSide.Long);

        // La scala viene dal lato lungo dichiarato: il lato lungo vale 600 mm, il corto in proporzione.
        Assert.Equal(600, corrected.Document.LongMm, 6);
        var expectedRatio = (panel.ShortMm - 40) / (panel.LongMm - 40);
        Assert.Equal(expectedRatio, corrected.Document.ShortMm / corrected.Document.LongMm, 4);
        Assert.Equal(panel.RotationDeg + 2, corrected.Document.RotationDeg, 3);
        Assert.True(Vec3d.Dot(Vec3d.FromArray(panel.AxisX), corrected.Frame.AxisX) > 0.99);
        Assert.True(Vec3d.Dot(Vec3d.FromArray(panel.AxisZ), corrected.Frame.AxisZ) > 0.999999, "il piano non cambia");
        Assert.True(corrected.Frame.Determinant > 0, "terna destrorsa");
    }

    [Fact]
    public void ScaleMeasureTakesPrecedence()
    {
        var automatic = Automatic();
        var panel = automatic.Document;
        var measure = PanelCorrector.MeasureToFile(panel, new PointMm(100, 150), new PointMm(400, 150), 330);
        var corrected = PanelCorrector.Apply(automatic, new PanelCorrection { ScaleMeasure = measure }, ScaleSide.Long);

        Assert.Equal(PanelDocument.ScaleSources.UserMeasure, corrected.Document.ScaleSource);
        Assert.Equal(panel.MmPerUnit * 1.1, corrected.Document.MmPerUnit, 2);
        Assert.Equal(panel.MmPerUnit, corrected.Document.AlternativeMmPerUnit, 9);
        Assert.Equal(PanelDocument.ScaleSources.LongSide, corrected.Document.AlternativeScaleSource);
        Assert.Contains(corrected.Document.Warnings, warning => warning.Contains("misura dell'utente", StringComparison.Ordinal));
        Assert.Throws<ArgumentException>(() => PanelCorrector.MeasureToFile(panel, new PointMm(1, 1), new PointMm(1, 1.1), 10));
        Assert.Throws<ArgumentException>(() => PanelCorrector.MeasureToFile(panel, new PointMm(1, 1), new PointMm(100, 1), 0));
    }

    [Fact]
    public void SessionAnalysisAppliesStoredCorrections()
    {
        var session = SessionPipeline.Create(AnalyzedSyntheticFixture.Request(fixture.GlbPath, _directory.File("session")), _directory.File("sessions"));
        var panel = fixture.Panel;
        session.Document.Parameters.PanelCorrection = new PanelCorrection
        {
            CornersFile = PanelCorrector.CornersToFile(panel,
                [new PointMm(-30, -30), new PointMm(panel.LongMm + 30, -30), new PointMm(panel.LongMm + 30, panel.ShortMm + 30), new PointMm(-30, panel.ShortMm + 30)]),
        };
        session.Save();

        SessionPipeline.Analyze(session);
        var corrected = JsonFiles.Read<PanelDocument>(Path.Combine(session.AnalysisDirectory, "panel.json"));
        Assert.Equal(PanelCorrector.UserCorners, corrected.RectangleSource);
        Assert.Equal(StageState.Completed, SessionStore.Open(session.Directory).GetStage(Stages.Analysis).State);

        // Rettangolo più grande di 60 mm per lato, riportato a 600 mm: tutto rimpicciolisce, ma le prese ci sono tutte.
        Assert.True(corrected.MmPerUnit < panel.MmPerUnit);
        var workspace = RegionWorkspace.Load(session.AnalysisDirectory);
        Assert.Equal(fixture.Workspace.Document.Regions.Count, workspace.Document.Regions.Count);
        Assert.Equal(corrected.RasterWidth * corrected.RasterHeight, workspace.Labels.Labels.Length);
    }
}
