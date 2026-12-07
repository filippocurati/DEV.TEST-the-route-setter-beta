using System.Globalization;
using HoldsSplitter.Core.Geometry;
using HoldsSplitter.Core.Glb;
using HoldsSplitter.Core.Panel;

namespace HoldsSplitter.Core.Raster;

/// <summary>
/// Parametri del raster di analisi (§6.4).
/// </summary>
public sealed record RasterParameters
{
    /// <summary>Lato della cella richiesto, in mm.</summary>
    public double CellMm { get; init; } = 0.5;

    /// <summary>Se vero, il lato della cella viene aumentato quando i vertici sono troppo radi.</summary>
    public bool AutoCellSize { get; init; } = true;

    /// <summary>Numero minimo atteso di vertici per cella sotto il quale il lato viene aumentato.</summary>
    public double MinVerticesPerCell { get; init; } = 2.0;

    /// <summary>Fasce delle passate della superficie quadratica, in mm (§6.2 passo 6).</summary>
    public double[] SurfaceBandsMm { get; init; } = [6, 3, 1.2, 1.2];

    /// <summary>Soglia di altezza dei dati fuori dal rettangolo, in mm: quella delle regioni (§6.5).</summary>
    public double OutsideMinHeightMm { get; init; } = 4;

    /// <summary>Distanza dal bordo oltre la quale i dati fuori dal rettangolo contano per l'avviso, in mm.</summary>
    public double OutsideWarningDistanceMm { get; init; } = 2;

    /// <summary>Area minima coperta dai dati oltre la distanza dell'avviso, in mm² (circa 500 vertici sui modelli reali).</summary>
    public double OutsideWarningAreaMm2 { get; init; } = 25;

    /// <summary>Numero minimo di vertici oltre la distanza dell'avviso.</summary>
    public long OutsideWarningMinVertices { get; init; } = 50;

    /// <summary>Fascia attorno al rettangolo esaminata per i dati fuori, in mm; oltre è sfondo della scansione.</summary>
    public double OutsideSearchBandMm { get; init; } = 150;

    /// <summary>Numero massimo di vertici candidati conservati in memoria per la diagnostica dei dati fuori.</summary>
    public int OutsideMaxCandidates { get; init; } = 4_000_000;
}

/// <summary>
/// Costruisce il raster di analisi con una passata completa sui vertici e adatta la superficie del pannello.
/// </summary>
public static class RasterBuilder
{
    /// <summary>
    /// Costruisce il raster, adatta la superficie quadratica e completa il documento del pannello.
    /// </summary>
    /// <returns>Il raster e il riferimento del pannello con la superficie.</returns>
    public static (AnalysisRaster Raster, PanelFrame Frame) Build(
        GlbStreamReader reader,
        PanelEstimate estimate,
        RasterParameters? parameters = null,
        IProgress<PipelineProgress>? progress = null,
        CancellationToken cancellationToken = default)
    {
        parameters ??= new RasterParameters();
        var document = estimate.Document;
        var frame = estimate.Frame;

        // Densità dei vertici e lato della cella.
        var areaMm2 = document.LongMm * document.ShortMm;
        var inside = Math.Max(1, estimate.VerticesInsideEstimate);
        var areaPerVertex = areaMm2 / inside;
        var meanSpacing = Math.Sqrt(2 * areaPerVertex / Math.Sqrt(3));
        var cellMm = parameters.CellMm;
        document.CellMmRequested = cellMm;
        document.MeanVertexSpacingMm = meanSpacing;
        if (parameters.AutoCellSize && cellMm * cellMm / areaPerVertex < parameters.MinVerticesPerCell)
        {
            var adjusted = Math.Ceiling(2 * meanSpacing / 0.05) * 0.05;
            if (adjusted > cellMm)
            {
                document.Warnings.Add(string.Format(
                    CultureInfo.InvariantCulture,
                    "I vertici sono radi (distanza media stimata {0:0.00} mm): la cella del raster è stata aumentata da {1:0.00} a {2:0.00} mm.",
                    meanSpacing, cellMm, adjusted));
                cellMm = adjusted;
            }
        }

        var width = Math.Max(1, (int)Math.Ceiling(document.LongMm / cellMm - 1e-9));
        var height = Math.Max(1, (int)Math.Ceiling(document.ShortMm / cellMm - 1e-9));
        var raster = new AnalysisRaster(width, height, cellMm);
        var top = new float[raster.CellCount];
        Array.Fill(top, float.NegativeInfinity);
        var topColor = new float[raster.CellCount * 3];

        var transform = frame.FileToPanelFlat;
        var inverseCell = 1.0 / cellMm;

        // Diagnostica dei dati fuori dal rettangolo: la superficie non è ancora nota, quindi si conservano i vertici
        // vicini al rettangolo e non troppo bassi, e l'altezza vera si calcola dopo l'adattamento della superficie.
        // Margine di 20 mm sulla quota piatta: il pannello si scosta dal piano di pochi millimetri.
        var longMm = document.LongMm;
        var shortMm = document.ShortMm;
        var band = parameters.OutsideSearchBandMm;
        var candidateMinZ = parameters.OutsideMinHeightMm - 20;
        var candidates = new List<float>();
        var truncated = false;
        var total = reader.VertexCount;
        foreach (var block in reader.ReadVertices(includeColors: true))
        {
            cancellationToken.ThrowIfCancellationRequested();
            var positions = block.Positions;
            var colors = block.Colors;
            for (var k = 0; k < block.Count; k++)
            {
                double px = positions[k * 3], py = positions[k * 3 + 1], pz = positions[k * 3 + 2];
                var x = transform.M00 * px + transform.M01 * py + transform.M02 * pz + transform.T0;
                var y = transform.M10 * px + transform.M11 * py + transform.M12 * pz + transform.T1;
                var i = (int)Math.Floor(x * inverseCell);
                var j = (int)Math.Floor(y * inverseCell);
                if ((uint)i >= (uint)width || (uint)j >= (uint)height)
                {
                    if (x >= -band && x <= longMm + band && y >= -band && y <= shortMm + band)
                    {
                        var zFlat = transform.M20 * px + transform.M21 * py + transform.M22 * pz + transform.T2;
                        if (zFlat > candidateMinZ)
                        {
                            if (candidates.Count < parameters.OutsideMaxCandidates * 3)
                            {
                                candidates.Add((float)x);
                                candidates.Add((float)y);
                                candidates.Add((float)zFlat);
                            }
                            else
                            {
                                truncated = true;
                            }
                        }
                    }

                    continue;
                }

                var z = (float)(transform.M20 * px + transform.M21 * py + transform.M22 * pz + transform.T2);
                var cell = j * width + i;
                raster.Count[cell]++;
                if (z > top[cell])
                {
                    top[cell] = z;
                    if (colors is not null)
                    {
                        topColor[cell * 3] = colors[k * 3];
                        topColor[cell * 3 + 1] = colors[k * 3 + 1];
                        topColor[cell * 3 + 2] = colors[k * 3 + 2];
                    }
                }
            }

            progress.Report("raster", (double)(block.Start + block.Count) / total, $"Raster di analisi {(block.Start + block.Count) * 100.0 / total:0}%");
        }

        var hasColor = reader.HasVertexColor;
        for (var cell = 0; cell < raster.CellCount; cell++)
        {
            if (raster.Count[cell] == 0)
            {
                continue;
            }

            for (var c = 0; c < 3; c++)
            {
                raster.ColorSrgb[cell * 3 + c] = hasColor ? ColorSpace.LinearToSrgbByte(topColor[cell * 3 + c]) : (byte)160;
            }
        }

        progress.Report("raster", 1, "Adattamento della superficie del pannello");
        var (surface, rms, usedCells) = FitSurface(raster, top, parameters.SurfaceBandsMm);
        var surfaceFrame = frame.WithSurface(surface);
        for (var j = 0; j < height; j++)
        {
            var y = raster.CenterY(j);
            for (var i = 0; i < width; i++)
            {
                var cell = j * width + i;
                if (raster.Count[cell] > 0)
                {
                    raster.HeightMm[cell] = (float)(top[cell] - surfaceFrame.SurfaceAt(raster.CenterX(i), y));
                }
            }
        }

        document.Surface = surface;
        document.SurfaceRmsMm = rms;
        document.SurfaceCells = usedCells;
        document.CellMm = cellMm;
        document.RasterWidth = width;
        document.RasterHeight = height;
        document.PanelColorSrgb = MedianPanelColor(raster);

        document.OutsideData = AnalyzeOutside(candidates, truncated, surfaceFrame, document, areaPerVertex, parameters);

        var filled = raster.Count.Count(count => count > 0);
        if (filled < raster.CellCount * 0.5)
        {
            document.Warnings.Add(string.Format(
                CultureInfo.InvariantCulture,
                "Solo il {0:0}% delle celle del raster contiene vertici: controlla il rettangolo del pannello e la densità del modello.",
                100.0 * filled / raster.CellCount));
        }

        return (raster, surfaceFrame);
    }

    /// <summary>
    /// Conta, per ciascun lato, i vertici più alti della soglia delle regioni che cadono fuori dal rettangolo
    /// e aggiunge un avviso per i lati con dati non trascurabili oltre la distanza indicata.
    /// </summary>
    private static OutsideDataReport AnalyzeOutside(
        List<float> candidates, bool truncated, PanelFrame surfaceFrame, PanelDocument document, double areaPerVertex, RasterParameters parameters)
    {
        var longMm = document.LongMm;
        var shortMm = document.ShortMm;
        var sides = new[]
        {
            new OutsideSide { Side = "sinistro" },
            new OutsideSide { Side = "destro" },
            new OutsideSide { Side = "inferiore" },
            new OutsideSide { Side = "superiore" },
        };
        var distances = new double[4];
        for (var k = 0; k < candidates.Count; k += 3)
        {
            double x = candidates[k], y = candidates[k + 1];
            var h = candidates[k + 2] - surfaceFrame.SurfaceAt(x, y);
            if (h <= parameters.OutsideMinHeightMm)
            {
                continue;
            }

            distances[0] = -x;
            distances[1] = x - longMm;
            distances[2] = -y;
            distances[3] = y - shortMm;
            for (var side = 0; side < 4; side++)
            {
                var d = distances[side];
                if (d <= 0)
                {
                    continue;
                }

                var entry = sides[side];
                entry.Vertices++;
                entry.MaxDistanceMm = Math.Max(entry.MaxDistanceMm, d);
                if (d > parameters.OutsideWarningDistanceMm)
                {
                    entry.VerticesBeyondWarningDistance++;
                }
            }
        }

        foreach (var entry in sides)
        {
            entry.MaxDistanceMm = Math.Round(entry.MaxDistanceMm, 2);
            entry.AreaBeyondWarningDistanceMm2 = Math.Round(entry.VerticesBeyondWarningDistance * areaPerVertex, 1);
            entry.Warned = entry.VerticesBeyondWarningDistance >= parameters.OutsideWarningMinVertices &&
                           entry.AreaBeyondWarningDistanceMm2 >= parameters.OutsideWarningAreaMm2;
            if (entry.Warned)
            {
                document.Warnings.Add(string.Format(
                    CultureInfo.InvariantCulture,
                    "Ci sono dati di prese oltre il bordo {0} del rettangolo (fino a {1:0.0} mm, {2} vertici oltre {3:0.#} mm): " +
                    "il rettangolo potrebbe essere stretto o la presa sporge dal pannello.",
                    entry.Side, entry.MaxDistanceMm, entry.VerticesBeyondWarningDistance, parameters.OutsideWarningDistanceMm));
            }
        }

        if (truncated)
        {
            document.Warnings.Add("Troppi dati attorno al rettangolo del pannello: i conteggi dei dati fuori dal rettangolo sono per difetto.");
        }

        return new OutsideDataReport
        {
            MinHeightMm = parameters.OutsideMinHeightMm,
            WarningDistanceMm = parameters.OutsideWarningDistanceMm,
            WarningAreaMm2 = parameters.OutsideWarningAreaMm2,
            WarningMinVertices = parameters.OutsideWarningMinVertices,
            MeanAreaPerVertexMm2 = Math.Round(areaPerVertex, 5),
            SearchBandMm = parameters.OutsideSearchBandMm,
            Sides = sides.ToList(),
            Truncated = truncated,
        };
    }

    /// <summary>
    /// Adatta la superficie quadratica con minimi quadrati ripetuti, restringendo la fascia delle celle accettate.
    /// </summary>
    public static (double[] Coefficients, double RmsMm, int Cells) FitSurface(AnalysisRaster raster, float[] top, double[] bands)
    {
        var coefficients = new double[6];
        var rms = double.NaN;
        var used = 0;
        const double scale = 1000.0; // coordinate normalizzate per il condizionamento
        Span<double> basis = stackalloc double[6];
        foreach (var band in bands)
        {
            var normal = new double[6, 6];
            var rhs = new double[6];
            used = 0;
            for (var j = 0; j < raster.Height; j++)
            {
                var y = raster.CenterY(j);
                for (var i = 0; i < raster.Width; i++)
                {
                    var cell = j * raster.Width + i;
                    if (raster.Count[cell] == 0)
                    {
                        continue;
                    }

                    var x = raster.CenterX(i);
                    var surface = Evaluate(coefficients, x, y);
                    var z = top[cell];
                    if (Math.Abs(z - surface) > band)
                    {
                        continue;
                    }

                    var xs = x / scale;
                    var ys = y / scale;
                    basis[0] = 1;
                    basis[1] = xs;
                    basis[2] = ys;
                    basis[3] = xs * xs;
                    basis[4] = xs * ys;
                    basis[5] = ys * ys;
                    for (var r = 0; r < 6; r++)
                    {
                        rhs[r] += basis[r] * z;
                        for (var c = r; c < 6; c++)
                        {
                            normal[r, c] += basis[r] * basis[c];
                        }
                    }

                    used++;
                }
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

            coefficients =
            [
                solution[0],
                solution[1] / scale,
                solution[2] / scale,
                solution[3] / (scale * scale),
                solution[4] / (scale * scale),
                solution[5] / (scale * scale),
            ];

            double sum = 0;
            var count = 0;
            for (var j = 0; j < raster.Height; j++)
            {
                var y = raster.CenterY(j);
                for (var i = 0; i < raster.Width; i++)
                {
                    var cell = j * raster.Width + i;
                    if (raster.Count[cell] == 0)
                    {
                        continue;
                    }

                    var residual = top[cell] - Evaluate(coefficients, raster.CenterX(i), y);
                    if (Math.Abs(residual) <= band)
                    {
                        sum += residual * residual;
                        count++;
                    }
                }
            }

            rms = count > 0 ? Math.Sqrt(sum / count) : double.NaN;
        }

        return (coefficients, rms, used);
    }

    private static double Evaluate(double[] c, double x, double y) =>
        c[0] + c[1] * x + c[2] * y + c[3] * x * x + c[4] * x * y + c[5] * y * y;

    private static int[] MedianPanelColor(AnalysisRaster raster)
    {
        var channels = new[] { new List<byte>(), new List<byte>(), new List<byte>() };
        var step = Math.Max(1, raster.CellCount / 500_000);
        for (var cell = 0; cell < raster.CellCount; cell += step)
        {
            if (raster.Count[cell] == 0 || Math.Abs(raster.HeightMm[cell]) > 1.2)
            {
                continue;
            }

            for (var c = 0; c < 3; c++)
            {
                channels[c].Add(raster.ColorSrgb[cell * 3 + c]);
            }
        }

        return channels.Select(list =>
        {
            if (list.Count == 0)
            {
                return 128;
            }

            list.Sort();
            return (int)list[list.Count / 2];
        }).ToArray();
    }
}
