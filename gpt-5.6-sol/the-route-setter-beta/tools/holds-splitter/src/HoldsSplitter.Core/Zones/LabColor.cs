using HoldsSplitter.Core.Raster;

namespace HoldsSplitter.Core.Zones;

/// <summary>
/// Colore nello spazio CIE L*a*b* (illuminante D65), usato per raggruppare i colori di scansione delle zone (§6.9).
/// La stessa conversione è in <c>web/src/holds/zones.ts</c> (tolleranza del riempimento).
/// </summary>
/// <param name="L">Luminosità, 0–100.</param>
/// <param name="A">Asse verde–rosso.</param>
/// <param name="B">Asse blu–giallo.</param>
public readonly record struct LabColor(double L, double A, double B)
{
    private const double Xn = 0.95047;
    private const double Yn = 1.0;
    private const double Zn = 1.08883;

    /// <summary>Croma (saturazione percepita): distanza dall'asse dei grigi.</summary>
    public double Chroma => Math.Sqrt(A * A + B * B);

    /// <summary>Distanza CIE76 (ΔE) da un altro colore.</summary>
    public double DistanceTo(LabColor other)
    {
        var dl = L - other.L;
        var da = A - other.A;
        var db = B - other.B;
        return Math.Sqrt(dl * dl + da * da + db * db);
    }

    /// <summary>Da RGB lineare (0–1) a Lab.</summary>
    public static LabColor FromLinear(double r, double g, double b)
    {
        var x = (0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / Xn;
        var y = (0.2126729 * r + 0.7151522 * g + 0.0721750 * b) / Yn;
        var z = (0.0193339 * r + 0.1191920 * g + 0.9503041 * b) / Zn;
        var fx = F(x);
        var fy = F(y);
        var fz = F(z);
        return new LabColor(116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz));
    }

    /// <summary>Da sRGB a 8 bit a Lab.</summary>
    public static LabColor FromSrgbBytes(byte r, byte g, byte b) =>
        FromLinear(ColorSpace.SrgbByteToLinear(r), ColorSpace.SrgbByteToLinear(g), ColorSpace.SrgbByteToLinear(b));

    private static double F(double t) => t > 216.0 / 24389 ? Math.Cbrt(t) : (24389.0 / 27 * t + 16) / 116;
}
