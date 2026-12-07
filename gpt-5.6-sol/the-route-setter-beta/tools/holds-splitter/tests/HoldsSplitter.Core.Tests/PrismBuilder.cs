using HoldsSplitter.Core.Ply;

namespace HoldsSplitter.Core.Tests;

/// <summary>
/// Costruisce una mesh chiusa estrudendo un insieme di celle quadrate: sostituisce la ricostruzione nei test
/// che non devono dipendere da Python.
/// </summary>
public static class PrismBuilder
{
    /// <summary>
    /// Prisma chiuso con base a Z = 0 e sommità a <paramref name="height"/>, normali verso l'esterno.
    /// </summary>
    /// <param name="cells">Celle (i, j) di lato <paramref name="cellMm"/>, con origine in (<paramref name="originX"/>, <paramref name="originY"/>).</param>
    public static PlyMesh Build(IReadOnlyCollection<(int I, int J)> cells, double cellMm, double originX, double originY, double height, byte[] color)
    {
        var set = cells.ToHashSet();
        var positions = new List<float>();
        var map = new Dictionary<(int, int, int), int>();
        var triangles = new List<int>();

        int Vertex(int i, int j, int level)
        {
            if (!map.TryGetValue((i, j, level), out var index))
            {
                index = positions.Count / 3;
                map[(i, j, level)] = index;
                positions.Add((float)(originX + i * cellMm));
                positions.Add((float)(originY + j * cellMm));
                positions.Add(level == 0 ? 0f : (float)height);
            }

            return index;
        }

        void Quad(int a, int b, int c, int d)
        {
            triangles.AddRange([a, b, c, a, c, d]);
        }

        foreach (var (i, j) in set)
        {
            Quad(Vertex(i, j, 1), Vertex(i + 1, j, 1), Vertex(i + 1, j + 1, 1), Vertex(i, j + 1, 1));
            Quad(Vertex(i, j, 0), Vertex(i, j + 1, 0), Vertex(i + 1, j + 1, 0), Vertex(i + 1, j, 0));
            var sides = new (int Ai, int Aj, int Bi, int Bj, int Ni, int Nj)[]
            {
                (i, j, i + 1, j, i, j - 1),
                (i + 1, j, i + 1, j + 1, i + 1, j),
                (i + 1, j + 1, i, j + 1, i, j + 1),
                (i, j + 1, i, j, i - 1, j),
            };
            foreach (var (ai, aj, bi, bj, ni, nj) in sides)
            {
                if (!set.Contains((ni, nj)))
                {
                    Quad(Vertex(ai, aj, 0), Vertex(bi, bj, 0), Vertex(bi, bj, 1), Vertex(ai, aj, 1));
                }
            }
        }

        var count = positions.Count / 3;
        var colors = new byte[count * 3];
        for (var v = 0; v < count; v++)
        {
            colors[v * 3] = color[0];
            colors[v * 3 + 1] = color[1];
            colors[v * 3 + 2] = color[2];
        }

        return new PlyMesh { Positions = positions.ToArray(), Colors = colors, Triangles = triangles.ToArray() };
    }

    /// <summary>Celle a passo 1 mm occupate dai punti di <paramref name="mesh"/> più alti di <paramref name="minZ"/>.</summary>
    public static List<(int I, int J)> CellsAbove(PlyMesh mesh, double minZ, double cellMm = 1.0)
    {
        var cells = new HashSet<(int, int)>();
        for (var v = 0; v < mesh.VertexCount; v++)
        {
            if (mesh.Positions[v * 3 + 2] > minZ)
            {
                cells.Add(((int)Math.Floor(mesh.Positions[v * 3] / cellMm), (int)Math.Floor(mesh.Positions[v * 3 + 1] / cellMm)));
            }
        }

        // Due celle che si toccano solo in un angolo darebbero uno spigolo verticale condiviso da quattro facce
        // (mesh non manifold): si aggiunge una cella di collegamento finché il caso non si presenta più.
        bool changed;
        do
        {
            changed = false;
            foreach (var (i, j) in cells.ToList())
            {
                foreach (var dj in new[] { -1, 1 })
                {
                    if (cells.Contains((i + 1, j + dj)) && !cells.Contains((i + 1, j)) && !cells.Contains((i, j + dj)))
                    {
                        cells.Add((i + 1, j));
                        changed = true;
                    }
                }
            }
        }
        while (changed);

        return cells.ToList();
    }
}
