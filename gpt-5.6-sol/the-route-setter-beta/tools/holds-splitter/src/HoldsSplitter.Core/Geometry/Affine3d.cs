namespace HoldsSplitter.Core.Geometry;

/// <summary>
/// Trasformazione affine 3D in doppia precisione: <c>p' = M·p + T</c>, con M memorizzata per righe.
/// </summary>
public readonly record struct Affine3d(
    double M00, double M01, double M02,
    double M10, double M11, double M12,
    double M20, double M21, double M22,
    double T0, double T1, double T2)
{
    /// <summary>Trasformazione identità.</summary>
    public static Affine3d Identity => new(1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0);

    /// <summary>Vero se la trasformazione è l'identità (a meno di 1e-12).</summary>
    public bool IsIdentity =>
        Math.Abs(M00 - 1) < 1e-12 && Math.Abs(M11 - 1) < 1e-12 && Math.Abs(M22 - 1) < 1e-12 &&
        Math.Abs(M01) < 1e-12 && Math.Abs(M02) < 1e-12 && Math.Abs(M10) < 1e-12 &&
        Math.Abs(M12) < 1e-12 && Math.Abs(M20) < 1e-12 && Math.Abs(M21) < 1e-12 &&
        Math.Abs(T0) < 1e-12 && Math.Abs(T1) < 1e-12 && Math.Abs(T2) < 1e-12;

    /// <summary>Determinante della parte lineare.</summary>
    public double Determinant =>
        M00 * (M11 * M22 - M12 * M21) - M01 * (M10 * M22 - M12 * M20) + M02 * (M10 * M21 - M11 * M20);

    /// <summary>Applica la trasformazione a un punto.</summary>
    public Vec3d Apply(Vec3d p) => new(
        M00 * p.X + M01 * p.Y + M02 * p.Z + T0,
        M10 * p.X + M11 * p.Y + M12 * p.Z + T1,
        M20 * p.X + M21 * p.Y + M22 * p.Z + T2);

    /// <summary>Composizione: prima <paramref name="inner"/>, poi <paramref name="outer"/>.</summary>
    public static Affine3d Compose(Affine3d outer, Affine3d inner) => new(
        outer.M00 * inner.M00 + outer.M01 * inner.M10 + outer.M02 * inner.M20,
        outer.M00 * inner.M01 + outer.M01 * inner.M11 + outer.M02 * inner.M21,
        outer.M00 * inner.M02 + outer.M01 * inner.M12 + outer.M02 * inner.M22,
        outer.M10 * inner.M00 + outer.M11 * inner.M10 + outer.M12 * inner.M20,
        outer.M10 * inner.M01 + outer.M11 * inner.M11 + outer.M12 * inner.M21,
        outer.M10 * inner.M02 + outer.M11 * inner.M12 + outer.M12 * inner.M22,
        outer.M20 * inner.M00 + outer.M21 * inner.M10 + outer.M22 * inner.M20,
        outer.M20 * inner.M01 + outer.M21 * inner.M11 + outer.M22 * inner.M21,
        outer.M20 * inner.M02 + outer.M21 * inner.M12 + outer.M22 * inner.M22,
        outer.M00 * inner.T0 + outer.M01 * inner.T1 + outer.M02 * inner.T2 + outer.T0,
        outer.M10 * inner.T0 + outer.M11 * inner.T1 + outer.M12 * inner.T2 + outer.T1,
        outer.M20 * inner.T0 + outer.M21 * inner.T1 + outer.M22 * inner.T2 + outer.T2);

    /// <summary>
    /// Crea la trasformazione da una matrice glTF 4×4 memorizzata per colonne.
    /// </summary>
    public static Affine3d FromGltfColumnMajor(IReadOnlyList<double> m) => new(
        m[0], m[4], m[8],
        m[1], m[5], m[9],
        m[2], m[6], m[10],
        m[12], m[13], m[14]);

    /// <summary>
    /// Crea la trasformazione glTF da traslazione, rotazione (quaternione x, y, z, w) e scala.
    /// </summary>
    public static Affine3d FromTrs(IReadOnlyList<double>? t, IReadOnlyList<double>? r, IReadOnlyList<double>? s)
    {
        double qx = 0, qy = 0, qz = 0, qw = 1;
        if (r is not null)
        {
            (qx, qy, qz, qw) = (r[0], r[1], r[2], r[3]);
        }

        double sx = 1, sy = 1, sz = 1;
        if (s is not null)
        {
            (sx, sy, sz) = (s[0], s[1], s[2]);
        }

        var r00 = 1 - 2 * (qy * qy + qz * qz);
        var r01 = 2 * (qx * qy - qz * qw);
        var r02 = 2 * (qx * qz + qy * qw);
        var r10 = 2 * (qx * qy + qz * qw);
        var r11 = 1 - 2 * (qx * qx + qz * qz);
        var r12 = 2 * (qy * qz - qx * qw);
        var r20 = 2 * (qx * qz - qy * qw);
        var r21 = 2 * (qy * qz + qx * qw);
        var r22 = 1 - 2 * (qx * qx + qy * qy);
        return new Affine3d(
            r00 * sx, r01 * sy, r02 * sz,
            r10 * sx, r11 * sy, r12 * sz,
            r20 * sx, r21 * sy, r22 * sz,
            t?[0] ?? 0, t?[1] ?? 0, t?[2] ?? 0);
    }

    /// <summary>Matrice 4×4 per righe, per la serializzazione JSON.</summary>
    public double[][] ToRows() =>
    [
        [M00, M01, M02, T0],
        [M10, M11, M12, T1],
        [M20, M21, M22, T2],
        [0, 0, 0, 1],
    ];
}
