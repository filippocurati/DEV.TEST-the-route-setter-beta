using System.Numerics;
using HoldsSplitter.Core.Ply;
using HoldsSplitter.Core.Raster;

namespace HoldsSplitter.Core.Zones;

/// <summary>
/// Operazioni sulla mesh ricostruita usate dalle zone: aree, adiacenza dei triangoli, voto di maggioranza, colore medio
/// di una zona. Il gemello nel browser (riempimento, pennello) è <c>web/src/holds/zones.ts</c>.
/// </summary>
public static class ZoneMeshTools
{
    /// <summary>Area di ogni triangolo, nelle unità della mesh al quadrato.</summary>
    public static double[] TriangleAreas(IReadOnlyList<float> positions, IReadOnlyList<int> triangles)
    {
        var areas = new double[triangles.Count / 3];
        for (var t = 0; t < areas.Length; t++)
        {
            var a = triangles[t * 3] * 3;
            var b = triangles[t * 3 + 1] * 3;
            var c = triangles[t * 3 + 2] * 3;
            double ux = positions[b] - positions[a], uy = positions[b + 1] - positions[a + 1], uz = positions[b + 2] - positions[a + 2];
            double vx = positions[c] - positions[a], vy = positions[c + 1] - positions[a + 1], vz = positions[c + 2] - positions[a + 2];
            var nx = uy * vz - uz * vy;
            var ny = uz * vx - ux * vz;
            var nz = ux * vy - uy * vx;
            areas[t] = 0.5 * Math.Sqrt(nx * nx + ny * ny + nz * nz);
        }

        return areas;
    }

    /// <summary>Area rappresentata da ogni vertice: un terzo dell'area dei triangoli che lo usano.</summary>
    public static double[] VertexAreas(IReadOnlyList<float> positions, IReadOnlyList<int> triangles)
    {
        var result = new double[positions.Count / 3];
        var areas = TriangleAreas(positions, triangles);
        for (var t = 0; t < areas.Length; t++)
        {
            for (var k = 0; k < 3; k++)
            {
                result[triangles[t * 3 + k]] += areas[t] / 3;
            }
        }

        return result;
    }

    /// <summary>
    /// Triangolo adiacente lungo ciascuno dei tre spigoli (a–b, b–c, c–a), oppure −1 se lo spigolo è di bordo o condiviso
    /// da più di due triangoli.
    /// </summary>
    public static int[] TriangleAdjacency(IReadOnlyList<int> triangles)
    {
        var count = triangles.Count / 3;
        var adjacency = new int[count * 3];
        Array.Fill(adjacency, -1);
        var edges = new Dictionary<(int, int), (int First, int Second, int Uses)>(count * 2);
        for (var t = 0; t < count; t++)
        {
            for (var k = 0; k < 3; k++)
            {
                var a = triangles[t * 3 + k];
                var b = triangles[t * 3 + (k + 1) % 3];
                var key = a < b ? (a, b) : (b, a);
                edges[key] = edges.TryGetValue(key, out var entry)
                    ? (entry.First, entry.Uses == 1 ? t * 3 + k : entry.Second, entry.Uses + 1)
                    : (t * 3 + k, -1, 1);
            }
        }

        // Solo gli spigoli condivisi da esattamente due triangoli diversi danno un'adiacenza.
        foreach (var (first, second, uses) in edges.Values)
        {
            if (uses == 2 && first / 3 != second / 3)
            {
                adjacency[first] = second / 3;
                adjacency[second] = first / 3;
            }
        }

        return adjacency;
    }

    /// <summary>
    /// Etichetta di ogni triangolo dalla maggioranza dei suoi vertici etichettati (−1 per i vertici senza etichetta);
    /// −1 se nessun vertice ha un'etichetta o in caso di parità.
    /// </summary>
    public static int[] TriangleLabelsFromVertices(IReadOnlyList<int> triangles, IReadOnlyList<int> vertexLabels)
    {
        var labels = new int[triangles.Count / 3];
        for (var t = 0; t < labels.Length; t++)
        {
            var ones = 0;
            var zeros = 0;
            for (var k = 0; k < 3; k++)
            {
                switch (vertexLabels[triangles[t * 3 + k]])
                {
                    case 0:
                        zeros++;
                        break;
                    case 1:
                        ones++;
                        break;
                }
            }

            labels[t] = ones > zeros ? 1 : zeros > ones ? 0 : -1;
        }

        return labels;
    }

    /// <summary>
    /// Voto di maggioranza tra triangoli adiacenti, <paramref name="passes"/> passate sincrone: un triangolo prende
    /// l'etichetta della maggioranza dei vicini etichettati se questa è diversa dalla sua (a parità resta com'è); i
    /// triangoli senza etichetta (−1) prendono quella dei vicini. Alla fine quelli ancora senza etichetta ricevono
    /// l'etichetta più vicina lungo l'adiacenza, o 0 (grip).
    /// </summary>
    public static void MajoritySmooth(int[] labels, IReadOnlyList<int> adjacency, int passes)
    {
        var next = new int[labels.Length];
        for (var pass = 0; pass < passes; pass++)
        {
            var changed = false;
            for (var t = 0; t < labels.Length; t++)
            {
                var ones = 0;
                var zeros = 0;
                for (var k = 0; k < 3; k++)
                {
                    var neighbor = adjacency[t * 3 + k];
                    if (neighbor < 0)
                    {
                        continue;
                    }

                    if (labels[neighbor] == 1)
                    {
                        ones++;
                    }
                    else if (labels[neighbor] == 0)
                    {
                        zeros++;
                    }
                }

                var own = labels[t];
                var value = own;
                if (own == 0 && ones > zeros)
                {
                    value = 1;
                }
                else if (own == 1 && zeros > ones)
                {
                    value = 0;
                }
                else if (own < 0 && ones != zeros)
                {
                    value = ones > zeros ? 1 : 0;
                }

                next[t] = value;
                changed |= value != own;
            }

            Array.Copy(next, labels, labels.Length);
            if (!changed)
            {
                break;
            }
        }

        // Triangoli rimasti senza etichetta: propagazione in ampiezza dai vicini etichettati.
        var queue = new Queue<int>();
        for (var t = 0; t < labels.Length; t++)
        {
            if (labels[t] >= 0)
            {
                queue.Enqueue(t);
            }
        }

        while (queue.Count > 0)
        {
            var t = queue.Dequeue();
            for (var k = 0; k < 3; k++)
            {
                var neighbor = adjacency[t * 3 + k];
                if (neighbor >= 0 && labels[neighbor] < 0)
                {
                    labels[neighbor] = labels[t];
                    queue.Enqueue(neighbor);
                }
            }
        }

        for (var t = 0; t < labels.Length; t++)
        {
            if (labels[t] < 0)
            {
                labels[t] = 0;
            }
        }
    }

    /// <summary>Quote dell'area totale delle due zone: [grip, lucido].</summary>
    public static double[] AreaFractions(IReadOnlyList<float> positions, IReadOnlyList<int> triangles, IReadOnlyList<int> labels)
    {
        var areas = TriangleAreas(positions, triangles);
        var sums = new double[2];
        for (var t = 0; t < areas.Length; t++)
        {
            sums[labels[t] == 1 ? 1 : 0] += areas[t];
        }

        var total = sums[0] + sums[1];
        return total > 0 ? [sums[0] / total, sums[1] / total] : [1, 0];
    }

    /// <summary>
    /// Colore medio lineare di ciascuna zona con la regola del colore medio del worker (§6.8): media dei vertici non
    /// ricostruiti che appartengono ad almeno un triangolo della zona, escluso il 10% più scuro (ombre e fori).
    /// <c>null</c> per una zona senza triangoli o senza vertici misurati.
    /// </summary>
    public static Vector3?[] ZoneMeanColors(PlyMesh mesh, IReadOnlyList<int> labels)
    {
        var result = new Vector3?[2];
        if (mesh.Colors is not { } colors)
        {
            return result;
        }

        var reconstructed = mesh.ExtraByteProperties.TryGetValue("reconstructed", out var flags) && flags.Length == mesh.VertexCount ? flags : null;
        for (var zone = 0; zone < 2; zone++)
        {
            var member = new bool[mesh.VertexCount];
            for (var t = 0; t < mesh.TriangleCount; t++)
            {
                if (labels[t] == zone)
                {
                    member[mesh.Triangles[t * 3]] = true;
                    member[mesh.Triangles[t * 3 + 1]] = true;
                    member[mesh.Triangles[t * 3 + 2]] = true;
                }
            }

            var candidates = new List<Vector3>();
            for (var v = 0; v < mesh.VertexCount; v++)
            {
                if (member[v] && (reconstructed is null || reconstructed[v] == 0))
                {
                    candidates.Add(new Vector3(
                        ColorSpace.SrgbByteToLinear(colors[v * 3]),
                        ColorSpace.SrgbByteToLinear(colors[v * 3 + 1]),
                        ColorSpace.SrgbByteToLinear(colors[v * 3 + 2])));
                }
            }

            result[zone] = RobustMean(candidates);
        }

        return result;
    }

    /// <summary>Media escluso il 10% più scuro (quantile con interpolazione lineare, come NumPy), oppure <c>null</c>.</summary>
    public static Vector3? RobustMean(IReadOnlyList<Vector3> colors)
    {
        if (colors.Count == 0)
        {
            return null;
        }

        static double Luminance(Vector3 c) => 0.2126 * c.X + 0.7152 * c.Y + 0.0722 * c.Z;
        var threshold = double.NegativeInfinity;
        if (colors.Count >= 10)
        {
            var sorted = colors.Select(Luminance).OrderBy(value => value).ToArray();
            var position = 0.10 * (sorted.Length - 1);
            var low = (int)Math.Floor(position);
            var high = Math.Min(low + 1, sorted.Length - 1);
            threshold = sorted[low] + (sorted[high] - sorted[low]) * (position - low);
        }

        var sum = Vector3.Zero;
        var count = 0;
        foreach (var color in colors)
        {
            if (Luminance(color) >= threshold)
            {
                sum += color;
                count++;
            }
        }

        return count > 0 ? sum / count : null;
    }
}
