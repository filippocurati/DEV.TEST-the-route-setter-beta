using System.Globalization;
using HoldsSplitter.Core.Raster;

namespace HoldsSplitter.Core.Regions;

/// <summary>
/// Identificazione automatica delle regioni (§6.5) e funzioni di morfologia sulla griglia.
/// </summary>
public static class RegionDetector
{
    /// <summary>
    /// Identifica le regioni: maschera per altezza, apertura, componenti a 4 vicini, area minima, chiusura dei buchi.
    /// Gli identificativi partono da <paramref name="nextId"/>, che viene aggiornato.
    /// </summary>
    public static LabelMap Detect(AnalysisRaster raster, RegionParameters parameters, ref int nextId) =>
        Detect(raster, parameters, ref nextId, mergeGlossyHoles: false, out _);

    /// <summary>
    /// Come <see cref="Detect(AnalysisRaster, RegionParameters, ref int)"/>; con <paramref name="mergeGlossyHoles"/>
    /// (sessioni con prese lucide) i buchi senza dati racchiusi quasi solo da regioni vengono assorbiti e le regioni
    /// che toccano unite (<see cref="GlossyHoleMerger"/>). Gli identificativi seguono comunque l'ordine di scansione.
    /// </summary>
    /// <param name="raster">Raster di analisi.</param>
    /// <param name="parameters">Parametri.</param>
    /// <param name="nextId">Primo identificativo libero, aggiornato.</param>
    /// <param name="mergeGlossyHoles">Attiva l'identificazione consapevole dei buchi.</param>
    /// <param name="merges">Unioni automatiche, con gli identificativi definitivi.</param>
    public static LabelMap Detect(AnalysisRaster raster, RegionParameters parameters, ref int nextId, bool mergeGlossyHoles, out IReadOnlyList<HoleMerge> merges)
    {
        var labels = DetectTemporary(raster, parameters);
        merges = [];
        if (mergeGlossyHoles)
        {
            merges = GlossyHoleMerger.Apply(raster, labels, parameters.MinHeightMm);
            if (merges.Count > 0)
            {
                FillEnclosedBackground(labels);
            }
        }

        // Identificativi definitivi in ordine di prima comparsa nella scansione (lo stesso delle componenti).
        var map = new Dictionary<int, int>();
        for (var cell = 0; cell < labels.Labels.Length; cell++)
        {
            int label = labels.Labels[cell];
            if (label == 0)
            {
                continue;
            }

            if (!map.TryGetValue(label, out var final))
            {
                if (nextId > ushort.MaxValue)
                {
                    throw new InvalidOperationException("Identificativi delle regioni esauriti (massimo 65535).");
                }

                final = nextId++;
                map[label] = final;
            }

            labels.Labels[cell] = (ushort)final;
        }

        merges = merges.Select(merge => merge with { Label = map[merge.Label] }).ToList();
        return labels;
    }

    /// <summary>Identificazione con etichette provvisorie 1, 2, … in ordine di scansione.</summary>
    private static LabelMap DetectTemporary(AnalysisRaster raster, RegionParameters parameters)
    {
        var nextId = 1;
        var w = raster.Width;
        var h = raster.Height;
        var mask = new bool[w * h];
        for (var cell = 0; cell < mask.Length; cell++)
        {
            mask[cell] = raster.Count[cell] > 0 && raster.HeightMm[cell] > parameters.MinHeightMm;
        }

        var radius = (int)Math.Round(parameters.OpeningMm / raster.CellMm);
        if (radius > 0)
        {
            mask = Dilate(Erode(mask, w, h, radius), w, h, radius);
        }

        var components = ConnectedComponents(mask, w, h, out var componentCount);
        var sizes = new int[componentCount + 1];
        foreach (var component in components)
        {
            sizes[component]++;
        }

        var cellArea = raster.CellMm * raster.CellMm;
        var ids = new ushort[componentCount + 1];
        for (var component = 1; component <= componentCount; component++)
        {
            if (sizes[component] * cellArea < parameters.MinAreaMm2)
            {
                continue;
            }

            if (nextId > ushort.MaxValue)
            {
                throw new InvalidOperationException("Identificativi delle regioni esauriti (massimo 65535).");
            }

            ids[component] = (ushort)nextId++;
        }

        var labels = new LabelMap(w, h, raster.CellMm);
        for (var cell = 0; cell < components.Length; cell++)
        {
            labels.Labels[cell] = ids[components[cell]];
        }

        FillEnclosedBackground(labels);
        return labels;
    }

    /// <summary>
    /// Assegna a una regione le zone di sfondo (comprese le celle senza dati) completamente racchiuse da essa.
    /// </summary>
    public static void FillEnclosedBackground(LabelMap labels)
    {
        var w = labels.Width;
        var h = labels.Height;
        var background = new bool[w * h];
        for (var cell = 0; cell < background.Length; cell++)
        {
            background[cell] = labels.Labels[cell] == 0;
        }

        var components = ConnectedComponents(background, w, h, out var count);
        var neighbor = new int[count + 1];
        var open = new bool[count + 1];
        for (var j = 0; j < h; j++)
        {
            for (var i = 0; i < w; i++)
            {
                var cell = j * w + i;
                var component = components[cell];
                if (component == 0 || open[component])
                {
                    continue;
                }

                if (i == 0 || j == 0 || i == w - 1 || j == h - 1)
                {
                    open[component] = true;
                    continue;
                }

                foreach (var other in (ReadOnlySpan<int>)[cell - 1, cell + 1, cell - w, cell + w])
                {
                    var label = labels.Labels[other];
                    if (label == 0)
                    {
                        continue;
                    }

                    if (neighbor[component] == 0)
                    {
                        neighbor[component] = label;
                    }
                    else if (neighbor[component] != label)
                    {
                        open[component] = true;
                    }
                }
            }
        }

        for (var cell = 0; cell < components.Length; cell++)
        {
            var component = components[cell];
            if (component != 0 && !open[component] && neighbor[component] != 0)
            {
                labels.Labels[cell] = (ushort)neighbor[component];
            }
        }
    }

    /// <summary>
    /// Componenti connesse a 4 vicini delle celle vere; 0 per le celle false, poi 1, 2, … in ordine di scansione.
    /// </summary>
    public static int[] ConnectedComponents(bool[] mask, int w, int h, out int count)
    {
        var result = new int[w * h];
        var queue = new int[w * h];
        count = 0;
        for (var start = 0; start < mask.Length; start++)
        {
            if (!mask[start] || result[start] != 0)
            {
                continue;
            }

            count++;
            var head = 0;
            var tail = 0;
            queue[tail++] = start;
            result[start] = count;
            while (head < tail)
            {
                var cell = queue[head++];
                var i = cell % w;
                var j = cell / w;
                if (i > 0 && mask[cell - 1] && result[cell - 1] == 0)
                {
                    result[cell - 1] = count;
                    queue[tail++] = cell - 1;
                }

                if (i < w - 1 && mask[cell + 1] && result[cell + 1] == 0)
                {
                    result[cell + 1] = count;
                    queue[tail++] = cell + 1;
                }

                if (j > 0 && mask[cell - w] && result[cell - w] == 0)
                {
                    result[cell - w] = count;
                    queue[tail++] = cell - w;
                }

                if (j < h - 1 && mask[cell + w] && result[cell + w] == 0)
                {
                    result[cell + w] = count;
                    queue[tail++] = cell + w;
                }
            }
        }

        return result;
    }

    /// <summary>Erosione con un disco di raggio <paramref name="radius"/> celle (fuori dalla griglia conta come falso).</summary>
    public static bool[] Erode(bool[] mask, int w, int h, int radius) => Morph(mask, w, h, radius, erode: true);

    /// <summary>Dilatazione con un disco di raggio <paramref name="radius"/> celle.</summary>
    public static bool[] Dilate(bool[] mask, int w, int h, int radius) => Morph(mask, w, h, radius, erode: false);

    private static bool[] Morph(bool[] mask, int w, int h, int radius, bool erode)
    {
        var offsets = new List<(int Di, int Dj)>();
        for (var dj = -radius; dj <= radius; dj++)
        {
            for (var di = -radius; di <= radius; di++)
            {
                if (di * di + dj * dj <= radius * radius)
                {
                    offsets.Add((di, dj));
                }
            }
        }

        var result = new bool[mask.Length];
        Parallel.For(0, h, j =>
        {
            for (var i = 0; i < w; i++)
            {
                var cell = j * w + i;
                if (erode)
                {
                    if (!mask[cell])
                    {
                        continue;
                    }

                    var keep = true;
                    foreach (var (di, dj) in offsets)
                    {
                        var x = i + di;
                        var y = j + dj;
                        if ((uint)x >= (uint)w || (uint)y >= (uint)h || !mask[y * w + x])
                        {
                            keep = false;
                            break;
                        }
                    }

                    result[cell] = keep;
                }
                else
                {
                    if (mask[cell])
                    {
                        result[cell] = true;
                        continue;
                    }

                    foreach (var (di, dj) in offsets)
                    {
                        var x = i + di;
                        var y = j + dj;
                        if ((uint)x < (uint)w && (uint)y < (uint)h && mask[y * w + x])
                        {
                            result[cell] = true;
                            break;
                        }
                    }
                }
            }
        });
        return result;
    }

    /// <summary>
    /// Calcola le statistiche di tutte le regioni presenti nelle etichette, ordinate per identificativo.
    /// </summary>
    public static List<RegionInfo> ComputeStatistics(AnalysisRaster raster, LabelMap labels)
    {
        var w = labels.Width;
        var h = labels.Height;
        var accumulators = new Dictionary<int, Accumulator>();
        for (var j = 0; j < h; j++)
        {
            for (var i = 0; i < w; i++)
            {
                var cell = j * w + i;
                int label = labels.Labels[cell];
                if (label == 0)
                {
                    continue;
                }

                if (!accumulators.TryGetValue(label, out var a))
                {
                    a = new Accumulator { I0 = i, J0 = j, I1 = i, J1 = j, MaxHeight = double.NegativeInfinity };
                    accumulators[label] = a;
                }

                a.Cells++;
                a.SumI += i;
                a.SumJ += j;
                a.I0 = Math.Min(a.I0, i);
                a.J0 = Math.Min(a.J0, j);
                a.I1 = Math.Max(a.I1, i);
                a.J1 = Math.Max(a.J1, j);
                if (i == 0 || j == 0 || i == w - 1 || j == h - 1)
                {
                    a.TouchesBorder = true;
                }

                if (raster.Count[cell] == 0)
                {
                    a.NoData++;
                    continue;
                }

                a.MaxHeight = Math.Max(a.MaxHeight, raster.HeightMm[cell]);
                a.R += ColorSpace.SrgbByteToLinear(raster.ColorSrgb[cell * 3]);
                a.G += ColorSpace.SrgbByteToLinear(raster.ColorSrgb[cell * 3 + 1]);
                a.B += ColorSpace.SrgbByteToLinear(raster.ColorSrgb[cell * 3 + 2]);
            }
        }

        // Cella più vicina al baricentro, per il numero dell'anteprima.
        var centroids = accumulators.ToDictionary(pair => pair.Key, pair => (pair.Value.SumI / pair.Value.Cells, pair.Value.SumJ / pair.Value.Cells));
        var bestCell = accumulators.ToDictionary(pair => pair.Key, _ => (Distance: double.MaxValue, I: 0, J: 0));
        for (var j = 0; j < h; j++)
        {
            for (var i = 0; i < w; i++)
            {
                int label = labels.Labels[j * w + i];
                if (label == 0)
                {
                    continue;
                }

                var (ci, cj) = centroids[label];
                var d = (i - ci) * (i - ci) + (j - cj) * (j - cj);
                if (d < bestCell[label].Distance)
                {
                    bestCell[label] = (d, i, j);
                }
            }
        }

        var cell2 = labels.CellMm * labels.CellMm;
        var regions = new List<RegionInfo>();
        foreach (var (id, a) in accumulators.OrderBy(pair => pair.Key))
        {
            var withData = a.Cells - a.NoData;
            regions.Add(new RegionInfo
            {
                Id = id,
                Fingerprint = labels.Fingerprint(id),
                Cells = a.Cells,
                AreaMm2 = Math.Round(a.Cells * cell2, 2),
                BoundsCells = [a.I0, a.J0, a.I1, a.J1],
                BoundsMm =
                [
                    Math.Round(a.I0 * labels.CellMm, 3),
                    Math.Round(a.J0 * labels.CellMm, 3),
                    Math.Round((a.I1 + 1) * labels.CellMm, 3),
                    Math.Round((a.J1 + 1) * labels.CellMm, 3),
                ],
                MaxHeightMm = withData > 0 ? Math.Round(a.MaxHeight, 2) : 0,
                MeanColorSrgb = withData > 0
                    ? [ToSrgb(a.R / withData), ToSrgb(a.G / withData), ToSrgb(a.B / withData)]
                    : [128, 128, 128],
                NoDataFraction = Math.Round((double)a.NoData / a.Cells, 4),
                TouchesBorder = a.TouchesBorder,
                LabelCellIj = [bestCell[id].I, bestCell[id].J],
            });
        }

        return regions;
    }

    /// <summary>Testo del confronto tra regioni trovate e prese attese.</summary>
    public static string? CompareExpected(int found, int? expected) => expected is null
        ? null
        : found == expected
            ? string.Format(CultureInfo.InvariantCulture, "Trovate {0} regioni, come atteso.", found)
            : string.Format(CultureInfo.InvariantCulture, "Trovate {0} regioni, attese {1} prese ({2:+0;-0}).", found, expected, found - expected);

    private static int ToSrgb(double linear) => (int)Math.Round(ColorSpace.LinearToSrgb(linear) * 255);

    private sealed class Accumulator
    {
        public int Cells;
        public int NoData;
        public double SumI;
        public double SumJ;
        public int I0;
        public int J0;
        public int I1;
        public int J1;
        public double MaxHeight;
        public double R;
        public double G;
        public double B;
        public bool TouchesBorder;
    }
}
