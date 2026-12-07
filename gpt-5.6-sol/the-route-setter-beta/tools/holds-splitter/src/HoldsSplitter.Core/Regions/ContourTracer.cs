namespace HoldsSplitter.Core.Regions;

/// <summary>
/// Contorni di un insieme di celle come poligoni sui bordi delle celle: esterni antiorari, buchi orari.
/// </summary>
public static class ContourTracer
{
    /// <summary>
    /// Traccia i contorni delle celle con etichetta <paramref name="label"/> in <paramref name="labels"/>.
    /// </summary>
    /// <param name="labels">Etichette per righe.</param>
    /// <param name="width">Colonne.</param>
    /// <param name="height">Righe.</param>
    /// <param name="label">Etichetta da contornare.</param>
    /// <param name="cellMm">Lato della cella.</param>
    /// <param name="originX">X da sottrarre (riferimento della presa).</param>
    /// <param name="originY">Y da sottrarre.</param>
    /// <returns>Poligoni con vertici (x, y) in mm, senza ripetere il primo punto.</returns>
    public static List<List<double[]>> Trace(ushort[] labels, int width, int height, ushort label, double cellMm, double originX, double originY)
    {
        bool Inside(int i, int j) => i >= 0 && j >= 0 && i < width && j < height && labels[j * width + i] == label;

        // Spigoli orientati con la regione a sinistra; vertici della griglia codificati come (i, j) degli angoli.
        var outgoing = new Dictionary<long, List<long>>();
        long Key(int i, int j) => ((long)i << 32) | (uint)j;
        void AddEdge(int i0, int j0, int i1, int j1)
        {
            var from = Key(i0, j0);
            if (!outgoing.TryGetValue(from, out var list))
            {
                list = new List<long>(1);
                outgoing[from] = list;
            }

            list.Add(Key(i1, j1));
        }

        for (var j = 0; j < height; j++)
        {
            for (var i = 0; i < width; i++)
            {
                if (labels[j * width + i] != label)
                {
                    continue;
                }

                if (!Inside(i, j - 1))
                {
                    AddEdge(i, j, i + 1, j);
                }

                if (!Inside(i + 1, j))
                {
                    AddEdge(i + 1, j, i + 1, j + 1);
                }

                if (!Inside(i, j + 1))
                {
                    AddEdge(i + 1, j + 1, i, j + 1);
                }

                if (!Inside(i - 1, j))
                {
                    AddEdge(i, j + 1, i, j);
                }
            }
        }

        var result = new List<List<double[]>>();
        while (outgoing.Count > 0)
        {
            var start = outgoing.Keys.First();
            var loop = new List<long> { start };
            var current = start;
            long previous = -1;
            while (true)
            {
                if (!outgoing.TryGetValue(current, out var list) || list.Count == 0)
                {
                    break;
                }

                var next = list[0];
                if (list.Count > 1 && previous >= 0)
                {
                    // Vertice con due uscite: si gira a sinistra, per tenere separate le parti che si toccano in diagonale.
                    next = ChooseLeftTurn(previous, current, list);
                }

                list.Remove(next);
                if (list.Count == 0)
                {
                    outgoing.Remove(current);
                }

                previous = current;
                current = next;
                if (current == start)
                {
                    break;
                }

                loop.Add(current);
            }

            var polygon = Simplify(loop)
                .Select(key => new[] { Math.Round((key >> 32) * cellMm - originX, 4), Math.Round((int)(key & 0xFFFFFFFF) * cellMm - originY, 4) })
                .ToList();
            if (polygon.Count >= 3)
            {
                result.Add(polygon);
            }
        }

        return result;
    }

    private static long ChooseLeftTurn(long previous, long current, List<long> candidates)
    {
        var (pi, pj) = Decode(previous);
        var (ci, cj) = Decode(current);
        var dx = ci - pi;
        var dy = cj - pj;
        foreach (var candidate in candidates)
        {
            var (ni, nj) = Decode(candidate);
            var ex = ni - ci;
            var ey = nj - cj;
            if (dx * ey - dy * ex > 0)
            {
                return candidate;
            }
        }

        return candidates[0];
    }

    private static (int I, int J) Decode(long key) => ((int)(key >> 32), (int)(key & 0xFFFFFFFF));

    private static List<long> Simplify(List<long> loop)
    {
        var result = new List<long>(loop.Count);
        for (var k = 0; k < loop.Count; k++)
        {
            var (ai, aj) = Decode(loop[(k - 1 + loop.Count) % loop.Count]);
            var (bi, bj) = Decode(loop[k]);
            var (ci, cj) = Decode(loop[(k + 1) % loop.Count]);
            var cross = (long)(bi - ai) * (cj - bj) - (long)(bj - aj) * (ci - bi);
            if (cross != 0)
            {
                result.Add(loop[k]);
            }
        }

        return result;
    }
}
