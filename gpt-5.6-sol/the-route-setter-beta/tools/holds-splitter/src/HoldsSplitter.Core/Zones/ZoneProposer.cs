using HoldsSplitter.Core.Geometry;
using HoldsSplitter.Core.Ply;

namespace HoldsSplitter.Core.Zones;

/// <summary>
/// Parametri della proposta automatica delle zone (§6.9). Le soglie sono tarate sui modelli sintetici
/// (<c>ZoneProposalTests</c>) e vanno riviste al checkpoint 3 sui modelli reali.
/// </summary>
public sealed record ZoneProposalOptions
{
    /// <summary>
    /// Separazione minima tra i due insiemi: distanza di Mahalanobis tra i centri con la covarianza interna comune
    /// (Lab). Un colore unico con una variazione graduale di luminosità diviso a metà dà circa 3,5; due colori distinti
    /// con rumore e ombre danno valori molto più alti.
    /// </summary>
    public double MinSeparation { get; init; } = 5.0;

    /// <summary>
    /// Valle massima tra i due insiemi: densità minima (istogramma pesato per area lungo la retta dei due centri)
    /// tra i due centri, divisa per il più basso dei due picchi. Un colore unico con una variazione continua di
    /// luminosità non ha valle (circa 1); due colori distinti sì (vicino a 0).
    /// </summary>
    public double MaxValleyRatio { get; init; } = 0.5;

    /// <summary>Distanza minima tra i colori medi dei due insiemi (ΔE CIE76): sotto, le due zone sono indistinguibili.</summary>
    public double MinCenterDistance { get; init; } = 6.0;

    /// <summary>Quota minima di superficie (misurata) di ciascun insieme.</summary>
    public double MinZoneFraction { get; init; } = 0.10;

    /// <summary>Passate di voto di maggioranza tra triangoli adiacenti.</summary>
    public int SmoothingPasses { get; init; } = 5;

    /// <summary>Vertici misurati minimi per tentare la proposta.</summary>
    public int MinSamples { get; init; } = 50;

    /// <summary>Iterazioni massime di k-medie per ciascuna inizializzazione.</summary>
    public int MaxIterations { get; init; } = 60;

    /// <summary>Differenza di luminosità (L*) oltre la quale il candidato "lucido" è l'insieme più scuro; sotto, il più saturo.</summary>
    public double DarkerByLightness { get; init; } = 5.0;
}

/// <summary>
/// Esito della proposta automatica.
/// </summary>
public sealed class ZoneProposal
{
    /// <summary>Vero se c'è una proposta valida.</summary>
    public bool Proposed { get; init; }

    /// <summary>Spiegazione in italiano (motivo dell'assenza di proposta, oppure riepilogo).</summary>
    public string Message { get; init; } = string.Empty;

    /// <summary>Separazione misurata (distanza di Mahalanobis tra i centri); 0 se non calcolabile.</summary>
    public double Separation { get; init; }

    /// <summary>Soglia di separazione usata.</summary>
    public double SeparationThreshold { get; init; }

    /// <summary>Distanza ΔE tra i colori medi dei due insiemi.</summary>
    public double CenterDistance { get; init; }

    /// <summary>Rapporto tra la valle e il picco più basso lungo la retta dei due centri (vedi <see cref="ZoneProposalOptions.MaxValleyRatio"/>).</summary>
    public double ValleyRatio { get; init; }

    /// <summary>Soglia della valle usata.</summary>
    public double ValleyThreshold { get; init; }

    /// <summary>Quote di superficie misurata dei due insiemi prima della regolarizzazione: [grip, lucido].</summary>
    public double[] SampleFractions { get; init; } = [0, 0];

    /// <summary>Quote di superficie della mesh dopo la regolarizzazione: [grip, lucido]; nulle senza proposta.</summary>
    public double[] AreaFractions { get; init; } = [0, 0];

    /// <summary>Colori medi Lab dei due insiemi: [grip, lucido], ciascuno L, a, b.</summary>
    public double[][] CentersLab { get; init; } = [];

    /// <summary>Etichetta per triangolo (0 = grip, 1 = lucido) nell'ordine di <c>recon.ply</c>; nulla senza proposta.</summary>
    public int[]? Labels { get; init; }

    /// <summary>Vertici misurati usati.</summary>
    public int Samples { get; init; }
}

/// <summary>
/// Proposta automatica delle zone grip e lucido (§6.9): due insiemi (k-medie pesate per area) dei colori dei vertici
/// non ricostruiti, nello spazio Lab; valida solo se i due insiemi sono ben separati e ciascuno copre almeno il 10%
/// della superficie misurata; etichette per triangolo regolarizzate con alcune passate di voto di maggioranza tra
/// triangoli adiacenti. L'insieme più scuro (o, a parità di luminosità, il più saturo) è il candidato "lucido".
/// </summary>
public static class ZoneProposer
{
    /// <summary>Proposta su una mesh ricostruita (posizioni in mm, colori sRGB, proprietà facoltativa <c>reconstructed</c>).</summary>
    public static ZoneProposal Propose(PlyMesh mesh, ZoneProposalOptions? options = null)
    {
        options ??= new ZoneProposalOptions();
        if (mesh.Colors is not { } colors)
        {
            return NoProposal(options, "La mesh non ha colori di scansione.");
        }

        if (mesh.TriangleCount == 0)
        {
            return NoProposal(options, "La mesh non ha triangoli.");
        }

        var vertexCount = mesh.VertexCount;
        var reconstructed = mesh.ExtraByteProperties.TryGetValue("reconstructed", out var flags) && flags.Length == vertexCount ? flags : null;
        // Peso di ogni vertice: un terzo dell'area dei triangoli interamente misurati che lo usano. I triangoli con un
        // vertice ricostruito (la base piatta, i buchi riempiti) non danno peso: altrimenti l'anello più basso della
        // presa riceverebbe anche l'area della base e sembrerebbe un gruppo a sé.
        var measuredTriangles = new List<int>(mesh.Triangles.Length);
        for (var t = 0; t < mesh.TriangleCount; t++)
        {
            var a = mesh.Triangles[t * 3];
            var b = mesh.Triangles[t * 3 + 1];
            var c = mesh.Triangles[t * 3 + 2];
            if (reconstructed is null || (reconstructed[a] == 0 && reconstructed[b] == 0 && reconstructed[c] == 0))
            {
                measuredTriangles.AddRange([a, b, c]);
            }
        }

        var vertexArea = ZoneMeshTools.VertexAreas(mesh.Positions, measuredTriangles);

        // Campioni: vertici misurati (non inventati dal riempimento), pesati con l'area che rappresentano.
        var sampleVertex = new List<int>();
        for (var v = 0; v < vertexCount; v++)
        {
            if ((reconstructed is null || reconstructed[v] == 0) && vertexArea[v] > 0)
            {
                sampleVertex.Add(v);
            }
        }

        if (sampleVertex.Count < options.MinSamples)
        {
            return NoProposal(options, $"Troppo pochi vertici misurati ({sampleVertex.Count}) per proporre le zone.");
        }

        var n = sampleVertex.Count;
        var points = new double[n * 3];
        var weights = new double[n];
        for (var s = 0; s < n; s++)
        {
            var v = sampleVertex[s];
            var lab = LabColor.FromSrgbBytes(colors[v * 3], colors[v * 3 + 1], colors[v * 3 + 2]);
            points[s * 3] = lab.L;
            points[s * 3 + 1] = lab.A;
            points[s * 3 + 2] = lab.B;
            weights[s] = vertexArea[v];
        }

        // Più inizializzazioni (divisione alla mediana lungo ciascun asse principale): con un forte gradiente di
        // luminosità la divisione per tonalità non è quella di minima varianza, ma resta un punto fisso delle k-medie.
        Split? best = null;
        foreach (var axis in PrincipalAxes(points, weights))
        {
            var split = KMeans(points, weights, axis, options.MaxIterations);
            if (split is null)
            {
                continue;
            }

            // Preferenza: insiemi abbastanza grandi, poi divisioni che superano entrambi i criteri, poi la più separata.
            int Rank(Split item) =>
                (Math.Min(item.Fraction0, 1 - item.Fraction0) >= options.MinZoneFraction ? 2 : 0) +
                (item.Separation >= options.MinSeparation && item.Valley <= options.MaxValleyRatio ? 1 : 0);
            if (best is null || Rank(split) > Rank(best) || (Rank(split) == Rank(best) && split.Separation > best.Separation))
            {
                best = split;
            }
        }

        if (best is null)
        {
            return NoProposal(options, "Colore di scansione uniforme: un solo insieme.", samples: n);
        }

        // Candidato "lucido": l'insieme più scuro; a parità di luminosità, il più saturo.
        var lab0 = new LabColor(best.Center0[0], best.Center0[1], best.Center0[2]);
        var lab1 = new LabColor(best.Center1[0], best.Center1[1], best.Center1[2]);
        var glossyIsOne = Math.Abs(lab0.L - lab1.L) >= options.DarkerByLightness ? lab1.L < lab0.L : lab1.Chroma > lab0.Chroma;
        var gripCenter = glossyIsOne ? lab0 : lab1;
        var glossyCenter = glossyIsOne ? lab1 : lab0;
        var sampleFractions = glossyIsOne ? new[] { best.Fraction0, 1 - best.Fraction0 } : new[] { 1 - best.Fraction0, best.Fraction0 };
        var centerDistance = lab0.DistanceTo(lab1);
        var centers = new[] { new[] { gripCenter.L, gripCenter.A, gripCenter.B }, new[] { glossyCenter.L, glossyCenter.A, glossyCenter.B } };
        var minFraction = Math.Min(sampleFractions[0], sampleFractions[1]);

        string? refusal = null;
        if (minFraction < options.MinZoneFraction)
        {
            refusal = string.Format(ItalianNumbers.Format, "Uno dei due insiemi copre solo il {0:0.0}% della superficie misurata (minimo {1:0}%).",
                minFraction * 100, options.MinZoneFraction * 100);
        }
        else if (centerDistance < options.MinCenterDistance)
        {
            refusal = string.Format(ItalianNumbers.Format, "I due insiemi hanno colori troppo simili (ΔE {0:0.0}, minimo {1:0.0}).", centerDistance, options.MinCenterDistance);
        }
        else if (best.Separation < options.MinSeparation)
        {
            refusal = string.Format(ItalianNumbers.Format, "I colori non formano due insiemi ben separati (separazione {0:0.00}, soglia {1:0.00}).", best.Separation, options.MinSeparation);
        }
        else if (best.Valley > options.MaxValleyRatio)
        {
            refusal = string.Format(ItalianNumbers.Format,
                "I colori passano con continuità da un insieme all'altro, come per un'ombra (valle {0:0.00}, massimo {1:0.00}).", best.Valley, options.MaxValleyRatio);
        }

        if (refusal is not null)
        {
            return new ZoneProposal
            {
                Proposed = false,
                Message = refusal,
                Separation = Math.Round(best.Separation, 3),
                SeparationThreshold = options.MinSeparation,
                CenterDistance = Math.Round(centerDistance, 2),
                ValleyRatio = Math.Round(best.Valley, 3),
                ValleyThreshold = options.MaxValleyRatio,
                SampleFractions = sampleFractions.Select(value => Math.Round(value, 4)).ToArray(),
                CentersLab = Round(centers),
                Samples = n,
            };
        }

        // Etichette per vertice (−1 per i vertici ricostruiti o senza area), poi per triangolo e regolarizzazione.
        var vertexLabel = new int[vertexCount];
        Array.Fill(vertexLabel, -1);
        for (var s = 0; s < n; s++)
        {
            var cluster = best.Assignment[s];
            vertexLabel[sampleVertex[s]] = (cluster == 1) == glossyIsOne ? 1 : 0;
        }

        var labels = ZoneMeshTools.TriangleLabelsFromVertices(mesh.Triangles, vertexLabel);
        var adjacency = ZoneMeshTools.TriangleAdjacency(mesh.Triangles);
        ZoneMeshTools.MajoritySmooth(labels, adjacency, options.SmoothingPasses);
        var areaFractions = ZoneMeshTools.AreaFractions(mesh.Positions, mesh.Triangles, labels);
        return new ZoneProposal
        {
            Proposed = true,
            Message = string.Format(ItalianNumbers.Format, "Proposta: lucido {0:0.0}% della superficie, grip {1:0.0}% (separazione {2:0.00}, ΔE {3:0.0}).",
                areaFractions[1] * 100, areaFractions[0] * 100, best.Separation, centerDistance),
            Separation = Math.Round(best.Separation, 3),
            SeparationThreshold = options.MinSeparation,
            CenterDistance = Math.Round(centerDistance, 2),
            ValleyRatio = Math.Round(best.Valley, 3),
            ValleyThreshold = options.MaxValleyRatio,
            SampleFractions = sampleFractions.Select(value => Math.Round(value, 4)).ToArray(),
            AreaFractions = areaFractions.Select(value => Math.Round(value, 4)).ToArray(),
            CentersLab = Round(centers),
            Labels = labels,
            Samples = n,
        };
    }

    private static ZoneProposal NoProposal(ZoneProposalOptions options, string message, int samples = 0) => new()
    {
        Proposed = false,
        Message = message,
        SeparationThreshold = options.MinSeparation,
        ValleyThreshold = options.MaxValleyRatio,
        Samples = samples,
    };

    private static double[][] Round(double[][] centers) =>
        centers.Select(center => center.Select(value => Math.Round(value, 2)).ToArray()).ToArray();

    /// <summary>Divisione in due insiemi.</summary>
    private sealed record Split(int[] Assignment, double[] Center0, double[] Center1, double Fraction0, double Separation, double Valley);

    /// <summary>Assi principali (autovettori della covarianza pesata), dal più al meno importante.</summary>
    private static List<(double[] Mean, double[] Axis)> PrincipalAxes(double[] points, double[] weights)
    {
        var mean = new double[3];
        var total = 0.0;
        for (var s = 0; s < weights.Length; s++)
        {
            total += weights[s];
            for (var c = 0; c < 3; c++)
            {
                mean[c] += weights[s] * points[s * 3 + c];
            }
        }

        for (var c = 0; c < 3; c++)
        {
            mean[c] /= total;
        }

        var covariance = new double[9];
        for (var s = 0; s < weights.Length; s++)
        {
            for (var i = 0; i < 3; i++)
            {
                for (var j = 0; j < 3; j++)
                {
                    covariance[i * 3 + j] += weights[s] * (points[s * 3 + i] - mean[i]) * (points[s * 3 + j] - mean[j]);
                }
            }
        }

        for (var k = 0; k < 9; k++)
        {
            covariance[k] /= total;
        }

        var (_, vectors) = LinearAlgebra.SymmetricEigen3(covariance);
        // Autovalori in ordine crescente: si parte dall'asse più importante.
        return [(mean, vectors[2]), (mean, vectors[1]), (mean, vectors[0])];
    }

    /// <summary>
    /// k-medie pesate con k = 2, inizializzate dividendo i campioni alla mediana pesata della proiezione su un asse.
    /// Restituisce <c>null</c> se un insieme resta vuoto (colore uniforme).
    /// </summary>
    private static Split? KMeans(double[] points, double[] weights, (double[] Mean, double[] Axis) start, int maxIterations)
    {
        var n = weights.Length;
        var projection = new double[n];
        for (var s = 0; s < n; s++)
        {
            projection[s] = (points[s * 3] - start.Mean[0]) * start.Axis[0] + (points[s * 3 + 1] - start.Mean[1]) * start.Axis[1] + (points[s * 3 + 2] - start.Mean[2]) * start.Axis[2];
        }

        var order = Enumerable.Range(0, n).OrderBy(s => projection[s]).ToArray();
        var total = weights.Sum();
        var assignment = new int[n];
        var accumulated = 0.0;
        foreach (var s in order)
        {
            assignment[s] = accumulated < total / 2 ? 0 : 1;
            accumulated += weights[s];
        }

        var centers = new double[2][];
        for (var iteration = 0; iteration < maxIterations; iteration++)
        {
            centers = Centers(points, weights, assignment, out var mass);
            if (mass[0] <= 0 || mass[1] <= 0)
            {
                return null;
            }

            var changed = false;
            for (var s = 0; s < n; s++)
            {
                var d0 = Distance2(points, s, centers[0]);
                var d1 = Distance2(points, s, centers[1]);
                var cluster = d1 < d0 ? 1 : 0;
                if (cluster != assignment[s])
                {
                    assignment[s] = cluster;
                    changed = true;
                }
            }

            if (!changed)
            {
                break;
            }
        }

        centers = Centers(points, weights, assignment, out var finalMass);
        if (finalMass[0] <= 0 || finalMass[1] <= 0)
        {
            return null;
        }

        var (separation, valley) = Separation(points, weights, assignment, centers);
        return new Split(assignment, centers[0], centers[1], finalMass[0] / total, separation, valley);
    }

    private static double[][] Centers(double[] points, double[] weights, int[] assignment, out double[] mass)
    {
        var centers = new[] { new double[3], new double[3] };
        mass = new double[2];
        for (var s = 0; s < weights.Length; s++)
        {
            var k = assignment[s];
            mass[k] += weights[s];
            for (var c = 0; c < 3; c++)
            {
                centers[k][c] += weights[s] * points[s * 3 + c];
            }
        }

        for (var k = 0; k < 2; k++)
        {
            for (var c = 0; c < 3 && mass[k] > 0; c++)
            {
                centers[k][c] /= mass[k];
            }
        }

        return centers;
    }

    private static double Distance2(double[] points, int s, double[] center)
    {
        var dx = points[s * 3] - center[0];
        var dy = points[s * 3 + 1] - center[1];
        var dz = points[s * 3 + 2] - center[2];
        return dx * dx + dy * dy + dz * dz;
    }

    /// <summary>
    /// Distanza di Mahalanobis tra i due centri con la media semplice (non pesata) delle covarianze dei due insiemi,
    /// regolarizzata con 0,5² sulla diagonale per i colori quasi costanti: è la D di Ashman lungo la miglior direzione
    /// discriminante. La media non pesata conta l'insieme più disperso quanto l'altro: un colore unico con una fascia
    /// in ombra (una rampa continua accanto a un gruppo compatto) non risulta "ben separato".
    /// </summary>
    private static (double Separation, double Valley) Separation(double[] points, double[] weights, int[] assignment, double[][] centers)
    {
        var covariances = new[] { new double[9], new double[9] };
        var mass = new double[2];
        for (var s = 0; s < weights.Length; s++)
        {
            var k = assignment[s];
            var center = centers[k];
            mass[k] += weights[s];
            for (var i = 0; i < 3; i++)
            {
                for (var j = 0; j < 3; j++)
                {
                    covariances[k][i * 3 + j] += weights[s] * (points[s * 3 + i] - center[i]) * (points[s * 3 + j] - center[j]);
                }
            }
        }

        var within = new double[9];
        for (var k = 0; k < 9; k++)
        {
            within[k] = (covariances[0][k] / mass[0] + covariances[1][k] / mass[1]) / 2;
        }

        within[0] += 0.25;
        within[4] += 0.25;
        within[8] += 0.25;
        var delta = new[] { centers[1][0] - centers[0][0], centers[1][1] - centers[0][1], centers[1][2] - centers[0][2] };
        var solved = LinearAlgebra.Solve3(within, delta);
        var value = delta[0] * solved[0] + delta[1] * solved[1] + delta[2] * solved[2];
        var separation = value > 0 ? Math.Sqrt(value) : 0;
        // La valle si misura sulla retta dei due centri: lungo la direzione discriminante una rampa d'ombra curva nello
        // spazio Lab si staccherebbe dal gruppo compatto e sembrerebbe un secondo colore.
        return (separation, ValleyRatio(points, weights, centers, delta));
    }

    /// <summary>
    /// Valle tra i due insiemi: istogramma pesato per area delle proiezioni sulla retta dei due centri
    /// (48 classi da mezza distanza prima del primo centro a mezza distanza dopo il secondo, levigato con 1-2-1); la
    /// densità minima tra i due picchi divisa per il più basso dei picchi (massimi entro un quarto della distanza da
    /// ciascun centro).
    /// </summary>
    private static double ValleyRatio(double[] points, double[] weights, double[][] centers, double[] direction)
    {
        var length = Math.Sqrt(direction[0] * direction[0] + direction[1] * direction[1] + direction[2] * direction[2]);
        if (length <= 0)
        {
            return 1;
        }

        double Project(double l, double a, double b) => (l * direction[0] + a * direction[1] + b * direction[2]) / length;
        var p0 = Project(centers[0][0], centers[0][1], centers[0][2]);
        var p1 = Project(centers[1][0], centers[1][1], centers[1][2]);
        if (p1 < p0)
        {
            (p0, p1) = (p1, p0);
        }

        var gap = p1 - p0;
        if (gap <= 1e-9)
        {
            return 1;
        }

        const int bins = 48;
        var start = p0 - gap / 2;
        var width = 2 * gap / bins;
        var histogram = new double[bins];
        for (var s = 0; s < weights.Length; s++)
        {
            var bin = (int)Math.Floor((Project(points[s * 3], points[s * 3 + 1], points[s * 3 + 2]) - start) / width);
            if (bin >= 0 && bin < bins)
            {
                histogram[bin] += weights[s];
            }
        }

        var smooth = new double[bins];
        for (var k = 0; k < bins; k++)
        {
            smooth[k] = (2 * histogram[k] + histogram[Math.Max(0, k - 1)] + histogram[Math.Min(bins - 1, k + 1)]) / 4;
        }

        int BinOf(double p) => Math.Clamp((int)Math.Floor((p - start) / width), 0, bins - 1);
        int PeakNear(double p)
        {
            var best = BinOf(p - gap / 4);
            for (var k = best; k <= BinOf(p + gap / 4); k++)
            {
                if (smooth[k] > smooth[best])
                {
                    best = k;
                }
            }

            return best;
        }

        var peak0 = PeakNear(p0);
        var peak1 = PeakNear(p1);
        var valley = double.MaxValue;
        for (var k = peak0; k <= peak1; k++)
        {
            valley = Math.Min(valley, smooth[k]);
        }

        var lowestPeak = Math.Min(smooth[peak0], smooth[peak1]);
        return lowestPeak > 0 ? Math.Min(1, valley / lowestPeak) : 1;
    }
}
