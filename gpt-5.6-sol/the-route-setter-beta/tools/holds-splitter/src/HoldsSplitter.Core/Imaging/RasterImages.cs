using HoldsSplitter.Core.Raster;
using HoldsSplitter.Core.Regions;

namespace HoldsSplitter.Core.Imaging;

/// <summary>
/// Immagini del raster viste di fronte (§5.2): X verso destra, Y verso l'alto; la riga 0 del PNG è <c>j = H−1</c>.
/// </summary>
public static class RasterImages
{
    /// <summary>Colore neutro uniforme delle celle senza dati.</summary>
    public static readonly byte[] NoDataColor = [205, 205, 215];

    /// <summary>Scrive la foto dall'alto: colore sRGB del vertice più alto di ogni cella.</summary>
    public static void WriteOrthophoto(string path, AnalysisRaster raster) =>
        PngWriter.WriteRgb(path, raster.Width, raster.Height, Orthophoto(raster));

    /// <summary>Pixel della foto dall'alto, righe dall'alto.</summary>
    public static byte[] Orthophoto(AnalysisRaster raster)
    {
        var w = raster.Width;
        var h = raster.Height;
        var pixels = new byte[w * h * 3];
        for (var j = 0; j < h; j++)
        {
            var row = h - 1 - j;
            for (var i = 0; i < w; i++)
            {
                var cell = j * w + i;
                var pixel = (row * w + i) * 3;
                if (raster.Count[cell] > 0)
                {
                    pixels[pixel] = raster.ColorSrgb[cell * 3];
                    pixels[pixel + 1] = raster.ColorSrgb[cell * 3 + 1];
                    pixels[pixel + 2] = raster.ColorSrgb[cell * 3 + 2];
                }
                else
                {
                    pixels[pixel] = NoDataColor[0];
                    pixels[pixel + 1] = NoDataColor[1];
                    pixels[pixel + 2] = NoDataColor[2];
                }
            }
        }

        return pixels;
    }

    /// <summary>
    /// Scrive l'ombreggiatura del rilievo (luce da nord-ovest dell'immagine, a 45°).
    /// </summary>
    public static void WriteHillshade(string path, AnalysisRaster raster)
    {
        var w = raster.Width;
        var h = raster.Height;
        var pixels = new byte[w * h * 3];
        var cell = raster.CellMm;
        float HeightAt(int i, int j)
        {
            i = Math.Clamp(i, 0, w - 1);
            j = Math.Clamp(j, 0, h - 1);
            var value = raster.HeightMm[j * w + i];
            return float.IsNaN(value) ? 0 : value;
        }

        // Direzione della luce nel riferimento del pannello: da −X, +Y (in alto a sinistra nell'immagine), 45° di elevazione.
        var light = new[] { -1.0, 1.0, Math.Sqrt(2) };
        var norm = Math.Sqrt(light[0] * light[0] + light[1] * light[1] + light[2] * light[2]);
        for (var j = 0; j < h; j++)
        {
            var row = h - 1 - j;
            for (var i = 0; i < w; i++)
            {
                var pixel = (row * w + i) * 3;
                if (raster.Count[j * w + i] == 0)
                {
                    pixels[pixel] = NoDataColor[0];
                    pixels[pixel + 1] = NoDataColor[1];
                    pixels[pixel + 2] = NoDataColor[2];
                    continue;
                }

                var dzdx = (HeightAt(i + 1, j) - HeightAt(i - 1, j)) / (2 * cell);
                var dzdy = (HeightAt(i, j + 1) - HeightAt(i, j - 1)) / (2 * cell);
                var nx = -dzdx;
                var ny = -dzdy;
                const double nz = 1;
                var nlen = Math.Sqrt(nx * nx + ny * ny + nz * nz);
                var shade = (nx * light[0] + ny * light[1] + nz * light[2]) / (nlen * norm);
                var value = (byte)Math.Clamp(Math.Round(40 + 215 * Math.Max(0, shade)), 0, 255);
                pixels[pixel] = value;
                pixels[pixel + 1] = value;
                pixels[pixel + 2] = value;
            }
        }

        PngWriter.WriteRgb(path, w, h, pixels);
    }

    /// <summary>
    /// Scrive l'anteprima delle regioni: colori semitrasparenti sopra la foto, contorni e numeri delle regioni.
    /// </summary>
    public static void WriteLabelsPreview(string path, AnalysisRaster raster, LabelMap labels, IReadOnlyList<RegionInfo> regions)
    {
        var w = raster.Width;
        var h = raster.Height;
        var pixels = Orthophoto(raster);
        var palette = new Dictionary<int, byte[]>();
        foreach (var region in regions)
        {
            palette[region.Id] = RegionColor(region.Id);
        }

        for (var j = 0; j < h; j++)
        {
            var row = h - 1 - j;
            for (var i = 0; i < w; i++)
            {
                var label = labels.Labels[j * w + i];
                if (label == 0 || !palette.TryGetValue(label, out var color))
                {
                    continue;
                }

                var pixel = (row * w + i) * 3;
                var boundary = IsBoundary(labels, i, j, label);
                for (var c = 0; c < 3; c++)
                {
                    pixels[pixel + c] = boundary ? (byte)0 : (byte)((pixels[pixel + c] * 45 + color[c] * 55) / 100);
                }
            }
        }

        var scale = Math.Max(2, (int)Math.Round(Math.Min(w, h) / 220.0));
        foreach (var region in regions)
        {
            var (ci, cj) = region.LabelCell;
            DrawText(pixels, w, h, region.Id.ToString(System.Globalization.CultureInfo.InvariantCulture), ci, h - 1 - cj, scale);
        }

        PngWriter.WriteRgb(path, w, h, pixels);
    }

    private static bool IsBoundary(LabelMap labels, int i, int j, ushort label)
    {
        var w = labels.Width;
        var h = labels.Height;
        return (i > 0 && labels.Labels[j * w + i - 1] != label) ||
               (i < w - 1 && labels.Labels[j * w + i + 1] != label) ||
               (j > 0 && labels.Labels[(j - 1) * w + i] != label) ||
               (j < h - 1 && labels.Labels[(j + 1) * w + i] != label);
    }

    /// <summary>Colore vivace e stabile per una regione.</summary>
    public static byte[] RegionColor(int id)
    {
        var hue = (id * 0.6180339887) % 1.0;
        return HsvToRgb(hue, 0.85, 1.0);
    }

    private static byte[] HsvToRgb(double h, double s, double v)
    {
        var i = (int)Math.Floor(h * 6);
        var f = h * 6 - i;
        var p = v * (1 - s);
        var q = v * (1 - f * s);
        var t = v * (1 - (1 - f) * s);
        var (r, g, b) = (i % 6) switch
        {
            0 => (v, t, p),
            1 => (q, v, p),
            2 => (p, v, t),
            3 => (p, q, v),
            4 => (t, p, v),
            _ => (v, p, q),
        };
        return [(byte)(r * 255), (byte)(g * 255), (byte)(b * 255)];
    }

    // Cifre 3×5, una riga per stringa.
    private static readonly string[][] Digits =
    [
        ["111", "101", "101", "101", "111"],
        ["010", "110", "010", "010", "111"],
        ["111", "001", "111", "100", "111"],
        ["111", "001", "111", "001", "111"],
        ["101", "101", "111", "001", "001"],
        ["111", "100", "111", "001", "111"],
        ["111", "100", "111", "101", "111"],
        ["111", "001", "010", "010", "010"],
        ["111", "101", "111", "101", "111"],
        ["111", "101", "111", "001", "111"],
    ];

    private static void DrawText(byte[] pixels, int width, int height, string text, int centerX, int centerY, int scale)
    {
        var glyphWidth = 3 * scale;
        var spacing = scale;
        var textWidth = text.Length * glyphWidth + (text.Length - 1) * spacing;
        var textHeight = 5 * scale;
        var left = centerX - textWidth / 2;
        var topY = centerY - textHeight / 2;

        // Riquadro bianco con bordo nero per la leggibilità.
        for (var y = topY - scale; y < topY + textHeight + scale; y++)
        {
            for (var x = left - scale; x < left + textWidth + scale; x++)
            {
                var border = y == topY - scale || y == topY + textHeight + scale - 1 || x == left - scale || x == left + textWidth + scale - 1;
                SetPixel(pixels, width, height, x, y, border ? (byte)0 : (byte)255);
            }
        }

        for (var index = 0; index < text.Length; index++)
        {
            var glyph = Digits[text[index] - '0'];
            var glyphLeft = left + index * (glyphWidth + spacing);
            for (var gy = 0; gy < 5; gy++)
            {
                for (var gx = 0; gx < 3; gx++)
                {
                    if (glyph[gy][gx] != '1')
                    {
                        continue;
                    }

                    for (var sy = 0; sy < scale; sy++)
                    {
                        for (var sx = 0; sx < scale; sx++)
                        {
                            SetPixel(pixels, width, height, glyphLeft + gx * scale + sx, topY + gy * scale + sy, 0);
                        }
                    }
                }
            }
        }
    }

    private static void SetPixel(byte[] pixels, int width, int height, int x, int y, byte value)
    {
        if ((uint)x >= (uint)width || (uint)y >= (uint)height)
        {
            return;
        }

        var pixel = (y * width + x) * 3;
        pixels[pixel] = value;
        pixels[pixel + 1] = value;
        pixels[pixel + 2] = value;
    }
}
