using System.Globalization;
using HoldsSplitter.Core.Geometry;
using HoldsSplitter.Core.Regions;

namespace HoldsSplitter.Core.Panel;

/// <summary>
/// Correzioni del pannello indicate dall'utente sulla vista dall'alto (§6.2, §6.3), salvate nei parametri della sessione.
/// I punti sono nel riferimento del file, così restano validi anche dopo che il riferimento del pannello è cambiato.
/// </summary>
public sealed class PanelCorrection
{
    /// <summary>Quattro angoli del rettangolo del pannello nel riferimento del file, oppure <c>null</c>.</summary>
    public double[][]? CornersFile { get; set; }

    /// <summary>Misura di scala tra due punti, oppure <c>null</c>.</summary>
    public ScaleMeasure? ScaleMeasure { get; set; }

    /// <summary>Vero se non c'è nessuna correzione.</summary>
    public bool IsEmpty => CornersFile is null && ScaleMeasure is null;
}

/// <summary>
/// Distanza reale tra due punti indicati dall'utente (§6.3): se presente, ha la precedenza sulla scala dai lati.
/// </summary>
public sealed class ScaleMeasure
{
    /// <summary>Primo punto, riferimento del file.</summary>
    public double[] PointAFile { get; set; } = [];

    /// <summary>Secondo punto, riferimento del file.</summary>
    public double[] PointBFile { get; set; } = [];

    /// <summary>Distanza reale tra i due punti, in mm.</summary>
    public double DistanceMm { get; set; }
}

/// <summary>
/// Applicazione delle correzioni dell'utente alla stima automatica del pannello.
/// </summary>
public static class PanelCorrector
{
    /// <summary>Origine del rettangolo in <see cref="PanelDocument.RectangleSource"/>: stima automatica.</summary>
    public const string AutomaticRectangle = "automatico";

    /// <summary>Origine del rettangolo in <see cref="PanelDocument.RectangleSource"/>: angoli indicati dall'utente.</summary>
    public const string UserCorners = "angoliUtente";

    /// <summary>
    /// Converte quattro angoli indicati sulla vista dall'alto (mm nel riferimento del pannello attuale) nel riferimento del file.
    /// </summary>
    public static double[][] CornersToFile(PanelDocument current, IReadOnlyList<PointMm> corners)
    {
        if (corners.Count != 4)
        {
            throw new ArgumentException("Servono esattamente quattro angoli.");
        }

        var frame = current.ToFrame();
        return corners.Select(corner => frame.PanelToFile(new Vec3d(corner.X, corner.Y, 0)).ToArray()).ToArray();
    }

    /// <summary>
    /// Crea una misura di scala da due punti della vista dall'alto (mm nel riferimento del pannello attuale, sulla superficie).
    /// </summary>
    public static ScaleMeasure MeasureToFile(PanelDocument current, PointMm a, PointMm b, double distanceMm)
    {
        if (!(distanceMm > 0) || double.IsInfinity(distanceMm))
        {
            throw new ArgumentException("La distanza reale deve essere positiva.");
        }

        var frame = current.ToFrame();
        var fileA = frame.PanelToFile(new Vec3d(a.X, a.Y, 0));
        var fileB = frame.PanelToFile(new Vec3d(b.X, b.Y, 0));
        if ((fileA - fileB).Length * current.MmPerUnit < 1)
        {
            throw new ArgumentException("I due punti della misura sono troppo vicini (meno di 1 mm).");
        }

        return new ScaleMeasure { PointAFile = fileA.ToArray(), PointBFile = fileB.ToArray(), DistanceMm = distanceMm };
    }

    /// <summary>
    /// Applica le correzioni a una stima automatica: gli angoli sostituiscono il rettangolo (passo 4 del §6.2), la misura
    /// sostituisce la scala (passo 5). Il piano resta quello stimato. Senza correzioni restituisce la stima invariata.
    /// </summary>
    public static PanelEstimate Apply(PanelEstimate automatic, PanelCorrection? correction, ScaleSide scaleFrom, double aspectTolerance = 0.03)
    {
        if (correction is null || correction.IsEmpty)
        {
            automatic.Document.RectangleSource = AutomaticRectangle;
            return automatic;
        }

        var auto = automatic.Document;
        var axisZ = Vec3d.FromArray(auto.AxisZ);
        var autoX = Vec3d.FromArray(auto.AxisX);
        var autoY = Vec3d.FromArray(auto.AxisY);
        var autoOrigin = Vec3d.FromArray(auto.OriginFile);
        var normal = Vec3d.FromArray(auto.PlaneNormal);
        var offset = auto.PlaneOffset;

        Vec3d axisX = autoX, axisY = autoY, origin = autoOrigin;
        var longUnits = auto.MeasuredLongUnits;
        var shortUnits = auto.MeasuredShortUnits;
        var rotationDeg = auto.RotationDeg;
        var rectangleSource = AutomaticRectangle;
        if (correction.CornersFile is { } cornersFile)
        {
            if (cornersFile.Length != 4 || cornersFile.Any(corner => corner.Length != 3))
            {
                throw new ArgumentException("Gli angoli del pannello devono essere quattro punti 3D.");
            }

            // Angoli proiettati sul piano, in coordinate 2D (u, v) sulla base automatica.
            var points = cornersFile.Select(corner =>
            {
                var p = Vec3d.FromArray(corner);
                p -= normal * (Vec3d.Dot(normal, p) - offset);
                var d = p - autoOrigin;
                return (U: Vec3d.Dot(d, autoX), V: Vec3d.Dot(d, autoY));
            }).ToArray();
            var (direction, lowX, highX, lowY, highY) = FitRectangle(points);

            // Asse X lungo il lato lungo, con lo stesso verso dell'asse automatico (l'immagine non si capovolge).
            axisX = (autoX * direction.U + autoY * direction.V).Normalized();
            axisY = Vec3d.Cross(axisZ, axisX).Normalized();
            origin = autoOrigin + autoX * (direction.U * lowX - direction.V * lowY) + autoY * (direction.V * lowX + direction.U * lowY);
            origin -= normal * (Vec3d.Dot(normal, origin) - offset);
            longUnits = highX - lowX;
            shortUnits = highY - lowY;
            rotationDeg = auto.RotationDeg + Math.Atan2(direction.V, direction.U) * 180 / Math.PI;
            rectangleSource = UserCorners;
        }

        if (!(longUnits > 0) || !(shortUnits > 0))
        {
            throw new ArgumentException("Il rettangolo indicato è degenere.");
        }

        var usedShort = scaleFrom == ScaleSide.Short;
        var sideScale = usedShort ? auto.DeclaredShortMm / shortUnits : auto.DeclaredLongMm / longUnits;
        var otherSideScale = usedShort ? auto.DeclaredLongMm / longUnits : auto.DeclaredShortMm / shortUnits;
        double mmPerUnit, alternative;
        string scaleSource, alternativeSource;
        string? scaleDescription = null;
        if (correction.ScaleMeasure is { } measure)
        {
            var distanceUnits = (Vec3d.FromArray(measure.PointAFile) - Vec3d.FromArray(measure.PointBFile)).Length;
            if (!(distanceUnits > 0) || !(measure.DistanceMm > 0))
            {
                throw new ArgumentException("La misura di scala non è valida.");
            }

            mmPerUnit = measure.DistanceMm / distanceUnits;
            alternative = sideScale;
            scaleSource = PanelDocument.ScaleSources.UserMeasure;
            alternativeSource = usedShort ? PanelDocument.ScaleSources.ShortSide : PanelDocument.ScaleSources.LongSide;
            scaleDescription = string.Format(CultureInfo.InvariantCulture, "dalla misura dell'utente ({0:0.#} mm tra due punti)", measure.DistanceMm);
        }
        else
        {
            mmPerUnit = sideScale;
            alternative = otherSideScale;
            scaleSource = usedShort ? PanelDocument.ScaleSources.ShortSide : PanelDocument.ScaleSources.LongSide;
            alternativeSource = usedShort ? PanelDocument.ScaleSources.LongSide : PanelDocument.ScaleSources.ShortSide;
        }

        var frame = new PanelFrame(origin, axisX, axisY, axisZ, mmPerUnit);
        var warnings = auto.Warnings.Where(warning => !warning.StartsWith(PanelEstimator.AspectWarningPrefix, StringComparison.Ordinal)).ToList();
        if (PanelEstimator.AspectWarning(longUnits, shortUnits, auto.DeclaredLongMm, auto.DeclaredShortMm, mmPerUnit, alternative, usedShort, scaleDescription, aspectTolerance) is { } aspectWarning)
        {
            warnings.Insert(0, aspectWarning);
        }

        if (correction.ScaleMeasure is { } used)
        {
            warnings.Add(string.Format(
                ItalianNumbers.Format,
                "Scala dalla misura dell'utente ({0:0.#} mm tra due punti): {1:0.####} mm per unità. Dal lato {2} dichiarato sarebbe {3:0.####} ({4:+0.0;-0.0;0.0}%).",
                used.DistanceMm, mmPerUnit, usedShort ? "corto" : "lungo", alternative, (alternative / mmPerUnit - 1) * 100));
        }

        if (rectangleSource == UserCorners)
        {
            warnings.Add("Rettangolo del pannello indicato dall'utente con i quattro angoli.");
        }

        var flat = frame.FileToPanelFlat;
        var document = new PanelDocument
        {
            PlaneNormal = auto.PlaneNormal,
            PlaneOffset = auto.PlaneOffset,
            OriginFile = origin.ToArray(),
            AxisX = axisX.ToArray(),
            AxisY = axisY.ToArray(),
            AxisZ = axisZ.ToArray(),
            FileToPanel = flat.ToRows(),
            Determinant = frame.Determinant,
            MeasuredLongUnits = longUnits,
            MeasuredShortUnits = shortUnits,
            DeclaredLongMm = auto.DeclaredLongMm,
            DeclaredShortMm = auto.DeclaredShortMm,
            LongMm = longUnits * mmPerUnit,
            ShortMm = shortUnits * mmPerUnit,
            MmPerUnit = mmPerUnit,
            ScaleSource = scaleSource,
            AlternativeMmPerUnit = alternative,
            AlternativeScaleSource = alternativeSource,
            AlternativeScaleDifferencePercent = (alternative / mmPerUnit - 1) * 100,
            MeasuredAspect = longUnits / shortUnits,
            DeclaredAspect = auto.DeclaredAspect,
            RotationDeg = rotationDeg,
            RectangleSource = rectangleSource,
            Samples = auto.Samples,
            SampleStep = auto.SampleStep,
            PlaneInlierFraction = auto.PlaneInlierFraction,
            PlaneThresholdUnits = auto.PlaneThresholdUnits,
            Warnings = warnings,
        };

        // La densità dei vertici resta quella stimata: il numero di vertici nel rettangolo scala con l'area.
        var areaRatio = longUnits * shortUnits / Math.Max(1e-12, auto.MeasuredLongUnits * auto.MeasuredShortUnits);
        return new PanelEstimate
        {
            Frame = frame,
            Document = document,
            VerticesInsideEstimate = Math.Max(1, (long)Math.Round(automatic.VerticesInsideEstimate * areaRatio)),
        };
    }

    /// <summary>
    /// Rettangolo che meglio approssima quattro angoli in 2D: direzione del lato lungo (versore, media dei due lati
    /// lunghi opposti) e limiti lungo i due assi (media delle due coordinate minori e delle due maggiori).
    /// </summary>
    /// <returns>Versore del lato lungo, con componente lungo la prima coordinata non negativa, e limiti.</returns>
    public static ((double U, double V) Direction, double LowX, double HighX, double LowY, double HighY) FitRectangle(IReadOnlyList<(double U, double V)> corners)
    {
        if (corners.Count != 4)
        {
            throw new ArgumentException("Servono esattamente quattro angoli.");
        }

        // Ordine attorno al baricentro: gli angoli possono arrivare in qualsiasi ordine.
        var cu = corners.Average(p => p.U);
        var cv = corners.Average(p => p.V);
        var ordered = corners.OrderBy(p => Math.Atan2(p.V - cv, p.U - cu)).ToArray();
        (double U, double V) Edge(int k) => (ordered[(k + 1) % 4].U - ordered[k].U, ordered[(k + 1) % 4].V - ordered[k].V);
        static double Length((double U, double V) e) => Math.Sqrt(e.U * e.U + e.V * e.V);
        var e0 = Edge(0);
        var e1 = Edge(1);
        var e2 = Edge(2);
        var e3 = Edge(3);
        var pairA = (Length(e0) + Length(e2)) / 2;
        var pairB = (Length(e1) + Length(e3)) / 2;
        if (Math.Min(pairA, pairB) <= 0)
        {
            throw new ArgumentException("Il rettangolo indicato è degenere.");
        }

        // Lati opposti hanno verso opposto nel giro: si somma il primo con l'opposto del secondo.
        var (first, second) = pairA >= pairB ? (e0, e2) : (e1, e3);
        var du = first.U - second.U;
        var dv = first.V - second.V;
        var length = Math.Sqrt(du * du + dv * dv);
        du /= length;
        dv /= length;
        if (du < 0 || (du == 0 && dv < 0))
        {
            du = -du;
            dv = -dv;
        }

        var xs = corners.Select(p => p.U * du + p.V * dv).Order().ToArray();
        var ys = corners.Select(p => -p.U * dv + p.V * du).Order().ToArray();
        return ((du, dv), (xs[0] + xs[1]) / 2, (xs[2] + xs[3]) / 2, (ys[0] + ys[1]) / 2, (ys[2] + ys[3]) / 2);
    }
}
