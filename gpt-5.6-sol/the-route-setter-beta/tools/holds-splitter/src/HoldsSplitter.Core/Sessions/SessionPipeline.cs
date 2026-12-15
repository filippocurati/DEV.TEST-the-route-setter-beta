using System.Diagnostics;
using System.Globalization;
using HoldsSplitter.Core.Export;
using HoldsSplitter.Core.Glb;
using HoldsSplitter.Core.Holds;
using HoldsSplitter.Core.Imaging;
using HoldsSplitter.Core.Panel;
using HoldsSplitter.Core.Raster;
using HoldsSplitter.Core.Reconstruction;
using HoldsSplitter.Core.Regions;

namespace HoldsSplitter.Core.Sessions;

/// <summary>
/// Richiesta di analisi di un modello.
/// </summary>
public sealed record AnalyzeRequest
{
    /// <summary>Percorso del GLB.</summary>
    public required string SourcePath { get; init; }

    /// <summary>Nome della sessione.</summary>
    public required string Name { get; init; }

    /// <summary>Lato lungo del pannello, mm.</summary>
    public required double PanelLongMm { get; init; }

    /// <summary>Lato corto del pannello, mm.</summary>
    public required double PanelShortMm { get; init; }

    /// <summary>Numero di prese atteso, facoltativo.</summary>
    public int? ExpectedHolds { get; init; }

    /// <summary>Presenza di prese lucide.</summary>
    public bool HasGlossyHolds { get; init; }

    /// <summary>Cartella della sessione; <c>null</c> per crearla sotto la radice con il nome standard.</summary>
    public string? SessionDirectory { get; init; }

    /// <summary>Lato della cella richiesto, mm.</summary>
    public double CellMm { get; init; } = 0.5;

    /// <summary>Aumento automatico della cella.</summary>
    public bool AutoCellSize { get; init; } = true;

    /// <summary>Parametri delle regioni.</summary>
    public RegionParameters Regions { get; init; } = new();

    /// <summary>Margine di estrazione, mm.</summary>
    public double MarginMm { get; init; } = 3;

    /// <summary>Lato del pannello da cui si ricava la scala (§6.3; predefinito il lato lungo).</summary>
    public ScaleSide ScaleFrom { get; init; } = ScaleSide.Long;
}

/// <summary>
/// Esito di "conferma e dividi".
/// </summary>
/// <param name="Extracted">Regioni estratte (nuove o cambiate).</param>
/// <param name="Reconstructed">Prese ricostruite.</param>
/// <param name="Statuses">Numero di prese per stato risultante.</param>
/// <param name="Skipped">Prese non ricostruite, con il motivo.</param>
public sealed record ExtractAndReconstructResult(
    IReadOnlyList<int> Extracted, IReadOnlyList<int> Reconstructed, IReadOnlyDictionary<HoldStatus, int> Statuses, IReadOnlyList<string> Skipped);

/// <summary>
/// Stadi della pipeline su una sessione: è lo stesso codice usato dalla riga di comando e, in futuro, dall'API.
/// </summary>
public static class SessionPipeline
{
    /// <summary>
    /// Crea (o riapre) la sessione ed esegue stima del pannello, raster, immagini e identificazione delle regioni.
    /// </summary>
    public static Session Analyze(AnalyzeRequest request, string sessionsRoot, IProgress<PipelineProgress>? progress = null, CancellationToken cancellationToken = default)
    {
        Session session;
        if (request.SessionDirectory is not null && File.Exists(Path.Combine(request.SessionDirectory, SessionStore.FileName)))
        {
            var (source, user, parameters) = Describe(request);
            session = SessionStore.Open(request.SessionDirectory);
            session.Document.Name = request.Name;
            session.Document.Source = source;
            session.Document.User = user;
            session.Document.Parameters = parameters;
        }
        else
        {
            session = Create(request, sessionsRoot);
        }

        return Analyze(session, progress, cancellationToken);
    }

    /// <summary>
    /// Crea la sessione senza analizzarla: legge solo l'intestazione del GLB per i conteggi del sorgente.
    /// </summary>
    public static Session Create(AnalyzeRequest request, string sessionsRoot)
    {
        var (source, user, parameters) = Describe(request);
        return SessionStore.Create(sessionsRoot, request.Name, source, user, parameters, request.SessionDirectory);
    }

    /// <summary>
    /// Esegue stima del pannello, raster, immagini e identificazione delle regioni con i dati e i parametri salvati
    /// nella sessione, comprese le correzioni del pannello indicate dall'utente. Le modifiche manuali alle regioni
    /// vengono sostituite dalla nuova identificazione.
    /// </summary>
    public static Session Analyze(Session session, IProgress<PipelineProgress>? progress = null, CancellationToken cancellationToken = default)
    {
        var user = session.Document.User;
        var parameters = session.Document.Parameters;
        var stopwatch = Stopwatch.StartNew();
        session.MarkRunning(Stages.Analysis);
        try
        {
            using var reader = new GlbStreamReader(session.Document.Source.Path);
            Directory.CreateDirectory(session.AnalysisDirectory);
            var estimate = PanelEstimator.Estimate(
                reader, user.PanelLongMm, user.PanelShortMm, new PanelEstimationParameters { ScaleFrom = parameters.ScaleFrom }, progress, cancellationToken);
            estimate = PanelCorrector.Apply(estimate, parameters.PanelCorrection, parameters.ScaleFrom);
            var (raster, _) = RasterBuilder.Build(
                reader,
                estimate,
                new RasterParameters { CellMm = parameters.CellMm, AutoCellSize = parameters.AutoCellSize, OutsideMinHeightMm = parameters.Regions.MinHeightMm },
                progress,
                cancellationToken);
            cancellationToken.ThrowIfCancellationRequested();
            var panel = estimate.Document;
            raster.Save(session.AnalysisDirectory);
            progress.Report("immagini", 0, "Scrittura di foto dall'alto e rilievo");
            RasterImages.WriteOrthophoto(Path.Combine(session.AnalysisDirectory, "orthophoto.png"), raster);
            RasterImages.WriteHillshade(Path.Combine(session.AnalysisDirectory, "hillshade.png"), raster);
            cancellationToken.ThrowIfCancellationRequested();
            progress.Report("regioni", 0, "Identificazione delle regioni");

            // panel.json per ultimo prima delle regioni: descrive il raster appena scritto.
            JsonFiles.WriteAtomic(Path.Combine(session.AnalysisDirectory, "panel.json"), panel);
            var workspace = RegionWorkspace.Detect(
                session.AnalysisDirectory, raster, parameters.Regions, user.ExpectedHolds, mergeGlossyHoles: user.HasGlossyHolds);
            progress.Report("regioni", 1, "Regioni identificate");
            // Testo mostrato all'utente: decimali all'italiana e origine della scala leggibile.
            var scaleSource = panel.ScaleSource switch
            {
                PanelDocument.ScaleSources.LongSide => "dal lato lungo",
                PanelDocument.ScaleSources.ShortSide => "dal lato corto",
                PanelDocument.ScaleSources.UserMeasure => "dalla misura dell'utente",
                _ => panel.ScaleSource,
            };
            var summary = string.Format(ItalianNumbers.Format,"{0} regioni; proporzione {1:0.000}:1; scala {2:0.####} mm/unità ({3}); alternativa {4:0.####} ({5:+0.0;-0.0;0.0}%)",
                workspace.Document.Regions.Count, panel.MeasuredAspect, panel.MmPerUnit, scaleSource,
                panel.AlternativeMmPerUnit, panel.AlternativeScaleDifferencePercent);
            session.MarkCompleted(Stages.Analysis, summary, stopwatch.Elapsed);
            AppendLog(session, $"analisi completata in {stopwatch.Elapsed.TotalSeconds:0.0} s: {summary}");
            return session;
        }
        catch (OperationCanceledException)
        {
            session.MarkInterrupted(Stages.Analysis, "Annullata dall'utente: può essere rilanciata.", stopwatch.Elapsed);
            AppendLog(session, "analisi annullata");
            throw;
        }
        catch (Exception exception)
        {
            session.MarkFailed(Stages.Analysis, exception.Message, stopwatch.Elapsed);
            AppendLog(session, $"analisi fallita: {exception.Message}");
            throw;
        }
    }

    private static (SessionSource Source, SessionUserData User, SessionAnalysisParameters Parameters) Describe(AnalyzeRequest request)
    {
        var info = GlbStreamReader.Inspect(request.SourcePath);
        var source = SessionStore.DescribeSource(request.SourcePath, info.VertexCount, info.TriangleCount, info.HasVertexColor);
        var user = new SessionUserData
        {
            PanelLongMm = request.PanelLongMm,
            PanelShortMm = request.PanelShortMm,
            ExpectedHolds = request.ExpectedHolds,
            HasGlossyHolds = request.HasGlossyHolds,
        };
        var parameters = new SessionAnalysisParameters
        {
            CellMm = request.CellMm,
            AutoCellSize = request.AutoCellSize,
            Regions = request.Regions,
            MarginMm = request.MarginMm,
            ScaleFrom = request.ScaleFrom,
        };
        return (source, user, parameters);
    }

    /// <summary>
    /// Estrae le prese delle regioni cambiate (o di quelle indicate).
    /// </summary>
    public static IReadOnlyList<ExtractionResult> Extract(Session session, IReadOnlyCollection<int>? onlyIds, bool force = false, IProgress<PipelineProgress>? progress = null, CancellationToken cancellationToken = default)
    {
        RequireCompleted(session, Stages.Analysis);
        var stopwatch = Stopwatch.StartNew();
        session.MarkRunning(Stages.Extraction);
        try
        {
            var panel = JsonFiles.Read<PanelDocument>(Path.Combine(session.AnalysisDirectory, "panel.json"));
            var workspace = RegionWorkspace.Load(session.AnalysisDirectory);
            using var reader = new GlbStreamReader(session.Document.Source.Path);
            var results = HoldExtractor.Extract(
                reader, panel, workspace.Labels, workspace.Document, session.HoldsDirectory,
                new ExtractionParameters { MarginMm = session.Document.Parameters.MarginMm, Force = force },
                onlyIds, progress, cancellationToken);
            var extracted = results.Count(result => result.Extracted);
            var message = $"{extracted} prese estratte, {results.Count - extracted} già aggiornate";
            session.MarkCompleted(Stages.Extraction, message, stopwatch.Elapsed);
            AppendLog(session, $"estrazione completata in {stopwatch.Elapsed.TotalSeconds:0.0} s: {message}");
            return results;
        }
        catch (OperationCanceledException)
        {
            session.MarkInterrupted(Stages.Extraction, "Annullata dall'utente: può essere rilanciata.", stopwatch.Elapsed);
            AppendLog(session, "estrazione annullata");
            throw;
        }
        catch (Exception exception)
        {
            session.MarkFailed(Stages.Extraction, exception.Message, stopwatch.Elapsed);
            AppendLog(session, $"estrazione fallita: {exception.Message}");
            throw;
        }
    }

    /// <summary>
    /// Ricostruisce le prese estratte (tutte o quelle indicate).
    /// </summary>
    public static async Task<(IReadOnlyList<ReconstructionOutcome> Outcomes, IReadOnlyList<string> Skipped)> ReconstructAsync(
        Session session,
        IReadOnlyCollection<int>? onlyIds,
        IReconstructionWorker worker,
        TimeSpan timeout,
        int parallelism,
        IProgress<PipelineProgress>? progress = null,
        CancellationToken cancellationToken = default)
    {
        RequireCompleted(session, Stages.Analysis);
        var stopwatch = Stopwatch.StartNew();
        session.MarkRunning(Stages.Reconstruction);
        try
        {
            var regions = JsonFiles.Read<RegionsDocument>(Path.Combine(session.AnalysisDirectory, RegionWorkspace.RegionsFile));
            var ids = HoldReconstructor.ListReconstructable(session.Directory, regions, onlyIds, out var skipped);
            var outcomes = await HoldReconstructor.ReconstructAsync(session.Directory, ids, worker, timeout, parallelism, progress, cancellationToken).ConfigureAwait(false);
            var message = string.Join(", ", outcomes.GroupBy(outcome => outcome.Status).Select(group => $"{group.Count()} {HoldReconstructor.DescribeStatus(group.Key)}"));
            session.MarkCompleted(Stages.Reconstruction, message.Length == 0 ? "nessuna presa ricostruita" : message, stopwatch.Elapsed);
            AppendLog(session, $"ricostruzione completata in {stopwatch.Elapsed.TotalSeconds:0.0} s: {message}");
            return (outcomes, skipped);
        }
        catch (OperationCanceledException)
        {
            session.MarkInterrupted(Stages.Reconstruction, "Annullata dall'utente: le prese già ricostruite restano, si può rilanciare.", stopwatch.Elapsed);
            AppendLog(session, "ricostruzione annullata");
            throw;
        }
        catch (Exception exception)
        {
            session.MarkFailed(Stages.Reconstruction, exception.Message, stopwatch.Elapsed);
            AppendLog(session, $"ricostruzione fallita: {exception.Message}");
            throw;
        }
    }

    /// <summary>
    /// "Conferma e dividi" (§9.1): estrae le regioni nuove o cambiate (o quelle indicate) e ricostruisce le prese
    /// appena estratte e quelle aggiornate ma ancora senza ricostruzione; con <paramref name="onlyIds"/> ricostruisce
    /// comunque le prese indicate. Le prese già ricostruite e non cambiate restano come sono, con nome, stato e parametri.
    /// </summary>
    public static async Task<ExtractAndReconstructResult> ExtractAndReconstructAsync(
        Session session,
        IReadOnlyCollection<int>? onlyIds,
        bool force,
        IReconstructionWorker worker,
        TimeSpan timeout,
        int parallelism,
        IProgress<PipelineProgress>? progress = null,
        CancellationToken cancellationToken = default)
    {
        var extraction = Extract(session, onlyIds, force, progress, cancellationToken);
        cancellationToken.ThrowIfCancellationRequested();
        var toReconstruct = new List<int>();
        foreach (var result in extraction)
        {
            var directory = Path.Combine(session.HoldsDirectory, result.RegionId.ToString(CultureInfo.InvariantCulture));
            var hasRecon = File.Exists(Path.Combine(directory, HoldDocument.FileNames.Recon));
            if (result.Extracted || !hasRecon || onlyIds is not null)
            {
                toReconstruct.Add(result.RegionId);
            }
        }

        IReadOnlyList<ReconstructionOutcome> outcomes = [];
        IReadOnlyList<string> skipped = [];
        if (toReconstruct.Count > 0)
        {
            (outcomes, skipped) = await ReconstructAsync(session, toReconstruct, worker, timeout, parallelism, progress, cancellationToken).ConfigureAwait(false);
        }
        else
        {
            progress.Report("ricostruzione", 1, "Nessuna presa da ricostruire");
        }

        return new ExtractAndReconstructResult(
            extraction.Where(result => result.Extracted).Select(result => result.RegionId).ToList(),
            outcomes.Select(outcome => outcome.RegionId).ToList(),
            outcomes.GroupBy(outcome => outcome.Status).ToDictionary(group => group.Key, group => group.Count()),
            skipped);
    }

    /// <summary>
    /// Esporta le prese valide nella cartella indicata.
    /// </summary>
    public static ExportResult Export(Session session, string targetDirectory, bool includeToReview, IProgress<PipelineProgress>? progress = null, CancellationToken cancellationToken = default)
    {
        RequireCompleted(session, Stages.Analysis);
        var stopwatch = Stopwatch.StartNew();
        session.MarkRunning(Stages.Export);
        try
        {
            var regions = JsonFiles.Read<RegionsDocument>(Path.Combine(session.AnalysisDirectory, RegionWorkspace.RegionsFile));
            var result = HoldExporter.Export(
                session.Directory, regions, targetDirectory, includeToReview, progress: progress, cancellationToken: cancellationToken,
                useZones: session.Document.User.HasGlossyHolds);
            var message = $"{result.Exported.Count} prese esportate in {Path.GetFullPath(targetDirectory)}";
            session.MarkCompleted(Stages.Export, message, stopwatch.Elapsed);
            AppendLog(session, $"export completato in {stopwatch.Elapsed.TotalSeconds:0.0} s: {message}");
            return result;
        }
        catch (Exception exception)
        {
            session.MarkFailed(Stages.Export, exception.Message, stopwatch.Elapsed);
            AppendLog(session, $"export fallito: {exception.Message}");
            throw;
        }
    }

    private static void RequireCompleted(Session session, string stage)
    {
        var state = session.GetStage(stage).State;
        if (state is not (StageState.Completed or StageState.Stale))
        {
            throw new InvalidOperationException($"Lo stadio '{stage}' non è completato (stato: {state}): eseguilo prima.");
        }
    }

    private static void AppendLog(Session session, string line)
    {
        Directory.CreateDirectory(session.LogsDirectory);
        File.AppendAllText(Path.Combine(session.LogsDirectory, "pipeline.log"), $"{DateTimeOffset.Now:yyyy-MM-dd HH:mm:ss} {line}{Environment.NewLine}");
    }
}
