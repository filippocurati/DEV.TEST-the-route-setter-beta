using HoldsSplitter.Api.Jobs;
using HoldsSplitter.Api.Sessions;
using HoldsSplitter.Core;
using HoldsSplitter.Core.Holds;
using HoldsSplitter.Core.Photos;
using HoldsSplitter.Core.Ply;
using HoldsSplitter.Core.Raster;
using HoldsSplitter.Core.Reconstruction;
using HoldsSplitter.Core.Sessions;
using HoldsSplitter.Core.Zones;
using Microsoft.AspNetCore.Http.Features;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.Net.Http.Headers;

namespace HoldsSplitter.Api.Endpoints;

/// <summary>
/// Foto del pannello e riporti dalla foto: elenco, caricamento ed eliminazione delle foto, immagini, allineamento
/// automatico e manuale (lavori del gestore unico, tipo <c>photoAlignment</c>), dati di proiezione di una presa su una
/// foto, riporti di zona, colore e forma di una presa, aspetto finale con i colori dalla foto.
/// </summary>
public static class PhotoEndpoints
{
    /// <summary>Tipo del lavoro di allineamento delle foto.</summary>
    public const string AlignmentJobKind = "photoAlignment";

    /// <summary>Pesi dell'allineamento.</summary>
    public static readonly IReadOnlyDictionary<string, (double Start, double End)> AlignmentWeights = new Dictionary<string, (double Start, double End)>
    {
        ["allineamento"] = (0.00, 1.00),
    };

    /// <summary>Dimensione massima di un caricamento (più foto insieme), byte.</summary>
    public const long MaxUploadBytes = 2L * 1024 * 1024 * 1024;

    /// <summary>Registra gli endpoint.</summary>
    public static void Map(WebApplication app)
    {
        app.MapGet("/api/sessions/{id}/photos", List);
        app.MapPost("/api/sessions/{id}/photos", Upload);
        app.MapGet("/api/sessions/{id}/photos/{pid}", Get);
        app.MapDelete("/api/sessions/{id}/photos/{pid}", Delete);
        app.MapGet("/api/sessions/{id}/photos/{pid}/image", Image);
        app.MapPost("/api/sessions/{id}/photos/align", StartAlign);
        app.MapPost("/api/sessions/{id}/photos/{pid}/align-manual", StartManualAlign);

        app.MapGet("/api/sessions/{id}/holds/{hid:int}/photos", HoldPhotos);
        app.MapGet("/api/sessions/{id}/holds/{hid:int}/photos/{pid}/projection", Projection);
        app.MapGet("/api/sessions/{id}/holds/{hid:int}/photo-transfers", ListTransfers);
        app.MapPost("/api/sessions/{id}/holds/{hid:int}/photo-transfers", AddTransfer);
        app.MapDelete("/api/sessions/{id}/holds/{hid:int}/photo-transfers/{rid}", DeleteTransfer);
        app.MapPost("/api/sessions/{id}/holds/{hid:int}/photo-transfers/reapply", Reapply);
        app.MapGet("/api/sessions/{id}/holds/{hid:int}/appearance", Appearance);
    }

    private static IResult List(string id, SessionService sessions)
    {
        var session = sessions.OpenForRead(id);
        return Results.Ok(Describe(session));
    }

    private static IResult Get(string id, string pid, SessionService sessions)
    {
        var session = sessions.OpenForRead(id);
        var document = PhotoStore.Read(session.Directory);
        var entry = PhotoStore.Find(document, pid) ?? throw new ApiException(StatusCodes.Status404NotFound, $"Foto {pid} non trovata.");
        return Results.Ok(ToDto(PhotoStore.Describe(entry, PhotoStore.PanelFingerprint(session.Directory))));
    }

    private static async Task<IResult> Upload(string id, HttpContext http, SessionService sessions, IPhotoWorker worker)
    {
        string directory;
        lock (sessions.Gate)
        {
            sessions.EnsureNotBusy(id);
            directory = sessions.OpenForRead(id).Directory;
        }

        var request = http.Request;
        if (!MediaTypeHeaderValue.TryParse(request.ContentType, out var mediaType) ||
            !mediaType.MediaType.Equals("multipart/form-data", StringComparison.OrdinalIgnoreCase) ||
            HeaderUtilities.RemoveQuotes(mediaType.Boundary).Value is not { Length: > 0 } boundary)
        {
            throw new ApiException(StatusCodes.Status400BadRequest, "Carica le foto come multipart/form-data (uno o più campi file).");
        }

        if (http.Features.Get<IHttpMaxRequestBodySizeFeature>() is { IsReadOnly: false } limit)
        {
            limit.MaxRequestBodySize = MaxUploadBytes;
        }

        var reader = new MultipartReader(boundary, request.Body) { BodyLengthLimit = PhotoStore.MaxBytes + 1 };
        var added = new List<PhotoDto>();
        var errors = new List<UploadError>();
        var panel = PhotoStore.PanelFingerprint(directory);
        MultipartSection? section;
        while ((section = await reader.ReadNextSectionAsync(http.RequestAborted).ConfigureAwait(false)) is not null)
        {
            if (!ContentDispositionHeaderValue.TryParse(section.ContentDisposition, out var disposition) || !disposition.IsFileDisposition())
            {
                continue;
            }

            var name = HeaderUtilities.RemoveQuotes(disposition.FileNameStar.HasValue ? disposition.FileNameStar : disposition.FileName).Value ?? "foto";
            try
            {
                var entry = await PhotoStore.AddAsync(directory, section.Body, name, worker, http.RequestAborted).ConfigureAwait(false);
                added.Add(ToDto(PhotoStore.Describe(entry, panel)));
            }
            catch (Exception exception) when (exception is ArgumentException or PhotoWorkerException or InvalidDataException)
            {
                errors.Add(new UploadError(name, exception.Message));
            }
        }

        if (added.Count == 0 && errors.Count == 0)
        {
            throw new ApiException(StatusCodes.Status400BadRequest, "Nessun file nella richiesta.");
        }

        if (added.Count == 0)
        {
            return Results.Json(new UploadResponse(added, errors), statusCode: StatusCodes.Status422UnprocessableEntity);
        }

        return Results.Json(new UploadResponse(added, errors), statusCode: StatusCodes.Status201Created);
    }

    private static async Task<IResult> Delete(string id, string pid, SessionService sessions)
    {
        string directory;
        lock (sessions.Gate)
        {
            sessions.EnsureNotBusy(id);
            directory = sessions.OpenForRead(id).Directory;
        }

        if (!await PhotoStore.DeleteAsync(directory, pid).ConfigureAwait(false))
        {
            throw new ApiException(StatusCodes.Status404NotFound, $"Foto {pid} non trovata.");
        }

        return Results.Ok(Describe(sessions.OpenForRead(id)));
    }

    private static IResult Image(string id, string pid, string? size, SessionService sessions, HttpContext http)
    {
        var session = sessions.OpenForRead(id);
        var document = PhotoStore.Read(session.Directory);
        var entry = PhotoStore.Find(document, pid) ?? throw new ApiException(StatusCodes.Status404NotFound, $"Foto {pid} non trovata.");
        var full = size switch
        {
            null or "" or "preview" => false,
            "full" => true,
            _ => throw new ApiException(StatusCodes.Status400BadRequest, "size deve essere 'preview' o 'full'."),
        };
        var path = full ? PhotoStore.OriginalPath(session.Directory, entry) : PhotoStore.PreviewPath(session.Directory, entry);
        if (!File.Exists(path))
        {
            throw new ApiException(StatusCodes.Status404NotFound, "File della foto mancante.");
        }

        // L'originale non cambia mai (identificativi non riusati): il browser può tenerlo in memoria.
        http.Response.Headers.CacheControl = "private, max-age=86400";
        var type = Path.GetExtension(path).Equals(".png", StringComparison.OrdinalIgnoreCase) ? "image/png" : "image/jpeg";
        return Results.File(path, type, enableRangeProcessing: true);
    }

    private static IResult StartAlign(string id, AlignRequest? request, SessionService sessions, JobManager jobs, IPhotoWorker worker)
    {
        lock (sessions.Gate)
        {
            var session = sessions.OpenForRead(id);
            RequireAnalysis(session);
            var document = PhotoStore.Read(session.Directory);
            var panel = PhotoStore.PanelFingerprint(session.Directory);
            List<string> targets;
            if (request?.PhotoIds is { } requested)
            {
                var missing = requested.Where(pid => PhotoStore.Find(document, pid) is null).ToList();
                if (missing.Count > 0)
                {
                    throw new ApiException(StatusCodes.Status422UnprocessableEntity, $"Foto inesistenti: {string.Join(", ", missing)}.");
                }

                targets = requested.Select(pid => PhotoStore.Find(document, pid)!.Id).Distinct().ToList();
            }
            else
            {
                targets = document.Photos
                    .Where(entry => request?.Realign == true || !PhotoStore.Describe(entry, panel).Aligned)
                    .Select(entry => entry.Id)
                    .ToList();
            }

            if (targets.Count == 0)
            {
                throw new ApiException(StatusCodes.Status422UnprocessableEntity,
                    document.Photos.Count == 0 ? "Nessuna foto nella sessione: caricane prima." : "Tutte le foto sono già allineate (usa realign per riallinearle).");
            }

            var directory = session.Directory;
            var started = jobs.TryStart(AlignmentJobKind, session.Document.Id, $"Allineamento di {targets.Count} foto di «{session.Document.Name}»", AlignmentWeights, async context =>
            {
                var result = await PhotoStore.AlignAsync(directory, targets, null, null, worker, context.Progress, context.CancellationToken).ConfigureAwait(false);
                context.SetResult(new AlignJobResult(result.Photos.Select(photo => new AlignJobPhoto(photo.Id, photo.Status, photo.Method, photo.Message, photo.Quality)).ToList(), result.Seconds));
            }, out var job);
            return HoldEndpoints.JobStarted(started, job);
        }
    }

    private static IResult StartManualAlign(string id, string pid, ManualAlignRequest? request, SessionService sessions, JobManager jobs, IPhotoWorker worker)
    {
        lock (sessions.Gate)
        {
            var session = sessions.OpenForRead(id);
            RequireAnalysis(session);
            var document = PhotoStore.Read(session.Directory);
            var entry = PhotoStore.Find(document, pid) ?? throw new ApiException(StatusCodes.Status404NotFound, $"Foto {pid} non trovata.");
            List<PhotoManualPoint> points;
            try
            {
                points = PhotoStore.ValidateManualPoints(session.Directory, entry, request?.Points);
            }
            catch (ArgumentException exception)
            {
                throw new ApiException(StatusCodes.Status422UnprocessableEntity, exception.Message);
            }
            catch (InvalidOperationException exception)
            {
                throw new ApiException(StatusCodes.Status409Conflict, exception.Message);
            }

            var directory = session.Directory;
            var photoId = entry.Id;
            var started = jobs.TryStart(AlignmentJobKind, session.Document.Id, $"Allineamento manuale della foto {photoId}", AlignmentWeights, async context =>
            {
                var result = await PhotoStore.AlignAsync(directory, [], photoId, points, worker, context.Progress, context.CancellationToken).ConfigureAwait(false);
                context.SetResult(new AlignJobResult(result.Photos.Select(photo => new AlignJobPhoto(photo.Id, photo.Status, photo.Method, photo.Message, photo.Quality)).ToList(), result.Seconds));
            }, out var job);
            return HoldEndpoints.JobStarted(started, job);
        }
    }

    private static IResult HoldPhotos(string id, int hid, SessionService sessions)
    {
        var session = sessions.OpenForRead(id);
        var hold = HoldEndpoints.ReadHold(session, hid);
        var surface = HoldReconstructor.ReadPanelSurface(session.Directory) ?? throw new ApiException(StatusCodes.Status409Conflict, "Analisi del pannello assente.");
        var document = PhotoStore.Read(session.Directory);
        var panel = PhotoStore.PanelFingerprint(session.Directory);
        var result = new List<HoldPhotoDto>();
        foreach (var entry in document.Photos)
        {
            var view = PhotoStore.Describe(entry, panel);
            if (!view.Aligned)
            {
                continue;
            }

            var projection = HoldPhotoProjection.Compute(entry.Id, entry.Camera!, hold, surface);
            var visible = projection.InFront && projection.InsideImageFraction > 0.5;
            result.Add(new HoldPhotoDto(entry.Id, entry.OriginalName, projection.HoldRectPx, projection.InsideImageFraction, projection.InFront, visible,
                projection.ViewCos, projection.MmPerPx, projection.DistanceMm, entry.Quality?.ErrorMm));
        }

        // Prima le foto che vedono bene la presa: dentro l'immagine, più frontali e più dettagliate.
        var ordered = result
            .OrderByDescending(photo => photo.Visible)
            .ThenBy(photo => photo.MmPerPx / Math.Max(0.2, photo.ViewCos))
            .ToList();
        return Results.Ok(new HoldPhotosResponse(hid, ordered));
    }

    private static IResult Projection(string id, int hid, string pid, SessionService sessions)
    {
        var session = sessions.OpenForRead(id);
        var hold = HoldEndpoints.ReadHold(session, hid);
        var surface = HoldReconstructor.ReadPanelSurface(session.Directory) ?? throw new ApiException(StatusCodes.Status409Conflict, "Analisi del pannello assente.");
        var document = PhotoStore.Read(session.Directory);
        var camera = RequireCamera(session, document, pid);
        return Results.Ok(HoldPhotoProjection.Compute(PhotoStore.Find(document, pid)!.Id, camera, hold, surface));
    }

    private static IResult ListTransfers(string id, int hid, SessionService sessions)
    {
        var session = sessions.OpenForRead(id);
        var hold = HoldEndpoints.ReadHold(session, hid);
        return Results.Ok(DescribeTransfers(session, hold, hid));
    }

    private static async Task<IResult> AddTransfer(string id, int hid, NewTransferRequest? request, SessionService sessions, IPhotoWorker worker, HttpContext http)
    {
        if (request is null)
        {
            throw new ApiException(StatusCodes.Status400BadRequest, "Il corpo della richiesta deve essere un oggetto JSON.");
        }

        Session session;
        lock (sessions.Gate)
        {
            sessions.EnsureNotBusy(id);
            session = sessions.OpenForRead(id);
            HoldEndpoints.ReadHold(session, hid);
        }

        var directory = HoldCatalog.HoldDirectory(session.Directory, hid);
        TransferAdded added;
        try
        {
            added = await PhotoTransfers.AddAsync(session.Directory, directory, request, session.Document.User.HasGlossyHolds, worker, http.RequestAborted).ConfigureAwait(false);
        }
        catch (ArgumentException exception)
        {
            throw new ApiException(StatusCodes.Status422UnprocessableEntity, exception.Message);
        }
        catch (KeyNotFoundException exception)
        {
            throw new ApiException(StatusCodes.Status404NotFound, exception.Message);
        }
        catch (InvalidOperationException exception)
        {
            throw new ApiException(StatusCodes.Status409Conflict, exception.Message);
        }
        catch (PhotoWorkerException exception)
        {
            throw new ApiException(StatusCodes.Status500InternalServerError, exception.Message);
        }

        if (added.Transfer is not null)
        {
            lock (sessions.Gate)
            {
                session.InvalidateAfter(Stages.Reconstruction);
            }
        }

        var hold = HoldEndpoints.ReadHold(session, hid);
        var list = DescribeTransfers(session, hold, hid);
        var item = list.Items.First(entry => entry.Id == (added.Transfer?.Id ?? added.Shape!.Id));
        return Results.Json(new TransferAddedResponse(item, added.ZonesUpdated, list), statusCode: StatusCodes.Status201Created);
    }

    private static async Task<IResult> DeleteTransfer(string id, int hid, string rid, SessionService sessions)
    {
        Session session;
        lock (sessions.Gate)
        {
            sessions.EnsureNotBusy(id);
            session = sessions.OpenForRead(id);
            HoldEndpoints.ReadHold(session, hid);
        }

        var (found, zonesUpdated) = await PhotoTransfers.DeleteAsync(HoldCatalog.HoldDirectory(session.Directory, hid), rid, session.Document.User.HasGlossyHolds).ConfigureAwait(false);
        if (!found)
        {
            throw new ApiException(StatusCodes.Status404NotFound, $"Riporto {rid} non trovato.");
        }

        lock (sessions.Gate)
        {
            session.InvalidateAfter(Stages.Reconstruction);
        }

        var hold = HoldEndpoints.ReadHold(session, hid);
        return Results.Ok(new TransferDeletedResponse(zonesUpdated, DescribeTransfers(session, hold, hid)));
    }

    private static async Task<IResult> Reapply(string id, int hid, ReapplyRequest? request, SessionService sessions, IPhotoWorker worker, HttpContext http)
    {
        var choice = request?.ZonesBase switch
        {
            null or "" or "auto" => PhotoTransfers.ZonesBaseChoice.Auto,
            "grip" => PhotoTransfers.ZonesBaseChoice.Grip,
            "proposta" => PhotoTransfers.ZonesBaseChoice.Proposal,
            _ => throw new ApiException(StatusCodes.Status422UnprocessableEntity, "zonesBase deve essere 'auto', 'grip' o 'proposta'."),
        };
        Session session;
        lock (sessions.Gate)
        {
            sessions.EnsureNotBusy(id);
            session = sessions.OpenForRead(id);
            HoldEndpoints.ReadHold(session, hid);
        }

        TransferReapplyResult result;
        try
        {
            result = await PhotoTransfers.ReapplyAsync(session.Directory, HoldCatalog.HoldDirectory(session.Directory, hid), request?.UpdateCameras ?? false, choice,
                session.Document.User.HasGlossyHolds, worker, http.RequestAborted).ConfigureAwait(false);
        }
        catch (InvalidOperationException exception)
        {
            throw new ApiException(StatusCodes.Status409Conflict, exception.Message);
        }
        catch (PhotoWorkerException exception)
        {
            throw new ApiException(StatusCodes.Status500InternalServerError, exception.Message);
        }

        lock (sessions.Gate)
        {
            session.InvalidateAfter(Stages.Reconstruction);
        }

        var hold = HoldEndpoints.ReadHold(session, hid);
        return Results.Ok(new ReapplyResponse(result, DescribeTransfers(session, hold, hid)));
    }

    private static IResult Appearance(string id, int hid, SessionService sessions)
    {
        var session = sessions.OpenForRead(id);
        HoldEndpoints.ReadHold(session, hid);
        var directory = HoldCatalog.HoldDirectory(session.Directory, hid);
        var recon = Path.Combine(directory, HoldDocument.FileNames.Recon);
        if (!File.Exists(recon))
        {
            throw new ApiException(StatusCodes.Status404NotFound, "La presa non è ancora ricostruita.");
        }

        var glossy = session.Document.User.HasGlossyHolds;
        var mesh = PlyReader.Read(recon);
        var (appearance, zoneLabels) = PhotoTransfers.FinalAppearance(directory, glossy, mesh);
        return Results.Ok(new AppearanceResponse(
            HoldZones.ReconFingerprint(directory),
            mesh.TriangleCount,
            zoneLabels is not null,
            appearance.Materials.Select(material => new AppearanceMaterialDto(
                material.Zone, material.Name,
                [Math.Round(material.BaseColorLinear.X, 5), Math.Round(material.BaseColorLinear.Y, 5), Math.Round(material.BaseColorLinear.Z, 5)],
                [ColorSpace.LinearToSrgbByte(material.BaseColorLinear.X), ColorSpace.LinearToSrgbByte(material.BaseColorLinear.Y), ColorSpace.LinearToSrgbByte(material.BaseColorLinear.Z)],
                Math.Round(material.Roughness, 3))).ToList(),
            appearance.TriangleMaterial,
            PhotoTransfers.AppearanceKey(directory, glossy),
            appearance.StaleColorTransfers,
            appearance.IgnoredColorTransfers));
    }

    /// <summary>Elenco unificato dei riporti di una presa: zona e colore (<c>photo-transfers.json</c>) e forme (<c>hold.json</c>).</summary>
    private static TransferListResponse DescribeTransfers(Session session, HoldDocument hold, int hid)
    {
        var directory = HoldCatalog.HoldDirectory(session.Directory, hid);
        var fingerprint = HoldZones.ReconFingerprint(directory);
        var document = PhotoTransfers.Read(directory);
        var metrics = JsonFiles.ReadIfExists<ReconstructionMetrics>(Path.Combine(directory, HoldDocument.FileNames.Metrics));
        var items = new List<TransferDto>();
        foreach (var transfer in document.Transfers)
        {
            var current = !PhotoTransfers.NeedsReapply(transfer, fingerprint);
            items.Add(new TransferDto(
                transfer.Id, transfer.Kind, transfer.PhotoId, transfer.ContourPx, transfer.Camera, transfer.CreatedAt,
                current ? "applicato" : "daRiapplicare",
                transfer.Zone, transfer.Scope, transfer.ColorSrgb, transfer.ColorSource, transfer.Sampled, transfer.MinCos,
                null, null, transfer.Result, null));
        }

        var shapesThen = hold.ReconstructedWith?.PhotoShapesOrEmpty ?? [];
        foreach (var shape in hold.Reconstruction.PhotoShapesOrEmpty)
        {
            var applied = hold.LastReconstruction is not null && shapesThen.Any(other => other.SameAs(shape));
            var shapeMetrics = applied ? metrics?.PhotoShapes?.Shapes.FirstOrDefault(item => item.Id == shape.Id) : null;
            items.Add(new TransferDto(
                shape.Id, TransferKinds.Shape, shape.PhotoId, shape.ContourPx, shape.Camera, shape.CreatedAt,
                applied ? (shapeMetrics?.Applied == false ? "nonApplicata" : "applicata") : "daRigenerare",
                null, null, null, null, null, null, shape.Shape, shape.EdgeMarginMm, null, shapeMetrics));
        }

        // Ordine di creazione (r1, r2, …): è anche l'ordine di applicazione dentro ciascun tipo.
        items = items.OrderBy(item => int.TryParse(item.Id.AsSpan(1), out var number) ? number : int.MaxValue).ToList();
        return new TransferListResponse(
            hid, fingerprint, session.Document.User.HasGlossyHolds, items,
            items.Where(item => item.State == "daRiapplicare").Select(item => item.Id).ToList(),
            PhotoTransfers.StaleSelectionColors(directory),
            hold.Reconstruction.PhotoShapesOrEmpty.Count > 0 && !hold.Reconstruction.SamePhotoShapes(hold.ReconstructedWith ?? new ReconstructionSettings()));
    }

    private static PhotosResponse Describe(Session session)
    {
        var document = PhotoStore.Read(session.Directory);
        var views = PhotoStore.Describe(session.Directory, document);
        return new PhotosResponse(
            views.Select(ToDto).ToList(),
            PhotoStore.PanelFingerprint(session.Directory) is not null,
            PhotoStore.MinManualPoints,
            PhotoStore.RecommendedManualPoints);
    }

    private static PhotoDto ToDto(PhotoView view)
    {
        var entry = view.Entry;
        return new PhotoDto(
            entry.Id, entry.OriginalName, entry.Width, entry.Height, entry.PreviewWidth, entry.PreviewHeight, entry.SizeBytes,
            view.Status, entry.Method, view.Message, view.Aligned ? entry.Camera : null, view.Aligned ? entry.Quality : null, entry.ManualPoints,
            entry.FocalPx, entry.FocalSource, entry.Exif, entry.AddedAt, entry.AlignedAt);
    }

    private static PhotoCamera RequireCamera(Session session, PhotosDocument document, string pid)
    {
        try
        {
            return PhotoStore.RequireAlignedCamera(session.Directory, document, pid);
        }
        catch (KeyNotFoundException exception)
        {
            throw new ApiException(StatusCodes.Status404NotFound, exception.Message);
        }
        catch (InvalidOperationException exception)
        {
            throw new ApiException(StatusCodes.Status409Conflict, exception.Message);
        }
    }

    private static void RequireAnalysis(Session session)
    {
        var state = session.GetStage(Stages.Analysis).State;
        if (state is not (StageState.Completed or StageState.Stale) || PhotoStore.PanelFingerprint(session.Directory) is null)
        {
            throw new ApiException(StatusCodes.Status409Conflict, "L'analisi della sessione non è completata: l'allineamento delle foto usa il modello della sessione.");
        }
    }
}

/// <summary>Foto per il browser.</summary>
public sealed record PhotoDto(
    string Id, string OriginalName, int Width, int Height, int PreviewWidth, int PreviewHeight, long SizeBytes,
    string Status, string? Method, string? Message, PhotoCamera? Camera, PhotoAlignmentQuality? Quality, IReadOnlyList<PhotoManualPoint> ManualPoints,
    double? FocalPx, string? FocalSource, Dictionary<string, System.Text.Json.JsonElement>? Exif, DateTimeOffset AddedAt, DateTimeOffset? AlignedAt);

/// <summary>Elenco delle foto.</summary>
/// <param name="Photos">Foto nell'ordine di aggiunta.</param>
/// <param name="AnalysisAvailable">Vero se l'analisi del pannello c'è (serve all'allineamento).</param>
/// <param name="MinManualPoints">Punti minimi dell'allineamento manuale.</param>
/// <param name="RecommendedManualPoints">Punti consigliati.</param>
public sealed record PhotosResponse(IReadOnlyList<PhotoDto> Photos, bool AnalysisAvailable, int MinManualPoints, int RecommendedManualPoints);

/// <summary>File non caricato.</summary>
public sealed record UploadError(string Name, string Error);

/// <summary>Esito del caricamento.</summary>
public sealed record UploadResponse(IReadOnlyList<PhotoDto> Added, IReadOnlyList<UploadError> Errors);

/// <summary>Avvio dell'allineamento automatico.</summary>
public sealed record AlignRequest
{
    /// <summary>Foto da allineare; assente = tutte le non allineate (o tutte con <see cref="Realign"/>).</summary>
    public List<string>? PhotoIds { get; init; }

    /// <summary>Vero per riallineare anche le foto già allineate (senza <see cref="PhotoIds"/>).</summary>
    public bool? Realign { get; init; }
}

/// <summary>Allineamento manuale.</summary>
public sealed record ManualAlignRequest
{
    /// <summary>Coppie pixel della foto ↔ punto del pannello (almeno 4, consigliate 6).</summary>
    public List<PhotoManualPoint>? Points { get; init; }
}

/// <summary>Esito di una foto nel risultato del lavoro di allineamento.</summary>
public sealed record AlignJobPhoto(string Id, string Status, string Method, string? Message, PhotoAlignmentQuality? Quality);

/// <summary>Risultato del lavoro di allineamento.</summary>
public sealed record AlignJobResult(IReadOnlyList<AlignJobPhoto> Photos, double Seconds);

/// <summary>Una foto che vede (o potrebbe vedere) la presa.</summary>
public sealed record HoldPhotoDto(
    string PhotoId, string OriginalName, double[] HoldRectPx, double InsideImageFraction, bool InFront, bool Visible,
    double ViewCos, double MmPerPx, double DistanceMm, double? AlignmentErrorMm);

/// <summary>Foto allineate rispetto a una presa, le migliori prima.</summary>
public sealed record HoldPhotosResponse(int HoldId, IReadOnlyList<HoldPhotoDto> Photos);

/// <summary>
/// Riporto per il browser (zona, colore o forma). <c>State</c>: per zona e colore <c>applicato</c> o
/// <c>daRiapplicare</c> (calcolato su una ricostruzione precedente); per la forma <c>applicata</c>,
/// <c>nonApplicata</c> (la ricostruzione non l'ha potuta applicare: vedi <c>Metrics</c>) o <c>daRigenerare</c> (serve
/// "Rigenera la presa").
/// </summary>
public sealed record TransferDto(
    string Id, string Kind, string PhotoId, IReadOnlyList<double[]> ContourPx, PhotoCamera Camera, DateTimeOffset CreatedAt, string State,
    string? Zone, string? Scope, int[]? ColorSrgb, string? ColorSource, SampledColor? Sampled, double? MinCos,
    string? Shape, double? EdgeMarginMm, TransferApplication? Result, PhotoShapeMetrics? Metrics);

/// <summary>Riporti di una presa.</summary>
/// <param name="HoldId">Presa.</param>
/// <param name="ReconFingerprint">Impronta della ricostruzione attuale.</param>
/// <param name="GlossyEnabled">Prese lucide attive (servono ai riporti di zona).</param>
/// <param name="Items">Riporti in ordine di creazione.</param>
/// <param name="ToReapply">Riporti di zona e colore da riapplicare.</param>
/// <param name="StaleColors">Riporti di colore su una selezione da riapplicare (bloccano l'export).</param>
/// <param name="ShapesPending">Vero se le forme attuali differiscono da quelle dell'ultima ricostruzione.</param>
public sealed record TransferListResponse(
    int HoldId, string? ReconFingerprint, bool GlossyEnabled, IReadOnlyList<TransferDto> Items, IReadOnlyList<string> ToReapply,
    IReadOnlyList<string> StaleColors, bool ShapesPending);

/// <summary>Riporto aggiunto.</summary>
public sealed record TransferAddedResponse(TransferDto Item, bool ZonesUpdated, TransferListResponse List);

/// <summary>Riporto eliminato.</summary>
public sealed record TransferDeletedResponse(bool ZonesUpdated, TransferListResponse List);

/// <summary>Richiesta di "riapplica i riporti dalla foto".</summary>
public sealed record ReapplyRequest
{
    /// <summary>Vero per usare la camera dell'allineamento attuale delle foto (anche per le forme: messa a punto da applicare).</summary>
    public bool? UpdateCameras { get; init; }

    /// <summary>
    /// Zone di partenza dei riporti di zona: <c>auto</c> (predefinito: zone attuali se valide e non dei riporti, altrimenti
    /// quelle registrate per questa ricostruzione, altrimenti la proposta automatica se prima la partenza non era tutto
    /// grip, altrimenti tutto grip), <c>grip</c> o <c>proposta</c>.
    /// </summary>
    public string? ZonesBase { get; init; }
}

/// <summary>Esito di "riapplica".</summary>
public sealed record ReapplyResponse(TransferReapplyResult Result, TransferListResponse List);

/// <summary>Materiale dell'aspetto finale.</summary>
/// <param name="Id">Valore in <c>triangleMaterial</c>: 0 grip, 1 lucido, ≥ 2 colore dalla foto su una selezione.</param>
/// <param name="Name">Nome del materiale nel GLB esportato.</param>
/// <param name="BaseColorLinear">Colore lineare (<c>baseColorFactor</c>).</param>
/// <param name="BaseColorSrgb">Lo stesso in sRGB 0–255.</param>
/// <param name="Roughness"><c>roughnessFactor</c>.</param>
public sealed record AppearanceMaterialDto(int Id, string Name, double[] BaseColorLinear, int[] BaseColorSrgb, double Roughness);

/// <summary>Aspetto finale (come nell'export) di una presa ricostruita.</summary>
/// <param name="ReconFingerprint">Impronta della ricostruzione.</param>
/// <param name="TriangleCount">Triangoli (= triangoli di <c>view.glb</c>, stesso ordine).</param>
/// <param name="ZonesUsed">Vero se le zone grip e lucido sono in uso.</param>
/// <param name="Materials">Materiali.</param>
/// <param name="TriangleMaterial">Materiale per triangolo; <c>null</c> = tutto il primo materiale.</param>
/// <param name="AppearanceKey">Chiave dell'aspetto: va registrata con l'anteprima (la calcola il server al salvataggio).</param>
/// <param name="StaleColorTransfers">Riporti di colore da riapplicare (non inclusi).</param>
/// <param name="IgnoredColorTransfers">Riporti di colore senza effetto (zona assente).</param>
public sealed record AppearanceResponse(
    string? ReconFingerprint, int TriangleCount, bool ZonesUsed, IReadOnlyList<AppearanceMaterialDto> Materials, int[]? TriangleMaterial,
    string AppearanceKey, IReadOnlyList<string> StaleColorTransfers, IReadOnlyList<string> IgnoredColorTransfers);
