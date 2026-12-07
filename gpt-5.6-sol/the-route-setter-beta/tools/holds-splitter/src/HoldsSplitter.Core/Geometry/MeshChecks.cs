namespace HoldsSplitter.Core.Geometry;

/// <summary>
/// Verifiche geometriche sulle mesh triangolari indicizzate.
/// </summary>
public static class MeshChecks
{
    /// <summary>
    /// Vero se ogni spigolo è condiviso da esattamente due triangoli con verso opposto
    /// (mesh chiusa e orientata in modo coerente).
    /// </summary>
    public static bool IsClosedAndConsistent(IReadOnlyList<int> triangles)
    {
        var directed = new Dictionary<long, int>(triangles.Count);
        for (var t = 0; t + 2 < triangles.Count; t += 3)
        {
            for (var k = 0; k < 3; k++)
            {
                var a = triangles[t + k];
                var b = triangles[t + (k + 1) % 3];
                if (a == b)
                {
                    return false;
                }

                var key = ((long)a << 32) | (uint)b;
                directed[key] = directed.GetValueOrDefault(key) + 1;
            }
        }

        foreach (var (key, count) in directed)
        {
            if (count != 1)
            {
                return false;
            }

            var a = (int)(key >> 32);
            var b = (int)(key & 0xFFFFFFFF);
            var reverse = ((long)b << 32) | (uint)a;
            if (!directed.TryGetValue(reverse, out var reverseCount) || reverseCount != 1)
            {
                return false;
            }
        }

        return directed.Count > 0;
    }

    /// <summary>Volume con segno (positivo se le normali sono verso l'esterno), nelle unità delle posizioni al cubo.</summary>
    public static double SignedVolume(IReadOnlyList<float> positions, IReadOnlyList<int> triangles)
    {
        double volume = 0;
        for (var t = 0; t + 2 < triangles.Count; t += 3)
        {
            var a = triangles[t] * 3;
            var b = triangles[t + 1] * 3;
            var c = triangles[t + 2] * 3;
            double ax = positions[a], ay = positions[a + 1], az = positions[a + 2];
            double bx = positions[b], by = positions[b + 1], bz = positions[b + 2];
            double cx = positions[c], cy = positions[c + 1], cz = positions[c + 2];
            volume += ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx);
        }

        return volume / 6.0;
    }

    /// <summary>
    /// Normali per vertice come somma delle normali dei triangoli pesate per l'area, normalizzate.
    /// </summary>
    public static float[] VertexNormals(IReadOnlyList<float> positions, IReadOnlyList<int> triangles)
    {
        var normals = new double[positions.Count];
        for (var t = 0; t + 2 < triangles.Count; t += 3)
        {
            var a = triangles[t] * 3;
            var b = triangles[t + 1] * 3;
            var c = triangles[t + 2] * 3;
            double ux = positions[b] - positions[a], uy = positions[b + 1] - positions[a + 1], uz = positions[b + 2] - positions[a + 2];
            double vx = positions[c] - positions[a], vy = positions[c + 1] - positions[a + 1], vz = positions[c + 2] - positions[a + 2];
            var nx = uy * vz - uz * vy;
            var ny = uz * vx - ux * vz;
            var nz = ux * vy - uy * vx;
            foreach (var v in new[] { a, b, c })
            {
                normals[v] += nx;
                normals[v + 1] += ny;
                normals[v + 2] += nz;
            }
        }

        var result = new float[positions.Count];
        for (var v = 0; v < positions.Count; v += 3)
        {
            var length = Math.Sqrt(normals[v] * normals[v] + normals[v + 1] * normals[v + 1] + normals[v + 2] * normals[v + 2]);
            if (length > 0)
            {
                result[v] = (float)(normals[v] / length);
                result[v + 1] = (float)(normals[v + 1] / length);
                result[v + 2] = (float)(normals[v + 2] / length);
            }
            else
            {
                result[v + 2] = 1;
            }
        }

        return result;
    }
}
