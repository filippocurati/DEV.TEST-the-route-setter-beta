namespace HoldsSplitter.Core.Raster;

/// <summary>
/// Conversioni tra colore lineare e sRGB.
/// </summary>
public static class ColorSpace
{
    private static readonly float[] SrgbToLinearTable = Enumerable.Range(0, 256).Select(value => (float)SrgbToLinear(value / 255.0)).ToArray();

    /// <summary>Converte un canale lineare (0–1) in sRGB (0–1).</summary>
    public static double LinearToSrgb(double linear)
    {
        linear = Math.Clamp(linear, 0, 1);
        return linear <= 0.0031308 ? linear * 12.92 : 1.055 * Math.Pow(linear, 1 / 2.4) - 0.055;
    }

    /// <summary>Converte un canale sRGB (0–1) in lineare (0–1).</summary>
    public static double SrgbToLinear(double srgb)
    {
        srgb = Math.Clamp(srgb, 0, 1);
        return srgb <= 0.04045 ? srgb / 12.92 : Math.Pow((srgb + 0.055) / 1.055, 2.4);
    }

    /// <summary>Converte un canale lineare (0–1) in un byte sRGB.</summary>
    public static byte LinearToSrgbByte(float linear) => (byte)Math.Round(LinearToSrgb(linear) * 255);

    /// <summary>Converte un byte sRGB in un canale lineare (0–1), con tabella.</summary>
    public static float SrgbByteToLinear(byte value) => SrgbToLinearTable[value];
}
