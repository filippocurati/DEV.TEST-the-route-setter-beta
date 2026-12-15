using HoldsSplitter.Api.Jobs;
using HoldsSplitter.Api.Sessions;
using HoldsSplitter.Core;
using HoldsSplitter.Core.Panel;
using HoldsSplitter.Core.Regions;
using HoldsSplitter.Core.Sessions;

namespace HoldsSplitter.Api.Endpoints;

/// <summary>
/// File di analisi, correzione del pannello e operazioni sulle regioni (§6.2, §6.3, §6.6, §9.2).
/// </summary>
public static class AnalysisEndpoints
{
    /// <summary>Numero massimo di punti di una spezzata o di un poligono.</summary>
    public const int MaxPoints = 5000;

    /// <summary>
    /// Elenco chiuso dei file di analisi serviti, con il tipo di contenuto: nessun altro nome è accettato.
    /// </summary>
    public static readonly IReadOnlyDictionary<string, string> AllowedFiles = new Dictionary<string, string>(StringComparer.Ordinal)
    {
        ["panel.json"] = "application/json",
        ["regions.json"] = "application/json",
        ["orthophoto.png"] = "image/png",
        ["hillshade.png"] = "image/png",
        ["labels-preview.png"] = "image/png",
        [RegionWorkspace.LabelsFile] = "application/octet-stream",
    };

    /// <summary>Registra gli endpoint.</summary>
    public static void Map(WebApplication app)
    {
        app.MapGet("/api/sessions/{id}/analysis/{file}", (string id, string file, SessionService sessions, HttpContext http) =>
        {
            if (!AllowedFiles.TryGetValue(file, out var contentType))
            {
                throw new ApiException(StatusCodes.Status404NotFound, "File di analisi non disponibile.");
            }

            var path = Path.Combine(sessions.ResolveDirectory(id), "analysis", file);
            if (file == RegionWorkspace.PreviewFile)
            {
                // Dopo le modifiche manuali l'immagine delle regioni numerate si rigenera solo quando viene chiesta.
                lock (sessions.Gate)
                {
                    path = sessions.Workspace(sessions.OpenForRead(id)).EnsurePreview();
                }
            }

            if (!File.Exists(path))
            {
                throw new ApiException(StatusCodes.Status404NotFound, $"Il file {file} non c'è ancora: esegui l'analisi.");
            }

            // Letto tutto in memoria con condivisione completa: il browser non tiene aperto il file mentre
            // un'operazione sulle regioni lo sostituisce.
            http.Response.Headers.CacheControl = "no-cache";
            return Results.Bytes(SafeFile.ReadAllBytesShared(path), contentType);
        });

        app.MapPost("/api/sessions/{id}/panel", (string id, PanelCorrectionRequest request, SessionService sessions, JobManager jobs) =>
        {
            lock (sessions.Gate)
            {
                ApplyPanelCorrection(sessions, jobs, id, request);
                return SessionEndpoints.StartAnalysis(sessions, jobs, id);
            }
        });

        app.MapPost("/api/sessions/{id}/regions/ops", (string id, RegionOperationRequest request, SessionService sessions) =>
        {
            lock (sessions.Gate)
            {
                sessions.EnsureNotBusy(id);
                var session = sessions.OpenForRead(id);
                var workspace = sessions.Workspace(session);
                IReadOnlyList<int> result;
                IReadOnlyList<string> notices;
                try
                {
                    (result, notices) = Apply(workspace, session, request);
                }
                catch (Exception exception) when (exception is ArgumentException or InvalidOperationException)
                {
                    throw new ApiException(StatusCodes.Status422UnprocessableEntity, exception.Message);
                }

                // Le regioni sono cambiate: l'estrazione (fase 3) va rieseguita.
                session.InvalidateAfter(Stages.Analysis);
                var (depth, operation) = RegionWorkspace.ReadUndoInfo(workspace.AnalysisDirectory);
                return Results.Ok(new RegionOperationResponse(workspace.Document.LastOperation, result, workspace.Document, depth, operation, notices));
            }
        });

        app.MapPost("/api/sessions/{id}/regions/undo", (string id, SessionService sessions) =>
        {
            lock (sessions.Gate)
            {
                sessions.EnsureNotBusy(id);
                var session = sessions.OpenForRead(id);
                var workspace = sessions.Workspace(session);
                if (!workspace.Undo())
                {
                    throw new ApiException(StatusCodes.Status409Conflict, "Non ci sono operazioni da annullare.");
                }

                session.InvalidateAfter(Stages.Analysis);
                var (depth, operation) = RegionWorkspace.ReadUndoInfo(workspace.AnalysisDirectory);
                return Results.Ok(new RegionOperationResponse(workspace.Document.LastOperation, [], workspace.Document, depth, operation));
            }
        });
    }

    /// <summary>
    /// Salva nella sessione la correzione del pannello: i punti, indicati nel riferimento del pannello attuale,
    /// vengono convertiti nel riferimento del file. Da chiamare con il lucchetto delle sessioni.
    /// </summary>
    public static void ApplyPanelCorrection(SessionService sessions, JobManager jobs, string id, PanelCorrectionRequest request)
    {
        if (jobs.IsRunning)
        {
            throw new ApiException(StatusCodes.Status409Conflict, "È già in corso un lavoro: attendi la fine o annullalo.");
        }

        var session = sessions.OpenForRead(id);
        var panelPath = Path.Combine(session.AnalysisDirectory, "panel.json");
        var correction = session.Document.Parameters.PanelCorrection ?? new PanelCorrection();
        var needsPanel = request.Corners is not null || request.ScaleMeasure is not null;
        if (needsPanel && (!File.Exists(panelPath) || session.GetStage(Stages.Analysis).State is not (StageState.Completed or StageState.Stale)))
        {
            throw new ApiException(StatusCodes.Status409Conflict, "Serve un'analisi completata per indicare punti sulla vista dall'alto.");
        }

        try
        {
            if (request.ResetCorners)
            {
                correction.CornersFile = null;
            }

            if (request.ResetScale)
            {
                correction.ScaleMeasure = null;
            }

            if (needsPanel)
            {
                var panel = JsonFiles.Read<PanelDocument>(panelPath);
                if (request.Corners is { } corners)
                {
                    RequirePoints(corners, 4, 4, "Servono esattamente quattro angoli.");
                    correction.CornersFile = PanelCorrector.CornersToFile(panel, corners.Select(point => point.ToPoint()).ToList());
                }

                if (request.ScaleMeasure is { } measure)
                {
                    RequirePoints([measure.A, measure.B], 2, 2, "La misura richiede due punti.");
                    correction.ScaleMeasure = PanelCorrector.MeasureToFile(panel, measure.A.ToPoint(), measure.B.ToPoint(), measure.DistanceMm);
                }
            }
        }
        catch (ArgumentException exception)
        {
            throw new ApiException(StatusCodes.Status422UnprocessableEntity, exception.Message);
        }

        if (request.ScaleFrom is { } side)
        {
            session.Document.Parameters.ScaleFrom = side;
        }

        session.Document.Parameters.PanelCorrection = correction.IsEmpty ? null : correction;
        session.Save();
        session.MarkStale(Stages.Analysis, "Pannello corretto: analisi da rieseguire.");
    }

    private static (IReadOnlyList<int> Ids, IReadOnlyList<string> Notices) Apply(RegionWorkspace workspace, Session session, RegionOperationRequest request)
    {
        switch (request.Op)
        {
            case "merge":
                var ids = request.Ids ?? throw new ArgumentException("Indica le regioni da unire.");
                return ([workspace.Merge(ids)], []);
            case "split":
                RequirePoints(request.Points, 2, MaxPoints, "La spezzata deve avere almeno due punti.");
                return (workspace.Split(request.Id ?? throw new ArgumentException("Indica la regione da dividere."), Points(request)), []);
            case "delete":
                var id = request.Id ?? throw new ArgumentException("Indica la regione da eliminare.");
                workspace.Delete(id);
                return ([], []);
            case "add":
                RequirePoints(request.Points, 3, MaxPoints, "Il poligono deve avere almeno tre vertici.");
                var added = workspace.AddPolygon(Points(request), request.TargetId);
                return ([added.Id], added.Notices);
            case "recompute":
                var parameters = request.Parameters ?? throw new ArgumentException("Indica i parametri della nuova identificazione.");
                if (!(parameters.MinHeightMm > 0) || !(parameters.MinAreaMm2 > 0) || !(parameters.OpeningMm >= 0) || parameters.OpeningMm > 50)
                {
                    throw new ArgumentException("Parametri non validi: sporgenza e area minime positive, apertura tra 0 e 50 mm.");
                }

                // Con le prese lucide della sessione i buchi senza dati tra più regioni vengono assorbiti (§6.5, aggiunta).
                workspace.Recompute(parameters, mergeGlossyHoles: session.Document.User.HasGlossyHolds);

                // I nuovi parametri valgono anche per le analisi successive della sessione.
                session.Document.Parameters.Regions = parameters;
                session.Save();
                return (workspace.Document.Regions.Select(region => region.Id).ToList(), workspace.AutoMergeNotices());
            default:
                throw new ArgumentException("Operazione sconosciuta: usa merge, split, delete, add o recompute.");
        }
    }

    private static List<PointMm> Points(RegionOperationRequest request) => request.Points!.Select(point => point.ToPoint()).ToList();

    private static void RequirePoints(IReadOnlyList<PointDto?>? points, int min, int max, string message)
    {
        if (points is null || points.Count < min || points.Count > max || points.Any(point => point is null || !double.IsFinite(point.X) || !double.IsFinite(point.Y)))
        {
            throw new ArgumentException(message);
        }
    }
}
