using System.Buffers.Binary;
using System.IO.Compression;
using System.Text;

namespace HoldsSplitter.Core.Imaging;

/// <summary>
/// Scrittore PNG minimale (RGB o RGBA a 8 bit, filtro "Up"), basato su <see cref="ZLibStream"/>:
/// evita dipendenze esterne nel nucleo.
/// </summary>
public static class PngWriter
{
    private static readonly uint[] CrcTable = CreateCrcTable();

    /// <summary>
    /// Scrive un'immagine RGB.
    /// </summary>
    /// <param name="path">File di destinazione.</param>
    /// <param name="width">Larghezza in pixel.</param>
    /// <param name="height">Altezza in pixel.</param>
    /// <param name="rgb">Pixel per righe dall'alto, tre byte per pixel.</param>
    public static void WriteRgb(string path, int width, int height, ReadOnlySpan<byte> rgb) => Write(path, width, height, rgb, 3);

    /// <summary>
    /// Scrive un'immagine RGBA (con canale alfa, non premoltiplicato).
    /// </summary>
    /// <param name="path">File di destinazione.</param>
    /// <param name="width">Larghezza in pixel.</param>
    /// <param name="height">Altezza in pixel.</param>
    /// <param name="rgba">Pixel per righe dall'alto, quattro byte per pixel.</param>
    public static void WriteRgba(string path, int width, int height, ReadOnlySpan<byte> rgba) => Write(path, width, height, rgba, 4);

    /// <summary>Codifica un'immagine RGBA in memoria.</summary>
    public static byte[] EncodeRgba(int width, int height, ReadOnlySpan<byte> rgba)
    {
        Validate(width, height, rgba, 4);
        using var stream = new MemoryStream();
        Encode(stream, width, height, rgba, 4);
        return stream.ToArray();
    }

    private static void Validate(int width, int height, ReadOnlySpan<byte> pixels, int channels)
    {
        if (width <= 0 || height <= 0 || pixels.Length != width * height * channels)
        {
            throw new ArgumentException("Dimensioni dell'immagine non coerenti con i dati.");
        }
    }

    private static void Write(string path, int width, int height, ReadOnlySpan<byte> pixels, int channels)
    {
        Validate(width, height, pixels, channels);

        // File temporaneo e sostituzione: chi sta leggendo l'immagine precedente (l'API) non blocca la scrittura.
        var temporary = $"{path}.{Guid.NewGuid():N}.tmp";
        try
        {
            using (var file = new FileStream(temporary, FileMode.CreateNew, FileAccess.Write, FileShare.None, 1 << 16))
            {
                Encode(file, width, height, pixels, channels);
            }

            SafeFile.Replace(temporary, path);
        }
        finally
        {
            SafeFile.TryDelete(temporary);
        }
    }

    private static void Encode(Stream file, int width, int height, ReadOnlySpan<byte> pixels, int channels)
    {
        file.Write([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]);

        Span<byte> header = stackalloc byte[13];
        BinaryPrimitives.WriteInt32BigEndian(header, width);
        BinaryPrimitives.WriteInt32BigEndian(header[4..], height);
        header[8] = 8; // profondità
        header[9] = (byte)(channels == 4 ? 6 : 2); // RGBA o RGB
        header[10] = 0;
        header[11] = 0;
        header[12] = 0;
        WriteChunk(file, "IHDR", header);

        using var compressed = new MemoryStream();
        using (var zlib = new ZLibStream(compressed, CompressionLevel.Fastest, leaveOpen: true))
        {
            var stride = width * channels;
            var row = new byte[stride + 1];
            for (var y = 0; y < height; y++)
            {
                var current = pixels.Slice(y * stride, stride);
                if (y == 0)
                {
                    row[0] = 0;
                    current.CopyTo(row.AsSpan(1));
                }
                else
                {
                    row[0] = 2; // filtro Up
                    var previous = pixels.Slice((y - 1) * stride, stride);
                    for (var x = 0; x < stride; x++)
                    {
                        row[x + 1] = (byte)(current[x] - previous[x]);
                    }
                }

                zlib.Write(row);
            }
        }

        WriteChunk(file, "IDAT", compressed.GetBuffer().AsSpan(0, (int)compressed.Length));
        WriteChunk(file, "IEND", []);
    }

    private static void WriteChunk(Stream stream, string type, ReadOnlySpan<byte> data)
    {
        Span<byte> word = stackalloc byte[4];
        BinaryPrimitives.WriteInt32BigEndian(word, data.Length);
        stream.Write(word);
        var typeBytes = Encoding.ASCII.GetBytes(type);
        stream.Write(typeBytes);
        stream.Write(data);
        var crc = UpdateCrc(0xFFFFFFFFu, typeBytes);
        crc = UpdateCrc(crc, data) ^ 0xFFFFFFFFu;
        BinaryPrimitives.WriteUInt32BigEndian(word, crc);
        stream.Write(word);
    }

    private static uint UpdateCrc(uint crc, ReadOnlySpan<byte> data)
    {
        foreach (var value in data)
        {
            crc = CrcTable[(crc ^ value) & 0xFF] ^ (crc >> 8);
        }

        return crc;
    }

    private static uint[] CreateCrcTable()
    {
        var table = new uint[256];
        for (uint n = 0; n < 256; n++)
        {
            var c = n;
            for (var k = 0; k < 8; k++)
            {
                c = (c & 1) != 0 ? 0xEDB88320u ^ (c >> 1) : c >> 1;
            }

            table[n] = c;
        }

        return table;
    }
}
