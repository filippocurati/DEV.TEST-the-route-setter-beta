using System.Text.Json;
using HoldsSplitter.Core.Reconstruction;

namespace HoldsSplitter.Core.Photos;

/// <summary>Esito della lettura di una foto (<c>photos-import</c> del worker).</summary>
public sealed class PhotoImportResult
{
    /// <summary>Larghezza a piena risoluzione dopo l'orientamento EXIF.</summary>
    public int Width { get; set; }

    /// <summary>Altezza a piena risoluzione dopo l'orientamento EXIF.</summary>
    public int Height { get; set; }

    /// <summary>Larghezza dell'anteprima.</summary>
    public int PreviewWidth { get; set; }

    /// <summary>Altezza dell'anteprima.</summary>
    public int PreviewHeight { get; set; }

    /// <summary>EXIF utili.</summary>
    public Dictionary<string, JsonElement>? Exif { get; set; }

    /// <summary>Focale in pixel, se ricavabile.</summary>
    public double? FocalPx { get; set; }

    /// <summary>Origine della focale.</summary>
    public string? FocalSource { get; set; }
}

/// <summary>Foto nella richiesta di allineamento (<c>photos-align</c>).</summary>
public sealed class PhotoAlignInput
{
    /// <summary>Identificativo.</summary>
    public string Id { get; set; } = string.Empty;

    /// <summary>Percorso assoluto della foto originale.</summary>
    public string Path { get; set; } = string.Empty;

    /// <summary>Larghezza.</summary>
    public int Width { get; set; }

    /// <summary>Altezza.</summary>
    public int Height { get; set; }

    /// <summary><c>auto</c>, <c>manual</c> (con <see cref="ManualPoints"/>) o <c>helper</c> (già allineata, con <see cref="Camera"/>).</summary>
    public string Mode { get; set; } = "auto";

    /// <summary>Focale iniziale in pixel.</summary>
    public double? FocalPx { get; set; }

    /// <summary>Gruppo della camera.</summary>
    public string Group { get; set; } = string.Empty;

    /// <summary>Camera (solo per <c>helper</c>).</summary>
    public PhotoCamera? Camera { get; set; }

    /// <summary>Punti manuali (solo per <c>manual</c>).</summary>
    public List<PhotoManualPoint>? ManualPoints { get; set; }
}

/// <summary>Richiesta di allineamento.</summary>
public sealed class PhotoAlignRequest
{
    /// <summary>Cartella della sessione (raster dell'analisi).</summary>
    public string SessionDirectory { get; set; } = string.Empty;

    /// <summary>Foto da allineare e foto di riferimento.</summary>
    public List<PhotoAlignInput> Photos { get; set; } = [];
}

/// <summary>Esito di una foto.</summary>
public sealed class PhotoAlignOutput
{
    /// <summary>Identificativo.</summary>
    public string Id { get; set; } = string.Empty;

    /// <summary><c>allineata</c> o <c>fallita</c>.</summary>
    public string Status { get; set; } = PhotoStatuses.Failed;

    /// <summary><c>auto</c> o <c>manuale</c>.</summary>
    public string Method { get; set; } = PhotoMethods.Auto;

    /// <summary>Esito leggibile.</summary>
    public string? Message { get; set; }

    /// <summary>Camera, se allineata.</summary>
    public PhotoCamera? Camera { get; set; }

    /// <summary>Qualità, se allineata.</summary>
    public PhotoAlignmentQuality? Quality { get; set; }
}

/// <summary>Esito dell'allineamento.</summary>
public sealed class PhotoAlignResult
{
    /// <summary>Esito per foto.</summary>
    public List<PhotoAlignOutput> Photos { get; set; } = [];

    /// <summary>Durata, secondi.</summary>
    public double Seconds { get; set; }
}

/// <summary>Un riporto nella richiesta <c>photos-transfer</c>.</summary>
public sealed class TransferRunItem
{
    /// <summary>Identificativo del riporto.</summary>
    public string Id { get; set; } = string.Empty;

    /// <summary>Camera della foto.</summary>
    public PhotoCamera Camera { get; set; } = new();

    /// <summary>Contorno in pixel della foto a piena risoluzione.</summary>
    public List<double[]> ContourPx { get; set; } = [];

    /// <summary>Coseno minimo tra normale e direzione di vista (triangoli più radenti scartati); <c>null</c> = predefinito.</summary>
    public double? MinCos { get; set; }

    /// <summary>Vero per campionare il colore.</summary>
    public bool SampleColor { get; set; }

    /// <summary>Percorso della foto originale (per il colore).</summary>
    public string? PhotoPath { get; set; }
}

/// <summary>Richiesta <c>photos-transfer</c>.</summary>
public sealed class TransferRunRequest
{
    /// <summary>Cartella della sessione.</summary>
    public string SessionDirectory { get; set; } = string.Empty;

    /// <summary>Cartella della presa.</summary>
    public string HoldDirectory { get; set; } = string.Empty;

    /// <summary>Mesh su cui lavorare (nella cartella della presa).</summary>
    public string MeshFile { get; set; } = "recon.ply";

    /// <summary>Riporti.</summary>
    public List<TransferRunItem> Transfers { get; set; } = [];
}

/// <summary>Colore campionato dalla foto.</summary>
public sealed class SampledColor
{
    /// <summary>Colore sRGB 0–255 (mediana robusta).</summary>
    public int[] Srgb { get; set; } = new int[3];

    /// <summary>Pixel dentro il contorno sulla presa.</summary>
    public int Pixels { get; set; }

    /// <summary>Pixel usati dopo lo scarto di ombre e riflessi.</summary>
    public int UsedPixels { get; set; }

    /// <summary>Scarto interquartile per canale (sRGB).</summary>
    public double[]? IqrSrgb { get; set; }

    /// <summary>Vero se il colore viene solo da pixel ben esposti, lontani dai bordi.</summary>
    public bool WellLitOnly { get; set; }
}

/// <summary>Esito di un riporto.</summary>
public sealed class TransferRunOutput
{
    /// <summary>Identificativo.</summary>
    public string Id { get; set; } = string.Empty;

    /// <summary>Vero se calcolato.</summary>
    public bool Ok { get; set; }

    /// <summary>Triangoli della mesh sotto il contorno, visibili e non radenti (indici di <c>recon.ply</c>).</summary>
    public int[] Triangles { get; set; } = [];

    /// <summary>Numero di triangoli.</summary>
    public int TriangleCount { get; set; }

    /// <summary>Area dei triangoli scelti, mm².</summary>
    public double AreaMm2 { get; set; }

    /// <summary>Triangoli con il baricentro dentro il contorno.</summary>
    public int InsideContour { get; set; }

    /// <summary>Triangoli dentro il contorno ma nascosti.</summary>
    public int HiddenTriangles { get; set; }

    /// <summary>Triangoli dentro il contorno ma troppo radenti.</summary>
    public int GrazingTriangles { get; set; }

    /// <summary>Colore campionato, se chiesto.</summary>
    public SampledColor? Color { get; set; }

    /// <summary>Avvisi.</summary>
    public List<string> Warnings { get; set; } = [];

    /// <summary>Errore, se non calcolato.</summary>
    public string? Error { get; set; }
}

/// <summary>Esito <c>photos-transfer</c>.</summary>
public sealed class TransferRunResult
{
    /// <summary>Triangoli della mesh.</summary>
    public int TriangleCount { get; set; }

    /// <summary>Esito per riporto.</summary>
    public List<TransferRunOutput> Transfers { get; set; } = [];
}

/// <summary>
/// Operazioni del worker Python sulle foto. L'implementazione reale lancia il worker; i test possono sostituirla.
/// </summary>
public interface IPhotoWorker
{
    /// <summary>Legge la foto: dimensioni, EXIF, anteprima ridotta scritta in <paramref name="previewPath"/>.</summary>
    Task<PhotoImportResult> ImportAsync(string photoPath, string previewPath, CancellationToken cancellationToken);

    /// <summary>Allinea le foto della richiesta.</summary>
    Task<PhotoAlignResult> AlignAsync(PhotoAlignRequest request, IProgress<PipelineProgress>? progress, CancellationToken cancellationToken);

    /// <summary>Calcola triangoli e colori dei riporti.</summary>
    Task<TransferRunResult> TransferAsync(TransferRunRequest request, CancellationToken cancellationToken);
}

/// <summary>Errore del worker delle foto, con il messaggio leggibile.</summary>
public sealed class PhotoWorkerException(string message) : Exception(message);

/// <summary>Worker Python delle foto: comandi <c>photos-import</c>, <c>photos-align</c>, <c>photos-transfer</c>.</summary>
public sealed class PythonPhotoWorker(ToolPaths paths) : IPhotoWorker
{
    /// <summary>Tempo massimo della lettura di una foto.</summary>
    public static readonly TimeSpan ImportTimeout = TimeSpan.FromMinutes(2);

    /// <summary>Tempo massimo dell'allineamento.</summary>
    public static readonly TimeSpan AlignTimeout = TimeSpan.FromMinutes(30);

    /// <summary>Tempo massimo dei riporti di una presa.</summary>
    public static readonly TimeSpan TransferTimeout = TimeSpan.FromMinutes(5);

    /// <inheritdoc />
    public async Task<PhotoImportResult> ImportAsync(string photoPath, string previewPath, CancellationToken cancellationToken)
    {
        var resultPath = previewPath + ".import.json";
        try
        {
            var run = await PythonProcess.RunAsync(paths,
                ["photos-import", "--input", Path.GetFullPath(photoPath), "--preview", Path.GetFullPath(previewPath), "--result", Path.GetFullPath(resultPath)],
                ImportTimeout, "foto", null, cancellationToken).ConfigureAwait(false);
            return ReadResult<PhotoImportResult>(run, resultPath, "lettura della foto");
        }
        finally
        {
            SafeFile.TryDelete(resultPath);
        }
    }

    /// <inheritdoc />
    public Task<PhotoAlignResult> AlignAsync(PhotoAlignRequest request, IProgress<PipelineProgress>? progress, CancellationToken cancellationToken) =>
        RunJsonAsync<PhotoAlignResult>("photos-align", request, request.SessionDirectory, AlignTimeout, "allineamento", progress, cancellationToken);

    /// <inheritdoc />
    public Task<TransferRunResult> TransferAsync(TransferRunRequest request, CancellationToken cancellationToken) =>
        RunJsonAsync<TransferRunResult>("photos-transfer", request, request.HoldDirectory, TransferTimeout, "riporti", null, cancellationToken);

    private async Task<T> RunJsonAsync<T>(string command, object request, string directory, TimeSpan timeout, string stage,
        IProgress<PipelineProgress>? progress, CancellationToken cancellationToken)
    {
        var stamp = Guid.NewGuid().ToString("N");
        var requestPath = Path.Combine(directory, $".{command}.{stamp}.request.json");
        var resultPath = Path.Combine(directory, $".{command}.{stamp}.result.json");
        try
        {
            JsonFiles.WriteAtomic(requestPath, request);
            var run = await PythonProcess.RunAsync(paths,
                [command, "--request", Path.GetFullPath(requestPath), "--result", Path.GetFullPath(resultPath)],
                timeout, stage, progress, cancellationToken).ConfigureAwait(false);
            return ReadResult<T>(run, resultPath, stage);
        }
        finally
        {
            SafeFile.TryDelete(requestPath);
            SafeFile.TryDelete(resultPath);
        }
    }

    private static T ReadResult<T>(WorkerResult run, string resultPath, string what)
    {
        if (run.ExitCode != 0 || !File.Exists(resultPath))
        {
            var detail = string.IsNullOrWhiteSpace(run.ErrorTail) ? $"codice {run.ExitCode}" : LastLine(run.ErrorTail);
            throw new PhotoWorkerException($"Worker delle foto ({what}): {detail}");
        }

        return JsonFiles.Read<T>(resultPath);
    }

    private static string LastLine(string text)
    {
        var lines = text.Split('\n', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
        var useful = lines.LastOrDefault(line => line.Contains("Errore", StringComparison.Ordinal) || line.Contains("non valida", StringComparison.Ordinal));
        return useful ?? lines.LastOrDefault() ?? text;
    }
}
