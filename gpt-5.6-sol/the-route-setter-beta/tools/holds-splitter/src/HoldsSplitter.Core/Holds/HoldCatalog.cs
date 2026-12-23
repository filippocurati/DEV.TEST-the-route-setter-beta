using System.Globalization;
using HoldsSplitter.Core.Export;
using HoldsSplitter.Core.Imaging;
using HoldsSplitter.Core.Raster;
using HoldsSplitter.Core.Ply;
using HoldsSplitter.Core.Reconstruction;
using HoldsSplitter.Core.Regions;
using HoldsSplitter.Core.Zones;
using RegionInfo = HoldsSplitter.Core.Regions.RegionInfo;

namespace HoldsSplitter.Core.Holds;

/// <summary>
/// Riepilogo di una presa per la schermata Prese (§9.1): stato, misure e indicatori di qualità.
/// </summary>
public sealed class HoldSummary
{
    /// <summary>Identificativo della regione (e della cartella <c>holds/&lt;id&gt;</c>).</summary>
    public int Id { get; init; }

    /// <summary>Nome.</summary>
    public string Name { get; init; } = string.Empty;

    /// <summary>Vero se la presa è stata estratta.</summary>
    public bool Extracted { get; init; }

    /// <summary>Vero se l'estrazione corrisponde alla regione attuale (impronta della maschera uguale).</summary>
    public bool UpToDate { get; init; }

    /// <summary>Stato; <c>null</c> se la presa non è ancora estratta.</summary>
    public HoldStatus? Status { get; init; }

    /// <summary>Vero se lo stato è stato scelto dall'utente.</summary>
    public bool StatusSetByUser { get; init; }

    /// <summary>Stato deciso dall'ultima ricostruzione.</summary>
    public HoldStatus? AutoStatus { get; init; }

    /// <summary>Motivi dello stato automatico.</summary>
    public IReadOnlyList<string> StatusReasons { get; init; } = [];

    /// <summary>Vero se c'è una mesh ricostruita.</summary>
    public bool HasReconstruction { get; init; }

    /// <summary>Ingombro in mm (x, y, z): della mesh ricostruita, o dei dati estratti se non ricostruita.</summary>
    public double[]? SizeMm { get; init; }

    /// <summary>Triangoli della mesh ricostruita.</summary>
    public int? Triangles { get; init; }

    /// <summary>Volume, mm³.</summary>
    public double? VolumeMm3 { get; init; }

    /// <summary>Quota di superficie inventata dal riempimento (§6.8).</summary>
    public double? ReconstructedAreaRatio { get; init; }

    /// <summary>Verifiche fallite.</summary>
    public IReadOnlyList<string> FailedChecks { get; init; } = [];

    /// <summary>Bordi aperti della mesh di partenza.</summary>
    public MetricsOpenBoundaries? OpenBoundaries { get; init; }

    /// <summary>Avvisi del worker.</summary>
    public IReadOnlyList<string> Warnings { get; init; } = [];

    /// <summary>Quota di celle senza dati nella regione.</summary>
    public double NoDataFraction { get; init; }

    /// <summary>Vero se la regione tocca il bordo del pannello.</summary>
    public bool TouchesBorder { get; init; }

    /// <summary>Colore medio della regione nella foto dall'alto, sRGB.</summary>
    public int[] ScanColorSrgb { get; init; } = [];

    /// <summary>Colore finale (materiale dell'export), sRGB; <c>null</c> se non ricostruita.</summary>
    public int[]? FinalColorSrgb { get; init; }

    /// <summary>Colore finale lineare, come nel <c>baseColorFactor</c> dell'export.</summary>
    public double[]? FinalColorLinear { get; init; }

    /// <summary>Parametri di ricostruzione correnti (compresi i ritocchi non ancora applicati).</summary>
    public ReconstructionSettings? Settings { get; init; }

    /// <summary>Parametri dell'ultima ricostruzione (con <c>glossyFillEnabled</c>, il valore effettivo del passo).</summary>
    public ReconstructionSettings? ReconstructedWith { get; init; }

    /// <summary>
    /// Vero se la prossima ricostruzione userebbe il passo della zona lucida (modo della presa risolto con "prese
    /// lucide" della sessione).
    /// </summary>
    public bool GlossyFillActive { get; init; }

    /// <summary>Vero se i parametri effettivi sono cambiati dopo l'ultima ricostruzione: serve "rigenera la presa".</summary>
    public bool PendingChanges { get; init; }

    /// <summary>Elenco in italiano di cosa è cambiato rispetto all'ultima ricostruzione (vuoto se nulla).</summary>
    public IReadOnlyList<string> PendingChangeList { get; init; } = [];

    /// <summary>Note informative dell'ultima ricostruzione (non cambiano lo stato).</summary>
    public IReadOnlyList<string> StatusNotes { get; init; } = [];

    /// <summary>Esito del passo della zona lucida nell'ultima ricostruzione, se era acceso.</summary>
    public GlossyFillMetrics? GlossyFill { get; init; }

    /// <summary>Quota di superficie inventata usata dallo stato automatico (fuori dalla zona riempita, se applicata).</summary>
    public double? ReconstructedAreaRatioForStatus { get; init; }

    /// <summary>Unione automatica della regione attraverso un buco senza dati (prese lucide), da verificare.</summary>
    public AutoMergeInfo? AutoMerge { get; init; }

    /// <summary>Vero se c'è l'anteprima della ricostruzione attuale.</summary>
    public bool HasPreview { get; init; }

    /// <summary>Versione della ricostruzione, per invalidare le copie del browser (modello e anteprima).</summary>
    public string Version { get; init; } = "0";

    /// <summary>Esito dell'ultima ricostruzione.</summary>
    public ReconstructionRun? LastReconstruction { get; init; }

    /// <summary>Vero se l'export la include: valida, aggiornata, ricostruita e, con le prese lucide attive, senza zone non più valide.</summary>
    public bool Exportable { get; init; }

    /// <summary>Zone grip e lucido salvate (§6.9), se ci sono; presenti anche con le prese lucide disattivate.</summary>
    public ZoneSummary? Zones { get; init; }

    /// <summary>Esito delle forme dalla foto nell'ultima ricostruzione, se ce n'erano.</summary>
    public PhotoShapesMetrics? PhotoShapes { get; init; }

    /// <summary>Riporti dalla foto della presa, se ce ne sono.</summary>
    public PhotoTransferSummary? PhotoTransfers { get; init; }

    /// <summary>Levigatura della presa (si applica subito), se impostata; <c>null</c> se mai usata.</summary>
    public ShapeSmoothingSummary? ShapeSmoothing { get; init; }

    /// <summary>Tratti della gomma nei parametri attuali (0 se nessuno).</summary>
    public int EraserStrokes { get; init; }

    /// <summary>Esito della gomma nell'ultima ricostruzione, se aveva tratti.</summary>
    public EraserMetrics? Eraser { get; init; }
}

/// <summary>Levigatura della presa nell'elenco.</summary>
public sealed class ShapeSmoothingSummary
{
    /// <summary>Livello 0–100 (0 = spenta).</summary>
    public int Level { get; init; }

    /// <summary>Scala dei difetti tolti, mm.</summary>
    public double ScaleMm { get; init; }

    /// <summary>Sensibilità degli spigoli 0–100.</summary>
    public int EdgeSensitivity { get; init; }

    /// <summary>Tratti dell'area (leviga e proteggi).</summary>
    public int Strokes { get; init; }

    /// <summary>Chiave della forma levigata (vuota se spenta): cambia l'indirizzo della miniatura.</summary>
    public string Key { get; init; } = string.Empty;
}

/// <summary>Riporti dalla foto di una presa nell'elenco.</summary>
public sealed class PhotoTransferSummary
{
    /// <summary>Riporti di zona.</summary>
    public int Zones { get; init; }

    /// <summary>Riporti di colore.</summary>
    public int Colors { get; init; }

    /// <summary>Forme (nei parametri di ricostruzione attuali).</summary>
    public int Shapes { get; init; }

    /// <summary>Riporti di zona o colore calcolati per una ricostruzione precedente: serve "riapplica i riporti dalla foto".</summary>
    public IReadOnlyList<string> ToReapply { get; init; } = [];

    /// <summary>Riporti di colore su una selezione da riapplicare: escludono la presa dall'export finché non sono riapplicati.</summary>
    public IReadOnlyList<string> StaleColors { get; init; } = [];
}

/// <summary>
/// Stato delle zone di una presa nell'elenco.
/// </summary>
public sealed class ZoneSummary
{
    /// <summary>Stato rispetto alla ricostruzione attuale.</summary>
    public ZonesState State { get; init; }

    /// <summary>Vero se l'aspetto finale e l'export usano le zone: prese lucide attive e zone valide.</summary>
    public bool Used { get; init; }

    /// <summary>Quota dell'area nella zona lucida.</summary>
    public double GlossyFraction { get; init; }

    /// <summary>Origine: proposta automatica o manuale.</summary>
    public string Source { get; init; } = string.Empty;

    /// <summary>Data del salvataggio.</summary>
    public DateTimeOffset UpdatedAt { get; init; }

    /// <summary>Passate di levigatura della zona lucida salvate con le zone.</summary>
    public int GlossySmoothingIterations { get; init; }

    /// <summary>Intensità della levigatura (<c>normale</c> o <c>forte</c>).</summary>
    public string GlossySmoothingStrength { get; init; } = Zones.ZoneSmoothing.Strengths.Normal;
}

/// <summary>
/// Elenco delle prese di una sessione.
/// </summary>
/// <param name="Holds">Una voce per ogni regione attuale, nell'ordine delle regioni.</param>
/// <param name="Exportable">Prese che l'export includerebbe.</param>
/// <param name="ToExtract">Regioni non estratte o con l'estrazione non aggiornata.</param>
/// <param name="ToReconstruct">Prese aggiornate e non scartate ancora senza ricostruzione.</param>
public sealed record HoldList(IReadOnlyList<HoldSummary> Holds, int Exportable, int ToExtract, int ToReconstruct);

/// <summary>
/// Ritocco di una presa (§9.1): campi nulli = invariati.
/// </summary>
public sealed class HoldPatch
{
    /// <summary>Nuovo nome.</summary>
    public string? Name { get; set; }

    /// <summary>Nuovo stato: <c>valid</c>, <c>toReview</c>, <c>discarded</c>, oppure <c>auto</c> per tornare allo stato automatico.</summary>
    public string? Status { get; set; }

    /// <summary>Quota del taglio alla base, mm.</summary>
    public double? CutHeightMm { get; set; }

    /// <summary>Iterazioni di levigatura globale.</summary>
    public int? SmoothingIterations { get; set; }

    /// <summary>Numero di triangoli obiettivo.</summary>
    public int? TargetTriangles { get; set; }

    /// <summary>Elenco completo delle correzioni locali (sostituisce il precedente).</summary>
    public List<LocalCorrection>? Corrections { get; set; }

    /// <summary>Zona lucida come superficie tesa: campi nulli = invariati.</summary>
    public GlossyFillPatch? GlossyFill { get; set; }

    /// <summary>
    /// Forme dalla foto: elenco completo delle forme da tenere, nell'ordine voluto (le forme non elencate sono tolte).
    /// Ogni voce indica una forma esistente per <c>id</c> e può cambiarne <c>shape</c> ed <c>edgeMarginMm</c>; le
    /// forme nuove si aggiungono con i riporti dalla foto (servono foto e contorno).
    /// </summary>
    public List<PhotoShapePatch>? PhotoShapes { get; set; }

    /// <summary>
    /// Vero per tornare ai parametri dell'ultima ricostruzione ("Annulla le modifiche"): applicato prima degli altri campi.
    /// </summary>
    public bool? RevertToLastReconstruction { get; set; }

    /// <summary>
    /// Gomma: <c>{ clear?, remove?: [id], add?: [{ radiusMm, points: [[x,y,z], …] }] }</c>, applicati in quest'ordine;
    /// i tratti nuovi ricevono id <c>g&lt;n&gt;</c> mai riusati e vengono compattati. Vale con "Rigenera la presa".
    /// </summary>
    public BrushStrokesPatch? Eraser { get; set; }
}

/// <summary>Ritocco di una forma dalla foto esistente: campi nulli = invariati.</summary>
public sealed class PhotoShapePatch
{
    /// <summary>Identificativo della forma (<c>r&lt;n&gt;</c>).</summary>
    public string? Id { get; set; }

    /// <summary><c>piana</c> o <c>curva</c>.</summary>
    public string? Shape { get; set; }

    /// <summary>Margine dallo spigolo, mm (0–10).</summary>
    public double? EdgeMarginMm { get; set; }
}

/// <summary>Ritocco della zona lucida come superficie tesa: campi nulli = invariati.</summary>
public sealed class GlossyFillPatch
{
    /// <summary><c>auto</c> (segue "prese lucide" della sessione), <c>on</c> o <c>off</c>.</summary>
    public string? Mode { get; set; }

    /// <summary><c>coherent</c>, <c>discard</c> o <c>keep</c>.</summary>
    public string? Islands { get; set; }

    /// <summary><c>membrane</c> (piana o tesa) o <c>biharmonic</c> (curva o bombata).</summary>
    public string? Surface { get; set; }

    /// <summary>Soglia di copertura (0,1–0,9).</summary>
    public double? CoverageThreshold { get; set; }

    /// <summary>Finestra di copertura, mm (3–15).</summary>
    public double? CoverageWindowMm { get; set; }
}

/// <summary>
/// Lettura dello stato delle prese, ritocchi, modello del visualizzatore e anteprime (§9.1, §9.2).
/// </summary>
public static class HoldCatalog
{
    /// <summary>Limiti dei ritocchi parametrici.</summary>
    public static class Limits
    {
        /// <summary>Quota di taglio minima, mm.</summary>
        public const double MinCutHeightMm = 0.5;

        /// <summary>Quota di taglio massima, mm.</summary>
        public const double MaxCutHeightMm = 10;

        /// <summary>Iterazioni massime di levigatura globale.</summary>
        public const int MaxSmoothingIterations = 50;

        /// <summary>Triangoli obiettivo minimi (§5.3).</summary>
        public const int MinTargetTriangles = 15_000;

        /// <summary>Triangoli obiettivo massimi (§5.3).</summary>
        public const int MaxTargetTriangles = 30_000;

        /// <summary>Raggio minimo di una correzione locale, mm.</summary>
        public const double MinRadiusMm = 0.5;

        /// <summary>Raggio massimo di una correzione locale, mm.</summary>
        public const double MaxRadiusMm = 40;

        /// <summary>Numero massimo di correzioni locali per presa.</summary>
        public const int MaxCorrections = 40;

        /// <summary>Distanza massima del centro di una correzione dall'origine della presa, mm.</summary>
        public const double MaxCenterDistanceMm = 1000;

        /// <summary>Soglia di copertura minima della zona lucida.</summary>
        public const double MinCoverageThreshold = 0.1;

        /// <summary>Soglia di copertura massima della zona lucida.</summary>
        public const double MaxCoverageThreshold = 0.9;

        /// <summary>Finestra di copertura minima, mm (il worker non scende sotto 3 celle di 1 mm).</summary>
        public const double MinCoverageWindowMm = 3;

        /// <summary>Finestra di copertura massima, mm.</summary>
        public const double MaxCoverageWindowMm = 15;
    }

    /// <summary>Cartella di una presa.</summary>
    public static string HoldDirectory(string sessionDirectory, int id) =>
        Path.Combine(sessionDirectory, "holds", id.ToString(CultureInfo.InvariantCulture));

    /// <summary>
    /// Elenca le prese delle regioni attuali. Le cartelle di regioni eliminate non compaiono. <paramref name="glossyEnabled"/>
    /// è l'impostazione "prese lucide" della sessione: decide se le zone salvate valgono per anteprime ed export.
    /// </summary>
    public static HoldList List(string sessionDirectory, RegionsDocument regions, bool glossyEnabled = false)
    {
        var holds = regions.Regions.Select(region => Describe(sessionDirectory, region, glossyEnabled)).ToList();
        return new HoldList(
            holds,
            holds.Count(hold => hold.Exportable),
            holds.Count(hold => !hold.Extracted || !hold.UpToDate),
            holds.Count(hold => hold.Extracted && hold.UpToDate && !hold.HasReconstruction && hold.Status != HoldStatus.Discarded));
    }

    /// <summary>Riepilogo di una presa a partire dalla regione attuale.</summary>
    public static HoldSummary Describe(string sessionDirectory, RegionInfo region, bool glossyEnabled = false)
    {
        var directory = HoldDirectory(sessionDirectory, region.Id);
        var hold = JsonFiles.ReadIfExists<HoldDocument>(Path.Combine(directory, HoldDocument.FileNames.Hold));
        if (hold is null)
        {
            return new HoldSummary
            {
                Id = region.Id,
                Name = $"Presa {region.Id}",
                NoDataFraction = region.NoDataFraction,
                TouchesBorder = region.TouchesBorder,
                ScanColorSrgb = region.MeanColorSrgb,
                AutoMerge = region.AutoMerge,
                SizeMm = [Math.Round(region.BoundsMm[2] - region.BoundsMm[0], 2), Math.Round(region.BoundsMm[3] - region.BoundsMm[1], 2), Math.Round(region.MaxHeightMm, 2)],
            };
        }

        var upToDate = hold.MaskFingerprint == region.Fingerprint;
        var hasRecon = File.Exists(Path.Combine(directory, HoldDocument.FileNames.Recon));
        var metrics = hasRecon ? ReadMetrics(directory) : null;
        var size = metrics?.BoundsMm?.Size is { Length: 3 } reconSize
            ? reconSize
            : hold.VertexCount > 0
                ? [Math.Round(hold.RawBoundsMm[3] - hold.RawBoundsMm[0], 2), Math.Round(hold.RawBoundsMm[4] - hold.RawBoundsMm[1], 2), Math.Round(hold.RawBoundsMm[5], 2)]
                : null;
        var zones = hasRecon || File.Exists(Path.Combine(directory, HoldZones.FileName)) ? HoldZones.Read(directory) : null;
        var zonesUsed = glossyEnabled && zones?.State == ZonesState.Valid;
        var zonesBlockExport = glossyEnabled && zones?.State == ZonesState.Stale;
        var appearanceKey = hasRecon ? Photos.PhotoTransfers.AppearanceKey(directory, glossyEnabled) : string.Empty;
        var transfers = File.Exists(Path.Combine(directory, Photos.PhotoTransfers.FileName)) ? Photos.PhotoTransfers.Read(directory) : null;
        var reconFingerprint = transfers is { Transfers.Count: > 0 } ? HoldZones.ReconFingerprint(directory) : null;
        var staleColors = hasRecon && transfers is not null ? Photos.PhotoTransfers.StaleSelectionColors(directory) : [];
        var shapeCount = hold.Reconstruction.PhotoShapesOrEmpty.Count;
        var pendingList = hold.LastReconstruction is null ? new List<string>() : hold.Reconstruction.DifferencesFrom(hold.ReconstructedWith, glossyEnabled);
        var smoothing = hold.ShapeSmoothing;
        return new HoldSummary
        {
            Id = region.Id,
            Name = hold.Name,
            Extracted = true,
            UpToDate = upToDate,
            Status = hold.Status,
            StatusSetByUser = hold.StatusSetByUser,
            AutoStatus = hold.AutoStatus,
            StatusReasons = hold.StatusReasons,
            HasReconstruction = hasRecon,
            SizeMm = size,
            Triangles = metrics?.Triangles,
            VolumeMm3 = metrics?.VolumeMm3,
            ReconstructedAreaRatio = metrics?.ReconstructedAreaRatio,
            FailedChecks = metrics?.FailedChecks ?? [],
            OpenBoundaries = metrics?.OpenBoundaries,
            Warnings = metrics?.Warnings ?? [],
            NoDataFraction = hold.NoDataFraction,
            TouchesBorder = hold.TouchesBorder,
            ScanColorSrgb = hold.MeanColorSrgb,
            FinalColorSrgb = metrics?.MeanColorSrgb ?? metrics?.MeanColorLinear.Select(value => (int)ColorSpace.LinearToSrgbByte((float)value)).ToArray(),
            FinalColorLinear = metrics?.MeanColorLinear,
            Settings = hold.Reconstruction,
            ReconstructedWith = hold.ReconstructedWith,
            GlossyFillActive = hold.Reconstruction.GlossyFillActive(glossyEnabled),
            PendingChanges = pendingList.Count > 0,
            PendingChangeList = pendingList,
            StatusNotes = hold.StatusNotes,
            GlossyFill = metrics?.GlossyFill is { Enabled: true } glossyMetrics ? glossyMetrics : null,
            ReconstructedAreaRatioForStatus = metrics?.ReconstructedAreaRatioForStatus,
            AutoMerge = region.AutoMerge,
            HasPreview = hold.HasCurrentPreview(directory, appearanceKey),
            Version = hold.LastReconstruction is { } run ? run.FinishedAt.UtcTicks.ToString(CultureInfo.InvariantCulture) : "0",
            LastReconstruction = hold.LastReconstruction,
            Exportable = upToDate && hasRecon && hold.Status == HoldStatus.Valid && !zonesBlockExport && staleColors.Count == 0,
            PhotoShapes = metrics?.PhotoShapes is { Enabled: true } shapeMetrics ? shapeMetrics : null,
            PhotoTransfers = transfers is { Transfers.Count: > 0 } || shapeCount > 0
                ? new PhotoTransferSummary
                {
                    Zones = transfers?.Transfers.Count(item => item.Kind == Photos.TransferKinds.Zone) ?? 0,
                    Colors = transfers?.Transfers.Count(item => item.Kind == Photos.TransferKinds.Color) ?? 0,
                    Shapes = shapeCount,
                    ToReapply = transfers?.Transfers.Where(item => Photos.PhotoTransfers.NeedsReapply(item, reconFingerprint)).Select(item => item.Id).ToList() ?? [],
                    StaleColors = staleColors,
                }
                : null,
            ShapeSmoothing = smoothing is null
                ? null
                : new ShapeSmoothingSummary
                {
                    Level = smoothing.Level,
                    ScaleMm = Smoothing.HoldSmoothing.ScaleMm(smoothing.Level),
                    EdgeSensitivity = smoothing.EdgeSensitivity,
                    Strokes = smoothing.Strokes.Count,
                    Key = smoothing.Key(hold.SmoothingFixedBelowZMm),
                },
            EraserStrokes = hold.Reconstruction.EraserStrokesOrEmpty.Count,
            Eraser = metrics?.Eraser is { Enabled: true } eraserMetrics ? eraserMetrics : null,
            Zones = zones is { Document: { } document }
                ? new ZoneSummary
                {
                    State = zones.State,
                    Used = zonesUsed,
                    GlossyFraction = document.GlossyFraction,
                    Source = document.Source,
                    UpdatedAt = document.UpdatedAt,
                    GlossySmoothingIterations = document.GlossySmoothingIterations,
                    GlossySmoothingStrength = document.GlossySmoothingStrength,
                }
                : null,
        };
    }

    /// <summary>
    /// Applica un ritocco a <c>hold.json</c> (nome, stato, parametri, correzioni locali). Solleva
    /// <see cref="ArgumentException"/> con un messaggio in italiano se un valore non è valido; in quel caso nulla cambia.
    /// I parametri valgono dalla prossima ricostruzione. <paramref name="sessionGlossy"/> ("prese lucide" della sessione)
    /// serve solo a <see cref="HoldPatch.RevertToLastReconstruction"/>, per ritrovare la scelta della zona lucida.
    /// </summary>
    public static HoldDocument ApplyPatch(string holdDirectory, HoldPatch patch, bool sessionGlossy = false)
    {
        var path = Path.Combine(holdDirectory, HoldDocument.FileNames.Hold);
        var hold = JsonFiles.Read<HoldDocument>(path);
        if (patch.RevertToLastReconstruction == true)
        {
            hold.Reconstruction = RevertedSettings(hold, sessionGlossy);
        }

        if (patch.Name is not null)
        {
            var name = patch.Name.Trim();
            if (name.Length is 0 or > 100)
            {
                throw new ArgumentException("Il nome della presa non può essere vuoto (al più 100 caratteri).");
            }

            hold.Name = name;
        }

        var settings = hold.Reconstruction;
        if (patch.CutHeightMm is { } cut)
        {
            if (!double.IsFinite(cut) || cut < Limits.MinCutHeightMm || cut > Limits.MaxCutHeightMm)
            {
                throw new ArgumentException(string.Format(ItalianNumbers.Format, "L'altezza del taglio deve essere tra {0:0.0} e {1:0.0} mm.", Limits.MinCutHeightMm, Limits.MaxCutHeightMm));
            }

            settings.CutHeightMm = Math.Round(cut, 2);
        }

        if (patch.SmoothingIterations is { } smoothing)
        {
            if (smoothing < 0 || smoothing > Limits.MaxSmoothingIterations)
            {
                throw new ArgumentException($"Le iterazioni di levigatura devono essere tra 0 e {Limits.MaxSmoothingIterations}.");
            }

            settings.SmoothingIterations = smoothing;
        }

        if (patch.TargetTriangles is { } target)
        {
            if (target < Limits.MinTargetTriangles || target > Math.Min(Limits.MaxTargetTriangles, settings.MaxTriangles))
            {
                throw new ArgumentException(string.Format(ItalianNumbers.Format, "Il numero di triangoli deve essere tra {0:#,0} e {1:#,0}.", Limits.MinTargetTriangles, Math.Min(Limits.MaxTargetTriangles, settings.MaxTriangles)));
            }

            settings.TargetTriangles = target;
        }

        if (patch.Corrections is { } corrections)
        {
            settings.Corrections = ValidateCorrections(corrections);
        }

        if (patch.GlossyFill is { } glossyPatch)
        {
            settings.GlossyFill = ValidateGlossyFill(settings.GlossyFillOrDefault.Clone(), glossyPatch);
        }

        if (patch.PhotoShapes is { } shapePatches)
        {
            settings.PhotoShapes = ValidatePhotoShapes(settings.PhotoShapesOrEmpty, shapePatches);
        }

        if (patch.Eraser is { } eraserPatch)
        {
            var next = hold.EraserNextNumber;
            var strokes = BrushStrokes.ApplyPatch(settings.EraserStrokesOrEmpty, eraserPatch, BrushStrokes.EraserLimits, "g", false, ref next, "Gomma");
            settings.EraserStrokes = strokes.Count > 0 ? strokes : null;
            hold.EraserNextNumber = next;
        }

        if (patch.Status is { } status)
        {
            ApplyStatus(hold, status, File.Exists(Path.Combine(holdDirectory, HoldDocument.FileNames.Recon)));
        }

        JsonFiles.WriteAtomic(path, hold);
        return hold;
    }

    /// <summary>
    /// Parametri dell'ultima ricostruzione da rimettere come attuali ("Annulla le modifiche"). La scelta della zona
    /// lucida torna quella di allora se con la sessione di oggi dà lo stesso valore effettivo; altrimenti (ad esempio
    /// modo <c>auto</c> e "prese lucide" cambiato dopo) diventa esplicita, accesa o spenta come allora. Senza
    /// ricostruzione registrata i parametri restano quelli attuali.
    /// </summary>
    public static ReconstructionSettings RevertedSettings(HoldDocument hold, bool sessionGlossy)
    {
        if (hold.ReconstructedWith is not { } run)
        {
            return hold.Reconstruction;
        }

        var reverted = run.Clone();
        var enabledThen = run.GlossyFillUsed;
        reverted.GlossyFillEnabled = null;
        var glossy = run.GlossyFill?.Clone() ?? (run.GlossyFillEnabled is not null ? new GlossyFillSettings() : new GlossyFillSettings
        {
            // Ricostruzione precedente al passo: spento, gli altri valori restano quelli scelti ora.
            Mode = GlossyFillSettings.ModeOff,
            Islands = hold.Reconstruction.GlossyFillOrDefault.Islands,
            CoverageThreshold = hold.Reconstruction.GlossyFillOrDefault.CoverageThreshold,
            CoverageWindowMm = hold.Reconstruction.GlossyFillOrDefault.CoverageWindowMm,
            Surface = hold.Reconstruction.GlossyFillOrDefault.Surface,
        });
        if (GlossyFillSettings.Resolve(glossy.Mode, sessionGlossy) != enabledThen)
        {
            glossy.Mode = enabledThen ? GlossyFillSettings.ModeOn : GlossyFillSettings.ModeOff;
        }

        reverted.GlossyFill = glossy;
        return reverted;
    }

    /// <summary>Controlla e applica il ritocco della zona lucida (422 dall'API se un valore non è valido).</summary>
    public static GlossyFillSettings ValidateGlossyFill(GlossyFillSettings current, GlossyFillPatch patch)
    {
        if (patch.Mode is { } mode)
        {
            if (!GlossyFillSettings.Modes.Contains(mode))
            {
                throw new ArgumentException("Zona lucida: il modo deve essere 'auto' (segue \"prese lucide\" della sessione), 'on' o 'off'.");
            }

            current.Mode = mode;
        }

        if (patch.Islands is { } islands)
        {
            if (!GlossyFillSettings.IslandModes.Contains(islands))
            {
                throw new ArgumentException("Zona lucida: le isole devono essere 'coherent', 'discard' o 'keep'.");
            }

            current.Islands = islands;
        }

        if (patch.Surface is { } surface)
        {
            if (!GlossyFillSettings.SurfaceModes.Contains(surface))
            {
                throw new ArgumentException("Zona lucida: la superficie deve essere 'membrane' (piana o tesa) o 'biharmonic' (curva o bombata).");
            }

            current.Surface = surface;
        }

        if (patch.CoverageThreshold is { } threshold)
        {
            if (!double.IsFinite(threshold) || threshold < Limits.MinCoverageThreshold || threshold > Limits.MaxCoverageThreshold)
            {
                throw new ArgumentException(string.Format(ItalianNumbers.Format, "Zona lucida: la soglia di copertura deve essere tra {0:0.0} e {1:0.0}.", Limits.MinCoverageThreshold, Limits.MaxCoverageThreshold));
            }

            current.CoverageThreshold = Math.Round(threshold, 2);
        }

        if (patch.CoverageWindowMm is { } window)
        {
            if (!double.IsFinite(window) || window < Limits.MinCoverageWindowMm || window > Limits.MaxCoverageWindowMm)
            {
                throw new ArgumentException(string.Format(ItalianNumbers.Format, "Zona lucida: la finestra di copertura deve essere tra {0:0} e {1:0} mm.", Limits.MinCoverageWindowMm, Limits.MaxCoverageWindowMm));
            }

            current.CoverageWindowMm = Math.Round(window, 1);
        }

        return current;
    }

    /// <summary>
    /// Controlla e applica il ritocco delle forme dalla foto: ogni voce deve indicare una forma esistente, senza
    /// doppioni; restituisce il nuovo elenco (<c>null</c> se vuoto).
    /// </summary>
    public static List<PhotoShapeSetting>? ValidatePhotoShapes(IReadOnlyList<PhotoShapeSetting> current, IReadOnlyList<PhotoShapePatch?> patches)
    {
        var result = new List<PhotoShapeSetting>();
        foreach (var patch in patches)
        {
            var existing = patch?.Id is { } id ? current.FirstOrDefault(shape => string.Equals(shape.Id, id, StringComparison.OrdinalIgnoreCase)) : null;
            if (existing is null)
            {
                throw new ArgumentException($"Forma dalla foto inesistente: '{patch?.Id}'. Le forme nuove si aggiungono con i riporti dalla foto.");
            }

            if (result.Any(shape => shape.Id == existing.Id))
            {
                throw new ArgumentException($"Forma dalla foto ripetuta: {existing.Id}.");
            }

            var shape = existing.Clone();
            if (patch!.Shape is { } kind)
            {
                if (!PhotoShapeSetting.Shapes.Contains(kind))
                {
                    throw new ArgumentException("Forma non valida: 'piana' (faccia piana) o 'curva' (superficie liscia curva).");
                }

                shape.Shape = kind;
            }

            if (patch.EdgeMarginMm is { } margin)
            {
                if (!double.IsFinite(margin) || margin < 0 || margin > PhotoShapeSetting.MaxEdgeMarginMm)
                {
                    throw new ArgumentException(string.Format(ItalianNumbers.Format, "Il margine dallo spigolo deve essere tra 0 e {0:0} mm.", PhotoShapeSetting.MaxEdgeMarginMm));
                }

                shape.EdgeMarginMm = Math.Round(margin, 2);
            }

            result.Add(shape);
        }

        return result.Count > 0 ? result : null;
    }

    /// <summary>Controlla e normalizza le correzioni locali (centro arrotondato al centesimo di mm).</summary>
    public static List<LocalCorrection> ValidateCorrections(IReadOnlyList<LocalCorrection?> corrections)
    {
        if (corrections.Count > Limits.MaxCorrections)
        {
            throw new ArgumentException($"Al più {Limits.MaxCorrections} correzioni locali per presa.");
        }

        var result = new List<LocalCorrection>();
        foreach (var correction in corrections)
        {
            if (correction is null || correction.Mode is not ("fill" or "smooth"))
            {
                throw new ArgumentException("Ogni correzione deve essere di tipo 'fill' (riempi) o 'smooth' (liscia).");
            }

            if (correction.Center is not { Length: 3 } center || center.Any(value => !double.IsFinite(value)) ||
                Math.Sqrt(center.Sum(value => value * value)) > Limits.MaxCenterDistanceMm)
            {
                throw new ArgumentException("Il centro di una correzione deve essere un punto (x, y, z) in mm vicino alla presa.");
            }

            if (!double.IsFinite(correction.RadiusMm) || correction.RadiusMm < Limits.MinRadiusMm || correction.RadiusMm > Limits.MaxRadiusMm)
            {
                throw new ArgumentException(string.Format(ItalianNumbers.Format, "Il raggio di una correzione deve essere tra {0:0.0} e {1:0} mm.", Limits.MinRadiusMm, Limits.MaxRadiusMm));
            }

            result.Add(new LocalCorrection
            {
                Mode = correction.Mode,
                Center = center.Select(value => Math.Round(value, 2)).ToArray(),
                RadiusMm = Math.Round(correction.RadiusMm, 2),
            });
        }

        return result;
    }

    private static void ApplyStatus(HoldDocument hold, string status, bool hasRecon)
    {
        switch (status)
        {
            case "auto":
                hold.StatusSetByUser = false;
                hold.Status = hold.AutoStatus ?? (hasRecon ? HoldStatus.ToReview : HoldStatus.Extracted);
                return;
            case "valid":
                if (!hasRecon)
                {
                    throw new ArgumentException("La presa non è ricostruita: non può essere segnata come valida.");
                }

                hold.Status = HoldStatus.Valid;
                break;
            case "toReview":
                hold.Status = HoldStatus.ToReview;
                break;
            case "discarded":
                hold.Status = HoldStatus.Discarded;
                break;
            default:
                throw new ArgumentException("Stato non valido: usa valid, toReview, discarded o auto.");
        }

        hold.StatusSetByUser = true;
    }

    /// <summary>
    /// Percorso di <c>view.glb</c>, generato da <c>recon.ply</c> se manca o è più vecchio; <c>null</c> se la presa
    /// non è ricostruita.
    /// </summary>
    public static string? EnsureView(string holdDirectory)
    {
        var recon = Path.Combine(holdDirectory, HoldDocument.FileNames.Recon);
        if (!File.Exists(recon))
        {
            return null;
        }

        var view = Path.Combine(holdDirectory, HoldDocument.FileNames.View);
        if (!File.Exists(view) || File.GetLastWriteTimeUtc(view) < File.GetLastWriteTimeUtc(recon))
        {
            HoldExporter.WriteViewGlb(view, PlyReader.Read(recon));
        }

        return view;
    }

    /// <summary>
    /// Salva l'anteprima generata dal browser dopo averla controllata (§6.10). Solleva <see cref="ArgumentException"/>
    /// se non è un PNG 1280×720 con canale alfa e fondo trasparente, <see cref="InvalidOperationException"/> se la presa
    /// non è ricostruita. L'anteprima viene registrata come disegnata con le zone attuali, se <paramref name="glossyEnabled"/>
    /// e le zone sono valide, altrimenti a finitura unica: il browser la disegna con lo stesso criterio.
    /// </summary>
    public static PreviewCheck SavePreview(string holdDirectory, byte[] png, bool glossyEnabled = false)
    {
        var path = Path.Combine(holdDirectory, HoldDocument.FileNames.Hold);
        var hold = JsonFiles.Read<HoldDocument>(path);
        if (hold.LastReconstruction is null || !File.Exists(Path.Combine(holdDirectory, HoldDocument.FileNames.Recon)))
        {
            throw new InvalidOperationException("La presa non è ricostruita: l'anteprima si genera dopo la ricostruzione.");
        }

        var check = PreviewValidator.Validate(png);
        if (!check.Ok)
        {
            throw new ArgumentException(check.Error);
        }

        var preview = Path.Combine(holdDirectory, HoldDocument.FileNames.Preview);
        var temporary = $"{preview}.{Guid.NewGuid():N}.tmp";
        try
        {
            File.WriteAllBytes(temporary, png);
            SafeFile.Replace(temporary, preview);
        }
        finally
        {
            SafeFile.TryDelete(temporary);
        }

        hold.PreviewOfReconstruction = hold.LastReconstruction.FinishedAt;
        var key = Photos.PhotoTransfers.AppearanceKey(holdDirectory, glossyEnabled);
        hold.PreviewZonesKey = key.Length > 0 ? key : null;
        JsonFiles.WriteAtomic(path, hold);
        return check;
    }

    private static ReconstructionMetrics? ReadMetrics(string directory)
    {
        try
        {
            return JsonFiles.ReadIfExists<ReconstructionMetrics>(Path.Combine(directory, HoldDocument.FileNames.Metrics));
        }
        catch (InvalidDataException)
        {
            return null;
        }
    }
}
