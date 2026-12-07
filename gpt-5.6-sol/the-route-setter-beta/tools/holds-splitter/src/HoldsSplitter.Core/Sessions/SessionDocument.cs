using HoldsSplitter.Core.Regions;

namespace HoldsSplitter.Core.Sessions;

/// <summary>
/// Stato di uno stadio della pipeline (§7).
/// </summary>
public enum StageState
{
    /// <summary>Non eseguito.</summary>
    NotRun,

    /// <summary>In corso.</summary>
    Running,

    /// <summary>Completato.</summary>
    Completed,

    /// <summary>Da rieseguire perché uno stadio precedente è cambiato.</summary>
    Stale,

    /// <summary>Fallito, con messaggio.</summary>
    Failed,

    /// <summary>Interrotto: era "in corso" quando il processo si è fermato.</summary>
    Interrupted,
}

/// <summary>
/// Stadi della pipeline, nell'ordine di dipendenza.
/// </summary>
public static class Stages
{
    /// <summary>Stima del pannello, raster e identificazione delle regioni.</summary>
    public const string Analysis = "analysis";

    /// <summary>Estrazione delle prese.</summary>
    public const string Extraction = "extraction";

    /// <summary>Ricostruzione delle prese.</summary>
    public const string Reconstruction = "reconstruction";

    /// <summary>Export.</summary>
    public const string Export = "export";

    /// <summary>Ordine degli stadi.</summary>
    public static readonly IReadOnlyList<string> Ordered = [Analysis, Extraction, Reconstruction, Export];
}

/// <summary>
/// Stato registrato di uno stadio.
/// </summary>
public sealed class StageStatus
{
    /// <summary>Stato.</summary>
    public StageState State { get; set; } = StageState.NotRun;

    /// <summary>Messaggio (errore o riepilogo).</summary>
    public string? Message { get; set; }

    /// <summary>Ultimo aggiornamento (UTC).</summary>
    public DateTimeOffset? UpdatedAt { get; set; }

    /// <summary>Durata dell'ultima esecuzione, in secondi.</summary>
    public double? DurationSeconds { get; set; }
}

/// <summary>
/// Sorgente della sessione.
/// </summary>
public sealed class SessionSource
{
    /// <summary>Percorso assoluto del GLB.</summary>
    public string Path { get; set; } = string.Empty;

    /// <summary>Dimensione in byte.</summary>
    public long SizeBytes { get; set; }

    /// <summary>Data di modifica (UTC).</summary>
    public DateTimeOffset LastWriteTimeUtc { get; set; }

    /// <summary>Vertici.</summary>
    public long VertexCount { get; set; }

    /// <summary>Triangoli.</summary>
    public long TriangleCount { get; set; }

    /// <summary>Presenza del colore per vertice.</summary>
    public bool HasVertexColor { get; set; }
}

/// <summary>
/// Dati chiesti all'utente (§3).
/// </summary>
public sealed class SessionUserData
{
    /// <summary>Lato lungo del pannello, mm.</summary>
    public double PanelLongMm { get; set; }

    /// <summary>Lato corto del pannello, mm.</summary>
    public double PanelShortMm { get; set; }

    /// <summary>Numero di prese atteso, facoltativo.</summary>
    public int? ExpectedHolds { get; set; }

    /// <summary>Presenza di prese lucide.</summary>
    public bool HasGlossyHolds { get; set; }
}

/// <summary>
/// Parametri di analisi usati.
/// </summary>
public sealed class SessionAnalysisParameters
{
    /// <summary>Lato della cella richiesto, mm.</summary>
    public double CellMm { get; set; } = 0.5;

    /// <summary>Aumento automatico della cella se i vertici sono radi.</summary>
    public bool AutoCellSize { get; set; } = true;

    /// <summary>Parametri delle regioni.</summary>
    public RegionParameters Regions { get; set; } = new();

    /// <summary>Margine di estrazione, mm.</summary>
    public double MarginMm { get; set; } = 3;

    /// <summary>Lato del pannello da cui si ricava la scala.</summary>
    public HoldsSplitter.Core.Panel.ScaleSide ScaleFrom { get; set; } = HoldsSplitter.Core.Panel.ScaleSide.Long;

    /// <summary>Correzioni del pannello indicate dall'utente (angoli, misura di scala), oppure <c>null</c>.</summary>
    public HoldsSplitter.Core.Panel.PanelCorrection? PanelCorrection { get; set; }
}

/// <summary>
/// Contenuto di <c>session.json</c> (§7).
/// </summary>
public sealed class SessionDocument
{
    /// <summary>Versione dello schema.</summary>
    public int SchemaVersion { get; set; } = 1;

    /// <summary>Identificativo (nome della cartella).</summary>
    public string Id { get; set; } = string.Empty;

    /// <summary>Nome dato dall'utente.</summary>
    public string Name { get; set; } = string.Empty;

    /// <summary>Data di creazione (UTC).</summary>
    public DateTimeOffset CreatedAt { get; set; }

    /// <summary>Data di ultima modifica (UTC).</summary>
    public DateTimeOffset UpdatedAt { get; set; }

    /// <summary>Sorgente.</summary>
    public SessionSource Source { get; set; } = new();

    /// <summary>Dati dell'utente.</summary>
    public SessionUserData User { get; set; } = new();

    /// <summary>Parametri di analisi.</summary>
    public SessionAnalysisParameters Parameters { get; set; } = new();

    /// <summary>Stato degli stadi, per nome.</summary>
    public Dictionary<string, StageStatus> Stages { get; set; } = Sessions.Stages.Ordered.ToDictionary(stage => stage, _ => new StageStatus());
}
