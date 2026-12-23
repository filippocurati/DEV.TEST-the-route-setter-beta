using System.Globalization;
using System.Text.Json;
using System.Text.Json.Serialization;
using HoldsSplitter.Core.Holds;
using HoldsSplitter.Core.Regions;

namespace HoldsSplitter.Core.Reconstruction;

/// <summary>
/// Parte di <c>metrics.json</c> letta da C#; il resto del file resta disponibile in <see cref="Extra"/>.
/// </summary>
public sealed class ReconstructionMetrics
{
    /// <summary>Vero se tutte le verifiche sono superate.</summary>
    public bool ChecksPassed { get; set; }

    /// <summary>Esito di ogni verifica.</summary>
    public Dictionary<string, bool> Checks { get; set; } = [];

    /// <summary>Nomi delle verifiche fallite.</summary>
    public List<string> FailedChecks { get; set; } = [];

    /// <summary>Quota di superficie inventata dal riempimento.</summary>
    public double ReconstructedAreaRatio { get; set; }

    /// <summary>Numero di triangoli.</summary>
    public int Triangles { get; set; }

    /// <summary>Volume in mm³.</summary>
    public double VolumeMm3 { get; set; }

    /// <summary>Colore medio lineare.</summary>
    public double[] MeanColorLinear { get; set; } = [0.5, 0.5, 0.5];

    /// <summary>Colore medio sRGB 0–255, se scritto dal worker.</summary>
    public int[]? MeanColorSrgb { get; set; }

    /// <summary>Ingombro della mesh ricostruita, mm.</summary>
    public MetricsBounds? BoundsMm { get; set; }

    /// <summary>Bordi aperti della mesh di partenza (esclusa la base).</summary>
    public MetricsOpenBoundaries? OpenBoundaries { get; set; }

    /// <summary>Avvisi del worker.</summary>
    public List<string> Warnings { get; set; } = [];

    /// <summary>
    /// Memoria di picco misurata dal worker stesso, in MB. Su Windows il <c>python.exe</c> della <c>.venv</c> è un
    /// lanciatore che avvia l'interprete come processo figlio: la misura dal lato C# vedrebbe solo il lanciatore.
    /// </summary>
    public double? PeakMemoryMb { get; set; }

    /// <summary>Esito del passo facoltativo "zona lucida come superficie tesa"; assente nelle metriche precedenti.</summary>
    public GlossyFillMetrics? GlossyFill { get; set; }

    /// <summary>Esito delle forme dalla foto; assente nelle metriche precedenti, <c>enabled: false</c> senza forme.</summary>
    public PhotoShapesMetrics? PhotoShapes { get; set; }

    /// <summary>Esito della gomma; assente nelle metriche precedenti, <c>enabled: false</c> senza tratti.</summary>
    public EraserMetrics? Eraser { get; set; }

    /// <summary>Altri campi.</summary>
    [JsonExtensionData]
    public Dictionary<string, JsonElement>? Extra { get; set; }

    /// <summary>
    /// Quota di superficie inventata che conta per lo stato automatico: fuori dalle superfici volute se il passo della
    /// zona lucida, una forma dalla foto o la gomma ha agito (la superficie tesa, le forme e la richiusura delle parti
    /// tolte sono volute), altrimenti <see cref="ReconstructedAreaRatio"/>.
    /// </summary>
    [JsonIgnore]
    public double ReconstructedAreaRatioForStatus =>
        Eraser is { Applied: true, ReconstructedAreaRatioOutsideIntended: { } erased } ? erased
        : PhotoShapes is { Applied: true, ReconstructedAreaRatioOutsideIntended: { } intended } ? intended
        : GlossyFill is { Applied: true, ReconstructedAreaRatioOutsideFill: { } outside } ? outside
        : ReconstructedAreaRatio;
}

/// <summary>Blocco <c>photoShapes</c> di <c>metrics.json</c>.</summary>
public sealed class PhotoShapesMetrics
{
    /// <summary>Vero se la ricostruzione aveva forme dalla foto.</summary>
    public bool Enabled { get; set; }

    /// <summary>Vero se almeno una forma è stata applicata.</summary>
    public bool? Applied { get; set; }

    /// <summary>Esito per forma (campi in <see cref="PhotoShapeMetrics"/>).</summary>
    public List<PhotoShapeMetrics> Shapes { get; set; } = [];

    /// <summary>Quota dei vertici marcati <c>shaped</c>.</summary>
    public double? ShapedVertexRatio { get; set; }

    /// <summary>Quota della superficie (sopra il taglio) coperta dalle forme.</summary>
    public double? ShapedSurfaceAreaRatio { get; set; }

    /// <summary>Quota della superficie inventata fuori dalle forme e dalla zona lucida tesa.</summary>
    public double? ReconstructedAreaRatioOutsideIntended { get; set; }

    /// <summary>Altri campi.</summary>
    [JsonExtensionData]
    public Dictionary<string, JsonElement>? Extra { get; set; }
}

/// <summary>Blocco <c>eraser</c> di <c>metrics.json</c> (gomma; solo i campi usati da C#, gli altri restano in <see cref="Extra"/>).</summary>
public sealed class EraserMetrics
{
    /// <summary>Vero se la ricostruzione aveva tratti della gomma.</summary>
    public bool Enabled { get; set; }

    /// <summary>Vero se almeno un punto della scansione è stato tolto.</summary>
    public bool? Applied { get; set; }

    /// <summary>Vertici della scansione tolti (tratti e pezzi staccati).</summary>
    public int? RemovedPoints { get; set; }

    /// <summary>Area della scansione tolta, mm².</summary>
    public double? RemovedAreaMm2 { get; set; }

    /// <summary>Quota dell'area della scansione (sopra il taglio) tolta.</summary>
    public double? RemovedAreaRatio { get; set; }

    /// <summary>Variazione del volume della ricostruzione rispetto all'involucro della parte tolta (stima), mm³.</summary>
    public double? RemovedVolumeMm3 { get; set; }

    /// <summary>Area dell'impronta della base prima, mm².</summary>
    public double? FootprintBeforeMm2 { get; set; }

    /// <summary>Area dell'impronta della base dopo, mm².</summary>
    public double? FootprintAfterMm2 { get; set; }

    /// <summary>Pezzi rimasti staccati dalla presa dopo la cancellazione e tolti.</summary>
    public int? DetachedPieces { get; set; }

    /// <summary>Quota della superficie della ricostruzione (sopra il taglio) che richiude le parti tolte.</summary>
    public double? ErasedSurfaceAreaRatio { get; set; }

    /// <summary>Quota della superficie inventata fuori dalle superfici volute (zona lucida, forme, parti tolte).</summary>
    public double? ReconstructedAreaRatioOutsideIntended { get; set; }

    /// <summary>Avvisi (parte grande della presa tolta, pezzi staccati).</summary>
    public List<string> Warnings { get; set; } = [];

    /// <summary>Altri campi.</summary>
    [JsonExtensionData]
    public Dictionary<string, JsonElement>? Extra { get; set; }
}

/// <summary>Esito di una forma dalla foto (solo i campi usati da C#; gli altri restano in <see cref="Extra"/>).</summary>
public sealed class PhotoShapeMetrics
{
    /// <summary>Identificativo del riporto.</summary>
    public string Id { get; set; } = string.Empty;

    /// <summary><c>piana</c> o <c>curva</c>.</summary>
    public string? Shape { get; set; }

    /// <summary>Vero se applicata.</summary>
    public bool Applied { get; set; }

    /// <summary>Motivo, se non applicata.</summary>
    public string? Message { get; set; }

    /// <summary>Avvisi.</summary>
    public List<string> Warnings { get; set; } = [];

    /// <summary>Area della regione sulla superficie, mm².</summary>
    public double? AreaMm2 { get; set; }

    /// <summary>Scarto rms dei dati buoni dalla superficie adattata, mm.</summary>
    public double? FitRmsMm { get; set; }

    /// <summary>Quota della regione coperta da dati buoni.</summary>
    public double? GoodDataFraction { get; set; }

    /// <summary>Altri campi.</summary>
    [JsonExtensionData]
    public Dictionary<string, JsonElement>? Extra { get; set; }
}

/// <summary>Blocco <c>glossyFill</c> di <c>metrics.json</c> (solo i campi usati da C#; gli altri restano in <see cref="Extra"/>).</summary>
public sealed class GlossyFillMetrics
{
    /// <summary>Vero se il passo era acceso.</summary>
    public bool Enabled { get; set; }

    /// <summary>Vero se è stata trovata e riempita almeno una zona.</summary>
    public bool? Applied { get; set; }

    /// <summary>Area in pianta della zona riempita, mm².</summary>
    public double? AreaMm2 { get; set; }

    /// <summary>Quota della superficie (sopra il taglio) coperta da triangoli della zona riempita.</summary>
    public double? FilledSurfaceAreaRatio { get; set; }

    /// <summary>Quota della superficie (sopra il taglio) inventata fuori dalla zona riempita.</summary>
    public double? ReconstructedAreaRatioOutsideFill { get; set; }

    /// <summary>Quota dei vertici marcati <c>filled</c>.</summary>
    public double? FilledVertexRatio { get; set; }

    /// <summary>Altri campi.</summary>
    [JsonExtensionData]
    public Dictionary<string, JsonElement>? Extra { get; set; }
}

/// <summary>Ingombro scritto dal worker in <c>metrics.json</c> (mm).</summary>
public sealed class MetricsBounds
{
    /// <summary>Minimo x, y, z.</summary>
    public double[] Min { get; set; } = [];

    /// <summary>Massimo x, y, z.</summary>
    public double[] Max { get; set; } = [];

    /// <summary>Dimensioni x, y, z.</summary>
    public double[] Size { get; set; } = [];
}

/// <summary>Bordi aperti della mesh di partenza.</summary>
public sealed class MetricsOpenBoundaries
{
    /// <summary>Numero di bordi aperti.</summary>
    public int Count { get; set; }

    /// <summary>Perimetro del bordo più lungo, mm.</summary>
    public double MaxPerimeterMm { get; set; }
}

/// <summary>
/// Esito della ricostruzione di una presa.
/// </summary>
/// <param name="RegionId">Identificativo.</param>
/// <param name="Status">Stato risultante.</param>
/// <param name="Run">Esito del processo.</param>
/// <param name="Metrics">Metriche, se scritte.</param>
public sealed record ReconstructionOutcome(int RegionId, HoldStatus Status, ReconstructionRun Run, ReconstructionMetrics? Metrics);

/// <summary>
/// Ricostruzione delle prese di una sessione: scrive <c>params.json</c>, lancia il worker, legge le metriche
/// e assegna lo stato automatico (§6.8).
/// </summary>
public static class HoldReconstructor
{
    /// <summary>Soglia di <c>reconstructedAreaRatio</c> oltre la quale la presa è da rivedere.</summary>
    public const double MaxReconstructedAreaRatio = 0.15;

    /// <summary>Quota di celle senza dati oltre la quale la presa è da rivedere.</summary>
    public const double MaxNoDataFraction = 0.10;

    /// <summary>
    /// Elenca le prese ricostruibili: <c>raw.ply</c> presente, estrazione aggiornata rispetto alle regioni correnti, non scartate.
    /// </summary>
    public static IReadOnlyList<int> ListReconstructable(string sessionDirectory, RegionsDocument regions, IReadOnlyCollection<int>? onlyIds, out List<string> skipped)
    {
        skipped = [];
        var result = new List<int>();
        var holdsDirectory = Path.Combine(sessionDirectory, "holds");
        foreach (var region in regions.Regions)
        {
            if (onlyIds is not null && !onlyIds.Contains(region.Id))
            {
                continue;
            }

            var directory = Path.Combine(holdsDirectory, region.Id.ToString(CultureInfo.InvariantCulture));
            var hold = JsonFiles.ReadIfExists<HoldDocument>(Path.Combine(directory, HoldDocument.FileNames.Hold));
            if (hold is null || !File.Exists(Path.Combine(directory, HoldDocument.FileNames.Raw)))
            {
                skipped.Add($"{region.Id}: non estratta");
                continue;
            }

            if (hold.MaskFingerprint != region.Fingerprint)
            {
                skipped.Add($"{region.Id}: estrazione non aggiornata");
                continue;
            }

            if (hold.Status == HoldStatus.Discarded)
            {
                skipped.Add($"{region.Id}: scartata");
                continue;
            }

            result.Add(region.Id);
        }

        if (onlyIds is not null)
        {
            foreach (var id in onlyIds.Where(id => regions.Regions.All(region => region.Id != id)))
            {
                skipped.Add($"{id}: regione inesistente");
            }
        }

        return result;
    }

    /// <summary>
    /// Ricostruisce le prese indicate, con al massimo <paramref name="parallelism"/> processi in parallelo.
    /// </summary>
    public static async Task<IReadOnlyList<ReconstructionOutcome>> ReconstructAsync(
        string sessionDirectory,
        IReadOnlyList<int> holdIds,
        IReconstructionWorker worker,
        TimeSpan timeout,
        int parallelism,
        IProgress<PipelineProgress>? progress = null,
        CancellationToken cancellationToken = default)
    {
        var outcomes = new List<ReconstructionOutcome>();
        var gate = new object();
        var completed = 0;
        await Parallel.ForEachAsync(
            holdIds,
            new ParallelOptions { MaxDegreeOfParallelism = Math.Max(1, parallelism), CancellationToken = cancellationToken },
            async (id, token) =>
            {
                var holdProgress = progress is null
                    ? null
                    : new Progress<PipelineProgress>(update => progress.Report(update with
                    {
                        Fraction = (completed + update.Fraction) / holdIds.Count,
                        Message = $"Presa {id}: {update.Message}",
                    }));
                var outcome = await ReconstructOneAsync(sessionDirectory, id, worker, timeout, holdProgress, token).ConfigureAwait(false);
                lock (gate)
                {
                    outcomes.Add(outcome);
                    completed++;
                    progress?.Report(new PipelineProgress("ricostruzione", (double)completed / holdIds.Count,
                        $"Presa {id}: {DescribeStatus(outcome.Status)} in {outcome.Run.DurationSeconds:0.0} s ({completed}/{holdIds.Count})"));
                }
            }).ConfigureAwait(false);
        return outcomes.OrderBy(outcome => outcome.RegionId).ToList();
    }

    /// <summary>
    /// Ricostruisce una presa e aggiorna <c>hold.json</c>.
    /// </summary>
    public static async Task<ReconstructionOutcome> ReconstructOneAsync(
        string sessionDirectory,
        int holdId,
        IReconstructionWorker worker,
        TimeSpan timeout,
        IProgress<PipelineProgress>? progress,
        CancellationToken cancellationToken)
    {
        var directory = Path.Combine(sessionDirectory, "holds", holdId.ToString(CultureInfo.InvariantCulture));
        var holdPath = Path.Combine(directory, HoldDocument.FileNames.Hold);
        var hold = JsonFiles.Read<HoldDocument>(holdPath);
        var sessionGlossy = ReadSessionGlossy(sessionDirectory);
        var settings = hold.Reconstruction.Clone();
        settings.GlossyFillEnabled = settings.GlossyFillActive(sessionGlossy);
        var paramsPath = Path.Combine(directory, HoldDocument.FileNames.Params);
        JsonFiles.WriteAtomic(paramsPath, BuildParams(hold, sessionGlossy, settings.PhotoShapesOrEmpty.Count > 0 ? ReadPanelSurface(sessionDirectory) : null));
        var reconPath = Path.Combine(directory, HoldDocument.FileNames.Recon);
        var metricsPath = Path.Combine(directory, HoldDocument.FileNames.Metrics);

        // Il worker scrive su file nuovi: se la ricostruzione viene annullata, la precedente resta intatta.
        var newReconPath = Path.Combine(directory, NewReconFile);
        var newMetricsPath = Path.Combine(directory, NewMetricsFile);
        SafeFile.TryDelete(newReconPath);
        SafeFile.TryDelete(newMetricsPath);

        var run = new ReconstructionRun();
        ReconstructionMetrics? metrics = null;
        try
        {
            var result = await worker.RunAsync(
                new WorkerRequest(Path.Combine(directory, HoldDocument.FileNames.Raw), paramsPath, newReconPath, newMetricsPath, timeout),
                progress,
                cancellationToken).ConfigureAwait(false);
            run.ExitCode = result.ExitCode;
            run.TimedOut = result.TimedOut;
            run.DurationSeconds = Math.Round(result.Duration.TotalSeconds, 2);
            run.PeakMemoryMb = Math.Round(result.PeakMemoryMb, 1);
            run.Message = string.IsNullOrWhiteSpace(result.ErrorTail) ? null : result.ErrorTail;
            if (File.Exists(newMetricsPath))
            {
                metrics = JsonFiles.Read<ReconstructionMetrics>(newMetricsPath);
                if (metrics.PeakMemoryMb is { } workerPeak)
                {
                    run.PeakMemoryMb = Math.Max(run.PeakMemoryMb, Math.Round(workerPeak, 1));
                }
            }
        }
        catch (OperationCanceledException)
        {
            SafeFile.TryDelete(newReconPath);
            SafeFile.TryDelete(newMetricsPath);
            throw;
        }
        catch (Exception exception) when (exception is IOException or InvalidOperationException or InvalidDataException or System.ComponentModel.Win32Exception)
        {
            run.ExitCode = 1;
            run.Message = exception.Message;
        }

        // Il risultato sostituisce quello precedente; il modello del visualizzatore va rigenerato.
        foreach (var (produced, final) in new[] { (newReconPath, reconPath), (newMetricsPath, metricsPath) })
        {
            if (File.Exists(produced))
            {
                SafeFile.Replace(produced, final);
            }
            else
            {
                SafeFile.TryDelete(final);
            }
        }

        SafeFile.TryDelete(Path.Combine(directory, HoldDocument.FileNames.View));
        run.FinishedAt = DateTimeOffset.UtcNow;
        var (status, reasons, notes) = DecideStatus(hold, run, metrics, File.Exists(reconPath));
        hold = JsonFiles.Read<HoldDocument>(holdPath);
        hold.LastReconstruction = run;
        hold.ReconstructedWith = settings;
        hold.AutoStatus = status;
        hold.StatusReasons = reasons;
        hold.StatusNotes = notes;
        if (!hold.StatusSetByUser)
        {
            hold.Status = status;
        }

        JsonFiles.WriteAtomic(holdPath, hold);
        return new ReconstructionOutcome(holdId, hold.Status, run, metrics);
    }

    /// <summary>File temporaneo della mesh ricostruita, scritto dal worker e poi rinominato in <c>recon.ply</c>.</summary>
    public const string NewReconFile = "recon.new.ply";

    /// <summary>File temporaneo delle metriche, scritto dal worker e poi rinominato in <c>metrics.json</c>.</summary>
    public const string NewMetricsFile = "metrics.new.json";

    /// <summary>
    /// Stato automatico: "da rivedere" se una verifica fallisce, se la superficie ricostruita supera 0,15, se la
    /// regione ha più del 10% di celle senza dati o tocca il bordo del pannello; altrimenti "valida". Se il passo della
    /// zona lucida è stato applicato, la superficie della zona riempita è voluta: la soglia vale per la sola superficie
    /// inventata fuori dalla zona (<see cref="ReconstructionMetrics.ReconstructedAreaRatioForStatus"/>) e l'area riempita
    /// è riportata come nota informativa (<paramref name="hold"/>.StatusNotes), che non cambia lo stato.
    /// </summary>
    public static (HoldStatus Status, List<string> Reasons, List<string> Notes) DecideStatus(HoldDocument hold, ReconstructionRun run, ReconstructionMetrics? metrics, bool meshWritten)
    {
        var reasons = new List<string>();
        var notes = new List<string>();
        if (run.TimedOut)
        {
            return (HoldStatus.Failed, ["tempo massimo scaduto"], notes);
        }

        if (run.ExitCode is not (0 or 2) || !meshWritten || metrics is null)
        {
            return (HoldStatus.Failed, [$"ricostruzione fallita (codice {run.ExitCode})"], notes);
        }

        if (run.ExitCode == 2 || !metrics.ChecksPassed)
        {
            reasons.Add("verifiche fallite: " + string.Join(", ", metrics.FailedChecks));
        }

        var glossy = metrics.GlossyFill;
        var filledApplied = glossy is { Applied: true, ReconstructedAreaRatioOutsideFill: not null };
        var shapes = metrics.PhotoShapes;
        var shapesApplied = shapes is { Applied: true, ReconstructedAreaRatioOutsideIntended: not null };
        var eraser = metrics.Eraser;
        var erasedApplied = eraser is { Applied: true, ReconstructedAreaRatioOutsideIntended: not null };
        var ratio = metrics.ReconstructedAreaRatioForStatus;
        if (ratio > MaxReconstructedAreaRatio)
        {
            var text = shapesApplied || erasedApplied ? "superficie ricostruita fuori dalle superfici volute {0:0.0}% (oltre il {1:0}%)"
                : filledApplied ? "superficie ricostruita fuori dalla zona lucida {0:0.0}% (oltre il {1:0}%)"
                : "superficie ricostruita {0:0.0}% (oltre il {1:0}%)";
            reasons.Add(string.Format(ItalianNumbers.Format, text, ratio * 100, MaxReconstructedAreaRatio * 100));
        }

        if (shapes is { Enabled: true })
        {
            // Le forme sono volute: la loro superficie non conta per la soglia; avvisi e forme non applicate sono note.
            foreach (var shape in shapes.Shapes)
            {
                var name = $"forma dalla foto {shape.Id} ({PhotoShapeSetting.DescribeShape(shape.Shape ?? PhotoShapeSetting.ShapeFlat)})";
                notes.Add(shape.Applied
                    ? string.Format(ItalianNumbers.Format, "{0}: {1:#,0} mm², scarto dei dati buoni {2:0.00} mm rms, esclusa dalla soglia del {3:0}% della superficie ricostruita{4}",
                        name, shape.AreaMm2 ?? 0, shape.FitRmsMm ?? 0, MaxReconstructedAreaRatio * 100,
                        shape.Warnings.Count > 0 ? " — " + string.Join("; ", shape.Warnings) : string.Empty)
                    : $"{name}: non applicata ({shape.Message ?? "motivo non indicato"})");
            }
        }

        if (eraser is { Enabled: true })
        {
            // La parte tolta dall'utente e richiusa è voluta: non conta per la soglia; gli avvisi sono note.
            notes.Add(eraser.Applied == true
                ? string.Format(ItalianNumbers.Format,
                    "gomma: tolti {0:#,0} punti della scansione ({1:#,0} mm², {2:0.0}% della superficie), impronta della base {3:#,0} → {4:#,0} mm²; la richiusura ({5:0.0}% della superficie) è esclusa dalla soglia del {6:0}% della superficie ricostruita{7}",
                    eraser.RemovedPoints ?? 0, eraser.RemovedAreaMm2 ?? 0, (eraser.RemovedAreaRatio ?? 0) * 100, eraser.FootprintBeforeMm2 ?? 0,
                    eraser.FootprintAfterMm2 ?? 0, (eraser.ErasedSurfaceAreaRatio ?? 0) * 100, MaxReconstructedAreaRatio * 100,
                    eraser.Warnings.Count > 0 ? " — " + string.Join("; ", eraser.Warnings) : string.Empty)
                : "gomma: nessun punto della scansione dentro i tratti");
        }

        if (glossy is { Enabled: true })
        {
            notes.Add(glossy.Applied == true
                ? string.Format(ItalianNumbers.Format,
                    "zona lucida resa superficie tesa: {0:0.0}% della superficie ({1:#,0} mm² in pianta), esclusa dalla soglia del {2:0}% della superficie ricostruita",
                    (glossy.FilledSurfaceAreaRatio ?? 0) * 100, glossy.AreaMm2 ?? 0, MaxReconstructedAreaRatio * 100)
                : "zona lucida come superficie tesa accesa, ma nessuna zona poco coperta trovata: ricostruzione normale");
        }

        if (hold.NoDataFraction > MaxNoDataFraction)
        {
            reasons.Add(string.Format(ItalianNumbers.Format, "celle senza dati {0:0.0}% (oltre il {1:0}%)",
                hold.NoDataFraction * 100, MaxNoDataFraction * 100));
        }

        if (hold.TouchesBorder)
        {
            reasons.Add("la regione tocca il bordo del pannello");
        }

        return (reasons.Count == 0 ? HoldStatus.Valid : HoldStatus.ToReview, reasons, notes);
    }

    /// <summary>Impostazione "prese lucide" della sessione (falso se <c>session.json</c> manca o non si legge).</summary>
    public static bool ReadSessionGlossy(string sessionDirectory)
    {
        try
        {
            return JsonFiles.ReadIfExists<Sessions.SessionDocument>(Path.Combine(sessionDirectory, Sessions.SessionStore.FileName))?.User.HasGlossyHolds ?? false;
        }
        catch (Exception exception) when (exception is IOException or InvalidDataException or JsonException)
        {
            return false;
        }
    }

    /// <summary>Testo italiano di uno stato.</summary>
    public static string DescribeStatus(HoldStatus status) => status switch
    {
        HoldStatus.Extracted => "estratta",
        HoldStatus.Valid => "valida",
        HoldStatus.ToReview => "da rivedere",
        HoldStatus.Discarded => "scartata",
        _ => "fallita",
    };

    /// <summary>
    /// Contenuto di <c>params.json</c> per il worker. <paramref name="sessionGlossy"/> è "prese lucide" della sessione:
    /// risolve il modo <c>auto</c> della zona lucida. Con il passo spento <c>glossyFill</c> è <c>null</c> (il worker
    /// ricostruisce come prima del passo).
    /// </summary>
    public static Dictionary<string, object?> BuildParams(HoldDocument hold, bool sessionGlossy = false, double[]? panelSurface = null)
    {
        var settings = hold.Reconstruction;
        var glossy = settings.GlossyFillOrDefault;
        var result = new Dictionary<string, object?>
        {
            ["holdId"] = hold.RegionId,
            ["cutHeightMm"] = settings.CutHeightMm,
            ["voxelMm"] = settings.VoxelMm,
            ["poissonDepth"] = settings.PoissonDepth,
            ["targetTriangles"] = settings.TargetTriangles,
            ["maxTriangles"] = settings.MaxTriangles,
            ["smoothingIterations"] = settings.SmoothingIterations,
            ["contour"] = hold.ExtractionContour,
            ["regionContour"] = hold.Contour,
            ["corrections"] = settings.Corrections.Select(correction => new Dictionary<string, object>
            {
                ["center"] = correction.Center,
                ["radiusMm"] = correction.RadiusMm,
                ["mode"] = correction.Mode,
            }).ToList(),
            ["fallbackColorSrgb"] = hold.MeanColorSrgb,
            ["glossyFill"] = settings.GlossyFillActive(sessionGlossy)
                ? new Dictionary<string, object>
                {
                    ["enabled"] = true,
                    ["islands"] = glossy.Islands,
                    ["coverageThreshold"] = glossy.CoverageThreshold,
                    ["coverageWindowMm"] = glossy.CoverageWindowMm,
                    ["surface"] = glossy.Surface,
                }
                : null,
        };

        // Gomma: solo se ci sono tratti (senza tratti params.json resta com'era).
        if (settings.EraserStrokesOrEmpty.Count > 0)
        {
            result["eraserStrokes"] = settings.EraserStrokesOrEmpty.Select(stroke => new Dictionary<string, object>
            {
                ["id"] = stroke.Id,
                ["radiusMm"] = stroke.RadiusMm,
                ["points"] = stroke.Points,
            }).ToList();
        }

        // Forme dalla foto: solo se presenti (senza forme params.json resta com'era). Il worker passa dal riferimento della
        // presa a quello del pannello (dove vive la camera) con l'origine della presa e la superficie del pannello.
        if (settings.PhotoShapesOrEmpty.Count > 0)
        {
            result["photoShapes"] = settings.PhotoShapesOrEmpty.Select(shape => new Dictionary<string, object>
            {
                ["id"] = shape.Id,
                ["shape"] = shape.Shape,
                ["contourPx"] = shape.ContourPx,
                ["camera"] = shape.Camera,
                ["edgeMarginMm"] = shape.EdgeMarginMm,
            }).ToList();
            result["panelTransform"] = new Dictionary<string, object>
            {
                ["originMm"] = new[] { hold.OriginPanelMm[0], hold.OriginPanelMm[1] },
                ["surface"] = panelSurface ?? new double[6],
            };
        }

        return result;
    }

    /// <summary>Superficie del pannello (<c>analysis/panel.json</c>), o <c>null</c> se l'analisi manca.</summary>
    public static double[]? ReadPanelSurface(string sessionDirectory)
    {
        var panel = JsonFiles.ReadIfExists<Panel.PanelDocument>(Path.Combine(sessionDirectory, "analysis", "panel.json"));
        return panel?.Surface is { Length: 6 } surface ? surface : null;
    }
}
