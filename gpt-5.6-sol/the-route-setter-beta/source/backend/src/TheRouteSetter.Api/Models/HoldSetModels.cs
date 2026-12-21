namespace TheRouteSetter.Api.Models;

/// <summary>
/// Descrive un set di prese: un gruppo con nome, descrizione e colore indicativo scelto dall'utente.
/// </summary>
/// <param name="Id">Identificativo coincidente con il nome della cartella del set.</param>
/// <param name="Name">Nome leggibile del set.</param>
/// <param name="Description">Descrizione del set, eventualmente vuota.</param>
/// <param name="Color">Colore indicativo del set nel formato #RRGGBB maiuscolo.</param>
/// <param name="HoldCount">Numero di prese valide presenti nel set.</param>
/// <param name="CreatedAt">Istante di creazione in UTC.</param>
public sealed record HoldSet(
    string Id,
    string Name,
    string Description,
    string Color,
    int HoldCount,
    DateTime CreatedAt);

/// <summary>
/// Dati modificabili di un set di prese, inviati in creazione e aggiornamento.
/// </summary>
/// <param name="Name">Nome obbligatorio da 1 a 80 caratteri dopo il trim.</param>
/// <param name="Description">Descrizione facoltativa fino a 500 caratteri dopo il trim.</param>
/// <param name="Color">Colore nel formato #RRGGBB, normalizzato in maiuscolo.</param>
public sealed record HoldSetRequest(string? Name, string? Description, string? Color);

/// <summary>
/// Dati anagrafici modificabili di una presa di un set.
/// </summary>
/// <param name="Name">Nome obbligatorio da 1 a 80 caratteri dopo il trim.</param>
/// <param name="Type">Codice della tipologia, tra quelli di GET /api/hold-options.</param>
/// <param name="Anchoring">Codice dell'ancoraggio, tra quelli di GET /api/hold-options.</param>
public sealed record HoldDetailsRequest(string? Name, string? Type, string? Anchoring);

/// <summary>
/// Anagrafica validata di una presa, persistita in hold.json accanto al modello.
/// </summary>
/// <param name="Name">Nome leggibile della presa.</param>
/// <param name="Type">Codice valido della tipologia.</param>
/// <param name="Anchoring">Codice valido dell'ancoraggio.</param>
/// <param name="Color">Colore rilevato al caricamento nel formato #RRGGBB maiuscolo, se noto.</param>
public sealed record HoldDetails(string Name, string Type, string Anchoring, string? Color);

/// <summary>
/// Voce di un elenco chiuso dell'anagrafica prese.
/// </summary>
/// <param name="Code">Codice stabile usato nelle richieste e su disco.</param>
/// <param name="Label">Etichetta leggibile per l'interfaccia.</param>
public sealed record HoldOption(string Code, string Label);

/// <summary>
/// Elenchi chiusi dell'anagrafica prese: tipologie e ancoraggi ammessi.
/// </summary>
/// <param name="HoldTypes">Tipologie di presa nell'ordine di presentazione.</param>
/// <param name="Anchorings">Sistemi di ancoraggio nell'ordine di presentazione.</param>
public sealed record HoldOptionsResponse(IReadOnlyList<HoldOption> HoldTypes, IReadOnlyList<HoldOption> Anchorings);

/// <summary>
/// Descrive una presa di un set: stessa forma del manifest legacy con in piu nome e anagrafica.
/// </summary>
/// <param name="Id">Identificativo coincidente con il nome della cartella Hold nel set.</param>
/// <param name="Name">Nome da hold.json se valido, altrimenti nome del file GLB senza estensione.</param>
/// <param name="Type">Codice della tipologia, null se assente o non valido.</param>
/// <param name="Anchoring">Codice dell'ancoraggio, null se assente o non valido.</param>
/// <param name="Color">Colore rilevato al caricamento (#RRGGBB), null se assente o non valido.</param>
/// <param name="PreviewUrl">URL dell'anteprima, se disponibile.</param>
/// <param name="ModelUrl">URL per il caricamento differito del modello GLB.</param>
/// <param name="ColliderUrl">URL del collider, disponibile quando lo stato e Ready.</param>
/// <param name="ColliderStatus">Stato corrente del collider pre-calcolato.</param>
/// <param name="OptionalAssetUrls">Sempre vuoto per le prese dei set.</param>
/// <param name="ColliderFailureReason">Motivo breve e sicuro del fallimento; null quando lo stato non e Failed.</param>
public sealed record HoldSetHoldManifest(
    string Id,
    string Name,
    string? Type,
    string? Anchoring,
    string? Color,
    string? PreviewUrl,
    string ModelUrl,
    string? ColliderUrl,
    ColliderAvailability ColliderStatus,
    IReadOnlyList<string> OptionalAssetUrls,
    string? ColliderFailureReason = null);
