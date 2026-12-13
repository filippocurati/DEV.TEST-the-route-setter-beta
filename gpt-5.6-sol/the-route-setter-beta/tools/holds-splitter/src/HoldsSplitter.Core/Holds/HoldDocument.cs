namespace HoldsSplitter.Core.Holds;

/// <summary>
/// Stato di una presa.
/// </summary>
public enum HoldStatus
{
    /// <summary>Estratta, non ancora ricostruita.</summary>
    Extracted,

    /// <summary>Ricostruita e valida: viene esportata.</summary>
    Valid,

    /// <summary>Ricostruita ma da rivedere (verifica fallita, troppa superficie inventata, troppe celle senza dati).</summary>
    ToReview,

    /// <summary>Scartata dall'utente.</summary>
    Discarded,

    /// <summary>Ricostruzione fallita (errore o tempo scaduto).</summary>
    Failed,
}

/// <summary>
/// Correzione locale della ricostruzione (§6.8): zona da riempire o da levigare.
/// </summary>
public sealed class LocalCorrection
{
    /// <summary>Centro nel riferimento della presa, in mm.</summary>
    public double[] Center { get; set; } = new double[3];

    /// <summary>Raggio in mm.</summary>
    public double RadiusMm { get; set; }

    /// <summary><c>fill</c> oppure <c>smooth</c>.</summary>
    public string Mode { get; set; } = "fill";
}

/// <summary>
/// Parametri di ricostruzione di una presa (§6.8).
/// </summary>
public sealed class ReconstructionSettings
{
    /// <summary>Quota del taglio alla base, in mm.</summary>
    public double CutHeightMm { get; set; } = 1.5;

    /// <summary>Lato della griglia di riduzione della nuvola, in mm.</summary>
    public double VoxelMm { get; set; } = 0.4;

    /// <summary>Profondità di Poisson; <c>null</c> per automatica.</summary>
    public int? PoissonDepth { get; set; }

    /// <summary>Numero di triangoli obiettivo.</summary>
    public int TargetTriangles { get; set; } = 20_000;

    /// <summary>Numero massimo di triangoli.</summary>
    public int MaxTriangles { get; set; } = 30_000;

    /// <summary>Iterazioni di levigatura Taubin globale (0 = nessuna).</summary>
    public int SmoothingIterations { get; set; }

    /// <summary>Correzioni locali.</summary>
    public List<LocalCorrection> Corrections { get; set; } = [];

    /// <summary>Copia indipendente dei parametri.</summary>
    public ReconstructionSettings Clone() => new()
    {
        CutHeightMm = CutHeightMm,
        VoxelMm = VoxelMm,
        PoissonDepth = PoissonDepth,
        TargetTriangles = TargetTriangles,
        MaxTriangles = MaxTriangles,
        SmoothingIterations = SmoothingIterations,
        Corrections = Corrections.Select(correction => new LocalCorrection
        {
            Center = (double[])correction.Center.Clone(),
            RadiusMm = correction.RadiusMm,
            Mode = correction.Mode,
        }).ToList(),
    };

    /// <summary>Vero se i parametri coincidono con quelli indicati (stesse correzioni, nello stesso ordine).</summary>
    public bool SameAs(ReconstructionSettings? other) =>
        other is not null &&
        CutHeightMm == other.CutHeightMm && VoxelMm == other.VoxelMm && PoissonDepth == other.PoissonDepth &&
        TargetTriangles == other.TargetTriangles && MaxTriangles == other.MaxTriangles &&
        SmoothingIterations == other.SmoothingIterations && Corrections.Count == other.Corrections.Count &&
        Corrections.Zip(other.Corrections).All(pair =>
            pair.First.Mode == pair.Second.Mode && pair.First.RadiusMm == pair.Second.RadiusMm &&
            pair.First.Center.SequenceEqual(pair.Second.Center));
}

/// <summary>
/// Esito dell'ultima ricostruzione.
/// </summary>
public sealed class ReconstructionRun
{
    /// <summary>Codice di uscita del worker (0, 2, altro; −1 se terminato per tempo scaduto).</summary>
    public int ExitCode { get; set; }

    /// <summary>Vero se il processo è stato terminato allo scadere del tempo massimo.</summary>
    public bool TimedOut { get; set; }

    /// <summary>Durata in secondi.</summary>
    public double DurationSeconds { get; set; }

    /// <summary>Memoria di picco del processo worker, in MB (misurata a intervalli).</summary>
    public double PeakMemoryMb { get; set; }

    /// <summary>Data e ora di fine (UTC).</summary>
    public DateTimeOffset FinishedAt { get; set; }

    /// <summary>Messaggio di errore o ultime righe dello standard error.</summary>
    public string? Message { get; set; }
}

/// <summary>
/// Contenuto di <c>holds/&lt;id&gt;/hold.json</c> (§6.7).
/// </summary>
public sealed class HoldDocument
{
    /// <summary>Versione dello schema.</summary>
    public int SchemaVersion { get; set; } = 1;

    /// <summary>Identificativo della regione da cui è stata estratta.</summary>
    public int RegionId { get; set; }

    /// <summary>Nome della presa.</summary>
    public string Name { get; set; } = string.Empty;

    /// <summary>Stato.</summary>
    public HoldStatus Status { get; set; } = HoldStatus.Extracted;

    /// <summary>Vero se lo stato è stato scelto dall'utente (la ricostruzione non lo cambia).</summary>
    public bool StatusSetByUser { get; set; }

    /// <summary>Motivi dello stato automatico, in italiano (aggiornati a ogni ricostruzione, anche se lo stato è scelto dall'utente).</summary>
    public List<string> StatusReasons { get; set; } = [];

    /// <summary>Stato deciso dall'ultima ricostruzione, indipendente dalla scelta dell'utente; <c>null</c> se non ricostruita.</summary>
    public HoldStatus? AutoStatus { get; set; }

    /// <summary>Impronta della maschera usata per l'estrazione.</summary>
    public string MaskFingerprint { get; set; } = string.Empty;

    /// <summary>Origine della presa nel riferimento del pannello (mm, Z = 0).</summary>
    public double[] OriginPanelMm { get; set; } = new double[3];

    /// <summary>Contorno della regione: poligoni nel riferimento della presa (mm), esterni antiorari, buchi orari.</summary>
    public List<List<double[]>> Contour { get; set; } = [];

    /// <summary>Contorno della regione estesa del margine, usato per l'estrazione e per la base della ricostruzione.</summary>
    public List<List<double[]>> ExtractionContour { get; set; } = [];

    /// <summary>Ingombro della regione nel riferimento della presa: x0, y0, x1, y1 (mm).</summary>
    public double[] RegionBoundsMm { get; set; } = new double[4];

    /// <summary>Ingombro dei vertici estratti nel riferimento della presa: minimo x, y, z e massimo x, y, z (mm).</summary>
    public double[] RawBoundsMm { get; set; } = new double[6];

    /// <summary>Colore medio della regione, sRGB 0–255.</summary>
    public int[] MeanColorSrgb { get; set; } = new int[3];

    /// <summary>Quota di celle senza dati nella regione.</summary>
    public double NoDataFraction { get; set; }

    /// <summary>Vero se la regione tocca il bordo del raster.</summary>
    public bool TouchesBorder { get; set; }

    /// <summary>Margine usato in estrazione, in mm.</summary>
    public double MarginMm { get; set; }

    /// <summary>Vertici in <c>raw.ply</c>.</summary>
    public int VertexCount { get; set; }

    /// <summary>Triangoli in <c>raw.ply</c>.</summary>
    public int TriangleCount { get; set; }

    /// <summary>Data e ora dell'estrazione (UTC).</summary>
    public DateTimeOffset ExtractedAt { get; set; }

    /// <summary>Parametri di ricostruzione.</summary>
    public ReconstructionSettings Reconstruction { get; set; } = new();

    /// <summary>Esito dell'ultima ricostruzione, se eseguita.</summary>
    public ReconstructionRun? LastReconstruction { get; set; }

    /// <summary>Parametri usati dall'ultima ricostruzione: se differiscono da <see cref="Reconstruction"/> c'è un ritocco da applicare.</summary>
    public ReconstructionSettings? ReconstructedWith { get; set; }

    /// <summary>
    /// Ricostruzione a cui si riferisce <c>preview.png</c> (<see cref="ReconstructionRun.FinishedAt"/>); l'anteprima è
    /// aggiornata solo se coincide con quella dell'ultima ricostruzione.
    /// </summary>
    public DateTimeOffset? PreviewOfReconstruction { get; set; }

    /// <summary>
    /// Zone con cui è stata disegnata <c>preview.png</c> (<see cref="Zones.HoldZones.AppearanceKey"/>): vuota o assente
    /// per la finitura unica. Se le zone usate cambiano (salvataggio, rimozione, prese lucide attivate o disattivate),
    /// l'anteprima non è più aggiornata.
    /// </summary>
    public string? PreviewZonesKey { get; set; }

    /// <summary>Vero se c'è un'anteprima della ricostruzione attuale, disegnata a finitura unica.</summary>
    public bool HasCurrentPreview(string holdDirectory) => HasCurrentPreview(holdDirectory, string.Empty);

    /// <summary>Vero se c'è un'anteprima della ricostruzione attuale disegnata con le zone indicate dalla chiave.</summary>
    public bool HasCurrentPreview(string holdDirectory, string zonesKey) =>
        LastReconstruction is not null && PreviewOfReconstruction == LastReconstruction.FinishedAt &&
        (PreviewZonesKey ?? string.Empty) == zonesKey &&
        File.Exists(Path.Combine(holdDirectory, FileNames.Preview));

    /// <summary>Nomi dei file nella cartella della presa.</summary>
    public static class FileNames
    {
        /// <summary>Documento della presa.</summary>
        public const string Hold = "hold.json";

        /// <summary>Mesh estratta.</summary>
        public const string Raw = "raw.ply";

        /// <summary>Parametri per il worker.</summary>
        public const string Params = "params.json";

        /// <summary>Mesh ricostruita.</summary>
        public const string Recon = "recon.ply";

        /// <summary>Metriche della ricostruzione.</summary>
        public const string Metrics = "metrics.json";

        /// <summary>Modello per il visualizzatore, con i colori di scansione (generato da <c>recon.ply</c>).</summary>
        public const string View = "view.glb";

        /// <summary>Anteprima PNG 1280×720 con fondo trasparente, generata dal browser.</summary>
        public const string Preview = "preview.png";

        /// <summary>Zone grip e lucido (§6.9).</summary>
        public const string Zones = Core.Zones.HoldZones.FileName;
    }
}
