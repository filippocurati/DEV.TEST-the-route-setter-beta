using System.Text.Json.Serialization;
using System.ComponentModel.DataAnnotations;

namespace TheRouteSetter.Api.Services.ConvexHull;

/// <summary>
/// Rappresenta il formato persistito e consumabile da Rapier nel browser.
/// </summary>
/// <param name="SourceHash">Hash SHA-256 del GLB sorgente con prefisso sha256.</param>
/// <param name="GeneratorVersion">Versione dell'algoritmo che ha prodotto il documento.</param>
/// <param name="Vertices">Coordinate XYZ contigue dei vertici unici dell'hull.</param>
/// <param name="Indices">Indici triangolari delle facce dell'hull.</param>
public sealed record ColliderDocument(
    [property: JsonPropertyName("sourceHash")] string SourceHash,
    [property: JsonPropertyName("generatorVersion")] int GeneratorVersion,
    [property: JsonPropertyName("vertices")] double[] Vertices,
    [property: JsonPropertyName("indices"), Required] int[] Indices);

/// <summary>
/// Contiene vertici e indici triangolari prodotti dal calcolo geometrico.
/// </summary>
/// <param name="Vertices">Coordinate XYZ contigue.</param>
/// <param name="Indices">Indici delle facce triangolari.</param>
public sealed record ConvexHullGeometry(double[] Vertices, int[] Indices);

/// <summary>
/// Esito dell'elaborazione di un singolo modello.
/// </summary>
public enum ColliderProcessingResult
{
    /// <summary>
    /// Un collider coerente era gia disponibile.
    /// </summary>
    Reused,

    /// <summary>
    /// Il collider e stato generato o rigenerato.
    /// </summary>
    Generated
}

/// <summary>
/// Stato volatile della verifica o generazione di un collider.
/// </summary>
public enum ColliderProcessingStatus
{
    /// <summary>
    /// Nessun collider e noto.
    /// </summary>
    Missing,

    /// <summary>
    /// La presa attende o sta eseguendo l'elaborazione.
    /// </summary>
    Pending,

    /// <summary>
    /// Il collider e pronto e coerente.
    /// </summary>
    Ready,

    /// <summary>
    /// L'elaborazione non e riuscita.
    /// </summary>
    Failed
}

/// <summary>
/// Insieme chiuso dei motivi di fallimento esposti al client: testi brevi, senza dettagli tecnici o percorsi.
/// </summary>
public static class ColliderFailureReasons
{
    /// <summary>Il file non e un GLB leggibile o contiene dati incoerenti.</summary>
    public const string UnreadableModel = "Modello GLB non leggibile o non valido.";

    /// <summary>Il modello richiede un decoder di compressione non disponibile.</summary>
    public const string UnsupportedCompression = "Compressione Draco o meshopt non supportata: esportare il GLB senza compressione.";

    /// <summary>I vertici non descrivono un volume tridimensionale utilizzabile.</summary>
    public const string DegenerateGeometry = "Geometria insufficiente o degenere.";

    /// <summary>Il file collider non puo essere creato o sostituito.</summary>
    public const string WriteDenied = "Scrittura del collider negata o non riuscita.";

    /// <summary>La presa non era nella discovery iniziale e non verra elaborata in questa sessione.</summary>
    public const string NotDiscoveredAtStartup = "Presa non rilevata all'avvio: riavviare il backend.";

    /// <summary>Qualsiasi altro guasto, dettagliato soltanto nei log.</summary>
    public const string Internal = "Errore interno durante la generazione del collider.";
}

/// <summary>
/// Errore di dominio della generazione collider, associato a un motivo di <see cref="ColliderFailureReasons"/>.
/// </summary>
public sealed class ColliderGenerationException : Exception
{
    /// <summary>
    /// Inizializza l'errore con il motivo esposto e l'eventuale causa tecnica destinata ai log.
    /// </summary>
    public ColliderGenerationException(string reason, Exception? innerException = null)
        : base(reason, innerException)
    {
        Reason = reason;
    }

    /// <summary>Motivo sicuro mostrabile all'utente.</summary>
    public string Reason { get; }
}

/// <summary>
/// Rappresenta un modello accodato per l'elaborazione.
/// </summary>
/// <param name="HoldId">Chiave della presa: Hold&lt;n&gt; per il catalogo legacy, {setId}/Hold&lt;n&gt; per i set.</param>
/// <param name="ModelPath">Percorso assoluto del GLB.</param>
public sealed record ColliderJob(string HoldId, string ModelPath)
{
    /// <summary>Progressivo assegnato all'accodamento, usato per riconoscere i lavori obsoleti.</summary>
    public long Sequence { get; init; }
}
