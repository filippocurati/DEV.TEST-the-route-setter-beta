namespace HoldsSplitter.Core.Photos;

/// <summary>
/// Camera di una foto allineata (stesso formato del worker, <c>holds_worker/photos.py</c>): foro stenopeico con
/// distorsione radiale k1, k2 e posa pannello → camera in mm.
/// <para>
/// Proiezione di un punto del pannello <c>X</c> (mm): <c>x_c = R·X + t</c>; <c>x' = x_c/z_c</c>, <c>y' = y_c/z_c</c>;
/// <c>r² = x'² + y'²</c>; <c>d = 1 + k1·r² + k2·r⁴</c>; <c>u = fx·x'·d + cx</c>, <c>v = fy·y'·d + cy</c>. Pixel della foto a
/// piena risoluzione (già ruotata secondo l'EXIF), convenzione OpenCV: il centro del pixel in alto a sinistra è (0, 0).
/// </para>
/// </summary>
public sealed class PhotoCamera
{
    /// <summary>Modello della camera.</summary>
    public string Model { get; set; } = "pinhole-radiale";

    /// <summary>Larghezza della foto, pixel.</summary>
    public int Width { get; set; }

    /// <summary>Altezza della foto, pixel.</summary>
    public int Height { get; set; }

    /// <summary>Focale orizzontale, pixel.</summary>
    public double Fx { get; set; }

    /// <summary>Focale verticale, pixel.</summary>
    public double Fy { get; set; }

    /// <summary>Punto principale, pixel.</summary>
    public double Cx { get; set; }

    /// <summary>Punto principale, pixel.</summary>
    public double Cy { get; set; }

    /// <summary>Distorsione radiale di secondo ordine.</summary>
    public double K1 { get; set; }

    /// <summary>Distorsione radiale di quarto ordine.</summary>
    public double K2 { get; set; }

    /// <summary>Rotazione pannello → camera (3×3, per righe).</summary>
    public double[][] Rotation { get; set; } = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];

    /// <summary>Traslazione pannello → camera, mm.</summary>
    public double[] Translation { get; set; } = [0, 0, 0];

    /// <summary>Centro di proiezione nel riferimento del pannello, mm (derivato, per comodità).</summary>
    public double[]? CenterMm { get; set; }

    /// <summary>Vero se i valori sono numeri finiti, la rotazione è ortonormale e le focali positive.</summary>
    public bool IsValid()
    {
        if (Width <= 0 || Height <= 0 || !(Fx > 0) || !(Fy > 0) || !double.IsFinite(Cx) || !double.IsFinite(Cy) ||
            !double.IsFinite(K1) || !double.IsFinite(K2) || Rotation is not { Length: 3 } || Translation is not { Length: 3 } ||
            Rotation.Any(row => row is not { Length: 3 } || row.Any(value => !double.IsFinite(value))) || Translation.Any(value => !double.IsFinite(value)))
        {
            return false;
        }

        for (var i = 0; i < 3; i++)
        {
            for (var j = 0; j < 3; j++)
            {
                var dot = Rotation[i][0] * Rotation[j][0] + Rotation[i][1] * Rotation[j][1] + Rotation[i][2] * Rotation[j][2];
                if (Math.Abs(dot - (i == j ? 1 : 0)) > 1e-4)
                {
                    return false;
                }
            }
        }

        return true;
    }

    /// <summary>Punto nel riferimento della camera (mm).</summary>
    public (double X, double Y, double Z) ToCamera(double x, double y, double z) => (
        Rotation[0][0] * x + Rotation[0][1] * y + Rotation[0][2] * z + Translation[0],
        Rotation[1][0] * x + Rotation[1][1] * y + Rotation[1][2] * z + Translation[1],
        Rotation[2][0] * x + Rotation[2][1] * y + Rotation[2][2] * z + Translation[2]);

    /// <summary>Pixel (u, v) e profondità (mm) di un punto del pannello.</summary>
    public (double U, double V, double Depth) Project(double x, double y, double z)
    {
        var (cxm, cym, czm) = ToCamera(x, y, z);
        var safe = Math.Abs(czm) > 1e-9 ? czm : 1e-9;
        var xp = cxm / safe;
        var yp = cym / safe;
        var r2 = xp * xp + yp * yp;
        var d = 1 + K1 * r2 + K2 * r2 * r2;
        return (Fx * xp * d + Cx, Fy * yp * d + Cy, czm);
    }

    /// <summary>Centro di proiezione nel riferimento del pannello: <c>−Rᵀ·t</c>.</summary>
    public double[] Center() =>
    [
        -(Rotation[0][0] * Translation[0] + Rotation[1][0] * Translation[1] + Rotation[2][0] * Translation[2]),
        -(Rotation[0][1] * Translation[0] + Rotation[1][1] * Translation[1] + Rotation[2][1] * Translation[2]),
        -(Rotation[0][2] * Translation[0] + Rotation[1][2] * Translation[1] + Rotation[2][2] * Translation[2]),
    ];

    /// <summary>Matrice 3×4 <c>K·[R|t]</c> (senza distorsione) nel riferimento del pannello.</summary>
    public double[][] ProjectionMatrix()
    {
        var k = new[] { new[] { Fx, 0, Cx }, new[] { 0, Fy, Cy }, new[] { 0.0, 0, 1 } };
        var rt = new double[3][];
        for (var i = 0; i < 3; i++)
        {
            rt[i] = [Rotation[i][0], Rotation[i][1], Rotation[i][2], Translation[i]];
        }

        var result = new double[3][];
        for (var i = 0; i < 3; i++)
        {
            result[i] = new double[4];
            for (var j = 0; j < 4; j++)
            {
                result[i][j] = k[i][0] * rt[0][j] + k[i][1] * rt[1][j] + k[i][2] * rt[2][j];
            }
        }

        return result;
    }

    /// <summary>Copia indipendente.</summary>
    public PhotoCamera Clone() => new()
    {
        Model = Model,
        Width = Width,
        Height = Height,
        Fx = Fx,
        Fy = Fy,
        Cx = Cx,
        Cy = Cy,
        K1 = K1,
        K2 = K2,
        Rotation = Rotation.Select(row => (double[])row.Clone()).ToArray(),
        Translation = (double[])Translation.Clone(),
        CenterMm = CenterMm is null ? null : (double[])CenterMm.Clone(),
    };

    /// <summary>Vero se le due camere hanno gli stessi valori.</summary>
    public bool SameAs(PhotoCamera? other) =>
        other is not null && Width == other.Width && Height == other.Height && Fx == other.Fx && Fy == other.Fy &&
        Cx == other.Cx && Cy == other.Cy && K1 == other.K1 && K2 == other.K2 &&
        Rotation.Zip(other.Rotation).All(pair => pair.First.SequenceEqual(pair.Second)) && Translation.SequenceEqual(other.Translation);
}
