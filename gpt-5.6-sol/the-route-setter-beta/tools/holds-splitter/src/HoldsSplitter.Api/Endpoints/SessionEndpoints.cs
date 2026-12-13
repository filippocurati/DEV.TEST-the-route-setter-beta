using System.Globalization;
using System.Text.Json;
using System.Text.Json.Nodes;
using HoldsSplitter.Api.Jobs;
using HoldsSplitter.Api.Sessions;
using HoldsSplitter.Core;
using HoldsSplitter.Core.Glb;
using HoldsSplitter.Core.Panel;
using HoldsSplitter.Core.Regions;
using HoldsSplitter.Core.Sessions;

namespace HoldsSplitter.Api.Endpoints;

/// <summary>
/// Sessioni (§7, §9.2): elenco, creazione, stato, modifica delle impostazioni, eliminazione, avvio dell'analisi.
/// </summary>
public static class SessionEndpoints
{
    /// <summary>Tipo del lavoro di analisi.</summary>
    public const string AnalysisJobKind = "analysis";

    /// <summary>Pesi degli stadi dell'analisi nella frazione complessiva del lavoro.</summary>
    public static readonly IReadOnlyDictionary<string, (double Start, double End)> AnalysisWeights = new Dictionary<string, (double Start, double End)>
    {
        ["pannello"] = (0.00, 0.15),
        ["raster"] = (0.15, 0.85),
        ["immagini"] = (0.85, 0.92),
        ["regioni"] = (0.92, 1.00),
    };

    /// <summary>Registra gli endpoint.</summary>
    public static void Map(WebApplication app)
    {
        app.MapGet("/api/sessions", (SessionService sessions, JobManager jobs) => Results.Ok(List(sessions, jobs)));
        app.MapPost("/api/sessions", Create);
        app.MapGet("/api/sessions/{id}", (string id, SessionService sessions, JobManager jobs) =>
            Results.Ok(Detail(sessions, jobs, sessions.OpenForRead(id))));
        app.MapPatch("/api/sessions/{id}", Patch);
        app.MapDelete("/api/sessions/{id}", (string id, SessionService sessions) =>
        {
            lock (sessions.Gate)
            {
                var directory = sessions.ResolveDirectory(id);
                sessions.EnsureNotBusy(id);
                SessionStore.Delete(sessions.SessionsRoot, directory);
            }

            sessions.Forget(id);
            return Results.NoContent();
        });
        app.MapPost("/api/sessions/{id}/analyze", (string id, SessionService sessions, JobManager jobs) =>
        {
            lock (sessions.Gate)
            {
                return StartAnalysis(sessions, jobs, id);
            }
        });
    }

    /// <summary>
    /// Avvia l'analisi di una sessione come lavoro unico: 202 con il lavoro, 409 se un altro lavoro è in corso.
    /// Da chiamare con il lucchetto delle sessioni.
    /// </summary>
    public static IResult StartAnalysis(SessionService sessions, JobManager jobs, string id) =>
        TryStartAnalysis(sessions, jobs, id, out var job)
            ? Results.Json(new JobResponse(job), statusCode: StatusCodes.Status202Accepted)
            : Results.Json(new ApiError($"È già in corso un lavoro: {job.Description}. Attendi la fine o annullalo."), statusCode: StatusCodes.Status409Conflict);

    /// <summary>
    /// Avvia l'analisi; falso se un altro lavoro è in corso (in <paramref name="job"/> c'è quello). Da chiamare con il lucchetto delle sessioni.
    /// </summary>
    public static bool TryStartAnalysis(SessionService sessions, JobManager jobs, string id, out JobInfo job)
    {
        var directory = sessions.ResolveDirectory(id);
        var session = SessionStore.Open(directory, markInterrupted: false);
        if (!File.Exists(session.Document.Source.Path))
        {
            throw new ApiException(StatusCodes.Status409Conflict, $"Il file sorgente non esiste più: {session.Document.Source.Path}");
        }

        var started = jobs.TryStart(AnalysisJobKind, session.Document.Id, $"Analisi di «{session.Document.Name}»", AnalysisWeights, context =>
        {
            try
            {
                SessionPipeline.Analyze(SessionStore.Open(directory, markInterrupted: false), context.Progress, context.CancellationToken);
            }
            finally
            {
                sessions.Forget(id);
            }

            return Task.CompletedTask;
        }, out job);
        if (started)
        {
            sessions.Forget(id);
        }

        return started;
    }

    /// <summary>Elenco delle sessioni sotto la radice, dalla più recente.</summary>
    public static IReadOnlyList<SessionSummary> List(SessionService sessions, JobManager jobs) =>
        SessionStore.List(sessions.SessionsRoot).Select(document =>
        {
            int? regions = null;
            if (document.Stages.TryGetValue(Stages.Analysis, out var analysis) && analysis.State is StageState.Completed or StageState.Stale)
            {
                try
                {
                    regions = JsonFiles.ReadIfExists<RegionsDocument>(Path.Combine(sessions.SessionsRoot, document.Id, "analysis", RegionWorkspace.RegionsFile))?.Regions.Count;
                }
                catch (Exception exception) when (exception is IOException or InvalidDataException)
                {
                    regions = null;
                }
            }

            return new SessionSummary(document.Id, document.Name, document.CreatedAt, document.UpdatedAt, document.Stages, regions,
                document.User.ExpectedHolds, document.Source.Path, jobs.IsRunningOn(document.Id));
        }).ToList();

    /// <summary>Stato di una sessione con i dati dell'analisi, se completata.</summary>
    public static SessionDetail Detail(SessionService sessions, JobManager jobs, Session session)
    {
        AnalysisInfo? analysis = null;
        var state = session.GetStage(Stages.Analysis).State;
        var panelPath = Path.Combine(session.AnalysisDirectory, "panel.json");
        var regionsPath = Path.Combine(session.AnalysisDirectory, RegionWorkspace.RegionsFile);
        if (state is StageState.Completed or StageState.Stale && File.Exists(panelPath) && File.Exists(regionsPath))
        {
            var panel = JsonFiles.Read<PanelDocument>(panelPath);
            var regions = JsonFiles.Read<RegionsDocument>(regionsPath);
            var (depth, operation) = RegionWorkspace.ReadUndoInfo(session.AnalysisDirectory);
            // labels-preview.png si genera alla richiesta: è disponibile quando ci sono le etichette.
            var files = AnalysisEndpoints.AllowedFiles.Keys.Where(name => File.Exists(Path.Combine(session.AnalysisDirectory,
                name == RegionWorkspace.PreviewFile ? RegionWorkspace.LabelsFile : name))).ToList();
            analysis = new AnalysisInfo(panel.RasterWidth, panel.RasterHeight, panel.CellMm, regions.Revision, depth, operation, files);
        }

        return new SessionDetail(session.Document, session.Warnings, jobs.IsRunningOn(session.Document.Id), analysis);
    }

    private static IResult Create(CreateSessionRequest request, SessionService sessions, JobManager jobs)
    {
        var name = request.Name?.Trim();
        if (string.IsNullOrEmpty(name) || name.Length > 100)
        {
            throw new ApiException(StatusCodes.Status400BadRequest, "Indica un nome per la sessione (al più 100 caratteri).");
        }

        ValidateSides(request.PanelLongMm, request.PanelShortMm);
        if (request.ExpectedHolds is < 1 or > 1000)
        {
            throw new ApiException(StatusCodes.Status400BadRequest, "Il numero di prese atteso deve essere tra 1 e 1000.");
        }

        var source = FileSystemEndpoints.NormalizeLocalPath(request.SourcePath);
        if (!string.Equals(Path.GetExtension(source), ".glb", StringComparison.OrdinalIgnoreCase) || !File.Exists(source))
        {
            throw new ApiException(StatusCodes.Status400BadRequest, $"Il file sorgente non esiste o non è un .glb: {source}");
        }

        var defaults = new RegionParameters();
        var regions = new RegionParameters
        {
            MinHeightMm = Positive(request.MinHeightMm, defaults.MinHeightMm, "La sporgenza minima"),
            MinAreaMm2 = Positive(request.MinAreaMm2, defaults.MinAreaMm2, "L'area minima"),
            OpeningMm = request.OpeningMm is { } opening && opening >= 0 ? opening : defaults.OpeningMm,
        };
        var analyzeRequest = new AnalyzeRequest
        {
            SourcePath = source,
            Name = name,
            PanelLongMm = request.PanelLongMm,
            PanelShortMm = request.PanelShortMm,
            ExpectedHolds = request.ExpectedHolds,
            HasGlossyHolds = request.HasGlossyHolds,
            Regions = regions,
            CellMm = request.CellMm is { } cell ? ValidateCell(cell) : 0.5,
            AutoCellSize = request.CellMm is null,
            ScaleFrom = request.ScaleFrom ?? ScaleSide.Long,
        };

        lock (sessions.Gate)
        {
            Session session;
            try
            {
                session = SessionPipeline.Create(analyzeRequest, sessions.SessionsRoot);
            }
            catch (InvalidOperationException exception)
            {
                throw new ApiException(StatusCodes.Status409Conflict, exception.Message);
            }
            catch (Exception exception) when (exception is GlbFormatException or InvalidDataException or NotSupportedException or EndOfStreamException)
            {
                throw new ApiException(StatusCodes.Status422UnprocessableEntity, exception.Message);
            }

            JobInfo? job = null;
            string? warning = null;
            if (request.Analyze)
            {
                if (TryStartAnalysis(sessions, jobs, session.Document.Id, out var started))
                {
                    job = started;
                }
                else
                {
                    warning = "La sessione è stata creata ma l'analisi non è partita perché è in corso un altro lavoro: avviala dalla sessione.";
                }
            }

            var detail = Detail(sessions, jobs, SessionStore.Open(session.Directory, markInterrupted: false));
            return Results.Json(new CreateSessionResponse(detail, job, warning), statusCode: StatusCodes.Status201Created);
        }
    }

    private static async Task<IResult> Patch(string id, HttpRequest http, SessionService sessions, JobManager jobs)
    {
        JsonObject body;
        try
        {
            body = await JsonNode.ParseAsync(http.Body).ConfigureAwait(false) as JsonObject
                ?? throw new ApiException(StatusCodes.Status400BadRequest, "Il corpo della richiesta deve essere un oggetto JSON.");
        }
        catch (JsonException)
        {
            throw new ApiException(StatusCodes.Status400BadRequest, "Il corpo della richiesta non è un JSON valido.");
        }

        lock (sessions.Gate)
        {
            var directory = sessions.ResolveDirectory(id);
            sessions.EnsureNotBusy(id);
            var session = SessionStore.Open(directory, markInterrupted: false);
            var document = session.Document;
            var analysisChanged = false;
            var glossyChanged = false;
            foreach (var (key, value) in body)
            {
                switch (key)
                {
                    case "name":
                        var name = ReadString(value)?.Trim();
                        if (string.IsNullOrEmpty(name) || name.Length > 100)
                        {
                            throw new ApiException(StatusCodes.Status400BadRequest, "Il nome non può essere vuoto (al più 100 caratteri).");
                        }

                        document.Name = name;
                        break;
                    case "hasGlossyHolds":
                        // Modificabile in qualsiasi momento senza rifare l'elaborazione (§3).
                        var glossy = ReadBool(value, key);
                        glossyChanged |= glossy != document.User.HasGlossyHolds;
                        document.User.HasGlossyHolds = glossy;
                        break;
                    case "expectedHolds":
                        var expected = value is null ? (int?)null : ReadInt(value, key);
                        if (expected is < 1 or > 1000)
                        {
                            throw new ApiException(StatusCodes.Status400BadRequest, "Il numero di prese atteso deve essere tra 1 e 1000.");
                        }

                        document.User.ExpectedHolds = expected;
                        RegionWorkspace.UpdateExpectedHolds(session.AnalysisDirectory, expected);
                        break;
                    case "panelLongMm":
                        document.User.PanelLongMm = ReadDouble(value, key);
                        analysisChanged = true;
                        break;
                    case "panelShortMm":
                        document.User.PanelShortMm = ReadDouble(value, key);
                        analysisChanged = true;
                        break;
                    case "scaleFrom":
                        document.Parameters.ScaleFrom = ReadScaleSide(value);
                        analysisChanged = true;
                        break;
                    case "cellMm":
                        document.Parameters.CellMm = value is null ? 0.5 : ValidateCell(ReadDouble(value, key));
                        document.Parameters.AutoCellSize = value is null;
                        analysisChanged = true;
                        break;
                    default:
                        throw new ApiException(StatusCodes.Status400BadRequest, $"Impostazione non modificabile: {key}.");
                }
            }

            ValidateSides(document.User.PanelLongMm, document.User.PanelShortMm);
            session.Save();
            if (analysisChanged)
            {
                session.MarkStale(Stages.Analysis, "Impostazioni del pannello cambiate: riesegui l'analisi.");
            }
            else if (glossyChanged)
            {
                // Le zone salvate restano su disco; cambia solo ciò che l'export scriverebbe (§3, §6.9).
                session.InvalidateAfter(Stages.Reconstruction);
            }

            sessions.Forget(id);
            return Results.Ok(Detail(sessions, jobs, SessionStore.Open(directory, markInterrupted: false)));
        }
    }

    /// <summary>Legge il lato per la scala: <c>long</c> o <c>short</c>.</summary>
    public static ScaleSide ReadScaleSide(JsonNode? value) =>
        ReadString(value) switch
        {
            "long" => ScaleSide.Long,
            "short" => ScaleSide.Short,
            _ => throw new ApiException(StatusCodes.Status400BadRequest, "Il lato per la scala deve essere 'long' o 'short'."),
        };

    private static void ValidateSides(double longMm, double shortMm)
    {
        if (!(longMm > 0) || !(shortMm > 0) || longMm > 20000 || double.IsInfinity(longMm))
        {
            throw new ApiException(StatusCodes.Status400BadRequest, "I lati del pannello devono essere positivi (in mm).");
        }

        if (shortMm > longMm)
        {
            throw new ApiException(StatusCodes.Status400BadRequest, "Il lato corto non può essere maggiore del lato lungo.");
        }
    }

    private static double ValidateCell(double cell) => cell is >= 0.1 and <= 10
        ? cell
        : throw new ApiException(StatusCodes.Status400BadRequest, "Il lato della cella deve essere tra 0,1 e 10 mm.");

    private static double Positive(double? value, double fallback, string what) => value switch
    {
        null => fallback,
        > 0 and < 1e6 => value.Value,
        _ => throw new ApiException(StatusCodes.Status400BadRequest, $"{what} deve essere positiva."),
    };

    private static string? ReadString(JsonNode? value) => value is JsonValue json && json.TryGetValue<string>(out var result) ? result : null;

    private static bool ReadBool(JsonNode? value, string key) => value is JsonValue json && json.TryGetValue<bool>(out var result)
        ? result
        : throw new ApiException(StatusCodes.Status400BadRequest, $"Valore non valido per {key}.");

    private static int ReadInt(JsonNode? value, string key) => value is JsonValue json && json.TryGetValue<int>(out var result)
        ? result
        : throw new ApiException(StatusCodes.Status400BadRequest, $"Valore non valido per {key}.");

    private static double ReadDouble(JsonNode? value, string key) => value is JsonValue json && json.TryGetValue<double>(out var result) && double.IsFinite(result)
        ? result
        : throw new ApiException(StatusCodes.Status400BadRequest, string.Format(CultureInfo.InvariantCulture, "Valore non valido per {0}.", key));
}
