using System.Runtime.InteropServices;

namespace HoldsSplitter.Core.Raster;

/// <summary>
/// Raster di analisi nel riferimento del pannello (§5.2, §6.4): cella quadrata di lato <see cref="CellMm"/>,
/// colonna i e riga j, memorizzazione per righe con indice <c>j·W + i</c>.
/// </summary>
public sealed class AnalysisRaster
{
    /// <summary>Crea un raster vuoto.</summary>
    public AnalysisRaster(int width, int height, double cellMm)
    {
        if (width <= 0 || height <= 0)
        {
            throw new ArgumentOutOfRangeException(nameof(width), "Dimensioni del raster non valide.");
        }

        Width = width;
        Height = height;
        CellMm = cellMm;
        HeightMm = new float[width * height];
        Array.Fill(HeightMm, float.NaN);
        Count = new int[width * height];
        ColorSrgb = new byte[width * height * 3];
    }

    /// <summary>Numero di colonne (W).</summary>
    public int Width { get; }

    /// <summary>Numero di righe (H).</summary>
    public int Height { get; }

    /// <summary>Lato della cella in mm.</summary>
    public double CellMm { get; }

    /// <summary>Altezza sopra il pannello in mm; <c>NaN</c> per le celle senza dati.</summary>
    public float[] HeightMm { get; }

    /// <summary>Numero di vertici per cella.</summary>
    public int[] Count { get; }

    /// <summary>Colore sRGB del vertice più alto, tre byte per cella.</summary>
    public byte[] ColorSrgb { get; }

    /// <summary>Numero di celle.</summary>
    public int CellCount => Width * Height;

    /// <summary>Vero se la cella ha dati.</summary>
    public bool HasData(int index) => Count[index] > 0;

    /// <summary>X del centro della colonna, in mm.</summary>
    public double CenterX(int i) => (i + 0.5) * CellMm;

    /// <summary>Y del centro della riga, in mm.</summary>
    public double CenterY(int j) => (j + 0.5) * CellMm;

    /// <summary>Nomi dei file nella cartella di analisi.</summary>
    public static class FileNames
    {
        /// <summary>Altezze float32.</summary>
        public const string Height = "height.bin";

        /// <summary>Conteggi int32.</summary>
        public const string Count = "count.bin";

        /// <summary>Colori sRGB, tre byte per cella.</summary>
        public const string Color = "color.bin";
    }

    /// <summary>Salva i tre file binari nella cartella indicata.</summary>
    public void Save(string directory)
    {
        Directory.CreateDirectory(directory);
        File.WriteAllBytes(Path.Combine(directory, FileNames.Height), MemoryMarshal.AsBytes(HeightMm.AsSpan()).ToArray());
        File.WriteAllBytes(Path.Combine(directory, FileNames.Count), MemoryMarshal.AsBytes(Count.AsSpan()).ToArray());
        File.WriteAllBytes(Path.Combine(directory, FileNames.Color), ColorSrgb);
    }

    /// <summary>Rilegge il raster salvato.</summary>
    public static AnalysisRaster Load(string directory, int width, int height, double cellMm)
    {
        var raster = new AnalysisRaster(width, height, cellMm);
        var heightBytes = File.ReadAllBytes(Path.Combine(directory, FileNames.Height));
        var countBytes = File.ReadAllBytes(Path.Combine(directory, FileNames.Count));
        var colorBytes = File.ReadAllBytes(Path.Combine(directory, FileNames.Color));
        if (heightBytes.Length != raster.CellCount * 4 || countBytes.Length != raster.CellCount * 4 || colorBytes.Length != raster.CellCount * 3)
        {
            throw new InvalidDataException("I file del raster non corrispondono alle dimensioni in panel.json.");
        }

        MemoryMarshal.Cast<byte, float>(heightBytes).CopyTo(raster.HeightMm);
        MemoryMarshal.Cast<byte, int>(countBytes).CopyTo(raster.Count);
        colorBytes.CopyTo(raster.ColorSrgb, 0);
        return raster;
    }
}
