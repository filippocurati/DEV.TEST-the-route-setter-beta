using HoldsSplitter.Core.Geometry;
using HoldsSplitter.Core.Panel;
using HoldsSplitter.Core.Regions;
using HoldsSplitter.Core.Sessions;
using HoldsSplitter.Core.Synthetic;

namespace HoldsSplitter.Core.Tests;

/// <summary>
/// Cartella temporanea cancellata alla fine del test.
/// </summary>
public sealed class TempDirectory : IDisposable
{
    /// <summary>Crea la cartella.</summary>
    public TempDirectory()
    {
        Path = System.IO.Path.Combine(System.IO.Path.GetTempPath(), "holds-splitter-tests", Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(Path);
    }

    /// <summary>Percorso della cartella.</summary>
    public string Path { get; }

    /// <summary>Percorso di un file nella cartella.</summary>
    public string File(string name) => System.IO.Path.Combine(Path, name);

    /// <inheritdoc />
    public void Dispose()
    {
        try
        {
            if (Directory.Exists(Path))
            {
                Directory.Delete(Path, recursive: true);
            }
        }
        catch (IOException)
        {
            // Un file ancora aperto non deve far fallire il test.
        }
    }
}

/// <summary>
/// Modello sintetico di base già analizzato in una sessione, condiviso dai test di una classe.
/// </summary>
public sealed class AnalyzedSyntheticFixture : IDisposable
{
    /// <summary>Lato della cella usato per il modello sintetico (la griglia fitta ha passo 1 mm).</summary>
    public const double CellMm = 1.2;

    private readonly TempDirectory _directory = new();

    /// <summary>Genera il modello e lo analizza.</summary>
    public AnalyzedSyntheticFixture()
    {
        GlbPath = _directory.File("synthetic.glb");
        Synthetic = SyntheticPanelGenerator.Generate(GlbPath);
        Session = SessionPipeline.Analyze(Request(GlbPath, _directory.File("session")), _directory.File("sessions"));
        Panel = JsonFiles.Read<PanelDocument>(System.IO.Path.Combine(Session.AnalysisDirectory, "panel.json"));
        Frame = Panel.ToFrame();
        Workspace = RegionWorkspace.Load(Session.AnalysisDirectory);
    }

    /// <summary>Cartella temporanea del fixture.</summary>
    public TempDirectory Directory => _directory;

    /// <summary>File GLB sintetico.</summary>
    public string GlbPath { get; }

    /// <summary>Verità del modello sintetico.</summary>
    public SyntheticPanel Synthetic { get; }

    /// <summary>Sessione analizzata.</summary>
    public Session Session { get; }

    /// <summary>Documento del pannello.</summary>
    public PanelDocument Panel { get; }

    /// <summary>Riferimento del pannello stimato.</summary>
    public PanelFrame Frame { get; }

    /// <summary>Regioni ed etichette dopo l'analisi.</summary>
    public RegionWorkspace Workspace { get; }

    /// <summary>Richiesta di analisi standard per il modello sintetico.</summary>
    public static AnalyzeRequest Request(string glb, string sessionDirectory) => new()
    {
        SourcePath = glb,
        Name = "sintetico",
        PanelLongMm = 600,
        PanelShortMm = 300,
        ExpectedHolds = 5,
        SessionDirectory = sessionDirectory,
        CellMm = CellMm,
        AutoCellSize = false,
    };

    /// <summary>Converte un punto del pannello stimato (mm, Z sopra la superficie) nel riferimento del pannello sintetico.</summary>
    public Vec3d EstimatedToSynthetic(double x, double y, double z = 0) =>
        Synthetic.FileToPanelMm(Frame.PanelToFile(new Vec3d(x, y, z)));

    /// <summary>Ingombro (x0, y0, x1, y1) nel riferimento sintetico di un rettangolo del pannello stimato.</summary>
    public (double X0, double Y0, double X1, double Y1) EstimatedBoundsToSynthetic(double[] bounds)
    {
        var corners = new[]
        {
            EstimatedToSynthetic(bounds[0], bounds[1]), EstimatedToSynthetic(bounds[2], bounds[1]),
            EstimatedToSynthetic(bounds[0], bounds[3]), EstimatedToSynthetic(bounds[2], bounds[3]),
        };
        return (corners.Min(c => c.X), corners.Min(c => c.Y), corners.Max(c => c.X), corners.Max(c => c.Y));
    }

    /// <summary>Indice della presa sintetica che contiene il punto (riferimento sintetico), oppure −1.</summary>
    public int HoldAt(double x, double y)
    {
        for (var index = 0; index < Synthetic.Holds.Count; index++)
        {
            if (Synthetic.Holds[index].Height(x, y) > 0)
            {
                return index;
            }
        }

        return -1;
    }

    /// <summary>Indice della presa sintetica corrispondente a una presa estratta (dal centro del suo ingombro).</summary>
    public int SyntheticIndexOf(HoldsSplitter.Core.Holds.HoldDocument hold)
    {
        var bounds = EstimatedBoundsToSynthetic([
            hold.OriginPanelMm[0] + hold.RegionBoundsMm[0], hold.OriginPanelMm[1] + hold.RegionBoundsMm[1],
            hold.OriginPanelMm[0] + hold.RegionBoundsMm[2], hold.OriginPanelMm[1] + hold.RegionBoundsMm[3]]);
        var index = HoldAt((bounds.X0 + bounds.X1) / 2, (bounds.Y0 + bounds.Y1) / 2);
        return index >= 0 ? index : HoldAt(bounds.X0 + 5, bounds.Y0 + 5);
    }

    /// <summary>Indice della forma a L tra le prese sintetiche.</summary>
    public const int LShapeIndex = 2;

    /// <inheritdoc />
    public void Dispose() => _directory.Dispose();
}

/// <summary>
/// Utilità geometriche per i test sulla forma a L.
/// </summary>
public static class ShapeAssertions
{
    /// <summary>
    /// Indice di sovrapposizione (intersezione su unione) tra due insiemi di punti 2D rasterizzati a passo 1 mm.
    /// </summary>
    public static double Iou(IEnumerable<(double X, double Y)> a, IEnumerable<(double X, double Y)> b)
    {
        static HashSet<(int, int)> Cells(IEnumerable<(double X, double Y)> points) =>
            points.Select(p => ((int)Math.Floor(p.X), (int)Math.Floor(p.Y))).ToHashSet();
        var ca = Cells(a);
        var cb = Cells(b);
        var intersection = ca.Count(cb.Contains);
        return (double)intersection / (ca.Count + cb.Count - intersection);
    }

    /// <summary>
    /// Migliore sovrapposizione di un insieme di punti con una forma di riferimento, su rotazioni di 90° e
    /// dopo aver centrato entrambi sull'ingombro; facoltativamente specchiando X.
    /// </summary>
    public static double BestIou(IReadOnlyList<(double X, double Y)> points, IReadOnlyList<(double X, double Y)> reference, bool mirror)
    {
        static List<(double X, double Y)> Center(IEnumerable<(double X, double Y)> list)
        {
            var items = list.ToList();
            var cx = (items.Min(p => p.X) + items.Max(p => p.X)) / 2;
            var cy = (items.Min(p => p.Y) + items.Max(p => p.Y)) / 2;
            return items.Select(p => (p.X - cx, p.Y - cy)).ToList();
        }

        var source = mirror ? points.Select(p => (X: -p.X, p.Y)).ToList() : points.ToList();
        var best = 0.0;
        for (var quarter = 0; quarter < 4; quarter++)
        {
            var angle = quarter * Math.PI / 2;
            var c = Math.Round(Math.Cos(angle));
            var s = Math.Round(Math.Sin(angle));
            var rotated = source.Select(p => (p.X * c - p.Y * s, p.X * s + p.Y * c));
            best = Math.Max(best, Iou(Center(rotated), Center(reference)));
        }

        return best;
    }

    /// <summary>Punti a passo 0,5 mm della pianta della forma a L sintetica, centrata sul suo ingombro.</summary>
    public static List<(double X, double Y)> SyntheticLFootprint(SyntheticHold hold, double minHeight)
    {
        var result = new List<(double X, double Y)>();
        for (var x = 260.0; x <= 340; x += 0.5)
        {
            for (var y = 120.0; y <= 190; y += 0.5)
            {
                if (hold.Height(x, y) > minHeight)
                {
                    result.Add((x, y));
                }
            }
        }

        return result;
    }
}
