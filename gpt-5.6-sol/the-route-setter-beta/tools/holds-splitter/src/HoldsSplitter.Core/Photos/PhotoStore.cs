using System.Globalization;
using System.Security.Cryptography;
using HoldsSplitter.Core.Panel;

namespace HoldsSplitter.Core.Photos;

/// <summary>Foto di una sessione, come le vede il browser: stato effettivo rispetto all'analisi attuale.</summary>
/// <param name="Entry">Voce di <c>photos.json</c>.</param>
/// <param name="Status">Stato effettivo: <c>nonAllineata</c> anche se allineata a un'analisi del pannello precedente.</param>
/// <param name="Message">Esito leggibile (o motivo per cui l'allineamento non vale più).</param>
/// <param name="Aligned">Vero se la camera vale per l'analisi attuale.</param>
public sealed record PhotoView(PhotoEntry Entry, string Status, string? Message, bool Aligned);

/// <summary>
/// Foto del pannello di una sessione (cartella <c>photos/</c>): originali, anteprime ridotte e <c>photos.json</c>.
/// Le scritture di <c>photos.json</c> sono serializzate da un semaforo per sessione.
/// </summary>
public static class PhotoStore
{
    /// <summary>Cartella delle foto nella sessione.</summary>
    public const string DirectoryName = "photos";

    /// <summary>Documento delle foto.</summary>
    public const string FileName = "photos.json";

    /// <summary>Estensioni accettate.</summary>
    public static readonly IReadOnlyList<string> Extensions = [".jpg", ".jpeg", ".png"];

    /// <summary>Dimensione massima di una foto, byte.</summary>
    public const long MaxBytes = 200L * 1024 * 1024;

    /// <summary>Punti minimi dell'allineamento manuale.</summary>
    public const int MinManualPoints = 4;

    /// <summary>Punti consigliati dell'allineamento manuale.</summary>
    public const int RecommendedManualPoints = 6;

    private static readonly Dictionary<string, SemaphoreSlim> Locks = new(StringComparer.OrdinalIgnoreCase);

    /// <summary>Cartella delle foto.</summary>
    public static string PhotosDirectory(string sessionDirectory) => Path.Combine(sessionDirectory, DirectoryName);

    /// <summary>Legge <c>photos.json</c> (documento vuoto se manca).</summary>
    public static PhotosDocument Read(string sessionDirectory) =>
        JsonFiles.ReadIfExists<PhotosDocument>(Path.Combine(PhotosDirectory(sessionDirectory), FileName)) ?? new PhotosDocument();

    /// <summary>Scrive <c>photos.json</c>.</summary>
    public static void Save(string sessionDirectory, PhotosDocument document)
    {
        Directory.CreateDirectory(PhotosDirectory(sessionDirectory));
        JsonFiles.WriteAtomic(Path.Combine(PhotosDirectory(sessionDirectory), FileName), document);
    }

    /// <summary>Foto con l'identificativo indicato, o <c>null</c>.</summary>
    public static PhotoEntry? Find(PhotosDocument document, string photoId) =>
        document.Photos.FirstOrDefault(photo => string.Equals(photo.Id, photoId, StringComparison.OrdinalIgnoreCase));

    /// <summary>Percorso della foto originale.</summary>
    public static string OriginalPath(string sessionDirectory, PhotoEntry entry) => Path.Combine(PhotosDirectory(sessionDirectory), entry.FileName);

    /// <summary>Percorso dell'anteprima.</summary>
    public static string PreviewPath(string sessionDirectory, PhotoEntry entry) => Path.Combine(PhotosDirectory(sessionDirectory), entry.PreviewFileName);

    /// <summary>
    /// Impronta di <c>analysis/panel.json</c>: un allineamento vale solo per l'analisi con cui è stato fatto (stesso
    /// riferimento del pannello e stesso raster). <c>null</c> se l'analisi manca.
    /// </summary>
    public static string? PanelFingerprint(string sessionDirectory)
    {
        var path = Path.Combine(sessionDirectory, "analysis", "panel.json");
        return File.Exists(path) ? Convert.ToHexString(SHA256.HashData(SafeFile.ReadAllBytesShared(path)), 0, 12).ToLowerInvariant() : null;
    }

    /// <summary>Stato effettivo delle foto rispetto all'analisi attuale.</summary>
    public static IReadOnlyList<PhotoView> Describe(string sessionDirectory, PhotosDocument document)
    {
        var panel = PanelFingerprint(sessionDirectory);
        return document.Photos.Select(entry => Describe(entry, panel)).ToList();
    }

    /// <summary>Stato effettivo di una foto, data l'impronta dell'analisi attuale.</summary>
    public static PhotoView Describe(PhotoEntry entry, string? panelFingerprint)
    {
        if (entry.Status == PhotoStatuses.Aligned && entry.Camera is not null)
        {
            return entry.PanelFingerprint == panelFingerprint
                ? new PhotoView(entry, PhotoStatuses.Aligned, entry.Message, true)
                : new PhotoView(entry, PhotoStatuses.NotAligned, "l'analisi del pannello è cambiata dopo l'allineamento: riallinea la foto", false);
        }

        return new PhotoView(entry, entry.Status == PhotoStatuses.Aligned ? PhotoStatuses.NotAligned : entry.Status, entry.Message, false);
    }

    /// <summary>Camera valida per l'analisi attuale; solleva <see cref="InvalidOperationException"/> altrimenti.</summary>
    public static PhotoCamera RequireAlignedCamera(string sessionDirectory, PhotosDocument document, string photoId)
    {
        var entry = Find(document, photoId) ?? throw new KeyNotFoundException($"Foto {photoId} inesistente.");
        var view = Describe(entry, PanelFingerprint(sessionDirectory));
        if (!view.Aligned)
        {
            throw new InvalidOperationException($"La foto {entry.Id} non è allineata al modello: allineala prima ({view.Message ?? view.Status}).");
        }

        return entry.Camera!;
    }

    /// <summary>
    /// Aggiunge una foto: copia il contenuto, la fa leggere al worker (dimensioni, EXIF, anteprima) e la registra come
    /// <c>nonAllineata</c>. <see cref="ArgumentException"/> per estensione non accettata, file vuoto o troppo grande,
    /// <see cref="PhotoWorkerException"/> se la foto non si legge.
    /// </summary>
    public static async Task<PhotoEntry> AddAsync(string sessionDirectory, Stream content, string originalName, IPhotoWorker worker, CancellationToken cancellationToken)
    {
        var extension = Path.GetExtension(originalName ?? string.Empty).ToLowerInvariant();
        if (!Extensions.Contains(extension))
        {
            throw new ArgumentException($"Formato della foto non accettato ({(extension.Length == 0 ? "senza estensione" : extension)}): usa JPEG o PNG.");
        }

        var directory = PhotosDirectory(sessionDirectory);
        Directory.CreateDirectory(directory);
        var stamp = Guid.NewGuid().ToString("N");
        var temporary = Path.Combine(directory, $".upload-{stamp}{extension}");
        var temporaryPreview = Path.Combine(directory, $".upload-{stamp}.preview.jpg");
        try
        {
            long size;
            await using (var file = new FileStream(temporary, FileMode.CreateNew, FileAccess.Write, FileShare.None, 1 << 16, useAsync: true))
            {
                var buffer = new byte[1 << 16];
                size = 0;
                int read;
                while ((read = await content.ReadAsync(buffer, cancellationToken).ConfigureAwait(false)) > 0)
                {
                    size += read;
                    if (size > MaxBytes)
                    {
                        throw new ArgumentException(string.Format(ItalianNumbers.Format, "Foto troppo grande: oltre {0:0} MB.", MaxBytes / (1024.0 * 1024.0)));
                    }

                    await file.WriteAsync(buffer.AsMemory(0, read), cancellationToken).ConfigureAwait(false);
                }
            }

            if (size == 0)
            {
                throw new ArgumentException("Il file della foto è vuoto.");
            }

            var info = await worker.ImportAsync(temporary, temporaryPreview, cancellationToken).ConfigureAwait(false);
            if (info.Width <= 0 || info.Height <= 0 || !File.Exists(temporaryPreview))
            {
                throw new PhotoWorkerException("Foto non leggibile.");
            }

            var gate = Lock(sessionDirectory);
            await gate.WaitAsync(cancellationToken).ConfigureAwait(false);
            try
            {
                var document = Read(sessionDirectory);
                var id = $"p{document.NextNumber.ToString(CultureInfo.InvariantCulture)}";
                document.NextNumber++;
                var entry = new PhotoEntry
                {
                    Id = id,
                    FileName = id + (extension == ".jpeg" ? ".jpg" : extension),
                    OriginalName = Path.GetFileName(originalName) ?? string.Empty,
                    SizeBytes = size,
                    Width = info.Width,
                    Height = info.Height,
                    PreviewFileName = $"{id}.preview.jpg",
                    PreviewWidth = info.PreviewWidth,
                    PreviewHeight = info.PreviewHeight,
                    FocalPx = info.FocalPx,
                    FocalSource = info.FocalSource,
                    Exif = info.Exif,
                    AddedAt = DateTimeOffset.UtcNow,
                };
                SafeFile.Replace(temporary, OriginalPath(sessionDirectory, entry));
                SafeFile.Replace(temporaryPreview, PreviewPath(sessionDirectory, entry));
                document.Photos.Add(entry);
                Save(sessionDirectory, document);
                return entry;
            }
            finally
            {
                gate.Release();
            }
        }
        finally
        {
            SafeFile.TryDelete(temporary);
            SafeFile.TryDelete(temporaryPreview);
        }
    }

    /// <summary>Elimina una foto (file e voce). Falso se non c'era.</summary>
    public static async Task<bool> DeleteAsync(string sessionDirectory, string photoId, CancellationToken cancellationToken = default)
    {
        var gate = Lock(sessionDirectory);
        await gate.WaitAsync(cancellationToken).ConfigureAwait(false);
        try
        {
            var document = Read(sessionDirectory);
            var entry = Find(document, photoId);
            if (entry is null)
            {
                return false;
            }

            document.Photos.Remove(entry);
            Save(sessionDirectory, document);
            SafeFile.TryDelete(OriginalPath(sessionDirectory, entry));
            SafeFile.TryDelete(PreviewPath(sessionDirectory, entry));
            return true;
        }
        finally
        {
            gate.Release();
        }
    }

    /// <summary>
    /// Controlla i punti dell'allineamento manuale: almeno <see cref="MinManualPoints"/>, pixel dentro la foto, punti del
    /// pannello dentro il raster, nessun doppione. Solleva <see cref="ArgumentException"/> con il motivo.
    /// </summary>
    public static List<PhotoManualPoint> ValidateManualPoints(string sessionDirectory, PhotoEntry entry, IReadOnlyList<PhotoManualPoint>? points)
    {
        if (points is null || points.Count < MinManualPoints)
        {
            throw new ArgumentException($"Servono almeno {MinManualPoints} coppie di punti (consigliate {RecommendedManualPoints}): ricevute {points?.Count ?? 0}.");
        }

        var panel = JsonFiles.ReadIfExists<PanelDocument>(Path.Combine(sessionDirectory, "analysis", "panel.json"))
            ?? throw new InvalidOperationException("Analisi del pannello assente: l'allineamento delle foto usa il modello della sessione.");
        var widthMm = panel.RasterWidth * panel.CellMm;
        var heightMm = panel.RasterHeight * panel.CellMm;
        var result = new List<PhotoManualPoint>();
        for (var k = 0; k < points.Count; k++)
        {
            var point = points[k];
            if (point?.PhotoPx is not { Length: 2 } px || point.PanelMm is not { Length: 2 } mm || px.Concat(mm).Any(value => !double.IsFinite(value)))
            {
                throw new ArgumentException($"Punto {k + 1}: servono photoPx [u, v] e panelMm [x, y] numerici.");
            }

            if (px[0] < -0.5 || px[1] < -0.5 || px[0] > entry.Width - 0.5 || px[1] > entry.Height - 0.5)
            {
                throw new ArgumentException($"Punto {k + 1}: il pixel ({px[0]:0.#}, {px[1]:0.#}) è fuori dalla foto ({entry.Width}×{entry.Height}).");
            }

            if (mm[0] < 0 || mm[1] < 0 || mm[0] > widthMm || mm[1] > heightMm)
            {
                throw new ArgumentException(string.Format(ItalianNumbers.Format, "Punto {0}: il punto del pannello ({1:0.#}, {2:0.#}) mm è fuori dal modello ({3:0.#} × {4:0.#} mm).",
                    k + 1, mm[0], mm[1], widthMm, heightMm));
            }

            if (result.Any(other => Math.Abs(other.PhotoPx[0] - px[0]) < 1 && Math.Abs(other.PhotoPx[1] - px[1]) < 1))
            {
                throw new ArgumentException($"Punto {k + 1}: pixel ripetuto.");
            }

            result.Add(new PhotoManualPoint { PhotoPx = [px[0], px[1]], PanelMm = [mm[0], mm[1]] });
        }

        return result;
    }

    /// <summary>
    /// Allinea le foto indicate (<paramref name="autoIds"/> in automatico, <paramref name="manualId"/> con i punti
    /// <paramref name="manualPoints"/>); le altre foto allineate all'analisi attuale fanno da riferimento. Aggiorna
    /// <c>photos.json</c> con l'esito di ciascuna (le foto eliminate nel frattempo sono ignorate).
    /// </summary>
    public static async Task<PhotoAlignResult> AlignAsync(
        string sessionDirectory,
        IReadOnlyCollection<string> autoIds,
        string? manualId,
        IReadOnlyList<PhotoManualPoint>? manualPoints,
        IPhotoWorker worker,
        IProgress<PipelineProgress>? progress,
        CancellationToken cancellationToken)
    {
        var document = Read(sessionDirectory);
        var panel = PanelFingerprint(sessionDirectory) ?? throw new InvalidOperationException("Analisi del pannello assente: l'allineamento delle foto usa il modello della sessione.");
        var request = new PhotoAlignRequest { SessionDirectory = Path.GetFullPath(sessionDirectory) };
        var targets = new HashSet<string>(autoIds, StringComparer.OrdinalIgnoreCase);
        if (manualId is not null)
        {
            targets.Add(manualId);
        }

        foreach (var entry in document.Photos)
        {
            var input = new PhotoAlignInput
            {
                Id = entry.Id,
                Path = Path.GetFullPath(OriginalPath(sessionDirectory, entry)),
                Width = entry.Width,
                Height = entry.Height,
                FocalPx = entry.FocalPx,
                Group = entry.CameraGroup(),
            };
            if (string.Equals(entry.Id, manualId, StringComparison.OrdinalIgnoreCase))
            {
                input.Mode = "manual";
                input.ManualPoints = manualPoints?.ToList() ?? [];
            }
            else if (targets.Contains(entry.Id))
            {
                input.Mode = "auto";
            }
            else if (Describe(entry, panel).Aligned)
            {
                input.Mode = "helper";
                input.Camera = entry.Camera;
            }
            else
            {
                continue;
            }

            request.Photos.Add(input);
        }

        var result = await worker.AlignAsync(request, progress, cancellationToken).ConfigureAwait(false);
        var gate = Lock(sessionDirectory);
        await gate.WaitAsync(cancellationToken).ConfigureAwait(false);
        try
        {
            document = Read(sessionDirectory);
            var now = DateTimeOffset.UtcNow;
            foreach (var output in result.Photos)
            {
                var entry = Find(document, output.Id);
                if (entry is null)
                {
                    continue;
                }

                entry.AlignedAt = now;
                entry.Method = output.Method;
                entry.Message = output.Message;
                if (string.Equals(entry.Id, manualId, StringComparison.OrdinalIgnoreCase))
                {
                    entry.ManualPoints = manualPoints?.ToList() ?? [];
                }

                if (output.Status == PhotoStatuses.Aligned && output.Camera is not null && output.Camera.IsValid())
                {
                    entry.Status = PhotoStatuses.Aligned;
                    entry.Camera = output.Camera;
                    entry.Quality = output.Quality;
                    entry.PanelFingerprint = panel;
                }
                else
                {
                    entry.Status = PhotoStatuses.Failed;
                    entry.Camera = null;
                    entry.Quality = null;
                    entry.PanelFingerprint = null;
                    entry.Message = output.Message ?? "allineamento non riuscito";
                }
            }

            Save(sessionDirectory, document);
        }
        finally
        {
            gate.Release();
        }

        return result;
    }

    private static SemaphoreSlim Lock(string sessionDirectory)
    {
        var key = Path.GetFullPath(sessionDirectory);
        lock (Locks)
        {
            if (!Locks.TryGetValue(key, out var gate))
            {
                gate = new SemaphoreSlim(1, 1);
                Locks[key] = gate;
            }

            return gate;
        }
    }
}
