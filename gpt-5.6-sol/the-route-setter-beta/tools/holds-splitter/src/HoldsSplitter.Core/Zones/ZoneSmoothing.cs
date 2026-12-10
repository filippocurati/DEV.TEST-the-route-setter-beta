using HoldsSplitter.Core.Ply;

namespace HoldsSplitter.Core.Zones;

/// <summary>
/// Levigatura della sola zona lucida (ritocco che non rifà la ricostruzione): filtro di Taubin sui vertici interni alla
/// zona lucida di <c>recon.ply</c>. La mesh risultante è derivata in modo deterministico da <c>recon.ply</c>, dalle
/// etichette e dal numero di passate; <c>recon.ply</c> non cambia, quindi le zone restano valide.
/// <para>
/// Regole: stessa topologia (stessi triangoli nello stesso ordine), si muovono solo i vertici i cui triangoli sono tutti
/// lucidi e che non stanno sulla base (Z &gt; <see cref="BaseEpsilonMm"/>); i vertici del confine con il grip, i vertici
/// del grip e quelli della base restano fermi, quindi la zona grip resta identica al bit e la base resta su Z = 0.
/// Nessun vertice scende sotto Z = 0.
/// </para>
/// <para>
/// Due intensità (<see cref="Strengths"/>). <c>normale</c>: ogni passata è un passo di contrazione con
/// <see cref="Lambda"/> e uno di espansione con <see cref="Mu"/> (Taubin): toglie la ruvidità fine senza sgonfiare le parti
/// bombate, ma lascia quasi intatte le ondulazioni larghe. <c>forte</c>: solo il passo di contrazione (laplaciano):
/// appiattisce anche le ondulazioni larghe e tende alla superficie più tesa tra i bordi fermi, ma arrotonda gli spigoli e
/// sgonfia le parti bombate della zona lucida. Laplaciano uniforme (media dei vicini lungo gli spigoli, vertici fusi per
/// posizione), passi sincroni, doppia precisione. La stessa funzione esiste in TypeScript (<c>taubinSmooth</c> in
/// <c>web/src/holds/zones.ts</c>), con le stesse operazioni nello stesso ordine.
/// </para>
/// </summary>
public static class ZoneSmoothing
{
    /// <summary>Intensità della levigatura.</summary>
    public static class Strengths
    {
        /// <summary>Taubin (passo λ e passo μ): conserva il volume.</summary>
        public const string Normal = "normale";

        /// <summary>Laplaciano (solo il passo λ): appiattisce di più, arrotonda e sgonfia.</summary>
        public const string Strong = "forte";

        /// <summary>Vero per un valore ammesso.</summary>
        public static bool IsValid(string? value) => value is Normal or Strong;
    }

    /// <summary>Passate massime.</summary>
    public const int MaxIterations = 100;

    /// <summary>Fattore del passo di contrazione.</summary>
    public const double Lambda = 0.5;

    /// <summary>Fattore del passo di espansione (negativo, |μ| &gt; λ: niente restringimento).</summary>
    public const double Mu = -0.53;

    /// <summary>Quota sotto la quale un vertice è considerato della base, in mm.</summary>
    public const double BaseEpsilonMm = 1e-3;

    /// <summary>
    /// Mesh con la zona lucida levigata. Con zero passate, senza zona lucida o senza vertici mobili restituisce
    /// <paramref name="mesh"/> stessa. Colori e proprietà per vertice sono condivisi con l'originale.
    /// </summary>
    public static PlyMesh Smooth(PlyMesh mesh, IReadOnlyList<int> labels, int iterations, bool strong = false)
    {
        if (iterations < 0 || iterations > MaxIterations)
        {
            throw new ArgumentOutOfRangeException(nameof(iterations), $"Le passate di levigatura vanno da 0 a {MaxIterations}.");
        }

        if (labels.Count != mesh.TriangleCount)
        {
            throw new ArgumentException("Serve un'etichetta di zona per ogni triangolo.", nameof(labels));
        }

        if (iterations == 0)
        {
            return mesh;
        }

        var positions = SmoothPositions(mesh.Positions, mesh.Triangles, labels, iterations, BaseEpsilonMm, strong);
        if (positions is null)
        {
            return mesh;
        }

        return new PlyMesh
        {
            Positions = positions,
            Colors = mesh.Colors,
            ExtraByteProperties = mesh.ExtraByteProperties,
            Triangles = mesh.Triangles,
        };
    }

    /// <summary>
    /// Posizioni levigate (stesse unità dell'ingresso), oppure <c>null</c> se nessun vertice si può muovere.
    /// </summary>
    public static float[]? SmoothPositions(IReadOnlyList<float> positions, IReadOnlyList<int> triangles, IReadOnlyList<int> labels, int iterations, double baseEpsilon, bool strong = false)
    {
        var vertexCount = positions.Count / 3;
        var triangleCount = triangles.Count / 3;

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
        var current = new double[count * 3];
        for (var v = 0; v < vertexCount; v++)
        {
            for (var c = 0; c < 3; c++)
            {
                current[welded[v] * 3 + c] = positions[v * 3 + c];
            }
        }

        // Mobili: tutti i triangoli incidenti lucidi, fuori dalla base.
        var touchesGrip = new bool[count];
        var touchesGlossy = new bool[count];
        var neighbors = new HashSet<int>[count];
        for (var t = 0; t < triangleCount; t++)
        {
            var glossy = labels[t] == 1;
            for (var k = 0; k < 3; k++)
            {
                var a = welded[triangles[t * 3 + k]];
                var b = welded[triangles[t * 3 + (k + 1) % 3]];
                if (glossy)
                {
                    touchesGlossy[a] = true;
                }
                else
                {
                    touchesGrip[a] = true;
                }

                if (a == b)
                {
                    continue;
                }

                (neighbors[a] ??= []).Add(b);
                (neighbors[b] ??= []).Add(a);
            }
        }

        var movable = new List<int>();
        var adjacency = new int[count][];
        for (var w = 0; w < count; w++)
        {
            if (touchesGlossy[w] && !touchesGrip[w] && current[w * 3 + 2] > baseEpsilon && neighbors[w] is { Count: > 0 } set)
            {
                movable.Add(w);
                var sorted = set.ToArray();
                Array.Sort(sorted);
                adjacency[w] = sorted;
            }
        }

        if (movable.Count == 0)
        {
            return null;
        }

        var next = new double[movable.Count * 3];
        for (var pass = 0; pass < iterations; pass++)
        {
            Step(current, movable, adjacency, next, Lambda);
            if (!strong)
            {
                Step(current, movable, adjacency, next, Mu);
            }
        }

        var result = new float[positions.Count];
        for (var v = 0; v < vertexCount; v++)
        {
            for (var c = 0; c < 3; c++)
            {
                result[v * 3 + c] = (float)current[welded[v] * 3 + c];
            }
        }

        return result;
    }

    /// <summary>Un passo sincrono: p ← p + f·(media dei vicini − p), poi Z non negativa.</summary>
    private static void Step(double[] current, List<int> movable, int[][] adjacency, double[] next, double factor)
    {
        for (var i = 0; i < movable.Count; i++)
        {
            var w = movable[i];
            var around = adjacency[w];
            for (var c = 0; c < 3; c++)
            {
                var sum = 0.0;
                foreach (var n in around)
                {
                    sum += current[n * 3 + c];
                }

                var mean = sum / around.Length;
                next[i * 3 + c] = current[w * 3 + c] + factor * (mean - current[w * 3 + c]);
            }

            if (next[i * 3 + 2] < 0)
            {
                next[i * 3 + 2] = 0;
            }
        }

        for (var i = 0; i < movable.Count; i++)
        {
            var w = movable[i];
            current[w * 3] = next[i * 3];
            current[w * 3 + 1] = next[i * 3 + 1];
            current[w * 3 + 2] = next[i * 3 + 2];
        }
    }
}
