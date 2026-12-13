using System.Numerics;
using HoldsSplitter.Core.Ply;
using HoldsSplitter.Core.Raster;

namespace HoldsSplitter.Core.Tests;

/// <summary>
/// Mesh sintetiche per le zone (§10.1): cupola chiusa (semisfera con base piatta), in mm, con i colori di scansione
/// dati da una funzione, rumore di colore e proprietà <c>reconstructed</c> come in <c>recon.ply</c>.
/// </summary>
public static class ZoneTestMeshes
{
    /// <summary>
    /// Cupola di raggio <paramref name="radius"/> mm: <paramref name="rings"/> anelli dalla cima all'equatore,
    /// <paramref name="segments"/> vertici per anello, base a ventaglio. Normali verso l'esterno.
    /// </summary>
    /// <param name="color">Colore lineare del vertice da posizione e normale.</param>
    /// <param name="noiseBytes">Rumore uniforme ± sui byte sRGB.</param>
    /// <param name="seed">Seme del rumore.</param>
    /// <param name="reconstructed">Vertici da segnare come ricostruiti (ricevono il grigio medio, come nel worker).</param>
    public static PlyMesh Dome(
        double radius, int rings, int segments, Func<Vector3, Vector3, Vector3> color, double noiseBytes = 0, int seed = 7,
        Func<Vector3, bool>? reconstructed = null)
    {
        var positions = new List<Vector3> { new(0, 0, (float)radius) };
        for (var i = 1; i <= rings; i++)
        {
            var theta = i * Math.PI / 2 / rings;
            for (var j = 0; j < segments; j++)
            {
                var phi = j * 2 * Math.PI / segments;
                positions.Add(new Vector3(
                    (float)(radius * Math.Sin(theta) * Math.Cos(phi)),
                    (float)(radius * Math.Sin(theta) * Math.Sin(phi)),
                    i == rings ? 0f : (float)(radius * Math.Cos(theta))));
            }
        }

        var baseCenter = positions.Count;
        positions.Add(Vector3.Zero);
        int Ring(int i, int j) => 1 + (i - 1) * segments + (j % segments);
        var triangles = new List<int>();
        for (var j = 0; j < segments; j++)
        {
            triangles.AddRange([0, Ring(1, j), Ring(1, j + 1)]);
        }

        for (var i = 1; i < rings; i++)
        {
            for (var j = 0; j < segments; j++)
            {
                triangles.AddRange([Ring(i, j), Ring(i + 1, j), Ring(i + 1, j + 1)]);
                triangles.AddRange([Ring(i, j), Ring(i + 1, j + 1), Ring(i, j + 1)]);
            }
        }

        for (var j = 0; j < segments; j++)
        {
            triangles.AddRange([baseCenter, Ring(rings, j + 1), Ring(rings, j)]);
        }

        var random = new Random(seed);
        var count = positions.Count;
        var flat = new float[count * 3];
        var colors = new byte[count * 3];
        var flags = new byte[count];
        for (var v = 0; v < count; v++)
        {
            var p = positions[v];
            flat[v * 3] = p.X;
            flat[v * 3 + 1] = p.Y;
            flat[v * 3 + 2] = p.Z;
            var normal = v == baseCenter || p.Z == 0 && p.Length() < radius * 0.999 ? -Vector3.UnitZ : Vector3.Normalize(p);
            var linear = color(p, normal);
            // Il centro della base è lontano dalla scansione, come nel worker: è ricostruito.
            var isReconstructed = v == baseCenter || (reconstructed?.Invoke(p) ?? false);
            flags[v] = isReconstructed ? (byte)1 : (byte)0;
            for (var c = 0; c < 3; c++)
            {
                var channel = c == 0 ? linear.X : c == 1 ? linear.Y : linear.Z;
                var value = isReconstructed ? 128 : ColorSpace.LinearToSrgb(channel) * 255 + (random.NextDouble() * 2 - 1) * noiseBytes;
                colors[v * 3 + c] = (byte)Math.Clamp(Math.Round(value), 0, 255);
            }
        }

        var mesh = new PlyMesh { Positions = flat, Colors = colors, Triangles = triangles.ToArray() };
        mesh.ExtraByteProperties["reconstructed"] = flags;
        return mesh;
    }

    /// <summary>
    /// "Lingotto" chiuso in mm: superficie ad altezza su una griglia <paramref name="nx"/>×<paramref name="ny"/> di passo
    /// <paramref name="step"/> (prisma con pareti inclinate, alto 12 mm), base piatta a Z = 0 chiusa a ventaglio dal
    /// centro. Le colonne <paramref name="bandFrom"/>–<paramref name="bandTo"/> (indici i) sono la fascia "lucida" con un
    /// rumore di quota deterministico di ±<paramref name="noiseMm"/> (stessa formula del test TypeScript). Restituisce
    /// anche le etichette: lucido i triangoli della superficie con tutti i vertici nella fascia.
    /// </summary>
    public static (PlyMesh Mesh, int[] Labels) NoisyBandIngot(int nx = 25, int ny = 13, float step = 2f, int bandFrom = 9, int bandTo = 15, float noiseMm = 1.5f)
    {
        var positions = new List<float>();
        float Height(int i, int j)
        {
            var d = Math.Min(Math.Min(i, nx - 1 - i), Math.Min(j, ny - 1 - j));
            return Math.Min(12f, 6f * d);
        }

        float Noise(int i, int j) => (((i * 73) + (j * 151)) % 17 - 8) / 8f * noiseMm;

        for (var j = 0; j < ny; j++)
        {
            for (var i = 0; i < nx; i++)
            {
                var h = Height(i, j);
                var inBand = i >= bandFrom && i <= bandTo && h > 0;
                positions.AddRange([i * step, j * step, inBand ? Math.Max(0.5f, h + Noise(i, j)) : h]);
            }
        }

        int V(int i, int j) => j * nx + i;
        var triangles = new List<int>();
        var labels = new List<int>();
        for (var j = 0; j < ny - 1; j++)
        {
            for (var i = 0; i < nx - 1; i++)
            {
                var glossy = i >= bandFrom && i + 1 <= bandTo && Height(i, j) > 0 && Height(i + 1, j) > 0 && Height(i, j + 1) > 0 && Height(i + 1, j + 1) > 0 ? 1 : 0;
                triangles.AddRange([V(i, j), V(i + 1, j), V(i + 1, j + 1)]);
                triangles.AddRange([V(i, j), V(i + 1, j + 1), V(i, j + 1)]);
                labels.Add(glossy);
                labels.Add(glossy);
            }
        }

        // Base: anello di bordo (Z = 0) chiuso con un ventaglio dal centro, orientato verso −Z.
        var center = positions.Count / 3;
        positions.AddRange([(nx - 1) * step / 2, (ny - 1) * step / 2, 0f]);
        var ring = new List<int>();
        for (var i = 0; i < nx - 1; i++) ring.Add(V(i, 0));
        for (var j = 0; j < ny - 1; j++) ring.Add(V(nx - 1, j));
        for (var i = nx - 1; i > 0; i--) ring.Add(V(i, ny - 1));
        for (var j = ny - 1; j > 0; j--) ring.Add(V(0, j));
        for (var k = 0; k < ring.Count; k++)
        {
            triangles.AddRange([center, ring[(k + 1) % ring.Count], ring[k]]);
            labels.Add(0);
        }

        return (new PlyMesh { Positions = positions.ToArray(), Triangles = triangles.ToArray() }, labels.ToArray());
    }

    /// <summary>
    /// Ruvidità: media della distanza di ogni vertice indicato dalla media dei suoi vicini lungo gli spigoli.
    /// </summary>
    public static double Roughness(PlyMesh mesh, IEnumerable<int> vertices)
    {
        var neighbors = new Dictionary<int, HashSet<int>>();
        for (var t = 0; t < mesh.TriangleCount; t++)
        {
            for (var k = 0; k < 3; k++)
            {
                var a = mesh.Triangles[t * 3 + k];
                var b = mesh.Triangles[t * 3 + (k + 1) % 3];
                (neighbors.TryGetValue(a, out var sa) ? sa : neighbors[a] = []).Add(b);
                (neighbors.TryGetValue(b, out var sb) ? sb : neighbors[b] = []).Add(a);
            }
        }

        var list = vertices.ToList();
        var total = 0.0;
        foreach (var v in list)
        {
            var mean = new double[3];
            foreach (var n in neighbors[v])
            {
                for (var c = 0; c < 3; c++) mean[c] += mesh.Positions[n * 3 + c] / (double)neighbors[v].Count;
            }

            total += Math.Sqrt(Enumerable.Range(0, 3).Sum(c => Math.Pow(mesh.Positions[v * 3 + c] - mean[c], 2)));
        }

        return total / list.Count;
    }

    /// <summary>Colore lineare da un colore sRGB 0–255.</summary>
    public static Vector3 Srgb(int r, int g, int b) =>
        new(ColorSpace.SrgbByteToLinear((byte)r), ColorSpace.SrgbByteToLinear((byte)g), ColorSpace.SrgbByteToLinear((byte)b));

    /// <summary>Etichetta vera di ogni triangolo dal suo baricentro.</summary>
    public static int[] TruthLabels(PlyMesh mesh, Func<Vector3, bool> isGlossy)
    {
        var labels = new int[mesh.TriangleCount];
        for (var t = 0; t < labels.Length; t++)
        {
            var centroid = Vector3.Zero;
            for (var k = 0; k < 3; k++)
            {
                var v = mesh.Triangles[t * 3 + k];
                centroid += new Vector3(mesh.Positions[v * 3], mesh.Positions[v * 3 + 1], mesh.Positions[v * 3 + 2]);
            }

            labels[t] = isGlossy(centroid / 3) ? 1 : 0;
        }

        return labels;
    }

    /// <summary>Quota d'area su cui due etichettature coincidono.</summary>
    public static double Agreement(PlyMesh mesh, IReadOnlyList<int> a, IReadOnlyList<int> b)
    {
        var areas = Zones.ZoneMeshTools.TriangleAreas(mesh.Positions, mesh.Triangles);
        double same = 0, total = 0;
        for (var t = 0; t < areas.Length; t++)
        {
            total += areas[t];
            if (a[t] == b[t])
            {
                same += areas[t];
            }
        }

        return same / total;
    }
}
