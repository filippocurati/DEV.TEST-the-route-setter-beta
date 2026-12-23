using System.Numerics;

namespace TheRouteSetter.Api.Services.ConvexHull;

/// <summary>
/// Estrae i vertici geometrici da un modello GLB.
/// </summary>
public interface IGltfVertexReader
{
    /// <summary>
    /// Legge le posizioni delle mesh raggiungibili dalla scena di default, in coordinate mondo.
    /// </summary>
    IReadOnlyList<Vector3> ReadVertices(string modelPath);
}

/// <summary>
/// Calcola un inviluppo convesso tridimensionale.
/// </summary>
public interface IConvexHullBuilder
{
    /// <summary>
    /// Costruisce vertici unici e facce triangolari dell'hull.
    /// </summary>
    ConvexHullGeometry Build(IReadOnlyList<Vector3> vertices);
}

/// <summary>
/// Verifica, genera e persiste il collider di una presa.
/// </summary>
public interface IColliderProcessor
{
    /// <summary>
    /// Elabora il modello soltanto quando hash o versione del generatore sono cambiati.
    /// </summary>
    Task<ColliderProcessingResult> ProcessAsync(
        string holdId,
        string modelPath,
        CancellationToken cancellationToken);
}

/// <summary>
/// Mantiene coda e stato volatile dei collider durante la vita del processo.
/// </summary>
public interface IColliderJobStore
{
    /// <summary>
    /// Restituisce lo stato noto, usando la presenza file solo prima della scansione iniziale.
    /// </summary>
    ColliderProcessingStatus GetStatus(string holdId, bool colliderFileExists);

    /// <summary>
    /// Restituisce il motivo sicuro del fallimento, oppure null quando la presa non e fallita.
    /// </summary>
    string? GetFailureReason(string holdId);

    /// <summary>Chiude la discovery iniziale: gli ID non accodati non verranno elaborati nella sessione.</summary>
    void CompleteInitialDiscovery();

    /// <summary>
    /// Aggiorna lo stato di una presa.
    /// </summary>
    void SetStatus(string holdId, ColliderProcessingStatus status);

    /// <summary>
    /// Marca la presa come fallita con un motivo di <see cref="ColliderFailureReasons"/>.
    /// </summary>
    void SetFailed(string holdId, string reason);

    /// <summary>
    /// Accoda una presa e la marca come in elaborazione.
    /// </summary>
    void SetPending(string holdId, string modelPath);

    /// <summary>
    /// Estrae il prossimo lavoro disponibile.
    /// </summary>
    bool TryDequeue(out ColliderJob? job);

    /// <summary>
    /// Attende senza polling che la coda contenga almeno un lavoro; termina con eccezione alla cancellazione.
    /// </summary>
    Task WaitForJobAsync(CancellationToken cancellationToken);

    /// <summary>
    /// Indica se il lavoro e ancora quello in attesa per la presa, cioe non sostituito da un nuovo accodamento ne rimosso.
    /// </summary>
    bool IsCurrent(ColliderJob job);

    /// <summary>
    /// Registra l'esito del lavoro soltanto se e ancora corrente; restituisce false per lavori obsoleti.
    /// </summary>
    bool TryComplete(ColliderJob job, ColliderProcessingStatus status, string? failureReason = null);

    /// <summary>
    /// Dimentica lo stato di una presa eliminata; i lavori gia accodati diventano obsoleti.
    /// </summary>
    void Remove(string holdId);
}
