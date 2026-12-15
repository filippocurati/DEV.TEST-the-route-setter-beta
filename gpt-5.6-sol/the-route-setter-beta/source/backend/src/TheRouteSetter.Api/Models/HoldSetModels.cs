namespace TheRouteSetter.Api.Models;

/// <summary>
/// Descrive un set di prese: un gruppo con descrizione e colore comune a tutte le sue prese.
/// </summary>
/// <param name="Id">Identificativo coincidente con il nome della cartella del set.</param>
/// <param name="Description">Descrizione leggibile del set.</param>
/// <param name="Color">Colore comune nel formato #RRGGBB maiuscolo.</param>
/// <param name="HoldCount">Numero di prese valide presenti nel set.</param>
/// <param name="CreatedAt">Istante di creazione in UTC.</param>
public sealed record HoldSet(
    string Id,
    string Description,
    string Color,
    int HoldCount,
    DateTime CreatedAt);

/// <summary>
/// Dati modificabili di un set di prese, inviati in creazione e aggiornamento.
/// </summary>
/// <param name="Description">Descrizione da 1 a 200 caratteri dopo il trim.</param>
/// <param name="Color">Colore nel formato #RRGGBB, normalizzato in maiuscolo.</param>
public sealed record HoldSetRequest(string? Description, string? Color);

/// <summary>
/// Descrive una presa di un set: stessa forma del manifest legacy con in piu il nome del modello.
/// </summary>
/// <param name="Id">Identificativo coincidente con il nome della cartella Hold nel set.</param>
/// <param name="Name">Nome del file GLB senza estensione.</param>
/// <param name="PreviewUrl">URL dell'anteprima, se disponibile.</param>
/// <param name="ModelUrl">URL per il caricamento differito del modello GLB.</param>
/// <param name="ColliderUrl">URL del collider, disponibile quando lo stato e Ready.</param>
/// <param name="ColliderStatus">Stato corrente del collider pre-calcolato.</param>
/// <param name="OptionalAssetUrls">Sempre vuoto per le prese dei set.</param>
/// <param name="ColliderFailureReason">Motivo breve e sicuro del fallimento; null quando lo stato non e Failed.</param>
public sealed record HoldSetHoldManifest(
    string Id,
    string Name,
    string? PreviewUrl,
    string ModelUrl,
    string? ColliderUrl,
    ColliderAvailability ColliderStatus,
    IReadOnlyList<string> OptionalAssetUrls,
    string? ColliderFailureReason = null);
