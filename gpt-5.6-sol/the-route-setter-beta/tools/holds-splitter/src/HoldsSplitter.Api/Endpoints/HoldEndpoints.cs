using System.Globalization;
using System.Text.Json;
using HoldsSplitter.Api.Jobs;
using HoldsSplitter.Api.Sessions;
using HoldsSplitter.Core;
using HoldsSplitter.Core.Export;
using HoldsSplitter.Core.Holds;
using HoldsSplitter.Core.Reconstruction;
using HoldsSplitter.Core.Regions;
using HoldsSplitter.Core.Sessions;
using HoldsSplitter.Core.Zones;
using Microsoft.Extensions.Options;

namespace HoldsSplitter.Api.Endpoints;

/// <summary>
/// Estrazione e ricostruzione, prese, ritocchi, modello del visualizzatore, anteprime ed export (§6.7–§6.10, §9.2).
/// Estrazione, ricostruzione ed export sono lavori del gestore unico, con avanzamento e annullamento.
/// </summary>
public static class HoldEndpoints
{
    /// <summary>Tipo del lavoro "conferma e dividi" (estrazione e ricostruzione).</summary>
    public const string ExtractionJobKind = "extraction";

    /// <summary>Tipo del lavoro di ricostruzione di una presa.</summary>
    public const string ReconstructionJobKind = "reconstruction";

    /// <summary>Tipo del lavoro di export.</summary>
    public const string ExportJobKind = "export";

    /// <summary>Pesi degli stadi di "conferma e dividi".</summary>
    public static readonly IReadOnlyDictionary<string, (double Start, double End)> ExtractionWeights = new Dictionary<string, (double Start, double End)>
    {
        ["estrazione"] = (0.00, 0.30),
        ["ricostruzione"] = (0.30, 1.00),
    };

    /// <summary>Pesi della ricostruzione di una presa.</summary>
    public static readonly IReadOnlyDictionary<string, (double Start, double End)> ReconstructionWeights = new Dictionary<string, (double Start, double End)>
    {
        ["ricostruzione"] = (0.00, 1.00),
    };

    /// <summary>Pesi dell'export.</summary>
    public static readonly IReadOnlyDictionary<string, (double Start, double End)> ExportWeights = new Dictionary<string, (double Start, double End)>
    {
        ["export"] = (0.00, 1.00),
    };

    /// <summary>Registra gli endpoint.</summary>
    public static void Map(WebApplication app)
    {
        app.MapPost("/api/sessions/{id}/extract", StartExtraction);
        app.MapGet("/api/sessions/{id}/holds", (string id, SessionService sessions) =>
        {
            var session = sessions.OpenForRead(id);
            return Results.Ok(HoldCatalog.List(session.Directory, ReadRegions(session), session.Document.User.HasGlossyHolds));
        });
        app.MapGet("/api/sessions/{id}/holds/{hid:int}", Detail);
        app.MapGet("/api/sessions/{id}/holds/{hid:int}/model", Model);
        app.MapPatch("/api/sessions/{id}/holds/{hid:int}", Patch);
        app.MapPost("/api/sessions/{id}/holds/{hid:int}/rebuild", StartRebuild);
        app.MapGet("/api/sessions/{id}/holds/{hid:int}/preview", GetPreview);
        app.MapPut("/api/sessions/{id}/holds/{hid:int}/preview", PutPreview);
        app.MapPost("/api/sessions/{id}/export", StartExport);
        app.MapGet("/api/sessions/{id}/export", (string id, SessionService sessions) =>
        {
            var session = sessions.OpenForRead(id);
            var document = JsonFiles.ReadIfExists<ExportDocument>(Path.Combine(session.Directory, "export.json")) ?? new ExportDocument();
            return Results.Ok(document);
        });
    }

    /// <summary>Regioni attuali della sessione; 409 se l'analisi non è completata.</summary>
    public static RegionsDocument ReadRegions(Session session)
    {
        var state = session.GetStage(Stages.Analysis).State;
        var path = Path.Combine(session.AnalysisDirectory, RegionWorkspace.RegionsFile);
        if (state is not (StageState.Completed or StageState.Stale) || !File.Exists(path))
        {
            throw new ApiException(StatusCodes.Status409Conflict, "L'analisi della sessione non è completata: eseguila prima.");
        }

        return JsonFiles.Read<RegionsDocument>(path);
    }

    private static IResult StartExtraction(string id, ExtractRequest? request, SessionService sessions, JobManager jobs, IReconstructionWorker worker, IOptions<HoldsSplitterOptions> options)
    {
        lock (sessions.Gate)
        {
            var directory = sessions.ResolveDirectory(id);
            var session = SessionStore.Open(directory, markInterrupted: false);
            if (!File.Exists(session.Document.Source.Path))
            {
                throw new ApiException(StatusCodes.Status409Conflict, $"Il file sorgente non esiste più: {session.Document.Source.Path}");
            }

            var regions = ReadRegions(session);
            IReadOnlyCollection<int>? ids = null;
            if (request?.Ids is { } requested)
            {
                ids = requested.Distinct().ToList();
                var missing = ids.Where(hid => regions.Regions.All(region => region.Id != hid)).ToList();
                if (ids.Count == 0 || missing.Count > 0)
                {
                    throw new ApiException(StatusCodes.Status422UnprocessableEntity,
                        missing.Count > 0 ? $"Regioni inesistenti: {string.Join(", ", missing)}." : "Indica almeno una regione.");
                }
            }

            if (regions.Regions.Count == 0)
            {
                throw new ApiException(StatusCodes.Status409Conflict, "Non ci sono regioni da dividere.");
            }

            var force = request?.Force ?? false;
            var timeout = TimeSpan.FromMinutes(Math.Max(0.1, options.Value.ReconstructionTimeoutMinutes));
            var parallelism = Math.Max(1, options.Value.MaxParallelReconstructions);
            var started = jobs.TryStart(ExtractionJobKind, session.Document.Id, $"Estrazione e ricostruzione di «{session.Document.Name}»", ExtractionWeights, async context =>
            {
                var result = await SessionPipeline.ExtractAndReconstructAsync(
                    SessionStore.Open(directory, markInterrupted: false), ids, force, worker, timeout, parallelism, context.Progress, context.CancellationToken).ConfigureAwait(false);
                context.SetResult(result);
            }, out var job);
            return JobStarted(started, job);
        }
    }

    private static IResult StartRebuild(string id, int hid, SessionService sessions, JobManager jobs, IReconstructionWorker worker, IOptions<HoldsSplitterOptions> options)
    {
        lock (sessions.Gate)
        {
            var session = sessions.OpenForRead(id);
            var regions = ReadRegions(session);
            var hold = ReadHold(session, hid);
            var region = regions.Regions.FirstOrDefault(item => item.Id == hid)
                ?? throw new ApiException(StatusCodes.Status409Conflict, "La regione di questa presa è stata eliminata o modificata: torna all'identificazione.");
            if (region.Fingerprint != hold.MaskFingerprint)
            {
                throw new ApiException(StatusCodes.Status409Conflict, "La regione è cambiata dopo l'estrazione: usa \"conferma e dividi\" per estrarla di nuovo.");
            }

            if (hold.Status == HoldStatus.Discarded)
            {
                throw new ApiException(StatusCodes.Status409Conflict, "La presa è scartata: cambia lo stato prima di ricostruirla.");
            }

            var directory = session.Directory;
            var timeout = TimeSpan.FromMinutes(Math.Max(0.1, options.Value.ReconstructionTimeoutMinutes));
            var started = jobs.TryStart(ReconstructionJobKind, session.Document.Id, $"Ricostruzione di «{hold.Name}»", ReconstructionWeights, async context =>
            {
                var (outcomes, skipped) = await SessionPipeline.ReconstructAsync(
                    SessionStore.Open(directory, markInterrupted: false), [hid], worker, timeout, 1, context.Progress, context.CancellationToken).ConfigureAwait(false);
                if (outcomes.Count == 0)
                {
                    throw new InvalidOperationException($"Presa non ricostruita: {string.Join("; ", skipped)}");
                }

                context.SetResult(new ExtractAndReconstructResult([], [hid], outcomes.GroupBy(outcome => outcome.Status).ToDictionary(group => group.Key, group => group.Count()), skipped));
            }, out var job);
            return JobStarted(started, job);
        }
    }

    private static IResult StartExport(string id, ExportRequest? request, SessionService sessions, JobManager jobs)
    {
        var target = FileSystemEndpoints.NormalizeLocalPath(request?.TargetDirectory);
        lock (sessions.Gate)
        {
            var session = sessions.OpenForRead(id);
            ReadRegions(session);
            if (File.Exists(target))
            {
                throw new ApiException(StatusCodes.Status400BadRequest, $"La destinazione è un file, non una cartella: {target}");
            }

            if (!Directory.Exists(target))
            {
                // Si crea al più l'ultima cartella del percorso, sotto una cartella esistente.
                var parent = Path.GetDirectoryName(target);
                if (parent is null || !Directory.Exists(parent))
                {
                    throw new ApiException(StatusCodes.Status404NotFound, $"La cartella superiore della destinazione non esiste: {parent}");
                }
            }

            var includeToReview = request?.IncludeToReview ?? false;
            var directory = session.Directory;
            var started = jobs.TryStart(ExportJobKind, session.Document.Id, $"Export di «{session.Document.Name}»", ExportWeights, context =>
            {
                var result = SessionPipeline.Export(SessionStore.Open(directory, markInterrupted: false), target, includeToReview, context.Progress, context.CancellationToken);
                context.SetResult(new ExportJobResult(target, result.Exported, result.Skipped, HoldExporter.RestartMessage));
                return Task.CompletedTask;
            }, out var job);
            return JobStarted(started, job);
        }
    }

    private static IResult Detail(string id, int hid, SessionService sessions)
    {
        var session = sessions.OpenForRead(id);
        var regions = ReadRegions(session);
        var hold = ReadHold(session, hid);
        var region = regions.Regions.FirstOrDefault(item => item.Id == hid);
        var directory = HoldCatalog.HoldDirectory(session.Directory, hid);
        var summary = region is not null ? HoldCatalog.Describe(session.Directory, region, session.Document.User.HasGlossyHolds) : null;
        JsonElement? metrics = null;
        var metricsPath = Path.Combine(directory, HoldDocument.FileNames.Metrics);
        if (File.Exists(metricsPath))
        {
            using var stream = File.OpenRead(metricsPath);
            metrics = JsonDocument.Parse(stream).RootElement.Clone();
        }

        return Results.Ok(new HoldDetailResponse(summary, region is not null, hold.RawBoundsMm, hold.VertexCount, hold.TriangleCount, hold.OriginPanelMm, metrics));
    }

    private static IResult Model(string id, int hid, SessionService sessions, HttpContext http)
    {
        var session = sessions.OpenForRead(id);
        ReadHold(session, hid);
        var directory = HoldCatalog.HoldDirectory(session.Directory, hid);
        string? path;
        lock (sessions.Gate)
        {
            path = HoldCatalog.EnsureView(directory);
        }

        if (path is null)
        {
            throw new ApiException(StatusCodes.Status404NotFound, "La presa non è ancora ricostruita.");
        }

        http.Response.Headers.CacheControl = "no-cache";
        return Results.Bytes(SafeFile.ReadAllBytesShared(path), "model/gltf-binary");
    }

    private static IResult Patch(string id, int hid, HoldPatch? patch, SessionService sessions)
    {
        if (patch is null)
        {
            throw new ApiException(StatusCodes.Status400BadRequest, "Il corpo della richiesta deve essere un oggetto JSON.");
        }

        lock (sessions.Gate)
        {
            sessions.EnsureNotBusy(id);
            var session = sessions.OpenForRead(id);
            var regions = ReadRegions(session);
            ReadHold(session, hid);
            try
            {
                HoldCatalog.ApplyPatch(HoldCatalog.HoldDirectory(session.Directory, hid), patch, session.Document.User.HasGlossyHolds);
            }
            catch (ArgumentException exception)
            {
                throw new ApiException(StatusCodes.Status422UnprocessableEntity, exception.Message);
            }

            if (patch.Status is not null)
            {
                // Lo stato cambia l'insieme delle prese da esportare.
                session.InvalidateAfter(Stages.Reconstruction);
            }

            var region = regions.Regions.FirstOrDefault(item => item.Id == hid);
            return Results.Ok(region is not null ? HoldCatalog.Describe(session.Directory, region, session.Document.User.HasGlossyHolds) : null);
        }
    }

    private static IResult GetPreview(string id, int hid, SessionService sessions, HttpContext http)
    {
        var session = sessions.OpenForRead(id);
        var hold = ReadHold(session, hid);
        var directory = HoldCatalog.HoldDirectory(session.Directory, hid);
        var path = Path.Combine(directory, HoldDocument.FileNames.Preview);
        if (!File.Exists(path) || !hold.HasCurrentPreview(directory, HoldsSplitter.Core.Photos.PhotoTransfers.AppearanceKey(directory, session.Document.User.HasGlossyHolds)))
        {
            throw new ApiException(StatusCodes.Status404NotFound, "Anteprima non disponibile per la ricostruzione attuale.");
        }

        http.Response.Headers.CacheControl = "no-cache";
        return Results.Bytes(SafeFile.ReadAllBytesShared(path), "image/png");
    }

    private static async Task<IResult> PutPreview(string id, int hid, HttpRequest http, SessionService sessions)
    {
        if (http.ContentLength is > PreviewLimit)
        {
            throw new ApiException(StatusCodes.Status413PayloadTooLarge, "Anteprima troppo grande.");
        }

        using var buffer = new MemoryStream();
        await http.Body.CopyToAsync(buffer).ConfigureAwait(false);
        if (buffer.Length > PreviewLimit)
        {
            throw new ApiException(StatusCodes.Status413PayloadTooLarge, "Anteprima troppo grande.");
        }

        lock (sessions.Gate)
        {
            sessions.EnsureNotBusy(id);
            var session = sessions.OpenForRead(id);
            ReadHold(session, hid);
            try
            {
                var check = HoldCatalog.SavePreview(HoldCatalog.HoldDirectory(session.Directory, hid), buffer.ToArray(), session.Document.User.HasGlossyHolds);
                return Results.Ok(new PreviewResponse(true, Math.Round(check.TransparentFraction, 4)));
            }
            catch (ArgumentException exception)
            {
                throw new ApiException(StatusCodes.Status422UnprocessableEntity, exception.Message);
            }
            catch (InvalidOperationException exception)
            {
                throw new ApiException(StatusCodes.Status409Conflict, exception.Message);
            }
        }
    }

    private const long PreviewLimit = Core.Imaging.PreviewValidator.MaxBytes;

    /// <summary>Documento di una presa estratta; 404 se non c'è.</summary>
    public static HoldDocument ReadHold(Session session, int hid)
    {
        var path = Path.Combine(HoldCatalog.HoldDirectory(session.Directory, hid), HoldDocument.FileNames.Hold);
        if (hid <= 0 || !File.Exists(path))
        {
            throw new ApiException(StatusCodes.Status404NotFound, $"Presa {hid.ToString(CultureInfo.InvariantCulture)} non trovata: non è ancora stata estratta.");
        }

        return JsonFiles.Read<HoldDocument>(path);
    }

    /// <summary>Risposta all'avvio di un lavoro: 202 con il lavoro, 409 se ce n'è già uno.</summary>
    public static IResult JobStarted(bool started, JobInfo job) => started
        ? Results.Json(new JobResponse(job), statusCode: StatusCodes.Status202Accepted)
        : Results.Json(new ApiError($"È già in corso un lavoro: {job.Description}. Attendi la fine o annullalo."), statusCode: StatusCodes.Status409Conflict);
}
