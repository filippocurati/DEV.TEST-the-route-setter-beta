using TheRouteSetter.Api.Models;

namespace TheRouteSetter.Api.Services.HoldSets;

/// <summary>
/// Gestisce i set di prese su file system: metadati, prese caricate, anteprime e collider.
/// Identificativi non validi sono trattati come risorse inesistenti.
/// </summary>
public interface IHoldSetService
{
    /// <summary>
    /// Restituisce i set validi ordinati per data di creazione e identificativo.
    /// </summary>
    IReadOnlyList<HoldSet> GetSets();

    /// <summary>
    /// Restituisce un set valido, oppure null se non esiste.
    /// </summary>
    HoldSet? GetSet(string setId);

    /// <summary>
    /// Crea un set vuoto con identificativo generato; nome, descrizione e colore devono essere gia normalizzati.
    /// </summary>
    Task<HoldSet> CreateSetAsync(string name, string description, string color, CancellationToken cancellationToken);

    /// <summary>
    /// Aggiorna nome, descrizione e colore senza toccare le prese, oppure restituisce null se il set non esiste.
    /// </summary>
    Task<HoldSet?> UpdateSetAsync(string setId, string name, string description, string color, CancellationToken cancellationToken);

    /// <summary>
    /// Elimina il set con le sue prese e i relativi stati collider; false se non esiste.
    /// </summary>
    Task<bool> DeleteSetAsync(string setId, CancellationToken cancellationToken);

    /// <summary>
    /// Restituisce i manifest delle prese del set ordinati per numero, oppure null se il set non esiste.
    /// </summary>
    IReadOnlyList<HoldSetHoldManifest>? GetHolds(string setId);

    /// <summary>
    /// Restituisce la readiness dei collider delle prese del set, oppure null se il set non esiste.
    /// </summary>
    IReadOnlyList<HoldStatus>? GetHoldStatuses(string setId);

    /// <summary>
    /// Restituisce i modelli di tutti i set da elaborare all'avvio, con chiave job {setId}/Hold&lt;n&gt;.
    /// </summary>
    IReadOnlyList<HoldModelAsset> GetHoldModels();

    /// <summary>
    /// Salva una nuova presa con il primo numero libero e ne accoda il collider; null se il set non esiste.
    /// Contenuti e anagrafica devono essere gia validati; hold.json compare insieme al modello.
    /// </summary>
    Task<HoldSetHoldManifest?> AddHoldAsync(
        string setId,
        string? originalFileName,
        Stream model,
        Stream? preview,
        HoldDetails details,
        CancellationToken cancellationToken);

    /// <summary>
    /// Aggiorna nome, tipologia e ancoraggio gia validati di una presa, preservando il colore rilevato
    /// e creando hold.json se mancante; null se set o presa non esistono.
    /// </summary>
    Task<HoldSetHoldManifest?> UpdateHoldDetailsAsync(
        string setId,
        string holdId,
        string name,
        string type,
        string anchoring,
        CancellationToken cancellationToken);

    /// <summary>
    /// Sostituisce l'anteprima PNG gia validata; false se set o presa non esistono.
    /// </summary>
    Task<bool> ReplacePreviewAsync(string setId, string holdId, Stream preview, CancellationToken cancellationToken);

    /// <summary>
    /// Elimina una presa e il suo stato collider; false se non esiste.
    /// </summary>
    Task<bool> DeleteHoldAsync(string setId, string holdId, CancellationToken cancellationToken);

    /// <summary>
    /// Restituisce il modello GLB di una presa del set.
    /// </summary>
    AssetFile? GetHoldModel(string setId, string holdId);

    /// <summary>
    /// Restituisce l'anteprima di una presa del set, se presente.
    /// </summary>
    AssetFile? GetHoldPreview(string setId, string holdId);

    /// <summary>
    /// Restituisce il collider di una presa del set soltanto quando lo stato e Ready.
    /// </summary>
    AssetFile? GetHoldCollider(string setId, string holdId);
}
