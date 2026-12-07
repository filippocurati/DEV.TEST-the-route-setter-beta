using System.Globalization;
using HoldsSplitter.Core.Geometry;
using HoldsSplitter.Core.Glb;

namespace HoldsSplitter.Core.Panel;

/// <summary>
/// Lato del pannello da cui si ricava la scala (§6.3).
/// </summary>
public enum ScaleSide
{
    /// <summary>Lato lungo dichiarato diviso lato lungo misurato (predefinito, §6.3).</summary>
    Long,

    /// <summary>Lato corto dichiarato diviso lato corto misurato.</summary>
    Short,
}

/// <summary>
/// Parametri della stima del pannello (§6.2).
/// </summary>
public sealed record PanelEstimationParameters
{
    /// <summary>Numero di campioni desiderato.</summary>
    public int TargetSamples { get; init; } = 400_000;

    /// <summary>Iterazioni RANSAC.</summary>
    public int RansacIterations { get; init; } = 400;

    /// <summary>Soglia del piano come frazione della diagonale dell'ingombro.</summary>
    public double ThresholdFraction { get; init; } = 0.0015;

    /// <summary>Seme fisso di RANSAC.</summary>
    public int Seed { get; init; } = 1234567;

    /// <summary>Ampiezza della ricerca dell'angolo del rettangolo, in gradi (da −valore a +valore).</summary>
    public double AngleRangeDeg { get; init; } = 45;

    /// <summary>Passo della ricerca dell'angolo, in gradi.</summary>
    public double AngleStepDeg { get; init; } = 0.25;

    /// <summary>Percentile inferiore usato solo nella ricerca dell'angolo del rettangolo.</summary>
    public double LowPercentile { get; init; } = 0.5;

    /// <summary>Percentile superiore usato solo nella ricerca dell'angolo del rettangolo.</summary>
    public double HighPercentile { get; init; } = 99.5;

    /// <summary>
    /// Fasce della superficie quadratica adattata ai campioni prima del rettangolo, in multipli della soglia del piano.
    /// </summary>
    public double[] SurfaceBandsInThresholds { get; init; } = [3, 1.5, 0.6, 0.6];

    /// <summary>Un campione è "pannello" se dista dalla superficie al più tante soglie del piano.</summary>
    public double PanelBandInThresholds { get; init; } = 1.0;

    /// <summary>Un campione è "presa" se sta sopra la superficie di oltre tante soglie del piano.</summary>
    public double HoldBandInThresholds { get; init; } = 2.0;

    /// <summary>Numero di fasce in cui si divide il pannello per misurare ciascun bordo.</summary>
    public int EdgeBands { get; init; } = 60;

    /// <summary>
    /// Buco massimo tra campioni consecutivi lungo una fascia, come frazione del lato: oltre, i campioni successivi
    /// sono considerati staccati dal pannello.
    /// </summary>
    public double EdgeGapFraction { get; init; } = 0.08;

    /// <summary>
    /// Una fascia è "coperta da una presa" se ci sono campioni di presa entro questa frazione del lato dal bordo trovato:
    /// in quella fascia il bordo vero non è visibile e la fascia non viene usata.
    /// </summary>
    public double EdgeOcclusionFraction { get; init; } = 0.02;

    /// <summary>Numero minimo di campioni di pannello in una fascia perché sia usata.</summary>
    public int EdgeMinBandSamples { get; init; } = 10;

    /// <summary>Soglia dell'avviso sulla proporzione (0,03 = 3%).</summary>
    public double AspectTolerance { get; init; } = 0.03;

    /// <summary>Lato da cui si ricava la scala.</summary>
    public ScaleSide ScaleFrom { get; init; } = ScaleSide.Long;
}

/// <summary>
/// Esito della stima del pannello prima della costruzione del raster.
/// </summary>
public sealed class PanelEstimate
{
    /// <summary>Riferimento del pannello (superficie ancora piatta).</summary>
    public required PanelFrame Frame { get; init; }

    /// <summary>Documento con i dati misurati, da completare con raster e superficie.</summary>
    public required PanelDocument Document { get; init; }

    /// <summary>Stima del numero di vertici che cadono nel rettangolo del pannello.</summary>
    public required long VerticesInsideEstimate { get; init; }
}

/// <summary>
/// Stima del piano, del rettangolo e della scala del pannello (§6.2 passi 1–5 e §6.3).
/// </summary>
public static class PanelEstimator
{
    /// <summary>
    /// Stima il pannello leggendo un campione di vertici.
    /// </summary>
    /// <param name="reader">Lettore del GLB.</param>
    /// <param name="declaredLongMm">Lato lungo dichiarato, in mm.</param>
    /// <param name="declaredShortMm">Lato corto dichiarato, in mm.</param>
    /// <param name="parameters">Parametri; <c>null</c> per i predefiniti.</param>
    /// <param name="progress">Avanzamento facoltativo.</param>
    /// <param name="cancellationToken">Annullamento.</param>
    public static PanelEstimate Estimate(
        GlbStreamReader reader,
        double declaredLongMm,
        double declaredShortMm,
        PanelEstimationParameters? parameters = null,
        IProgress<PipelineProgress>? progress = null,
        CancellationToken cancellationToken = default)
    {
        if (declaredLongMm <= 0 || declaredShortMm <= 0)
        {
            throw new ArgumentException("I lati del pannello devono essere positivi.");
        }

        if (declaredShortMm > declaredLongMm)
        {
            throw new ArgumentException("Il lato corto dichiarato è maggiore del lato lungo.");
        }

        parameters ??= new PanelEstimationParameters();
        var samples = ReadSamples(reader, parameters.TargetSamples, out var step, progress, cancellationToken);
        var n = samples.Length / 3;
        if (n < 10)
        {
            throw new InvalidDataException("Il modello ha troppo pochi vertici per stimare il pannello.");
        }

        // Diagonale dell'ingombro.
        var min = new Vec3d(double.MaxValue, double.MaxValue, double.MaxValue);
        var max = new Vec3d(double.MinValue, double.MinValue, double.MinValue);
        for (var k = 0; k < n; k++)
        {
            var p = Sample(samples, k);
            min = new Vec3d(Math.Min(min.X, p.X), Math.Min(min.Y, p.Y), Math.Min(min.Z, p.Z));
            max = new Vec3d(Math.Max(max.X, p.X), Math.Max(max.Y, p.Y), Math.Max(max.Z, p.Z));
        }

        var threshold = (max - min).Length * parameters.ThresholdFraction;
        progress.Report("pannello", 0.0, "Ricerca del piano (RANSAC)");
        var (normal, offset) = Ransac(samples, threshold, parameters, cancellationToken);
        for (var pass = 0; pass < 2; pass++)
        {
            (normal, offset) = RefinePlane(samples, normal, offset, threshold);
        }

        var above = 0;
        var below = 0;
        var inliers = 0;
        for (var k = 0; k < n; k++)
        {
            var d = Vec3d.Dot(normal, Sample(samples, k)) - offset;
            if (d > threshold)
            {
                above++;
            }
            else if (d < -threshold)
            {
                below++;
            }
            else
            {
                inliers++;
            }
        }

        if (below > above)
        {
            normal = -normal;
            offset = -offset;
        }

        progress.Report("pannello", 0.4, "Ricerca del rettangolo del pannello");

        // Base nel piano.
        var helper = Math.Abs(normal.X) < 0.9 ? new Vec3d(1, 0, 0) : new Vec3d(0, 1, 0);
        var u0 = Vec3d.Cross(helper, normal).Normalized();
        var v0 = Vec3d.Cross(normal, u0).Normalized();

        // Superficie quadratica sui campioni (nel piano, in unità del file): separa i campioni della superficie del
        // pannello da quelli delle prese, anche con il pannello incurvato di qualche millimetro.
        var su = new double[n];
        var sv = new double[n];
        var sh = new double[n];
        for (var k = 0; k < n; k++)
        {
            var p = Sample(samples, k);
            su[k] = Vec3d.Dot(p, u0);
            sv[k] = Vec3d.Dot(p, v0);
            sh[k] = Vec3d.Dot(normal, p) - offset;
        }

        var surface = SampleSurface.Fit(su, sv, sh, -2 * threshold, parameters.SurfaceBandsInThresholds.Select(f => f * threshold).ToArray());
        var panelA = new List<double>(n);
        var panelB = new List<double>(n);
        var holdA = new List<double>();
        var holdB = new List<double>();
        for (var k = 0; k < n; k++)
        {
            if (sh[k] < -2 * threshold)
            {
                continue;
            }

            var r = sh[k] - surface.At(su[k], sv[k]);
            if (Math.Abs(r) <= parameters.PanelBandInThresholds * threshold)
            {
                panelA.Add(su[k]);
                panelB.Add(sv[k]);
            }
            else if (r > parameters.HoldBandInThresholds * threshold)
            {
                holdA.Add(su[k]);
                holdB.Add(sv[k]);
            }
        }

        if (panelA.Count < 10)
        {
            throw new InvalidDataException("Troppo pochi punti sul piano del pannello.");
        }

        // Angolo: rettangolo di area minima dei campioni del pannello (percentili approssimati).
        var a = panelA.ToArray();
        var b = panelB.ToArray();
        var angleSteps = (int)Math.Round(2 * parameters.AngleRangeDeg / parameters.AngleStepDeg);
        var areas = new double[angleSteps + 1];
        Parallel.For(0, angleSteps + 1, new ParallelOptions { CancellationToken = cancellationToken }, () => (new double[a.Length], new double[a.Length]), (index, _, buffers) =>
        {
            var theta = (-parameters.AngleRangeDeg + index * parameters.AngleStepDeg) * Math.PI / 180;
            var (u, v) = buffers;
            Rotate(a, b, theta, u, v);
            var lu = ApproximateRange(u, parameters.LowPercentile, parameters.HighPercentile);
            var lv = ApproximateRange(v, parameters.LowPercentile, parameters.HighPercentile);
            areas[index] = lu * lv;
            return buffers;
        }, _ => { });

        var best = 0;
        for (var index = 1; index < areas.Length; index++)
        {
            if (areas[index] < areas[best])
            {
                best = index;
            }
        }

        var bestDeg = -parameters.AngleRangeDeg + best * parameters.AngleStepDeg;
        var bestTheta = bestDeg * Math.PI / 180;
        var uValues = new double[a.Length];
        var vValues = new double[a.Length];
        Rotate(a, b, bestTheta, uValues, vValues);
        var holdU = new double[holdA.Count];
        var holdV = new double[holdA.Count];
        Rotate(holdA.ToArray(), holdB.ToArray(), bestTheta, holdU, holdV);

        // Lati: bordo misurato fascia per fascia, indipendente dalla densità dei vertici (vedi MeasureEdges).
        var (uLow, uHigh) = MeasureEdges(uValues, vValues, holdU, holdV, parameters);
        var (vLow, vHigh) = MeasureEdges(vValues, uValues, holdV, holdU, parameters);

        var dirU = u0 * Math.Cos(bestTheta) + v0 * Math.Sin(bestTheta);
        var dirV = u0 * -Math.Sin(bestTheta) + v0 * Math.Cos(bestTheta);

        // L'asse X è il lato lungo; Y = Z × X.
        Vec3d axisX;
        double xLow, xHigh;
        if (uHigh - uLow >= vHigh - vLow)
        {
            axisX = dirU;
            (xLow, xHigh) = (uLow, uHigh);
        }
        else
        {
            axisX = dirV;
            (xLow, xHigh) = (vLow, vHigh);
        }

        var axisZ = normal;
        var axisY = Vec3d.Cross(axisZ, axisX).Normalized();
        axisX = Vec3d.Cross(axisY, axisZ).Normalized();

        // Lati lungo l'asse Y scelto: ricavati dalle proiezioni sugli assi finali.
        double yLow, yHigh;
        if (Math.Abs(Vec3d.Dot(axisY, dirU)) > 0.5)
        {
            var sign = Math.Sign(Vec3d.Dot(axisY, dirU));
            (yLow, yHigh) = sign > 0 ? (uLow, uHigh) : (-uHigh, -uLow);
        }
        else
        {
            var sign = Math.Sign(Vec3d.Dot(axisY, dirV));
            (yLow, yHigh) = sign > 0 ? (vLow, vHigh) : (-vHigh, -vLow);
        }

        if (Math.Abs(Vec3d.Dot(axisX, dirU)) > 0.5 && Vec3d.Dot(axisX, dirU) < 0)
        {
            (xLow, xHigh) = (-xHigh, -xLow);
        }
        else if (Math.Abs(Vec3d.Dot(axisX, dirV)) > 0.5 && Vec3d.Dot(axisX, dirV) < 0)
        {
            (xLow, xHigh) = (-xHigh, -xLow);
        }

        var longUnits = xHigh - xLow;
        var shortUnits = yHigh - yLow;
        var origin = axisZ * offset + axisX * xLow + axisY * yLow;
        var scaleFromLong = declaredLongMm / longUnits;
        var scaleFromShort = declaredShortMm / shortUnits;
        var useShort = parameters.ScaleFrom == ScaleSide.Short;
        var mmPerUnit = useShort ? scaleFromShort : scaleFromLong;
        var alternativeMmPerUnit = useShort ? scaleFromLong : scaleFromShort;
        var alternativeDifference = (alternativeMmPerUnit / mmPerUnit - 1) * 100;
        var frame = new PanelFrame(origin, axisX, axisY, axisZ, mmPerUnit);

        var measuredAspect = longUnits / shortUnits;
        var declaredAspect = declaredLongMm / declaredShortMm;
        var warnings = new List<string>();
        if (AspectWarning(longUnits, shortUnits, declaredLongMm, declaredShortMm, mmPerUnit, alternativeMmPerUnit, useShort, null, parameters.AspectTolerance) is { } aspectWarning)
        {
            warnings.Add(aspectWarning);
        }

        if (!reader.HasVertexColor)
        {
            warnings.Add("Il modello non ha colori per vertice (COLOR_0): il colore delle prese andrà assegnato a mano.");
        }

        // Stima dei vertici nel rettangolo, per la densità.
        long inside = 0;
        for (var k = 0; k < n; k++)
        {
            var p = Sample(samples, k) - origin;
            var x = Vec3d.Dot(p, axisX);
            var y = Vec3d.Dot(p, axisY);
            if (x >= 0 && x <= longUnits && y >= 0 && y <= shortUnits)
            {
                inside++;
            }
        }

        var flat = frame.FileToPanelFlat;
        var document = new PanelDocument
        {
            PlaneNormal = normal.ToArray(),
            PlaneOffset = offset,
            OriginFile = origin.ToArray(),
            AxisX = axisX.ToArray(),
            AxisY = axisY.ToArray(),
            AxisZ = axisZ.ToArray(),
            FileToPanel = flat.ToRows(),
            Determinant = frame.Determinant,
            MeasuredLongUnits = longUnits,
            MeasuredShortUnits = shortUnits,
            DeclaredLongMm = declaredLongMm,
            DeclaredShortMm = declaredShortMm,
            LongMm = longUnits * mmPerUnit,
            ShortMm = shortUnits * mmPerUnit,
            MmPerUnit = mmPerUnit,
            ScaleSource = useShort ? PanelDocument.ScaleSources.ShortSide : PanelDocument.ScaleSources.LongSide,
            AlternativeMmPerUnit = alternativeMmPerUnit,
            AlternativeScaleSource = useShort ? PanelDocument.ScaleSources.LongSide : PanelDocument.ScaleSources.ShortSide,
            AlternativeScaleDifferencePercent = alternativeDifference,
            MeasuredAspect = measuredAspect,
            DeclaredAspect = declaredAspect,
            RotationDeg = bestDeg,
            Samples = n,
            SampleStep = step,
            PlaneInlierFraction = (double)inliers / n,
            PlaneThresholdUnits = threshold,
            Warnings = warnings,
        };
        progress.Report("pannello", 1.0, "Pannello stimato");
        return new PanelEstimate { Frame = frame, Document = document, VerticesInsideEstimate = inside * step };
    }

    /// <summary>Inizio del testo dell'avviso sulla proporzione, per riconoscerlo tra gli avvisi.</summary>
    public const string AspectWarningPrefix = "La proporzione misurata del pannello";

    /// <summary>
    /// Avviso sulla proporzione (§6.3), oppure <c>null</c> se la proporzione misurata è entro la tolleranza.
    /// </summary>
    /// <param name="longUnits">Lato lungo misurato, unità del file.</param>
    /// <param name="shortUnits">Lato corto misurato, unità del file.</param>
    /// <param name="declaredLongMm">Lato lungo dichiarato.</param>
    /// <param name="declaredShortMm">Lato corto dichiarato.</param>
    /// <param name="mmPerUnit">Scala usata.</param>
    /// <param name="alternativeMmPerUnit">Scala alternativa.</param>
    /// <param name="usedShort">Vero se la scala usata viene dal lato corto.</param>
    /// <param name="scaleDescription">Origine della scala, se non è un lato dichiarato (ad esempio la misura dell'utente).</param>
    /// <param name="tolerance">Tolleranza relativa.</param>
    public static string? AspectWarning(
        double longUnits, double shortUnits, double declaredLongMm, double declaredShortMm,
        double mmPerUnit, double alternativeMmPerUnit, bool usedShort, string? scaleDescription, double tolerance = 0.03)
    {
        var measuredAspect = longUnits / shortUnits;
        var declaredAspect = declaredLongMm / declaredShortMm;
        if (Math.Abs(measuredAspect / declaredAspect - 1) <= tolerance)
        {
            return null;
        }

        return string.Format(
            CultureInfo.InvariantCulture,
            AspectWarningPrefix + " ({0:0.000}:1) differisce di oltre il {1:0}% da quella dichiarata ({2:0.000}:1). " +
            "Con la scala calcolata {3}, il lato lungo risulterebbe {4:0.0} mm (dichiarato {5:0.0}) e il lato corto risulterebbe {6:0.0} mm (dichiarato {7:0.0}). " +
            "{8}",
            measuredAspect, tolerance * 100, declaredAspect,
            scaleDescription ?? (usedShort ? "dal lato corto" : "dal lato lungo"),
            longUnits * mmPerUnit, declaredLongMm, shortUnits * mmPerUnit, declaredShortMm,
            scaleDescription is null
                ? DescribeAlternative(usedShort, mmPerUnit, alternativeMmPerUnit)
                : string.Format(CultureInfo.InvariantCulture, "Dal lato {0} dichiarato la scala sarebbe {1:0.####} mm per unità ({2:+0.0;-0.0;0.0}%).",
                    usedShort ? "corto" : "lungo", alternativeMmPerUnit, (alternativeMmPerUnit / mmPerUnit - 1) * 100));
    }

    /// <summary>
    /// Testo della scala alternativa: mm per unità dall'altro lato e differenza percentuale rispetto a quella usata.
    /// </summary>
    public static string DescribeAlternative(bool usedShort, double mmPerUnit, double alternativeMmPerUnit) =>
        string.Format(
            CultureInfo.InvariantCulture,
            "Dal lato {0} la scala sarebbe {1:0.####} mm per unità ({2:+0.0;-0.0;0.0}% rispetto a quella usata, {3:0.####}).",
            usedShort ? "lungo" : "corto",
            alternativeMmPerUnit,
            (alternativeMmPerUnit / mmPerUnit - 1) * 100,
            mmPerUnit);

    private static Vec3d Sample(double[] samples, int k) => new(samples[k * 3], samples[k * 3 + 1], samples[k * 3 + 2]);

    private static double[] ReadSamples(GlbStreamReader reader, int target, out int step, IProgress<PipelineProgress>? progress, CancellationToken cancellationToken)
    {
        var total = reader.VertexCount;
        step = (int)Math.Max(1, (total + target - 1) / target);
        var result = new List<double>((int)Math.Min(total / step + 1, int.MaxValue / 4) * 3);
        foreach (var block in reader.ReadVertices(includeColors: false))
        {
            cancellationToken.ThrowIfCancellationRequested();
            var first = (int)((step - block.Start % step) % step);
            for (var k = first; k < block.Count; k += step)
            {
                result.Add(block.Positions[k * 3]);
                result.Add(block.Positions[k * 3 + 1]);
                result.Add(block.Positions[k * 3 + 2]);
            }

            progress.Report("pannello", 0, $"Campionamento dei vertici {(block.Start + block.Count) * 100.0 / total:0}%");
        }

        return result.ToArray();
    }

    private static (Vec3d Normal, double Offset) Ransac(double[] samples, double threshold, PanelEstimationParameters parameters, CancellationToken cancellationToken)
    {
        var n = samples.Length / 3;
        var random = new Random(parameters.Seed);
        var bestCount = -1;
        var bestNormal = new Vec3d(0, 0, 1);
        var bestOffset = 0.0;
        for (var iteration = 0; iteration < parameters.RansacIterations; iteration++)
        {
            cancellationToken.ThrowIfCancellationRequested();
            var p0 = Sample(samples, random.Next(n));
            var p1 = Sample(samples, random.Next(n));
            var p2 = Sample(samples, random.Next(n));
            var normal = Vec3d.Cross(p1 - p0, p2 - p0);
            if (normal.Length < 1e-12)
            {
                continue;
            }

            normal = normal.Normalized();
            var offset = Vec3d.Dot(normal, p0);
            var count = 0;
            for (var k = 0; k < n; k++)
            {
                var d = normal.X * samples[k * 3] + normal.Y * samples[k * 3 + 1] + normal.Z * samples[k * 3 + 2] - offset;
                if (d < threshold && d > -threshold)
                {
                    count++;
                }
            }

            if (count > bestCount)
            {
                bestCount = count;
                bestNormal = normal;
                bestOffset = offset;
            }
        }

        return (bestNormal, bestOffset);
    }

    private static (Vec3d Normal, double Offset) RefinePlane(double[] samples, Vec3d normal, double offset, double threshold)
    {
        var n = samples.Length / 3;
        double sx = 0, sy = 0, sz = 0;
        var count = 0;
        for (var k = 0; k < n; k++)
        {
            var p = Sample(samples, k);
            if (Math.Abs(Vec3d.Dot(normal, p) - offset) < threshold)
            {
                sx += p.X;
                sy += p.Y;
                sz += p.Z;
                count++;
            }
        }

        if (count < 3)
        {
            return (normal, offset);
        }

        var centroid = new Vec3d(sx / count, sy / count, sz / count);
        var covariance = new double[3, 3];
        for (var k = 0; k < n; k++)
        {
            var p = Sample(samples, k);
            if (Math.Abs(Vec3d.Dot(normal, p) - offset) >= threshold)
            {
                continue;
            }

            var d = p - centroid;
            covariance[0, 0] += d.X * d.X;
            covariance[0, 1] += d.X * d.Y;
            covariance[0, 2] += d.X * d.Z;
            covariance[1, 1] += d.Y * d.Y;
            covariance[1, 2] += d.Y * d.Z;
            covariance[2, 2] += d.Z * d.Z;
        }

        covariance[1, 0] = covariance[0, 1];
        covariance[2, 0] = covariance[0, 2];
        covariance[2, 1] = covariance[1, 2];
        var refined = LinearAlgebra.SmallestEigenvector(covariance);
        if (Vec3d.Dot(refined, normal) < 0)
        {
            refined = -refined;
        }

        return (refined, Vec3d.Dot(refined, centroid));
    }

    private static void Rotate(double[] a, double[] b, double theta, double[] u, double[] v)
    {
        var c = Math.Cos(theta);
        var s = Math.Sin(theta);
        for (var k = 0; k < a.Length; k++)
        {
            u[k] = a[k] * c + b[k] * s;
            v[k] = -a[k] * s + b[k] * c;
        }
    }

    /// <summary>
    /// Distanza tra i percentili indicati, approssimata con un istogramma (per la ricerca dell'angolo).
    /// </summary>
    private static double ApproximateRange(double[] values, double low, double high)
    {
        const int bins = 4096;
        var min = double.MaxValue;
        var max = double.MinValue;
        foreach (var value in values)
        {
            if (value < min)
            {
                min = value;
            }

            if (value > max)
            {
                max = value;
            }
        }

        if (max <= min)
        {
            return 0;
        }

        var histogram = new int[bins];
        var scale = (bins - 1) / (max - min);
        foreach (var value in values)
        {
            histogram[(int)((value - min) * scale)]++;
        }

        var lowCount = values.Length * low / 100.0;
        var highCount = values.Length * high / 100.0;
        double cumulative = 0;
        var lowBin = 0;
        var highBin = bins - 1;
        var lowFound = false;
        for (var bin = 0; bin < bins; bin++)
        {
            cumulative += histogram[bin];
            if (!lowFound && cumulative >= lowCount)
            {
                lowBin = bin;
                lowFound = true;
            }

            if (cumulative >= highCount)
            {
                highBin = bin;
                break;
            }
        }

        return (highBin - lowBin) / scale;
    }

    /// <summary>
    /// Misura i due bordi del pannello lungo l'asse <paramref name="along"/>, insensibile alla densità dei vertici.
    /// Il pannello è diviso in fasce trasversali; in ogni fascia, partendo dalla mediana dei campioni del pannello,
    /// si avanza verso ciascun bordo finché i campioni (pannello e prese) restano contigui, cioè senza buchi più larghi di
    /// <see cref="PanelEstimationParameters.EdgeGapFraction"/> del lato. Il bordo della fascia è l'ultimo campione di
    /// pannello raggiunto: è un estremo, non un percentile, quindi non dipende da quanti vertici ci sono vicino al bordo.
    /// Le fasce in cui vicino al bordo trovato ci sono campioni di presa sono scartate (il bordo vero è coperto o la presa
    /// sporge); il bordo è la mediana delle fasce rimaste.
    /// </summary>
    private static (double Low, double High) MeasureEdges(double[] along, double[] across, double[] holdAlong, double[] holdAcross, PanelEstimationParameters parameters)
    {
        var sortedAlong = (double[])along.Clone();
        Array.Sort(sortedAlong);
        var sortedAcross = (double[])across.Clone();
        Array.Sort(sortedAcross);
        var length = LinearAlgebra.PercentileSorted(sortedAlong, 99.5) - LinearAlgebra.PercentileSorted(sortedAlong, 0.5);
        var acrossLow = LinearAlgebra.PercentileSorted(sortedAcross, 1);
        var acrossHigh = LinearAlgebra.PercentileSorted(sortedAcross, 99);
        var bands = Math.Max(1, parameters.EdgeBands);
        var bandWidth = (acrossHigh - acrossLow) / bands;
        if (length <= 0 || bandWidth <= 0)
        {
            return (sortedAlong[0], sortedAlong[^1]);
        }

        var gap = parameters.EdgeGapFraction * length;
        var occlusion = parameters.EdgeOcclusionFraction * length;
        var panelBands = new List<double>[bands];
        var holdBands = new List<double>[bands];
        for (var band = 0; band < bands; band++)
        {
            panelBands[band] = [];
            holdBands[band] = [];
        }

        int BandOf(double value)
        {
            var band = (int)Math.Floor((value - acrossLow) / bandWidth);
            return band >= 0 && band < bands ? band : -1;
        }

        for (var k = 0; k < along.Length; k++)
        {
            var band = BandOf(across[k]);
            if (band >= 0)
            {
                panelBands[band].Add(along[k]);
            }
        }

        for (var k = 0; k < holdAlong.Length; k++)
        {
            var band = BandOf(holdAcross[k]);
            if (band >= 0)
            {
                holdBands[band].Add(holdAlong[k]);
            }
        }

        var lows = new List<double>();
        var highs = new List<double>();
        var allLows = new List<double>();
        var allHighs = new List<double>();
        for (var band = 0; band < bands; band++)
        {
            var panel = panelBands[band];
            if (panel.Count < parameters.EdgeMinBandSamples)
            {
                continue;
            }

            panel.Sort();
            var median = panel[panel.Count / 2];
            var combined = new List<(double Value, bool Hold)>(panel.Count + holdBands[band].Count);
            combined.AddRange(panel.Select(value => (value, false)));
            combined.AddRange(holdBands[band].Select(value => (value, true)));
            combined.Sort((x, y) => x.Value.CompareTo(y.Value));
            var start = combined.FindIndex(item => !item.Hold && item.Value >= median);

            // Verso il bordo superiore.
            var high = median;
            var holdNearHigh = new List<double>();
            for (var i = start + 1; i < combined.Count && combined[i].Value - combined[i - 1].Value <= gap; i++)
            {
                if (combined[i].Hold)
                {
                    holdNearHigh.Add(combined[i].Value);
                }
                else
                {
                    high = combined[i].Value;
                }
            }

            // Verso il bordo inferiore.
            var low = median;
            var holdNearLow = new List<double>();
            for (var i = start - 1; i >= 0 && combined[i + 1].Value - combined[i].Value <= gap; i--)
            {
                if (combined[i].Hold)
                {
                    holdNearLow.Add(combined[i].Value);
                }
                else
                {
                    low = combined[i].Value;
                }
            }

            allHighs.Add(high);
            allLows.Add(low);
            if (!holdNearHigh.Any(value => value >= high - occlusion))
            {
                highs.Add(high);
            }

            if (!holdNearLow.Any(value => value <= low + occlusion))
            {
                lows.Add(low);
            }
        }

        if (allHighs.Count == 0)
        {
            return (sortedAlong[0], sortedAlong[^1]);
        }

        var minimum = Math.Max(3, bands / 10);
        var edgeHigh = Median(highs.Count >= minimum ? highs : allHighs);
        var edgeLow = Median(lows.Count >= minimum ? lows : allLows);
        return (edgeLow, edgeHigh);
    }

    private static double Median(List<double> values)
    {
        values.Sort();
        var middle = values.Count / 2;
        return values.Count % 2 == 1 ? values[middle] : (values[middle - 1] + values[middle]) / 2;
    }

    /// <summary>
    /// Superficie quadratica <c>h = f(u, v)</c> adattata ai campioni con minimi quadrati ripetuti a fasce decrescenti.
    /// </summary>
    private sealed class SampleSurface
    {
        private readonly double[] _c;
        private readonly double _cu;
        private readonly double _cv;
        private readonly double _scale;

        private SampleSurface(double[] c, double cu, double cv, double scale)
        {
            _c = c;
            _cu = cu;
            _cv = cv;
            _scale = scale;
        }

        public double At(double u, double v)
        {
            var x = (u - _cu) / _scale;
            var y = (v - _cv) / _scale;
            return _c[0] + _c[1] * x + _c[2] * y + _c[3] * x * x + _c[4] * x * y + _c[5] * y * y;
        }

        public static SampleSurface Fit(double[] u, double[] v, double[] h, double minH, double[] bands)
        {
            var n = u.Length;
            double cu = 0, cv = 0;
            for (var k = 0; k < n; k++)
            {
                cu += u[k];
                cv += v[k];
            }

            cu /= n;
            cv /= n;
            double spread = 0;
            for (var k = 0; k < n; k++)
            {
                spread = Math.Max(spread, Math.Max(Math.Abs(u[k] - cu), Math.Abs(v[k] - cv)));
            }

            var surface = new SampleSurface(new double[6], cu, cv, spread > 0 ? spread : 1);
            Span<double> basis = stackalloc double[6];
            foreach (var band in bands)
            {
                var normal = new double[6, 6];
                var rhs = new double[6];
                var used = 0;
                for (var k = 0; k < n; k++)
                {
                    if (h[k] < minH || Math.Abs(h[k] - surface.At(u[k], v[k])) > band)
                    {
                        continue;
                    }

                    var x = (u[k] - cu) / surface._scale;
                    var y = (v[k] - cv) / surface._scale;
                    basis[0] = 1;
                    basis[1] = x;
                    basis[2] = y;
                    basis[3] = x * x;
                    basis[4] = x * y;
                    basis[5] = y * y;
                    for (var r = 0; r < 6; r++)
                    {
                        rhs[r] += basis[r] * h[k];
                        for (var c = r; c < 6; c++)
                        {
                            normal[r, c] += basis[r] * basis[c];
                        }
                    }

                    used++;
                }

                if (used < 6)
                {
                    break;
                }

                for (var r = 0; r < 6; r++)
                {
                    for (var c = 0; c < r; c++)
                    {
                        normal[r, c] = normal[c, r];
                    }
                }

                var solution = LinearAlgebra.Solve(normal, rhs);
                if (solution is null)
                {
                    break;
                }

                surface = new SampleSurface(solution, cu, cv, surface._scale);
            }

            return surface;
        }
    }
}
