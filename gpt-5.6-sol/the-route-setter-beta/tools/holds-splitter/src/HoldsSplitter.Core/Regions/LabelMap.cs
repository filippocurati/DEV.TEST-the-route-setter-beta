using System.Runtime.InteropServices;
using System.Security.Cryptography;

namespace HoldsSplitter.Core.Regions;

/// <summary>
/// Raster delle etichette (§6.5): un <c>uint16</c> per cella, 0 = sfondo, stessa griglia del raster di analisi.
/// </summary>
public sealed class LabelMap
{
    /// <summary>Crea una mappa vuota.</summary>
    public LabelMap(int width, int height, double cellMm, ushort[]? labels = null)
    {
        Width = width;
        Height = height;
        CellMm = cellMm;
        Labels = labels ?? new ushort[width * height];
        if (Labels.Length != width * height)
        {
            throw new ArgumentException("Dimensione delle etichette non coerente con la griglia.", nameof(labels));
        }
    }

    /// <summary>Numero di colonne.</summary>
    public int Width { get; }

    /// <summary>Numero di righe.</summary>
    public int Height { get; }

    /// <summary>Lato della cella in mm.</summary>
    public double CellMm { get; }

    /// <summary>Etichette per righe (<c>j·W + i</c>).</summary>
    public ushort[] Labels { get; }

    /// <summary>Copia indipendente.</summary>
    public LabelMap Clone() => new(Width, Height, CellMm, (ushort[])Labels.Clone());

    /// <summary>Salva le etichette in un file binario.</summary>
    public void Save(string path) => File.WriteAllBytes(path, MemoryMarshal.AsBytes(Labels.AsSpan()).ToArray());

    /// <summary>Rilegge le etichette da un file binario.</summary>
    public static LabelMap Load(string path, int width, int height, double cellMm)
    {
        var bytes = File.ReadAllBytes(path);
        if (bytes.Length != width * height * 2)
        {
            throw new InvalidDataException($"{path}: dimensione non coerente con il raster ({width}×{height}).");
        }

        var labels = new ushort[width * height];
        MemoryMarshal.Cast<byte, ushort>(bytes).CopyTo(labels);
        return new LabelMap(width, height, cellMm, labels);
    }

    /// <summary>
    /// Impronta della maschera di una regione: cambia se cambia anche una sola cella (o la griglia).
    /// </summary>
    public string Fingerprint(int id)
    {
        using var hash = IncrementalHash.CreateHash(HashAlgorithmName.SHA256);
        Span<byte> buffer = stackalloc byte[16];
        BitConverter.TryWriteBytes(buffer, Width);
        BitConverter.TryWriteBytes(buffer[4..], Height);
        BitConverter.TryWriteBytes(buffer[8..], CellMm);
        hash.AppendData(buffer);
        var chunk = new List<int>(4096);
        for (var cell = 0; cell < Labels.Length; cell++)
        {
            if (Labels[cell] == id)
            {
                chunk.Add(cell);
                if (chunk.Count == 4096)
                {
                    hash.AppendData(MemoryMarshal.AsBytes(CollectionsMarshal.AsSpan(chunk)));
                    chunk.Clear();
                }
            }
        }

        hash.AppendData(MemoryMarshal.AsBytes(CollectionsMarshal.AsSpan(chunk)));
        return Convert.ToHexString(hash.GetHashAndReset())[..16].ToLowerInvariant();
    }
}
