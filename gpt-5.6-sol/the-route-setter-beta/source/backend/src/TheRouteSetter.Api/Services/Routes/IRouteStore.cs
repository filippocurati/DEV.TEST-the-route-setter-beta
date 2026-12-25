using TheRouteSetter.Api.Models;

namespace TheRouteSetter.Api.Services.Routes;

/// <summary>
/// Archivio di zone, vie e revisioni. I rifiuti previsti sono segnalati con <see cref="RouteOperationException"/>.
/// </summary>
public interface IRouteStore
{
    /// <summary>Elenca le zone in ordine di creazione.</summary>
    Task<IReadOnlyList<ZoneResponse>> ListZonesAsync(CancellationToken cancellationToken);

    /// <summary>Restituisce una zona.</summary>
    Task<ZoneResponse> GetZoneAsync(string zoneId, CancellationToken cancellationToken);

    /// <summary>Crea una zona.</summary>
    Task<ZoneResponse> CreateZoneAsync(ZoneWriteRequest request, CancellationToken cancellationToken);

    /// <summary>Aggiorna nome e descrizione di una zona.</summary>
    Task<ZoneResponse> UpdateZoneAsync(string zoneId, ZoneWriteRequest request, CancellationToken cancellationToken);

    /// <summary>Elimina una zona senza vie.</summary>
    Task DeleteZoneAsync(string zoneId, CancellationToken cancellationToken);

    /// <summary>Legge la foto della zona.</summary>
    Task<StoredImage> GetZonePhotoAsync(string zoneId, CancellationToken cancellationToken);

    /// <summary>Sostituisce la foto della zona (JPEG, PNG o WebP).</summary>
    Task<ZoneResponse> SetZonePhotoAsync(string zoneId, byte[] content, CancellationToken cancellationToken);

    /// <summary>Elenca i sommari delle vie di una zona.</summary>
    Task<IReadOnlyList<RouteSummary>> ListRoutesAsync(string zoneId, CancellationToken cancellationToken);

    /// <summary>Crea una via con la revisione 1 InCorso vuota.</summary>
    Task<RouteDetail> CreateRouteAsync(string zoneId, RouteWriteRequest request, CancellationToken cancellationToken);

    /// <summary>Prese delle revisioni Completata e Montata della zona, esclusa eventualmente una via.</summary>
    Task<IReadOnlyList<PlacedHoldsEntry>> GetPlacedHoldsAsync(string zoneId, string? excludeRouteId, CancellationToken cancellationToken);

    /// <summary>Restituisce il dettaglio di una via.</summary>
    Task<RouteDetail> GetRouteAsync(string routeId, CancellationToken cancellationToken);

    /// <summary>Aggiorna nome e descrizione di una via.</summary>
    Task<RouteDetail> UpdateRouteAsync(string routeId, RouteWriteRequest request, CancellationToken cancellationToken);

    /// <summary>Elimina una via mai montata.</summary>
    Task DeleteRouteAsync(string routeId, CancellationToken cancellationToken);

    /// <summary>Crea una nuova revisione InCorso copiando la revisione montata.</summary>
    Task<Revision> CreateRevisionAsync(string routeId, CancellationToken cancellationToken);

    /// <summary>Restituisce una revisione completa.</summary>
    Task<Revision> GetRevisionAsync(string routeId, int number, CancellationToken cancellationToken);

    /// <summary>Sostituisce camera e prese di una revisione InCorso.</summary>
    Task<Revision> UpdateRevisionAsync(string routeId, int number, RevisionContentRequest request, CancellationToken cancellationToken);

    /// <summary>Elimina una revisione aperta con numero maggiore di 1.</summary>
    Task DeleteRevisionAsync(string routeId, int number, CancellationToken cancellationToken);

    /// <summary>Legge l'anteprima di una revisione.</summary>
    Task<StoredImage> GetPreviewAsync(string routeId, int number, CancellationToken cancellationToken);

    /// <summary>Sostituisce l'anteprima JPEG di una revisione InCorso.</summary>
    Task<RevisionSummary> SetPreviewAsync(string routeId, int number, byte[] content, CancellationToken cancellationToken);

    /// <summary>Applica una transizione di stato e restituisce il dettaglio aggiornato.</summary>
    Task<RouteDetail> ChangeStatusAsync(string routeId, int number, StatusChangeRequest request, CancellationToken cancellationToken);

    /// <summary>
    /// Nome di una via che usa il set (o, se indicata, quella presa del set in una qualunque revisione), null se nessuna.
    /// </summary>
    Task<string?> FindRouteUsingHoldSetAsync(string setId, string? holdId, CancellationToken cancellationToken);

    /// <summary>
    /// Prese dei set presenti nelle revisioni non smontate di tutte le zone, eventualmente di un solo set.
    /// </summary>
    Task<IReadOnlyList<HoldUsageEntry>> ListHoldUsageAsync(string? setId, CancellationToken cancellationToken);
}
