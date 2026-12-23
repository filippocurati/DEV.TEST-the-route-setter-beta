namespace HoldsSplitter.Core.Holds;

/// <summary>
/// Tratto di pennello sul modello 3D della presa: una spezzata di centri (mm, riferimento della presa) con un raggio. Il
/// volume del tratto è l'unione delle capsule tra punti consecutivi (sfere di raggio <see cref="RadiusMm"/> trascinate
/// lungo ogni segmento); un tratto di un solo punto è una sfera. Usato dalla gomma (<see cref="ReconstructionSettings.EraserStrokes"/>,
/// id <c>g&lt;n&gt;</c>) e dall'area facoltativa della levigatura della presa (<see cref="HoldShapeSmoothing.Strokes"/>,
/// id <c>m&lt;n&gt;</c>, con il tipo).
/// </summary>
public sealed class BrushStroke
{
    /// <summary>Tipo per l'area della levigatura: leviga solo qui.</summary>
    public const string KindSmooth = "leviga";

    /// <summary>Tipo per l'area della levigatura: proteggi qui (non levigare).</summary>
    public const string KindProtect = "proteggi";

    /// <summary>Identificativo (<c>g&lt;n&gt;</c> per la gomma, <c>m&lt;n&gt;</c> per l'area della levigatura).</summary>
    public string Id { get; set; } = string.Empty;

    /// <summary>Solo per l'area della levigatura: <c>leviga</c> o <c>proteggi</c>; nullo per la gomma.</summary>
    public string? Kind { get; set; }

    /// <summary>Raggio, mm.</summary>
    public double RadiusMm { get; set; }

    /// <summary>Centri, mm nel riferimento della presa: [x, y, z] ciascuno.</summary>
    public List<double[]> Points { get; set; } = [];

    /// <summary>Copia indipendente.</summary>
    public BrushStroke Clone() => new()
    {
        Id = Id,
        Kind = Kind,
        RadiusMm = RadiusMm,
        Points = Points.Select(point => (double[])point.Clone()).ToList(),
    };

    /// <summary>Vero se il tratto è identico (id, tipo, raggio e punti).</summary>
    public bool SameAs(BrushStroke other) =>
        Id == other.Id && Kind == other.Kind && RadiusMm == other.RadiusMm && Points.Count == other.Points.Count &&
        Points.Zip(other.Points).All(pair => pair.First.SequenceEqual(pair.Second));
}

/// <summary>Tratto nuovo inviato dal client (senza id: lo assegna il server).</summary>
public sealed class BrushStrokeInput
{
    /// <summary>Per l'area della levigatura: <c>leviga</c> o <c>proteggi</c>; ignorato dalla gomma.</summary>
    public string? Kind { get; set; }

    /// <summary>Raggio, mm.</summary>
    public double RadiusMm { get; set; }

    /// <summary>Centri, mm nel riferimento della presa.</summary>
    public List<double[]?>? Points { get; set; }
}

/// <summary>Modifica di un elenco di tratti: prima <see cref="Clear"/>, poi <see cref="Remove"/>, poi <see cref="Add"/>.</summary>
public sealed class BrushStrokesPatch
{
    /// <summary>Vero per togliere tutti i tratti.</summary>
    public bool? Clear { get; set; }

    /// <summary>Identificativi dei tratti da togliere (annulla il singolo tratto).</summary>
    public List<string>? Remove { get; set; }

    /// <summary>Tratti da aggiungere, nell'ordine; ricevono id nuovi, mai riusati.</summary>
    public List<BrushStrokeInput?>? Add { get; set; }
}

/// <summary>Limiti dei tratti di pennello (gomma e area della levigatura).</summary>
/// <param name="MinRadiusMm">Raggio minimo.</param>
/// <param name="MaxRadiusMm">Raggio massimo.</param>
/// <param name="MaxStrokes">Tratti al più.</param>
/// <param name="MaxPointsPerStroke">Punti al più per tratto, dopo la compattazione.</param>
/// <param name="MaxTotalPoints">Punti al più in tutto, dopo la compattazione.</param>
public sealed record BrushStrokeLimits(double MinRadiusMm, double MaxRadiusMm, int MaxStrokes, int MaxPointsPerStroke, int MaxTotalPoints);

/// <summary>
/// Geometria e controllo dei tratti: appartenenza di un punto al volume, compattazione, validazione delle modifiche. La
/// stessa regola di appartenenza esiste in TypeScript (<c>web/src/holds/strokes.ts</c>) e nel worker
/// (<c>worker/holds_worker/eraser.py</c>).
/// </summary>
public static class BrushStrokes
{
    /// <summary>Limiti della gomma: raggio 0,3–30 mm, 300 tratti, 2.000 punti per tratto, 20.000 in tutto.</summary>
    public static readonly BrushStrokeLimits EraserLimits = new(0.3, 30, 300, 2_000, 20_000);

    /// <summary>Limiti dell'area della levigatura: raggio 0,5–40 mm, 200 tratti, 2.000 punti per tratto, 20.000 in tutto.</summary>
    public static readonly BrushStrokeLimits SmoothingMaskLimits = new(0.5, 40, 200, 2_000, 20_000);

    /// <summary>Distanza massima di un centro dall'origine della presa, mm.</summary>
    public const double MaxCenterDistanceMm = 1000;

    /// <summary>Tolleranza della compattazione, in frazione del raggio: il volume del tratto cambia al più di tanto.</summary>
    public const double CompactionTolerance = 0.05;

    /// <summary>
    /// Vero se il punto (x, y, z) è nel volume del tratto: distanza da almeno un segmento tra centri consecutivi (o dal
    /// centro, con un punto solo) non oltre il raggio. Calcolo in doppia precisione, uguale in TypeScript e Python.
    /// </summary>
    public static bool Contains(BrushStroke stroke, double x, double y, double z)
    {
        var r2 = stroke.RadiusMm * stroke.RadiusMm;
        var points = stroke.Points;
        if (points.Count == 1)
        {
            var p = points[0];
            var dx = x - p[0];
            var dy = y - p[1];
            var dz = z - p[2];
            return dx * dx + dy * dy + dz * dz <= r2;
        }

        for (var k = 0; k + 1 < points.Count; k++)
        {
            if (SegmentDistanceSquared(points[k], points[k + 1], x, y, z) <= r2)
            {
                return true;
            }
        }

        return false;
    }

    /// <summary>Quadrato della distanza del punto dal segmento a–b.</summary>
    public static double SegmentDistanceSquared(double[] a, double[] b, double x, double y, double z)
    {
        var abx = b[0] - a[0];
        var aby = b[1] - a[1];
        var abz = b[2] - a[2];
        var apx = x - a[0];
        var apy = y - a[1];
        var apz = z - a[2];
        var length2 = abx * abx + aby * aby + abz * abz;
        var s = length2 > 0 ? (apx * abx + apy * aby + apz * abz) / length2 : 0;
        if (s < 0)
        {
            s = 0;
        }
        else if (s > 1)
        {
            s = 1;
        }

        var dx = apx - s * abx;
        var dy = apy - s * aby;
        var dz = apz - s * abz;
        return dx * dx + dy * dy + dz * dz;
    }

    /// <summary>
    /// Per ogni punto (terne x, y, z consecutive) vero se è nel volume di almeno un tratto (opzionalmente solo dei tratti
    /// del tipo indicato). Usa una griglia dei punti per non provare ogni punto contro ogni segmento.
    /// </summary>
    public static bool[] Inside(IReadOnlyList<double> points, IReadOnlyList<BrushStroke> strokes, string? kind = null)
    {
        var count = points.Count / 3;
        var result = new bool[count];
        var selected = strokes.Where(stroke => kind is null || stroke.Kind == kind).ToList();
        if (count == 0 || selected.Count == 0)
        {
            return result;
        }

        const double cell = 4.0;
        var grid = new Dictionary<long, List<int>>();
        for (var i = 0; i < count; i++)
        {
            var key = CellKey(Math.Floor(points[i * 3] / cell), Math.Floor(points[i * 3 + 1] / cell), Math.Floor(points[i * 3 + 2] / cell));
            if (!grid.TryGetValue(key, out var list))
            {
                list = [];
                grid[key] = list;
            }

            list.Add(i);
        }

        foreach (var stroke in selected)
        {
            var r = stroke.RadiusMm;
            var segments = Math.Max(1, stroke.Points.Count - 1);
            for (var k = 0; k < segments; k++)
            {
                var a = stroke.Points[k];
                var b = stroke.Points[Math.Min(k + 1, stroke.Points.Count - 1)];
                var x0 = Math.Floor((Math.Min(a[0], b[0]) - r) / cell);
                var y0 = Math.Floor((Math.Min(a[1], b[1]) - r) / cell);
                var z0 = Math.Floor((Math.Min(a[2], b[2]) - r) / cell);
                var x1 = Math.Floor((Math.Max(a[0], b[0]) + r) / cell);
                var y1 = Math.Floor((Math.Max(a[1], b[1]) + r) / cell);
                var z1 = Math.Floor((Math.Max(a[2], b[2]) + r) / cell);
                for (var cz = z0; cz <= z1; cz++)
                {
                    for (var cy = y0; cy <= y1; cy++)
                    {
                        for (var cx = x0; cx <= x1; cx++)
                        {
                            if (!grid.TryGetValue(CellKey(cx, cy, cz), out var list))
                            {
                                continue;
                            }

                            foreach (var i in list)
                            {
                                if (!result[i] && SegmentDistanceSquared(a, b, points[i * 3], points[i * 3 + 1], points[i * 3 + 2]) <= r * r)
                                {
                                    result[i] = true;
                                }
                            }
                        }
                    }
                }
            }
        }

        return result;
    }

    /// <summary>
    /// Triangoli che la gomma toglie dall'anteprima: almeno un vertice o il baricentro nel volume dei tratti. È la regola
    /// del worker sui triangoli di <c>raw.ply</c>, applicata qui alla mesh mostrata (<c>recon.ply</c>).
    /// </summary>
    public static bool[] TrianglesInside(IReadOnlyList<float> positions, IReadOnlyList<int> triangles, IReadOnlyList<BrushStroke> strokes)
    {
        var vertexCount = positions.Count / 3;
        var triangleCount = triangles.Count / 3;
        var points = new double[(vertexCount + triangleCount) * 3];
        for (var i = 0; i < vertexCount * 3; i++)
        {
            points[i] = positions[i];
        }

        for (var t = 0; t < triangleCount; t++)
        {
            for (var c = 0; c < 3; c++)
            {
                double a = positions[triangles[t * 3] * 3 + c];
                double b = positions[triangles[t * 3 + 1] * 3 + c];
                double d = positions[triangles[t * 3 + 2] * 3 + c];
                points[(vertexCount + t) * 3 + c] = (a + b + d) / 3;
            }
        }

        var inside = Inside(points, strokes);
        var result = new bool[triangleCount];
        for (var t = 0; t < triangleCount; t++)
        {
            result[t] = inside[vertexCount + t] || inside[triangles[t * 3]] || inside[triangles[t * 3 + 1]] || inside[triangles[t * 3 + 2]];
        }

        return result;
    }

    /// <summary>
    /// Compatta una spezzata: punti arrotondati al centesimo di mm, doppioni consecutivi tolti, poi semplificazione di
    /// Douglas–Peucker con tolleranza <see cref="CompactionTolerance"/> × raggio (il volume del tratto cambia al più di
    /// tanto, sempre per difetto o per eccesso entro la tolleranza).
    /// </summary>
    public static List<double[]> Compact(IReadOnlyList<double[]> points, double radiusMm)
    {
        var rounded = new List<double[]>();
        foreach (var point in points)
        {
            var value = point.Select(c => Math.Round(c, 2)).ToArray();
            if (rounded.Count == 0 || !rounded[^1].SequenceEqual(value))
            {
                rounded.Add(value);
            }
        }

        if (rounded.Count <= 2)
        {
            return rounded;
        }

        var keep = new bool[rounded.Count];
        keep[0] = true;
        keep[^1] = true;
        var tolerance2 = CompactionTolerance * radiusMm * CompactionTolerance * radiusMm;
        var stack = new Stack<(int First, int Last)>();
        stack.Push((0, rounded.Count - 1));
        while (stack.Count > 0)
        {
            var (first, last) = stack.Pop();
            var worst = -1;
            var worstDistance = tolerance2;
            for (var k = first + 1; k < last; k++)
            {
                var d = SegmentDistanceSquared(rounded[first], rounded[last], rounded[k][0], rounded[k][1], rounded[k][2]);
                if (d > worstDistance)
                {
                    worstDistance = d;
                    worst = k;
                }
            }

            if (worst >= 0)
            {
                keep[worst] = true;
                stack.Push((first, worst));
                stack.Push((worst, last));
            }
        }

        return rounded.Where((_, index) => keep[index]).ToList();
    }

    /// <summary>
    /// Applica una modifica a un elenco di tratti e restituisce il nuovo elenco (<paramref name="nextNumber"/> avanza di
    /// uno per ogni tratto aggiunto). Solleva <see cref="ArgumentException"/> in italiano se un valore non è valido: in quel
    /// caso nulla cambia. <paramref name="prefix"/> è la lettera degli id (<c>g</c> gomma, <c>m</c> area della levigatura);
    /// con <paramref name="requireKind"/> ogni tratto nuovo deve dire <c>leviga</c> o <c>proteggi</c>.
    /// </summary>
    public static List<BrushStroke> ApplyPatch(
        IReadOnlyList<BrushStroke> current, BrushStrokesPatch patch, BrushStrokeLimits limits, string prefix, bool requireKind, ref int nextNumber, string what)
    {
        var result = patch.Clear == true ? [] : current.Select(stroke => stroke.Clone()).ToList();
        foreach (var id in patch.Remove ?? [])
        {
            var index = result.FindIndex(stroke => string.Equals(stroke.Id, id, StringComparison.OrdinalIgnoreCase));
            if (index < 0)
            {
                throw new ArgumentException($"{what}: tratto inesistente '{id}'.");
            }

            result.RemoveAt(index);
        }

        var number = Math.Max(1, nextNumber);
        foreach (var input in patch.Add ?? [])
        {
            if (input is null)
            {
                throw new ArgumentException($"{what}: tratto vuoto.");
            }

            string? kind = null;
            if (requireKind)
            {
                if (input.Kind is not (BrushStroke.KindSmooth or BrushStroke.KindProtect))
                {
                    throw new ArgumentException($"{what}: il tipo del tratto deve essere '{BrushStroke.KindSmooth}' o '{BrushStroke.KindProtect}'.");
                }

                kind = input.Kind;
            }

            if (!double.IsFinite(input.RadiusMm) || input.RadiusMm < limits.MinRadiusMm || input.RadiusMm > limits.MaxRadiusMm)
            {
                throw new ArgumentException(string.Format(ItalianNumbers.Format, "{0}: il raggio deve essere tra {1:0.0##} e {2:0} mm.", what, limits.MinRadiusMm, limits.MaxRadiusMm));
            }

            var points = input.Points ?? [];
            if (points.Count == 0)
            {
                throw new ArgumentException($"{what}: un tratto deve avere almeno un punto.");
            }

            foreach (var point in points)
            {
                if (point is not { Length: 3 } || point.Any(value => !double.IsFinite(value)) ||
                    Math.Sqrt(point[0] * point[0] + point[1] * point[1] + point[2] * point[2]) > MaxCenterDistanceMm)
                {
                    throw new ArgumentException($"{what}: ogni punto deve essere [x, y, z] in mm vicino alla presa.");
                }
            }

            var radius = Math.Round(input.RadiusMm, 2);
            var compacted = Compact(points!, radius);
            if (compacted.Count > limits.MaxPointsPerStroke)
            {
                throw new ArgumentException(string.Format(ItalianNumbers.Format, "{0}: al più {1:#,0} punti per tratto dopo la compattazione (ricevuti {2:#,0}): dividi il tratto.", what, limits.MaxPointsPerStroke, compacted.Count));
            }

            result.Add(new BrushStroke { Id = $"{prefix}{number.ToString(System.Globalization.CultureInfo.InvariantCulture)}", Kind = kind, RadiusMm = radius, Points = compacted });
            number++;
        }

        if (result.Count > limits.MaxStrokes)
        {
            throw new ArgumentException($"{what}: al più {limits.MaxStrokes} tratti per presa.");
        }

        var total = result.Sum(stroke => stroke.Points.Count);
        if (total > limits.MaxTotalPoints)
        {
            throw new ArgumentException(string.Format(ItalianNumbers.Format, "{0}: al più {1:#,0} punti in tutto (sarebbero {2:#,0}).", what, limits.MaxTotalPoints, total));
        }

        nextNumber = number;
        return result;
    }

    private static long CellKey(double x, double y, double z) =>
        (((long)x + 4096) * 8192 + ((long)y + 4096)) * 8192 + ((long)z + 4096);
}
