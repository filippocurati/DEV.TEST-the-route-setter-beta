using System.Collections.Concurrent;
using System.Text.Json;
using HoldsSplitter.Core.Panel;
using HoldsSplitter.Core.Photos;
using HoldsSplitter.Core.Ply;

namespace HoldsSplitter.Core.Tests;

/// <summary>
/// Finto worker delle foto (nessun Python, nessuna foto vera): la "foto" è un file qualsiasi (rifiutato se inizia con
/// <c>NOFOTO</c>), l'allineamento restituisce una camera che guarda il centro del pannello dall'alto, i riporti
/// scelgono un triangolo su tre e campionano un rosso fisso.
/// </summary>
public sealed class FakePhotoWorker : IPhotoWorker
{
    /// <summary>Larghezza delle foto finte.</summary>
    public const int Width = 4000;

    /// <summary>Altezza delle foto finte.</summary>
    public const int Height = 3000;

    /// <summary>Foto che l'allineamento finto fa fallire.</summary>
    public ConcurrentDictionary<string, bool> FailIds { get; } = new();

    /// <summary>Richieste di allineamento ricevute.</summary>
    public ConcurrentBag<PhotoAlignRequest> AlignRequests { get; } = [];

    /// <summary>Richieste di riporto ricevute.</summary>
    public ConcurrentBag<TransferRunRequest> TransferRequests { get; } = [];

    /// <summary>Colore campionato.</summary>
    public int[] SampledSrgb { get; set; } = [200, 50, 40];

    /// <summary>Camera finta: a 800 mm sopra il punto indicato del pannello, asse verso −Z, +Y del pannello in alto.</summary>
    public static PhotoCamera CameraAbove(double x, double y, double distance = 800, double focal = 3500) => new()
    {
        Width = Width,
        Height = Height,
        Fx = focal,
        Fy = focal,
        Cx = (Width - 1) / 2.0,
        Cy = (Height - 1) / 2.0,
        Rotation = [[1, 0, 0], [0, -1, 0], [0, 0, -1]],
        Translation = [-x, y, distance],
        CenterMm = [x, y, distance],
    };

    /// <inheritdoc />
    public Task<PhotoImportResult> ImportAsync(string photoPath, string previewPath, CancellationToken cancellationToken)
    {
        var bytes = File.ReadAllBytes(photoPath);
        if (bytes.AsSpan().StartsWith("NOFOTO"u8))
        {
            throw new PhotoWorkerException("Worker delle foto (foto): immagine non leggibile");
        }

        File.WriteAllBytes(previewPath, bytes);
        return Task.FromResult(new PhotoImportResult
        {
            Width = Width,
            Height = Height,
            PreviewWidth = 1600,
            PreviewHeight = 1200,
            FocalPx = 3500,
            FocalSource = "finta",
            Exif = new Dictionary<string, JsonElement> { ["make"] = JsonSerializer.SerializeToElement("Finta") },
        });
    }

    /// <inheritdoc />
    public Task<PhotoAlignResult> AlignAsync(PhotoAlignRequest request, IProgress<PipelineProgress>? progress, CancellationToken cancellationToken)
    {
        AlignRequests.Add(request);
        var panel = JsonFiles.Read<PanelDocument>(Path.Combine(request.SessionDirectory, "analysis", "panel.json"));
        var cx = panel.RasterWidth * panel.CellMm / 2;
        var cy = panel.RasterHeight * panel.CellMm / 2;
        var result = new PhotoAlignResult { Seconds = 0.01 };
        foreach (var photo in request.Photos.Where(photo => photo.Mode is "auto" or "manual"))
        {
            progress?.Report(new PipelineProgress("allineamento", 0.5, $"Foto {photo.Id}"));
            var method = photo.Mode == "manual" ? PhotoMethods.Manual : PhotoMethods.Auto;
            if (FailIds.ContainsKey(photo.Id))
            {
                result.Photos.Add(new PhotoAlignOutput { Id = photo.Id, Status = PhotoStatuses.Failed, Method = method, Message = "troppo pochi punti in comune con il modello" });
                continue;
            }

            result.Photos.Add(new PhotoAlignOutput
            {
                Id = photo.Id,
                Status = PhotoStatuses.Aligned,
                Method = method,
                Message = "allineata (finta)",
                Camera = CameraAbove(cx, cy),
                Quality = new PhotoAlignmentQuality { ErrorMm = 0.5, ReprojectionErrorPx = 2.5, Correspondences = 100, TestPoints = 20, MmPerPx = 0.23 },
            });
        }

        return Task.FromResult(result);
    }

    /// <inheritdoc />
    public Task<TransferRunResult> TransferAsync(TransferRunRequest request, CancellationToken cancellationToken)
    {
        TransferRequests.Add(request);
        var mesh = PlyReader.Read(Path.Combine(request.HoldDirectory, request.MeshFile));
        var triangles = Enumerable.Range(0, mesh.TriangleCount).Where(t => t % 3 == 0).ToArray();
        var result = new TransferRunResult { TriangleCount = mesh.TriangleCount };
        foreach (var item in request.Transfers)
        {
            result.Transfers.Add(new TransferRunOutput
            {
                Id = item.Id,
                Ok = true,
                Triangles = triangles,
                TriangleCount = triangles.Length,
                AreaMm2 = triangles.Length,
                InsideContour = triangles.Length,
                Color = item.SampleColor ? new SampledColor { Srgb = [.. SampledSrgb], Pixels = 100, UsedPixels = 80, WellLitOnly = true } : null,
            });
        }

        return Task.FromResult(result);
    }
}
