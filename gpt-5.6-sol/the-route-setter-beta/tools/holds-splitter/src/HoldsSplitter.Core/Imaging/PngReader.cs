using System.Buffers.Binary;
using System.IO.Compression;
using System.Text;

namespace HoldsSplitter.Core.Imaging;

/// <summary>
/// Immagine PNG decodificata in RGBA a 8 bit.
/// </summary>
/// <param name="Width">Larghezza.</param>
/// <param name="Height">Altezza.</param>
/// <param name="ColorType">Tipo di colore del file (0 grigio, 2 RGB, 3 tavolozza, 4 grigio e alfa, 6 RGBA).</param>
/// <param name="HasAlpha">Vero se il file ha un canale alfa (tipi 4 e 6) o una trasparenza (<c>tRNS</c>).</param>
/// <param name="Rgba">Pixel per righe dall'alto, quattro byte per pixel.</param>
public sealed record PngImage(int Width, int Height, int ColorType, bool HasAlpha, byte[] Rgba);

/// <summary>
/// Lettore PNG minimale per controllare le anteprime caricate dal browser (§6.10): profondità 8 bit, senza
/// interlacciamento, tipi di colore 0, 2, 3, 4 e 6, tutti i filtri di riga. Niente dipendenze esterne.
/// </summary>
public static class PngReader
{
    private static readonly byte[] Signature = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A];

    /// <summary>Vero se i byte iniziano con la firma PNG.</summary>
    public static bool HasSignature(ReadOnlySpan<byte> data) => data.Length >= 8 && data[..8].SequenceEqual(Signature);

    /// <summary>
    /// Decodifica un PNG. Solleva <see cref="InvalidDataException"/> se il file non è valido o non è supportato.
    /// </summary>
    public static PngImage Decode(byte[] data)
    {
        if (!HasSignature(data))
        {
            throw new InvalidDataException("Il file non è un'immagine PNG.");
        }

        int width = 0, height = 0, bitDepth = 0, colorType = -1, interlace = 0;
        byte[]? palette = null;
        byte[]? transparency = null;
        using var idat = new MemoryStream();
        var offset = 8;
        var ended = false;
        while (offset + 12 <= data.Length && !ended)
        {
            var length = BinaryPrimitives.ReadInt32BigEndian(data.AsSpan(offset));
            var type = Encoding.ASCII.GetString(data, offset + 4, 4);
            if (length < 0 || offset + 12 + (long)length > data.Length)
            {
                throw new InvalidDataException("PNG troncato.");
            }

            var chunk = data.AsSpan(offset + 8, length);
            switch (type)
            {
                case "IHDR":
                    if (length != 13)
                    {
                        throw new InvalidDataException("Intestazione PNG non valida.");
                    }

                    width = BinaryPrimitives.ReadInt32BigEndian(chunk);
                    height = BinaryPrimitives.ReadInt32BigEndian(chunk[4..]);
                    bitDepth = chunk[8];
                    colorType = chunk[9];
                    interlace = chunk[12];
                    break;
                case "PLTE":
                    palette = chunk.ToArray();
                    break;
                case "tRNS":
                    transparency = chunk.ToArray();
                    break;
                case "IDAT":
                    idat.Write(chunk);
                    break;
                case "IEND":
                    ended = true;
                    break;
            }

            offset += 12 + length;
        }

        if (width <= 0 || height <= 0 || colorType < 0)
        {
            throw new InvalidDataException("PNG senza intestazione valida.");
        }

        if (bitDepth != 8 || interlace != 0 || colorType is 1 or 5 or > 6)
        {
            throw new InvalidDataException($"PNG non supportato (profondità {bitDepth}, tipo di colore {colorType}, interlacciamento {interlace}): serve un PNG a 8 bit non interlacciato.");
        }

        if (colorType == 3 && palette is null)
        {
            throw new InvalidDataException("PNG a tavolozza senza tavolozza.");
        }

        if ((long)width * height > 64L * 1024 * 1024)
        {
            throw new InvalidDataException("Immagine troppo grande.");
        }

        var channels = colorType switch { 0 => 1, 2 => 3, 3 => 1, 4 => 2, _ => 4 };
        var stride = width * channels;
        var raw = new byte[(long)(stride + 1) * height];
        idat.Position = 0;
        using (var zlib = new ZLibStream(idat, CompressionMode.Decompress))
        {
            try
            {
                zlib.ReadExactly(raw);
            }
            catch (Exception exception) when (exception is EndOfStreamException or InvalidDataException)
            {
                throw new InvalidDataException("Dati PNG compressi non validi o incompleti.", exception);
            }
        }

        var pixels = Unfilter(raw, stride, height, channels);
        var rgba = new byte[width * height * 4];
        for (var k = 0; k < width * height; k++)
        {
            byte r, g, b, a = 255;
            switch (colorType)
            {
                case 0:
                    r = g = b = pixels[k];
                    if (transparency is { Length: >= 2 } && BinaryPrimitives.ReadUInt16BigEndian(transparency) == r)
                    {
                        a = 0;
                    }

                    break;
                case 2:
                    r = pixels[k * 3];
                    g = pixels[k * 3 + 1];
                    b = pixels[k * 3 + 2];
                    if (transparency is { Length: >= 6 } &&
                        BinaryPrimitives.ReadUInt16BigEndian(transparency) == r &&
                        BinaryPrimitives.ReadUInt16BigEndian(transparency.AsSpan(2)) == g &&
                        BinaryPrimitives.ReadUInt16BigEndian(transparency.AsSpan(4)) == b)
                    {
                        a = 0;
                    }

                    break;
                case 3:
                    var index = pixels[k];
                    if (index * 3 + 2 >= palette!.Length)
                    {
                        throw new InvalidDataException("Indice di tavolozza fuori intervallo.");
                    }

                    r = palette[index * 3];
                    g = palette[index * 3 + 1];
                    b = palette[index * 3 + 2];
                    a = transparency is not null && index < transparency.Length ? transparency[index] : (byte)255;
                    break;
                case 4:
                    r = g = b = pixels[k * 2];
                    a = pixels[k * 2 + 1];
                    break;
                default:
                    r = pixels[k * 4];
                    g = pixels[k * 4 + 1];
                    b = pixels[k * 4 + 2];
                    a = pixels[k * 4 + 3];
                    break;
            }

            rgba[k * 4] = r;
            rgba[k * 4 + 1] = g;
            rgba[k * 4 + 2] = b;
            rgba[k * 4 + 3] = a;
        }

        var hasAlpha = colorType is 4 or 6 || transparency is not null;
        return new PngImage(width, height, colorType, hasAlpha, rgba);
    }

    private static byte[] Unfilter(byte[] raw, int stride, int height, int bytesPerPixel)
    {
        var result = new byte[stride * height];
        for (var y = 0; y < height; y++)
        {
            var filter = raw[y * (stride + 1)];
            var source = y * (stride + 1) + 1;
            var row = y * stride;
            var previous = row - stride;
            for (var x = 0; x < stride; x++)
            {
                int left = x >= bytesPerPixel ? result[row + x - bytesPerPixel] : 0;
                int up = y > 0 ? result[previous + x] : 0;
                int upLeft = y > 0 && x >= bytesPerPixel ? result[previous + x - bytesPerPixel] : 0;
                var value = raw[source + x];
                result[row + x] = filter switch
                {
                    0 => value,
                    1 => (byte)(value + left),
                    2 => (byte)(value + up),
                    3 => (byte)(value + ((left + up) >> 1)),
                    4 => (byte)(value + Paeth(left, up, upLeft)),
                    _ => throw new InvalidDataException($"Filtro di riga PNG sconosciuto: {filter}."),
                };
            }
        }

        return result;
    }

    private static int Paeth(int a, int b, int c)
    {
        var p = a + b - c;
        var pa = Math.Abs(p - a);
        var pb = Math.Abs(p - b);
        var pc = Math.Abs(p - c);
        return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
    }
}

/// <summary>
/// Esito del controllo di un'anteprima.
/// </summary>
/// <param name="Error">Motivo del rifiuto, in italiano; <c>null</c> se l'anteprima è accettata.</param>
/// <param name="TransparentFraction">Quota di pixel completamente trasparenti.</param>
public sealed record PreviewCheck(string? Error, double TransparentFraction)
{
    /// <summary>Vero se l'anteprima è accettata.</summary>
    public bool Ok => Error is null;
}

/// <summary>
/// Controllo delle anteprime dei modelli (§5.3, §6.10): PNG 1280×720 con canale alfa e fondo trasparente.
/// </summary>
public static class PreviewValidator
{
    /// <summary>Larghezza richiesta.</summary>
    public const int Width = 1280;

    /// <summary>Altezza richiesta.</summary>
    public const int Height = 720;

    /// <summary>Dimensione massima accettata del file, in byte.</summary>
    public const int MaxBytes = 16 * 1024 * 1024;

    /// <summary>
    /// Controlla un'anteprima: PNG, 1280×720, con canale alfa, con pixel trasparenti (il fondo) e con qualcosa disegnato.
    /// </summary>
    public static PreviewCheck Validate(byte[] data)
    {
        if (data.Length == 0)
        {
            return new PreviewCheck("Anteprima vuota.", 0);
        }

        if (data.Length > MaxBytes)
        {
            return new PreviewCheck("Anteprima troppo grande (oltre 16 MB).", 0);
        }

        PngImage image;
        try
        {
            image = PngReader.Decode(data);
        }
        catch (InvalidDataException exception)
        {
            return new PreviewCheck($"Anteprima non valida: {exception.Message}", 0);
        }

        if (image.Width != Width || image.Height != Height)
        {
            return new PreviewCheck($"L'anteprima deve misurare {Width}×{Height} pixel, non {image.Width}×{image.Height}.", 0);
        }

        if (!image.HasAlpha)
        {
            return new PreviewCheck("L'anteprima non ha il canale alfa: serve un PNG con fondo trasparente.", 0);
        }

        var transparent = 0;
        var visible = 0;
        for (var k = 3; k < image.Rgba.Length; k += 4)
        {
            if (image.Rgba[k] == 0)
            {
                transparent++;
            }
            else
            {
                visible++;
            }
        }

        var fraction = (double)transparent / (Width * Height);
        if (transparent == 0)
        {
            return new PreviewCheck("L'anteprima ha il fondo opaco: serve un fondo trasparente.", fraction);
        }

        if (visible == 0)
        {
            return new PreviewCheck("L'anteprima è completamente trasparente: la presa non è stata disegnata.", fraction);
        }

        return new PreviewCheck(null, fraction);
    }
}
