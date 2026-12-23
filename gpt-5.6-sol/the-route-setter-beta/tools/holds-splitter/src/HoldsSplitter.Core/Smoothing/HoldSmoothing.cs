using HoldsSplitter.Core.Holds;
using HoldsSplitter.Core.Ply;

namespace HoldsSplitter.Core.Smoothing;

/// <summary>Opzioni della levigatura della presa.</summary>
/// <param name="Level">Livello del potenziometro, 0–100 (0 = spenta).</param>
/// <param name="EdgeSensitivity">Sensibilità del riconoscimento degli spigoli, 0–100 (predefinita 50).</param>
/// <param name="Strokes">Area facoltativa: tratti <c>leviga</c> (solo qui) e <c>proteggi</c> (non qui).</param>
public sealed record HoldSmoothingOptions(int Level, int EdgeSensitivity = HoldSmoothing.DefaultEdgeSensitivity, IReadOnlyList<BrushStroke>? Strokes = null);

/// <summary>Misure della levigatura della presa, da mostrare all'utente (forma regolare, non necessariamente vera).</summary>
public sealed class HoldSmoothingMetrics
{
    /// <summary>Livello.</summary>
    public int Level { get; init; }

    /// <summary>Scala dei difetti tolti, mm (lunghezza d'onda dimezzata dal filtro).</summary>
    public double ScaleMm { get; init; }

    /// <summary>Sensibilità degli spigoli.</summary>
    public int EdgeSensitivity { get; init; }

    /// <summary>Angolo equivalente della sensibilità (due facce a questo angolo sono uno spigolo), gradi; solo informativo.</summary>
    public double EdgeAngleDeg { get; init; }

    /// <summary>Vertici (fusi per posizione) della mesh.</summary>
    public int Vertices { get; init; }

    /// <summary>Vertici mossi dal filtro.</summary>
    public int FreeVertices { get; init; }

    /// <summary>Vertici fermi perché spigoli o fori riconosciuti.</summary>
    public int EdgeVertices { get; init; }

    /// <summary>Vertici fermi della base e della gonna (Z non oltre la quota del taglio).</summary>
    public int BaseVertices { get; init; }

    /// <summary>Vertici fermi per l'area (fuori dai tratti "leviga" o dentro i tratti "proteggi").</summary>
    public int MaskedVertices { get; init; }

    /// <summary>Spostamento rms su tutti i vertici, mm.</summary>
    public double RmsDisplacementMm { get; init; }

    /// <summary>Spostamento rms sui vertici mossi, mm.</summary>
    public double RmsDisplacementFreeMm { get; init; }

    /// <summary>Spostamento massimo, mm.</summary>
    public double MaxDisplacementMm { get; init; }

    /// <summary>Volume prima, mm³.</summary>
    public double VolumeBeforeMm3 { get; init; }

    /// <summary>Volume dopo il solo filtro (prima della correzione), mm³.</summary>
    public double VolumeFilteredMm3 { get; init; }

    /// <summary>Volume finale, mm³.</summary>
    public double VolumeAfterMm3 { get; init; }

    /// <summary>Variazione del volume finale, percentuale.</summary>
    public double VolumeChangePercent { get; init; }

    /// <summary>Iterazioni del gradiente coniugato (tutte le soluzioni).</summary>
    public int SolverIterations { get; init; }

    /// <summary>Avvertenza fissa da mostrare.</summary>
    public string Notice { get; init; } = HoldSmoothing.Notice;
}

/// <summary>Esito della levigatura: posizioni (stesso ordine dei vertici d'ingresso) o <c>null</c> se nulla si muove.</summary>
/// <param name="Positions">Posizioni levigate, float32, mm; <c>null</c> se il livello è 0 o nessun vertice è libero.</param>
/// <param name="Metrics">Misure.</param>
public sealed record HoldSmoothingResult(float[]? Positions, HoldSmoothingMetrics Metrics);

/// <summary>
/// Dati precalcolati di una mesh per la levigatura della presa (saldatura per posizione, laplaciano, masse, misure degli
/// spigoli a due scale): si calcolano una volta e servono a tutti i livelli.
/// </summary>
public sealed class HoldSmoothingContext
{
    internal int VertexCount;
    internal int[] Welded = [];
    internal int Count;
    internal double[] P = [];
    internal int[] Tri = [];
    internal int[] RowStart = [];
    internal int[] Cols = [];
    internal double[] Weights = [];
    internal double[] Diag = [];
    internal double[] Mass = [];
    internal double[] Feature1 = [];
    internal double[] Feature2 = [];
    internal bool[] Low = [];

    /// <summary>Quota sotto la quale (compresa) i vertici sono base o gonna e restano fermi, mm.</summary>
    public double FixedBelowZMm { get; internal set; }

    /// <summary>Volume della mesh, mm³.</summary>
    public double VolumeMm3 { get; internal set; }

    /// <summary>Vertici fusi.</summary>
    public int WeldedCount => Count;
}

/// <summary>
/// Levigatura della presa: toglie onde e creste della ricostruzione fino a una scala in mm scelta con il potenziometro,
/// senza arrotondare spigoli, tacche e fori, senza restringere la presa e con la base ferma. Sposta solo i vertici: stessa
/// topologia e stesso ordine dei triangoli di <c>recon.ply</c>, che non viene riscritto (la forma levigata si ricalcola).
/// <para>
/// Filtro: diffusione implicita con il laplaciano cotangente (pesi negativi portati a 0) e le masse dei vertici (un terzo
/// dell'area dei triangoli). Un passo S = (M + tL)⁻¹M ha risposta 1/(1 + tk) alla "frequenza" k = (2π/λ)² di un'onda di
/// lunghezza λ; il risultato è H = 2S² − S⁴, cioè 1 − (1 − S²)²: piatto al second'ordine sulle forme larghe (le conserva
/// quasi intatte) e ripido sulle onde corte. Con t = 0,8477·(λc/2π)² la risposta vale 1/2 alla lunghezza d'onda λc, la
/// "scala" del livello. Ogni S è un sistema lineare simmetrico definito positivo risolto con il gradiente coniugato
/// precondizionato (Jacobi), partendo dal risultato precedente.
/// </para>
/// <para>
/// Spigoli: per ogni vertice il tensore delle normali dei triangoli entro un raggio (media pesata per area di n·nᵀ, base e
/// gonna escluse) e la somma dei suoi minori principali F = λ₁λ₂ + λ₁λ₃ + λ₂λ₃: 0 su una superficie liscia anche se
/// rumorosa alla scala del raggio (le normali si compensano), f(1 − f)·sin²α vicino a uno spigolo di angolo α. Due scale:
/// 2 mm con la soglia della sensibilità (spigoli fini, tacche) e 6 mm con la soglia fissa di 60° (spigoli netti e fori,
/// sempre protetti: la protezione non si spegne). I gruppi di meno di 12 vertici sono rumore e vengono ignorati. I vertici
/// degli spigoli restano fermi: non vengono arrotondati.
/// </para>
/// <para>
/// Volume: dopo il filtro i vertici liberi si spostano lungo la normale con un peso liscio (lo stesso filtro applicato a
/// "libero = 1, fermo = 0") fino a ritrovare il volume iniziale (due passi). Base e gonna (Z ≤ quota del taglio) restano
/// ferme e nessun vertice scende sotto Z = 0.
/// </para>
/// <para>
/// La stessa funzione esiste in TypeScript (<c>web/src/holds/holdSmoothing.ts</c>) con le stesse operazioni nello stesso
/// ordine in doppia precisione: con le stesse posizioni d'ingresso il risultato è identico al bit (test di parità su dati
/// condivisi in <c>tests/shared/hold-smoothing-parity.json</c>).
/// </para>
/// </summary>
public static class HoldSmoothing
{
    /// <summary>Livello massimo.</summary>
    public const int MaxLevel = 100;

    /// <summary>Sensibilità predefinita degli spigoli.</summary>
    public const int DefaultEdgeSensitivity = 50;

    /// <summary>Raggio della misura fine degli spigoli, mm.</summary>
    public const double FineRadiusMm = 2.0;

    /// <summary>Raggio della misura larga degli spigoli (spigoli netti e fori), mm.</summary>
    public const double WideRadiusMm = 6.0;

    /// <summary>Soglia della misura larga: 0,25·sin²(60°).</summary>
    public const double WideThreshold = 0.1875;

    /// <summary>Gruppi di vertici di spigolo più piccoli di così sono rumore.</summary>
    public const int MinEdgeGroup = 12;

    /// <summary>Fattore del tempo di diffusione: t = fattore·λc² con risposta 1/2 a λc.</summary>
    public const double TimeFactor = 0.8477 / (4 * Math.PI * Math.PI);

    /// <summary>Tolleranza relativa del gradiente coniugato.</summary>
    public const double SolverTolerance = 1e-7;

    /// <summary>Iterazioni massime per soluzione.</summary>
    public const int MaxSolverIterations = 2000;

    /// <summary>Avvertenza da mostrare con le misure.</summary>
    public const string Notice =
        "La levigatura rende la forma regolare, non necessariamente vera: controlla lo spostamento e confronta con la presa reale.";

    /// <summary>Punti della scala: livello → lunghezza d'onda λc in mm (lineare a tratti tra i punti).</summary>
    private static readonly (int Level, double ScaleMm)[] ScaleAnchors = [(1, 1.5), (25, 4.0), (50, 8.0), (75, 18.0), (100, 40.0)];

    /// <summary>
    /// Scala dei difetti tolti per un livello, mm: 1 → 1,5 (grana), 25 → 4, 50 → 8, 75 → 18, 100 → 40 (onde larghe
    /// qualche centimetro), lineare tra i punti; 0 per il livello 0.
    /// </summary>
    public static double ScaleMm(int level)
    {
        if (level <= 0)
        {
            return 0;
        }

        if (level >= MaxLevel)
        {
            return ScaleAnchors[^1].ScaleMm;
        }

        for (var k = 1; k < ScaleAnchors.Length; k++)
        {
            var (l1, s1) = ScaleAnchors[k];
            if (level <= l1)
            {
                var (l0, s0) = ScaleAnchors[k - 1];
                return s0 + (s1 - s0) * (level - l0) / (l1 - l0);
            }
        }

        return ScaleAnchors[^1].ScaleMm;
    }

    /// <summary>Soglia della misura fine per una sensibilità 0–100: 0,22 − 0,0021·s (0 → circa 70°, 50 → 43°, 100 → 12°).</summary>
    public static double FineThreshold(int sensitivity) => 0.22 - 0.0021 * sensitivity;

    /// <summary>Angolo equivalente della soglia fine (solo informativo), gradi.</summary>
    public static double EdgeAngleDeg(int sensitivity) => Math.Round(Math.Asin(Math.Sqrt(FineThreshold(sensitivity) / 0.25)) * 180 / Math.PI, 1);

    /// <summary>Precalcola i dati della mesh (posizioni in mm).</summary>
    public static HoldSmoothingContext Prepare(IReadOnlyList<float> positions, IReadOnlyList<int> triangles, double fixedBelowZMm)
    {
        var context = new HoldSmoothingContext { FixedBelowZMm = fixedBelowZMm };
        var vertexCount = positions.Count / 3;
        var triangleCount = triangles.Count / 3;
        context.VertexCount = vertexCount;

        // Vertici fusi per posizione, numerati nell'ordine della prima comparsa.
        var welded = new int[vertexCount];
        var byPosition = new Dictionary<(float, float, float), int>();
        for (var v = 0; v < vertexCount; v++)
        {
            var key = (positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]);
            if (!byPosition.TryGetValue(key, out var id))
            {
                id = byPosition.Count;
                byPosition[key] = id;
            }

            welded[v] = id;
        }

        var count = byPosition.Count;
        var p = new double[count * 3];
        for (var v = 0; v < vertexCount; v++)
        {
            for (var c = 0; c < 3; c++)
            {
                p[welded[v] * 3 + c] = positions[v * 3 + c];
            }
        }

        var tri = new int[triangleCount * 3];
        for (var k = 0; k < tri.Length; k++)
        {
            tri[k] = welded[triangles[k]];
        }

        // Vicini ordinati (righe di una matrice sparsa).
        var neighborSets = new List<int>[count];
        for (var t = 0; t < triangleCount; t++)
        {
            for (var k = 0; k < 3; k++)
            {
                var a = tri[t * 3 + k];
                var b = tri[t * 3 + (k + 1) % 3];
                if (a == b)
                {
                    continue;
                }

                (neighborSets[a] ??= []).Add(b);
                (neighborSets[b] ??= []).Add(a);
            }
        }

        var rowStart = new int[count + 1];
        var colsList = new List<int>();
        for (var w = 0; w < count; w++)
        {
            rowStart[w] = colsList.Count;
            if (neighborSets[w] is { } set)
            {
                var sorted = set.Distinct().ToArray();
                Array.Sort(sorted);
                colsList.AddRange(sorted);
            }
        }

        rowStart[count] = colsList.Count;
        var cols = colsList.ToArray();
        var weights = new double[cols.Length];
        var mass = new double[count];

        // Pesi cotangenti e masse, nell'ordine dei triangoli.
        var normals = new double[triangleCount * 3];
        var areas = new double[triangleCount];
        var centroids = new double[triangleCount * 3];
        for (var t = 0; t < triangleCount; t++)
        {
            var a = tri[t * 3];
            var b = tri[t * 3 + 1];
            var c = tri[t * 3 + 2];
            var e1x = p[b * 3] - p[a * 3];
            var e1y = p[b * 3 + 1] - p[a * 3 + 1];
            var e1z = p[b * 3 + 2] - p[a * 3 + 2];
            var e2x = p[c * 3] - p[a * 3];
            var e2y = p[c * 3 + 1] - p[a * 3 + 1];
            var e2z = p[c * 3 + 2] - p[a * 3 + 2];
            var nx = e1y * e2z - e1z * e2y;
            var ny = e1z * e2x - e1x * e2z;
            var nz = e1x * e2y - e1y * e2x;
            var length = Math.Sqrt(nx * nx + ny * ny + nz * nz);
            var area = 0.5 * length;
            areas[t] = area;
            if (length > 0)
            {
                normals[t * 3] = nx / length;
                normals[t * 3 + 1] = ny / length;
                normals[t * 3 + 2] = nz / length;
            }

            for (var k = 0; k < 3; k++)
            {
                centroids[t * 3 + k] = (p[a * 3 + k] + p[b * 3 + k] + p[c * 3 + k]) / 3;
            }

            mass[a] += area / 3;
            mass[b] += area / 3;
            mass[c] += area / 3;

            for (var k = 0; k < 3; k++)
            {
                var o = tri[t * 3 + k];
                var i = tri[t * 3 + (k + 1) % 3];
                var j = tri[t * 3 + (k + 2) % 3];
                if (i == j || o == i || o == j)
                {
                    continue;
                }

                var ux = p[i * 3] - p[o * 3];
                var uy = p[i * 3 + 1] - p[o * 3 + 1];
                var uz = p[i * 3 + 2] - p[o * 3 + 2];
                var vx = p[j * 3] - p[o * 3];
                var vy = p[j * 3 + 1] - p[o * 3 + 1];
                var vz = p[j * 3 + 2] - p[o * 3 + 2];
                var cx = uy * vz - uz * vy;
                var cy = uz * vx - ux * vz;
                var cz = ux * vy - uy * vx;
                var crossLength = Math.Sqrt(cx * cx + cy * cy + cz * cz);
                if (!(crossLength > 1e-12))
                {
                    continue;
                }

                var half = 0.5 * ((ux * vx + uy * vy + uz * vz) / crossLength);
                weights[Find(rowStart, cols, i, j)] += half;
                weights[Find(rowStart, cols, j, i)] += half;
            }
        }

        var diag = new double[count];
        for (var w = 0; w < count; w++)
        {
            var sum = 0.0;
            for (var e = rowStart[w]; e < rowStart[w + 1]; e++)
            {
                if (weights[e] < 0)
                {
                    weights[e] = 0;
                }

                sum += weights[e];
            }

            diag[w] = sum;
        }

        var low = new bool[count];
        for (var w = 0; w < count; w++)
        {
            low[w] = p[w * 3 + 2] <= fixedBelowZMm;
        }

        context.Welded = welded;
        context.Count = count;
        context.P = p;
        context.Tri = tri;
        context.RowStart = rowStart;
        context.Cols = cols;
        context.Weights = weights;
        context.Diag = diag;
        context.Mass = mass;
        context.Low = low;
        context.Feature1 = Featureness(p, low, normals, areas, centroids, triangleCount, FineRadiusMm, fixedBelowZMm);
        context.Feature2 = Featureness(p, low, normals, areas, centroids, triangleCount, WideRadiusMm, fixedBelowZMm);
        context.VolumeMm3 = Volume(p, tri);
        return context;
    }

    /// <summary>Levigatura di una mesh (comodità: prepara e applica).</summary>
    public static HoldSmoothingResult Smooth(PlyMesh mesh, double fixedBelowZMm, HoldSmoothingOptions options) =>
        Apply(Prepare(mesh.Positions, mesh.Triangles, fixedBelowZMm), options);

    /// <summary>Mesh levigata: stessi triangoli, colori e proprietà; <paramref name="mesh"/> stessa se nulla si muove.</summary>
    public static PlyMesh SmoothMesh(PlyMesh mesh, double fixedBelowZMm, HoldSmoothingOptions options)
    {
        if (options.Level <= 0)
        {
            return mesh;
        }

        var result = Smooth(mesh, fixedBelowZMm, options);
        return result.Positions is null
            ? mesh
            : new PlyMesh { Positions = result.Positions, Colors = mesh.Colors, ExtraByteProperties = mesh.ExtraByteProperties, Triangles = mesh.Triangles };
    }

    /// <summary>Vertici (fusi) fermi perché spigoli o fori, per la sensibilità indicata.</summary>
    public static bool[] EdgeVertices(HoldSmoothingContext context, int edgeSensitivity)
    {
        var count = context.Count;
        var fine = FineThreshold(edgeSensitivity);
        var edge = new bool[count];
        for (var w = 0; w < count; w++)
        {
            edge[w] = !context.Low[w] && (context.Feature1[w] > fine || context.Feature2[w] > WideThreshold);
        }

        // Gruppi piccoli (meno di MinEdgeGroup vertici connessi da lati): rumore.
        var seen = new bool[count];
        var queue = new List<int>();
        for (var w = 0; w < count; w++)
        {
            if (!edge[w] || seen[w])
            {
                continue;
            }

            queue.Clear();
            queue.Add(w);
            seen[w] = true;
            for (var head = 0; head < queue.Count; head++)
            {
                var v = queue[head];
                for (var e = context.RowStart[v]; e < context.RowStart[v + 1]; e++)
                {
                    var n = context.Cols[e];
                    if (edge[n] && !seen[n])
                    {
                        seen[n] = true;
                        queue.Add(n);
                    }
                }
            }

            if (queue.Count < MinEdgeGroup)
            {
                foreach (var v in queue)
                {
                    edge[v] = false;
                }
            }
        }

        return edge;
    }

    /// <summary>Come <see cref="EdgeVertices"/>, ma nell'ordine dei vertici d'ingresso (non fusi).</summary>
    public static bool[] ProtectedEdgeVertices(HoldSmoothingContext context, int edgeSensitivity)
    {
        var edge = EdgeVertices(context, edgeSensitivity);
        var result = new bool[context.VertexCount];
        for (var v = 0; v < result.Length; v++)
        {
            result[v] = edge[context.Welded[v]];
        }

        return result;
    }

    /// <summary>Applica la levigatura con le opzioni indicate.</summary>
    public static HoldSmoothingResult Apply(HoldSmoothingContext context, HoldSmoothingOptions options)
    {
        if (options.Level < 0 || options.Level > MaxLevel)
        {
            throw new ArgumentOutOfRangeException(nameof(options), $"Il livello della levigatura va da 0 a {MaxLevel}.");
        }

        if (options.EdgeSensitivity < 0 || options.EdgeSensitivity > 100)
        {
            throw new ArgumentOutOfRangeException(nameof(options), "La sensibilità degli spigoli va da 0 a 100.");
        }

        var count = context.Count;
        var p = context.P;
        var scale = ScaleMm(options.Level);
        var edge = EdgeVertices(context, options.EdgeSensitivity);

        // Area facoltativa: con tratti "leviga" si muove solo l'interno; i tratti "proteggi" fermano il loro interno.
        var strokes = options.Strokes ?? [];
        var masked = new bool[count];
        if (strokes.Count > 0)
        {
            var onlyHere = strokes.Any(stroke => stroke.Kind == BrushStroke.KindSmooth);
            var inSmooth = onlyHere ? BrushStrokes.Inside(p, strokes, BrushStroke.KindSmooth) : null;
            var inProtect = BrushStrokes.Inside(p, strokes, BrushStroke.KindProtect);
            for (var w = 0; w < count; w++)
            {
                masked[w] = inProtect[w] || (inSmooth is not null && !inSmooth[w]);
            }
        }

        var free = new int[count];
        var freeList = new List<int>();
        int edgeCount = 0, baseCount = 0, maskedCount = 0;
        for (var w = 0; w < count; w++)
        {
            free[w] = -1;
            if (context.Low[w])
            {
                baseCount++;
            }
            else if (edge[w])
            {
                edgeCount++;
            }
            else if (masked[w])
            {
                maskedCount++;
            }
            else if (context.Mass[w] > 0 && context.RowStart[w + 1] > context.RowStart[w])
            {
                free[w] = freeList.Count;
                freeList.Add(w);
            }
        }

        var volume = context.VolumeMm3;
        HoldSmoothingMetrics Metrics(double[]? x, double filteredVolume, double finalVolume, int iterations)
        {
            double sum = 0, sumFree = 0, max = 0;
            if (x is not null)
            {
                for (var w = 0; w < count; w++)
                {
                    var dx = x[w * 3] - p[w * 3];
                    var dy = x[w * 3 + 1] - p[w * 3 + 1];
                    var dz = x[w * 3 + 2] - p[w * 3 + 2];
                    var d2 = dx * dx + dy * dy + dz * dz;
                    sum += d2;
                    if (free[w] >= 0)
                    {
                        sumFree += d2;
                    }

                    if (d2 > max)
                    {
                        max = d2;
                    }
                }
            }

            return new HoldSmoothingMetrics
            {
                Level = options.Level,
                ScaleMm = Math.Round(scale, 3),
                EdgeSensitivity = options.EdgeSensitivity,
                EdgeAngleDeg = EdgeAngleDeg(options.EdgeSensitivity),
                Vertices = count,
                FreeVertices = freeList.Count,
                EdgeVertices = edgeCount,
                BaseVertices = baseCount,
                MaskedVertices = maskedCount,
                RmsDisplacementMm = Math.Round(count > 0 ? Math.Sqrt(sum / count) : 0, 5),
                RmsDisplacementFreeMm = Math.Round(freeList.Count > 0 ? Math.Sqrt(sumFree / freeList.Count) : 0, 5),
                MaxDisplacementMm = Math.Round(Math.Sqrt(max), 5),
                VolumeBeforeMm3 = Math.Round(volume, 3),
                VolumeFilteredMm3 = Math.Round(filteredVolume, 3),
                VolumeAfterMm3 = Math.Round(finalVolume, 3),
                VolumeChangePercent = Math.Round(volume != 0 ? (finalVolume - volume) / volume * 100 : 0, 4),
                SolverIterations = iterations,
            };
        }

        if (options.Level == 0 || freeList.Count == 0)
        {
            return new HoldSmoothingResult(null, Metrics(null, volume, volume, 0));
        }

        var t = TimeFactor * scale * scale;
        var n = freeList.Count;

        // Sistema ridotto ai vertici liberi: A = M + tL; i vicini fermi vanno a destra con i loro valori (che non cambiano).
        var aStart = new int[n + 1];
        var aCols = new List<int>();
        var aValues = new List<double>();
        var aDiag = new double[n];
        var fixedRhs = new double[n * 3];
        for (var i = 0; i < n; i++)
        {
            var w = freeList[i];
            aStart[i] = aCols.Count;
            aDiag[i] = context.Mass[w] + t * context.Diag[w];
            double bx = 0, by = 0, bz = 0;
            for (var e = context.RowStart[w]; e < context.RowStart[w + 1]; e++)
            {
                var j = context.Cols[e];
                var value = t * context.Weights[e];
                if (free[j] >= 0)
                {
                    aCols.Add(free[j]);
                    aValues.Add(-value);
                }
                else
                {
                    bx += value * p[j * 3];
                    by += value * p[j * 3 + 1];
                    bz += value * p[j * 3 + 2];
                }
            }

            fixedRhs[i * 3] = bx;
            fixedRhs[i * 3 + 1] = by;
            fixedRhs[i * 3 + 2] = bz;
        }

        aStart[n] = aCols.Count;
        var system = new SparseSystem(aStart, aCols.ToArray(), aValues.ToArray(), aDiag);
        var iterations = 0;

        // y_{k+1} = S y_k sui liberi.
        var y0 = new double[n * 3];
        for (var i = 0; i < n; i++)
        {
            var w = freeList[i];
            y0[i * 3] = p[w * 3];
            y0[i * 3 + 1] = p[w * 3 + 1];
            y0[i * 3 + 2] = p[w * 3 + 2];
        }

        double[] Step(double[] y)
        {
            var rhs = new double[n * 3];
            for (var i = 0; i < n; i++)
            {
                var m = context.Mass[freeList[i]];
                rhs[i * 3] = m * y[i * 3] + fixedRhs[i * 3];
                rhs[i * 3 + 1] = m * y[i * 3 + 1] + fixedRhs[i * 3 + 1];
                rhs[i * 3 + 2] = m * y[i * 3 + 2] + fixedRhs[i * 3 + 2];
            }

            var x = (double[])y.Clone();
            iterations += system.Solve(rhs, x, 3);
            return x;
        }

        var y1 = Step(y0);
        var y2 = Step(y1);
        var y3 = Step(y2);
        var y4 = Step(y3);
        var x = (double[])p.Clone();
        for (var i = 0; i < n; i++)
        {
            var w = freeList[i];
            for (var c = 0; c < 3; c++)
            {
                x[w * 3 + c] = 2 * y2[i * 3 + c] - y4[i * 3 + c];
            }
        }

        var filtered = Volume(x, context.Tri);

        // Peso liscio della correzione del volume: S applicato a "libero = 1, fermo = 0".
        var weightRhs = new double[n];
        for (var i = 0; i < n; i++)
        {
            weightRhs[i] = context.Mass[freeList[i]];
        }

        var weight = new double[n];
        iterations += system.Solve(weightRhs, weight, 1);

        var gradient = new double[count * 3];
        for (var pass = 0; pass < 2; pass++)
        {
            Array.Clear(gradient);
            var tri = context.Tri;
            for (var f = 0; f < tri.Length / 3; f++)
            {
                var a = tri[f * 3];
                var b = tri[f * 3 + 1];
                var c = tri[f * 3 + 2];
                AddCross(gradient, a, x, b, c);
                AddCross(gradient, b, x, c, a);
                AddCross(gradient, c, x, a, b);
            }

            var current = Volume(x, tri);
            var denominator = 0.0;
            for (var i = 0; i < n; i++)
            {
                var w = freeList[i];
                var gx = gradient[w * 3] / 6;
                var gy = gradient[w * 3 + 1] / 6;
                var gz = gradient[w * 3 + 2] / 6;
                denominator += weight[i] * Math.Sqrt(gx * gx + gy * gy + gz * gz);
            }

            if (!(denominator > 0))
            {
                break;
            }

            var delta = (volume - current) / denominator;
            for (var i = 0; i < n; i++)
            {
                var w = freeList[i];
                var gx = gradient[w * 3] / 6;
                var gy = gradient[w * 3 + 1] / 6;
                var gz = gradient[w * 3 + 2] / 6;
                var length = Math.Sqrt(gx * gx + gy * gy + gz * gz);
                if (length > 0)
                {
                    var s = delta * weight[i] / length;
                    x[w * 3] += s * gx;
                    x[w * 3 + 1] += s * gy;
                    x[w * 3 + 2] += s * gz;
                }
            }
        }

        for (var i = 0; i < n; i++)
        {
            var w = freeList[i];
            if (x[w * 3 + 2] < 0)
            {
                x[w * 3 + 2] = 0;
            }
        }

        var final = Volume(x, context.Tri);
        var result = new float[context.VertexCount * 3];
        for (var v = 0; v < context.VertexCount; v++)
        {
            var w = context.Welded[v];
            result[v * 3] = (float)x[w * 3];
            result[v * 3 + 1] = (float)x[w * 3 + 1];
            result[v * 3 + 2] = (float)x[w * 3 + 2];
        }

        return new HoldSmoothingResult(result, Metrics(x, filtered, final, iterations));
    }

    /// <summary>Volume con segno (somma di a·(b×c)/6 nell'ordine dei triangoli).</summary>
    public static double Volume(double[] x, int[] tri)
    {
        var sum = 0.0;
        for (var f = 0; f < tri.Length / 3; f++)
        {
            var a = tri[f * 3] * 3;
            var b = tri[f * 3 + 1] * 3;
            var c = tri[f * 3 + 2] * 3;
            var cx = x[b + 1] * x[c + 2] - x[b + 2] * x[c + 1];
            var cy = x[b + 2] * x[c] - x[b] * x[c + 2];
            var cz = x[b] * x[c + 1] - x[b + 1] * x[c];
            sum += x[a] * cx + x[a + 1] * cy + x[a + 2] * cz;
        }

        return sum / 6;
    }

    private static void AddCross(double[] gradient, int target, double[] x, int b, int c)
    {
        var bx = x[b * 3];
        var by = x[b * 3 + 1];
        var bz = x[b * 3 + 2];
        var cx = x[c * 3];
        var cy = x[c * 3 + 1];
        var cz = x[c * 3 + 2];
        gradient[target * 3] += by * cz - bz * cy;
        gradient[target * 3 + 1] += bz * cx - bx * cz;
        gradient[target * 3 + 2] += bx * cy - by * cx;
    }

    private static int Find(int[] rowStart, int[] cols, int row, int column)
    {
        var index = Array.BinarySearch(cols, rowStart[row], rowStart[row + 1] - rowStart[row], column);
        return index >= 0 ? index : throw new InvalidOperationException("Lato non trovato nell'adiacenza.");
    }

    /// <summary>
    /// Misura degli spigoli a un raggio: somma dei minori principali del tensore medio delle normali dei triangoli con il
    /// baricentro entro il raggio (base e gonna escluse). Griglia di lato pari al raggio, celle visitate in ordine fisso e
    /// triangoli in ordine crescente, come in TypeScript.
    /// </summary>
    private static double[] Featureness(double[] p, bool[] low, double[] normals, double[] areas, double[] centroids, int triangleCount, double radius, double fixedBelowZMm)
    {
        var count = p.Length / 3;
        var grid = new Dictionary<long, List<int>>();
        for (var t = 0; t < triangleCount; t++)
        {
            if (!(areas[t] > 0) || !(centroids[t * 3 + 2] > fixedBelowZMm))
            {
                continue;
            }

            var key = GridKey(Math.Floor(centroids[t * 3] / radius), Math.Floor(centroids[t * 3 + 1] / radius), Math.Floor(centroids[t * 3 + 2] / radius));
            if (!grid.TryGetValue(key, out var list))
            {
                list = [];
                grid[key] = list;
            }

            list.Add(t);
        }

        var r2 = radius * radius;
        var result = new double[count];
        for (var w = 0; w < count; w++)
        {
            if (low[w])
            {
                continue;
            }

            var px = p[w * 3];
            var py = p[w * 3 + 1];
            var pz = p[w * 3 + 2];
            var gx = Math.Floor(px / radius);
            var gy = Math.Floor(py / radius);
            var gz = Math.Floor(pz / radius);
            double s = 0, t00 = 0, t01 = 0, t02 = 0, t11 = 0, t12 = 0, t22 = 0;
            for (var dz = -1; dz <= 1; dz++)
            {
                for (var dy = -1; dy <= 1; dy++)
                {
                    for (var dx = -1; dx <= 1; dx++)
                    {
                        if (!grid.TryGetValue(GridKey(gx + dx, gy + dy, gz + dz), out var list))
                        {
                            continue;
                        }

                        foreach (var f in list)
                        {
                            var ex = centroids[f * 3] - px;
                            var ey = centroids[f * 3 + 1] - py;
                            var ez = centroids[f * 3 + 2] - pz;
                            if (ex * ex + ey * ey + ez * ez > r2)
                            {
                                continue;
                            }

                            var a = areas[f];
                            var nx = normals[f * 3];
                            var ny = normals[f * 3 + 1];
                            var nz = normals[f * 3 + 2];
                            s += a;
                            var ax = a * nx;
                            t00 += ax * nx;
                            t01 += ax * ny;
                            t02 += ax * nz;
                            var ay = a * ny;
                            t11 += ay * ny;
                            t12 += ay * nz;
                            t22 += a * nz * nz;
                        }
                    }
                }
            }

            if (s > 0)
            {
                t00 /= s;
                t01 /= s;
                t02 /= s;
                t11 /= s;
                t12 /= s;
                t22 /= s;
                result[w] = t00 * t11 - t01 * t01 + t00 * t22 - t02 * t02 + t11 * t22 - t12 * t12;
            }
        }

        return result;
    }

    private static long GridKey(double x, double y, double z) =>
        (((long)x + 1024) * 2048 + ((long)y + 1024)) * 2048 + ((long)z + 1024);

    /// <summary>Matrice sparsa simmetrica dei vertici liberi e gradiente coniugato con precondizionatore di Jacobi.</summary>
    private sealed class SparseSystem(int[] start, int[] cols, double[] values, double[] diag)
    {
        /// <summary>
        /// Risolve A·x = b per <paramref name="components"/> colonne intrecciate (x e b hanno n·components valori), partendo
        /// da <paramref name="x"/>. Ogni colonna ha i suoi coefficienti e si ferma quando ‖r‖ ≤ tolleranza·‖b‖. Restituisce
        /// le iterazioni fatte.
        /// </summary>
        public int Solve(double[] b, double[] x, int components)
        {
            var n = diag.Length;
            var k = components;
            var r = new double[n * k];
            var z = new double[n * k];
            var d = new double[n * k];
            var q = new double[n * k];
            var rz = new double[k];
            var limit = new double[k];
            var active = new bool[k];
            Multiply(x, q, k);
            for (var i = 0; i < n * k; i++)
            {
                r[i] = b[i] - q[i];
            }

            var anyActive = false;
            for (var c = 0; c < k; c++)
            {
                var bb = 0.0;
                var rr = 0.0;
                var dot = 0.0;
                for (var i = 0; i < n; i++)
                {
                    var index = i * k + c;
                    bb += b[index] * b[index];
                    rr += r[index] * r[index];
                    z[index] = r[index] / diag[i];
                    d[index] = z[index];
                    dot += r[index] * z[index];
                }

                limit[c] = SolverTolerance * SolverTolerance * bb;
                rz[c] = dot;
                active[c] = rr > limit[c];
                anyActive |= active[c];
            }

            var iterations = 0;
            while (anyActive && iterations < MaxSolverIterations)
            {
                iterations++;
                Multiply(d, q, k);
                anyActive = false;
                for (var c = 0; c < k; c++)
                {
                    if (!active[c])
                    {
                        continue;
                    }

                    var dq = 0.0;
                    for (var i = 0; i < n; i++)
                    {
                        dq += d[i * k + c] * q[i * k + c];
                    }

                    if (!(dq > 0))
                    {
                        active[c] = false;
                        continue;
                    }

                    var alpha = rz[c] / dq;
                    var rr = 0.0;
                    var dot = 0.0;
                    for (var i = 0; i < n; i++)
                    {
                        var index = i * k + c;
                        x[index] += alpha * d[index];
                        r[index] -= alpha * q[index];
                        rr += r[index] * r[index];
                        z[index] = r[index] / diag[i];
                        dot += r[index] * z[index];
                    }

                    if (!(rr > limit[c]))
                    {
                        active[c] = false;
                        continue;
                    }

                    var beta = dot / rz[c];
                    rz[c] = dot;
                    for (var i = 0; i < n; i++)
                    {
                        var index = i * k + c;
                        d[index] = z[index] + beta * d[index];
                    }

                    anyActive = true;
                }
            }

            return iterations;
        }

        private void Multiply(double[] v, double[] result, int k)
        {
            var n = diag.Length;
            for (var i = 0; i < n; i++)
            {
                for (var c = 0; c < k; c++)
                {
                    var sum = diag[i] * v[i * k + c];
                    for (var e = start[i]; e < start[i + 1]; e++)
                    {
                        sum += values[e] * v[cols[e] * k + c];
                    }

                    result[i * k + c] = sum;
                }
            }
        }
    }
}
