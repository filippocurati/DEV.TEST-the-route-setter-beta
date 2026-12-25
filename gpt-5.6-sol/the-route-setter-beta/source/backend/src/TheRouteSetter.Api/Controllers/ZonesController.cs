using Microsoft.AspNetCore.Mvc;
using TheRouteSetter.Api.Models;
using TheRouteSetter.Api.Services.HoldSets;
using TheRouteSetter.Api.Services.Routes;

namespace TheRouteSetter.Api.Controllers;

/// <summary>
/// Gestisce le zone, la loro foto, le vie contenute e le prese gia piazzate nella zona.
/// </summary>
[ApiController]
[Route("api/zones")]
public sealed class ZonesController : ControllerBase
{
    private readonly IRouteStore store;
    private readonly IHoldSetService holdSets;

    /// <summary>
    /// Inizializza il controller con l'archivio delle vie e i set di prese fra cui scegliere.
    /// </summary>
    public ZonesController(IRouteStore store, IHoldSetService holdSets)
    {
        this.store = store;
        this.holdSets = holdSets;
    }

    /// <summary>
    /// Elenca le zone in ordine di creazione.
    /// </summary>
    [HttpGet]
    [ProducesResponseType<IReadOnlyList<ZoneResponse>>(StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<ZoneResponse>>> GetAll(CancellationToken cancellationToken) =>
        Ok(await store.ListZonesAsync(cancellationToken));

    /// <summary>
    /// Crea una zona.
    /// </summary>
    /// <response code="201">Zona creata.</response>
    /// <response code="400">Nome o descrizione non validi.</response>
    [HttpPost]
    [ProducesResponseType<ZoneResponse>(StatusCodes.Status201Created)]
    [ProducesResponseType<ErrorResponse>(StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<ZoneResponse>> Create([FromBody] ZoneWriteRequest request, CancellationToken cancellationToken)
    {
        var zone = await store.CreateZoneAsync(request, cancellationToken);
        return Created($"/api/zones/{zone.Id}", zone);
    }

    /// <summary>
    /// Restituisce una zona.
    /// </summary>
    [HttpGet("{zoneId}")]
    [ProducesResponseType<ZoneResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ErrorResponse>(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<ZoneResponse>> Get(string zoneId, CancellationToken cancellationToken) =>
        Ok(await store.GetZoneAsync(zoneId, cancellationToken));

    /// <summary>
    /// Aggiorna nome e descrizione di una zona.
    /// </summary>
    [HttpPut("{zoneId}")]
    [ProducesResponseType<ZoneResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ErrorResponse>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ErrorResponse>(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<ZoneResponse>> Update(
        string zoneId,
        [FromBody] ZoneWriteRequest request,
        CancellationToken cancellationToken) =>
        Ok(await store.UpdateZoneAsync(zoneId, request, cancellationToken));

    /// <summary>
    /// Elimina una zona che non contiene vie.
    /// </summary>
    /// <response code="204">Zona eliminata.</response>
    /// <response code="409">La zona contiene vie.</response>
    [HttpDelete("{zoneId}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ErrorResponse>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ErrorResponse>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Delete(string zoneId, CancellationToken cancellationToken)
    {
        await store.DeleteZoneAsync(zoneId, cancellationToken);
        return NoContent();
    }

    /// <summary>
    /// Scarica la foto della zona.
    /// </summary>
    [HttpGet("{zoneId}/photo")]
    [Produces("image/jpeg", "image/png", "image/webp")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType<ErrorResponse>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetPhoto(string zoneId, CancellationToken cancellationToken) =>
        this.ToImageResult(await store.GetZonePhotoAsync(zoneId, cancellationToken));

    /// <summary>
    /// Sostituisce la foto della zona con un corpo binario JPEG, PNG o WebP di al massimo 10 MB.
    /// Il formato e verificato dai magic byte, non dal Content-Type dichiarato.
    /// </summary>
    /// <response code="200">Foto salvata; restituisce la zona aggiornata.</response>
    /// <response code="400">Corpo vuoto o formato non supportato.</response>
    /// <response code="413">Immagine oltre 10 MB.</response>
    [HttpPut("{zoneId}/photo")]
    [BinaryRequestBody("image/jpeg", "image/png", "image/webp")]
    [RequestSizeLimit(FileSystemRouteStore.MaxPhotoBytes)]
    [ProducesResponseType<ZoneResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ErrorResponse>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ErrorResponse>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ErrorResponse>(StatusCodes.Status413PayloadTooLarge)]
    public async Task<ActionResult<ZoneResponse>> PutPhoto(string zoneId, CancellationToken cancellationToken)
    {
        await store.GetZoneAsync(zoneId, cancellationToken); // 404 prima di leggere il corpo.
        var content = await Request.ReadLimitedAsync(FileSystemRouteStore.MaxPhotoBytes, cancellationToken);
        return Ok(await store.SetZonePhotoAsync(zoneId, content, cancellationToken));
    }

    /// <summary>
    /// Elenca i sommari delle vie della zona in ordine di creazione.
    /// </summary>
    [HttpGet("{zoneId}/routes")]
    [ProducesResponseType<IReadOnlyList<RouteSummary>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ErrorResponse>(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<IReadOnlyList<RouteSummary>>> GetRoutes(string zoneId, CancellationToken cancellationToken) =>
        Ok(await store.ListRoutesAsync(zoneId, cancellationToken));

    /// <summary>
    /// Crea una via nella zona con la revisione 1 InCorso vuota.
    /// </summary>
    /// <response code="201">Via creata; restituisce il dettaglio.</response>
    /// <response code="400">Nome, descrizione o numero della catena non validi, oppure set di prese inesistente.</response>
    [HttpPost("{zoneId}/routes")]
    [ProducesResponseType<RouteDetail>(StatusCodes.Status201Created)]
    [ProducesResponseType<ErrorResponse>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ErrorResponse>(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<RouteDetail>> CreateRoute(
        string zoneId,
        [FromBody] RouteWriteRequest request,
        CancellationToken cancellationToken)
    {
        if (request.HoldSetId is not null && holdSets.GetSet(request.HoldSetId) is null)
        {
            throw RouteOperationException.BadRequest("Il set di prese scelto non esiste piu: sceglierne un altro.");
        }

        var route = await store.CreateRouteAsync(zoneId, request, cancellationToken);
        return Created($"/api/routes/{route.Id}", route);
    }

    /// <summary>
    /// Prese delle revisioni Completata e Montata delle vie della zona, esclusa eventualmente la via indicata.
    /// </summary>
    /// <param name="zoneId">Zona.</param>
    /// <param name="excludeRouteId">Via da escludere, tipicamente quella in modifica.</param>
    /// <param name="cancellationToken">Annullamento della richiesta.</param>
    [HttpGet("{zoneId}/placed-holds")]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    [ProducesResponseType<IReadOnlyList<PlacedHoldsEntry>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ErrorResponse>(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<IReadOnlyList<PlacedHoldsEntry>>> GetPlacedHolds(
        string zoneId,
        [FromQuery] string? excludeRouteId,
        CancellationToken cancellationToken) =>
        Ok(await store.GetPlacedHoldsAsync(zoneId, excludeRouteId, cancellationToken));
}
