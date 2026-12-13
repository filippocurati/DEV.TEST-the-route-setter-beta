namespace HoldsSplitter.Core.Geometry;

/// <summary>
/// Piccole utilità di algebra lineare per i minimi quadrati e il piano del pannello.
/// </summary>
public static class LinearAlgebra
{
    /// <summary>
    /// Risolve il sistema lineare quadrato <paramref name="a"/>·x = <paramref name="b"/> con eliminazione di Gauss e pivot parziale.
    /// </summary>
    /// <param name="a">Matrice n×n, modificata sul posto.</param>
    /// <param name="b">Termine noto di lunghezza n, modificato sul posto.</param>
    /// <returns>La soluzione, oppure <c>null</c> se la matrice è singolare.</returns>
    public static double[]? Solve(double[,] a, double[] b)
    {
        var n = b.Length;
        for (var column = 0; column < n; column++)
        {
            var pivot = column;
            for (var row = column + 1; row < n; row++)
            {
                if (Math.Abs(a[row, column]) > Math.Abs(a[pivot, column]))
                {
                    pivot = row;
                }
            }

            if (Math.Abs(a[pivot, column]) < 1e-14)
            {
                return null;
            }

            if (pivot != column)
            {
                for (var k = 0; k < n; k++)
                {
                    (a[column, k], a[pivot, k]) = (a[pivot, k], a[column, k]);
                }

                (b[column], b[pivot]) = (b[pivot], b[column]);
            }

            for (var row = column + 1; row < n; row++)
            {
                var factor = a[row, column] / a[column, column];
                if (factor == 0)
                {
                    continue;
                }

                for (var k = column; k < n; k++)
                {
                    a[row, k] -= factor * a[column, k];
                }

                b[row] -= factor * b[column];
            }
        }

        var x = new double[n];
        for (var row = n - 1; row >= 0; row--)
        {
            var sum = b[row];
            for (var k = row + 1; k < n; k++)
            {
                sum -= a[row, k] * x[k];
            }

            x[row] = sum / a[row, row];
        }

        return x;
    }

    /// <summary>
    /// Autovalori e autovettori di una matrice simmetrica 3×3 (metodo di Jacobi), in ordine crescente di autovalore.
    /// </summary>
    /// <param name="m">Matrice simmetrica 3×3 per righe (9 valori).</param>
    /// <returns>Autovalori e versori degli autovettori corrispondenti.</returns>
    public static (double[] Values, double[][] Vectors) SymmetricEigen3(IReadOnlyList<double> m)
    {
        var a = new double[3, 3];
        for (var i = 0; i < 3; i++)
        {
            for (var j = 0; j < 3; j++)
            {
                a[i, j] = m[i * 3 + j];
            }
        }

        var v = JacobiRotations(a);
        var order = Enumerable.Range(0, 3).OrderBy(i => a[i, i]).ToArray();
        var values = order.Select(i => a[i, i]).ToArray();
        var vectors = order.Select(i =>
        {
            var vector = new Vec3d(v[0, i], v[1, i], v[2, i]).Normalized();
            return new[] { vector.X, vector.Y, vector.Z };
        }).ToArray();
        return (values, vectors);
    }

    /// <summary>
    /// Risolve un sistema 3×3 (matrice per righe, 9 valori); restituisce il vettore nullo se la matrice è singolare.
    /// </summary>
    public static double[] Solve3(IReadOnlyList<double> m, IReadOnlyList<double> b)
    {
        var a = new double[3, 3];
        for (var i = 0; i < 3; i++)
        {
            for (var j = 0; j < 3; j++)
            {
                a[i, j] = m[i * 3 + j];
            }
        }

        return Solve(a, [b[0], b[1], b[2]]) ?? new double[3];
    }

    /// <summary>
    /// Autovettore associato al minimo autovalore di una matrice simmetrica 3×3 (metodo di Jacobi).
    /// </summary>
    /// <param name="m">Matrice simmetrica 3×3.</param>
    /// <returns>Versore dell'autovettore.</returns>
    public static Vec3d SmallestEigenvector(double[,] m)
    {
        var a = (double[,])m.Clone();
        var v = JacobiRotations(a);
        var min = 0;
        for (var i = 1; i < 3; i++)
        {
            if (a[i, i] < a[min, min])
            {
                min = i;
            }
        }

        return new Vec3d(v[0, min], v[1, min], v[2, min]).Normalized();
    }

    /// <summary>Diagonalizza sul posto <paramref name="a"/> con rotazioni di Jacobi; restituisce gli autovettori per colonne.</summary>
    private static double[,] JacobiRotations(double[,] a)
    {
        var v = new double[3, 3] { { 1, 0, 0 }, { 0, 1, 0 }, { 0, 0, 1 } };
        for (var sweep = 0; sweep < 50; sweep++)
        {
            var off = Math.Abs(a[0, 1]) + Math.Abs(a[0, 2]) + Math.Abs(a[1, 2]);
            if (off < 1e-18)
            {
                break;
            }

            for (var p = 0; p < 2; p++)
            {
                for (var q = p + 1; q < 3; q++)
                {
                    if (Math.Abs(a[p, q]) < 1e-30)
                    {
                        continue;
                    }

                    var theta = (a[q, q] - a[p, p]) / (2 * a[p, q]);
                    var t = Math.Sign(theta) / (Math.Abs(theta) + Math.Sqrt(theta * theta + 1));
                    if (theta == 0)
                    {
                        t = 1;
                    }

                    var c = 1 / Math.Sqrt(t * t + 1);
                    var s = t * c;
                    for (var k = 0; k < 3; k++)
                    {
                        var akp = a[k, p];
                        var akq = a[k, q];
                        a[k, p] = c * akp - s * akq;
                        a[k, q] = s * akp + c * akq;
                    }

                    for (var k = 0; k < 3; k++)
                    {
                        var apk = a[p, k];
                        var aqk = a[q, k];
                        a[p, k] = c * apk - s * aqk;
                        a[q, k] = s * apk + c * aqk;
                    }

                    for (var k = 0; k < 3; k++)
                    {
                        var vkp = v[k, p];
                        var vkq = v[k, q];
                        v[k, p] = c * vkp - s * vkq;
                        v[k, q] = s * vkp + c * vkq;
                    }
                }
            }
        }

        return v;
    }

    /// <summary>
    /// Percentile (0–100) di un array già ordinato, con interpolazione lineare.
    /// </summary>
    public static double PercentileSorted(IReadOnlyList<double> sorted, double percentile)
    {
        if (sorted.Count == 0)
        {
            return double.NaN;
        }

        var position = Math.Clamp(percentile / 100.0, 0, 1) * (sorted.Count - 1);
        var lower = (int)Math.Floor(position);
        var upper = Math.Min(lower + 1, sorted.Count - 1);
        var fraction = position - lower;
        return sorted[lower] + (sorted[upper] - sorted[lower]) * fraction;
    }
}
