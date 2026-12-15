using HoldsSplitter.Api.Jobs;
using HoldsSplitter.Core.Glb;
using HoldsSplitter.Core.Panel;
using HoldsSplitter.Core.Regions;
using HoldsSplitter.Core.Sessions;

namespace HoldsSplitter.Api;

/// <summary>Errore restituito dall'API.</summary>
/// <param name="Error">Messaggio in italiano per l'utente.</param>
public sealed record ApiError(string Error);

/// <summary>Voce di un elenco del file system.</summary>
/// <param name="Name">Nome mostrato.</param>
/// <param name="Path">Percorso assoluto.</param>
/// <param name="Kind"><c>drive</c>, <c>directory</c> o <c>file</c>.</param>
/// <param name="SizeBytes">Dimensione, solo per i file.</param>
public sealed record FileSystemEntry(string Name, string Path, string Kind, long? SizeBytes);

/// <summary>Contenuto di una cartella: sottocartelle e file <c>.glb</c>.</summary>
/// <param name="Path">Cartella elencata; <c>null</c> per l'elenco delle unità.</param>
/// <param name="Parent">Cartella superiore; <c>null</c> se è la radice di un'unità o l'elenco delle unità.</param>
/// <param name="Entries">Voci, prima le cartelle poi i file.</param>
public sealed record FileSystemListing(string? Path, string? Parent, IReadOnlyList<FileSystemEntry> Entries);

/// <summary>Richiesta di ispezione di un GLB.</summary>
/// <param name="Path">Percorso assoluto del file.</param>
public sealed record InspectRequest(string? Path);

/// <summary>Riepilogo di un GLB per la schermata Nuova sessione.</summary>
/// <param name="Info">Dati letti dall'intestazione.</param>
public sealed record InspectResponse(GlbModelInfo Info);

/// <summary>Richiesta di creazione di una sessione (§9.1, Nuova sessione).</summary>
public sealed record CreateSessionRequest
{
    /// <summary>Nome della sessione.</summary>
    public string? Name { get; init; }

    /// <summary>Percorso assoluto del GLB.</summary>
    public string? SourcePath { get; init; }

    /// <summary>Lato lungo del pannello, mm.</summary>
    public double PanelLongMm { get; init; }

    /// <summary>Lato corto del pannello, mm.</summary>
    public double PanelShortMm { get; init; }

    /// <summary>Presenza di prese lucide.</summary>
    public bool HasGlossyHolds { get; init; }

    /// <summary>Numero di prese atteso, facoltativo.</summary>
    public int? ExpectedHolds { get; init; }

    /// <summary>Sporgenza minima, mm (parametro avanzato).</summary>
    public double? MinHeightMm { get; init; }

    /// <summary>Area minima, mm² (parametro avanzato).</summary>
    public double? MinAreaMm2 { get; init; }

    /// <summary>Raggio dell'apertura, mm (parametro avanzato).</summary>
    public double? OpeningMm { get; init; }

    /// <summary>Lato della cella, mm (parametro avanzato; con un valore esplicito l'aumento automatico è disattivato).</summary>
    public double? CellMm { get; init; }

    /// <summary>Lato da cui ricavare la scala.</summary>
    public ScaleSide? ScaleFrom { get; init; }

    /// <summary>Se vero, avvia subito l'analisi.</summary>
    public bool Analyze { get; init; }
}

/// <summary>Esito della creazione di una sessione.</summary>
/// <param name="Session">Sessione creata.</param>
/// <param name="Job">Lavoro di analisi avviato, se richiesto e possibile.</param>
/// <param name="Warning">Avviso, ad esempio se l'analisi non è partita perché un altro lavoro è in corso.</param>
public sealed record CreateSessionResponse(SessionDetail Session, JobInfo? Job, string? Warning);

/// <summary>Riga dell'elenco delle sessioni (§9.1, Sessioni).</summary>
/// <param name="Id">Identificativo (nome della cartella).</param>
/// <param name="Name">Nome.</param>
/// <param name="CreatedAt">Creazione.</param>
/// <param name="UpdatedAt">Ultima modifica.</param>
/// <param name="Stages">Stato degli stadi.</param>
/// <param name="Regions">Numero di regioni (prese), se l'analisi c'è.</param>
/// <param name="ExpectedHolds">Numero di prese atteso.</param>
/// <param name="SourcePath">File sorgente.</param>
/// <param name="Busy">Vero se un lavoro la sta elaborando.</param>
public sealed record SessionSummary(
    string Id, string Name, DateTimeOffset CreatedAt, DateTimeOffset UpdatedAt, IReadOnlyDictionary<string, StageStatus> Stages,
    int? Regions, int? ExpectedHolds, string SourcePath, bool Busy);

/// <summary>Stato di una sessione con i dati dell'analisi.</summary>
/// <param name="Session">Documento <c>session.json</c>.</param>
/// <param name="Warnings">Avvisi all'apertura (sorgente cambiato o mancante, lavoro interrotto).</param>
/// <param name="Busy">Vero se un lavoro la sta elaborando.</param>
/// <param name="Analysis">Dati dell'analisi, se completata.</param>
public sealed record SessionDetail(SessionDocument Session, IReadOnlyList<string> Warnings, bool Busy, AnalysisInfo? Analysis);

/// <summary>Riepilogo dell'analisi di una sessione.</summary>
/// <param name="RasterWidth">Colonne del raster.</param>
/// <param name="RasterHeight">Righe del raster.</param>
/// <param name="CellMm">Lato della cella, mm.</param>
/// <param name="Revision">Revisione delle etichette (per invalidare le copie nel browser).</param>
/// <param name="UndoDepth">Operazioni annullabili.</param>
/// <param name="UndoOperation">Operazione che verrebbe annullata.</param>
/// <param name="Files">File di analisi disponibili tra quelli serviti.</param>
public sealed record AnalysisInfo(int RasterWidth, int RasterHeight, double CellMm, int Revision, int UndoDepth, string? UndoOperation, IReadOnlyList<string> Files);

/// <summary>Punto nel riferimento del pannello, mm.</summary>
/// <param name="X">X.</param>
/// <param name="Y">Y.</param>
public sealed record PointDto(double X, double Y)
{
    /// <summary>Conversione nel tipo del nucleo.</summary>
    public PointMm ToPoint() => new(X, Y);
}

/// <summary>Operazione sulle regioni (§6.6).</summary>
public sealed record RegionOperationRequest
{
    /// <summary><c>merge</c>, <c>split</c>, <c>delete</c>, <c>add</c>, <c>recompute</c>.</summary>
    public string? Op { get; init; }

    /// <summary>Regioni da unire.</summary>
    public int[]? Ids { get; init; }

    /// <summary>Regione da dividere o eliminare.</summary>
    public int? Id { get; init; }

    /// <summary>Spezzata (dividi) o poligono (aggiungi), mm nel riferimento del pannello.</summary>
    public PointDto[]? Points { get; init; }

    /// <summary>Regione da estendere con il poligono (aggiungi); nulla per una regione nuova.</summary>
    public int? TargetId { get; init; }

    /// <summary>Nuovi parametri (ricalcola).</summary>
    public RegionParameters? Parameters { get; init; }
}

/// <summary>Esito di un'operazione sulle regioni.</summary>
/// <param name="Operation">Descrizione dell'operazione applicata.</param>
/// <param name="ResultIds">Regioni risultanti.</param>
/// <param name="Regions">Documento delle regioni aggiornato.</param>
/// <param name="UndoDepth">Operazioni annullabili.</param>
/// <param name="UndoOperation">Operazione che verrebbe annullata.</param>
/// <param name="Notices">
/// Avvisi dell'operazione da mostrare all'utente: regioni rimaste separate dopo "aggiungi", regioni unite
/// automaticamente attraverso buchi senza dati dopo "ricalcola" con le prese lucide.
/// </param>
public sealed record RegionOperationResponse(
    string Operation, IReadOnlyList<int> ResultIds, RegionsDocument Regions, int UndoDepth, string? UndoOperation, IReadOnlyList<string>? Notices = null);

/// <summary>Correzione del pannello (§6.2, §6.3). Ogni richiesta valida riesegue l'analisi.</summary>
public sealed record PanelCorrectionRequest
{
    /// <summary>Quattro angoli del rettangolo, mm nel riferimento del pannello attuale.</summary>
    public PointDto[]? Corners { get; init; }

    /// <summary>Misura di scala tra due punti.</summary>
    public ScaleMeasureDto? ScaleMeasure { get; init; }

    /// <summary>Torna al rettangolo automatico.</summary>
    public bool ResetCorners { get; init; }

    /// <summary>Torna alla scala dai lati dichiarati.</summary>
    public bool ResetScale { get; init; }

    /// <summary>Lato da cui ricavare la scala, se cambia.</summary>
    public ScaleSide? ScaleFrom { get; init; }
}

/// <summary>Misura di scala: due punti e la loro distanza reale.</summary>
/// <param name="A">Primo punto, mm nel riferimento del pannello attuale.</param>
/// <param name="B">Secondo punto.</param>
/// <param name="DistanceMm">Distanza reale, mm.</param>
public sealed record ScaleMeasureDto(PointDto A, PointDto B, double DistanceMm);

/// <summary>Risposta con il lavoro avviato o in corso.</summary>
/// <param name="Job">Lavoro.</param>
public sealed record JobResponse(JobInfo? Job);

/// <summary>Richiesta di "conferma e dividi": estrazione e ricostruzione (§6.7, §6.8).</summary>
public sealed record ExtractRequest
{
    /// <summary>Regioni da estrarre e ricostruire; nullo per tutte quelle nuove o cambiate.</summary>
    public int[]? Ids { get; init; }

    /// <summary>Estrae anche le regioni la cui estrazione è aggiornata.</summary>
    public bool Force { get; init; }
}

/// <summary>Richiesta di export (§6.10).</summary>
public sealed record ExportRequest
{
    /// <summary>Cartella di destinazione (assoluta, locale), ad esempio la cartella <c>holds</c> dell'applicazione.</summary>
    public string? TargetDirectory { get; init; }

    /// <summary>Include anche le prese da rivedere (la schermata Esporta non lo usa: esporta solo le valide).</summary>
    public bool IncludeToReview { get; init; }
}

/// <summary>Esito del lavoro di export, in <see cref="Jobs.JobInfo.Result"/>.</summary>
/// <param name="TargetDirectory">Cartella di destinazione normalizzata.</param>
/// <param name="Exported">Cartelle create.</param>
/// <param name="Skipped">Prese non esportate, con il motivo.</param>
/// <param name="Message">Avviso finale: riavviare il backend dell'applicazione principale.</param>
public sealed record ExportJobResult(string TargetDirectory, IReadOnlyList<HoldsSplitter.Core.Export.ExportEntry> Exported, IReadOnlyList<string> Skipped, string Message);

/// <summary>Dettaglio di una presa.</summary>
/// <param name="Hold">Riepilogo; nullo se la regione non esiste più.</param>
/// <param name="RegionExists">Falso se la regione è stata eliminata o modificata (la presa non è più esportabile).</param>
/// <param name="RawBoundsMm">Ingombro dei dati estratti, mm nel riferimento della presa.</param>
/// <param name="RawVertices">Vertici estratti.</param>
/// <param name="RawTriangles">Triangoli estratti.</param>
/// <param name="OriginPanelMm">Origine della presa nel riferimento del pannello, mm.</param>
/// <param name="Metrics">Contenuto completo di <c>metrics.json</c>, se presente.</param>
public sealed record HoldDetailResponse(
    HoldsSplitter.Core.Holds.HoldSummary? Hold, bool RegionExists, double[] RawBoundsMm, int RawVertices, int RawTriangles, double[] OriginPanelMm,
    System.Text.Json.JsonElement? Metrics);

/// <summary>Esito del caricamento di un'anteprima.</summary>
/// <param name="Saved">Vero se salvata.</param>
/// <param name="TransparentFraction">Quota di pixel trasparenti.</param>
public sealed record PreviewResponse(bool Saved, double TransparentFraction);
