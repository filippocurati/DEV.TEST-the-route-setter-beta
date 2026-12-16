using Microsoft.AspNetCore.Mvc;
using TheRouteSetter.Api.Models;
using TheRouteSetter.Api.Services.Routes;

namespace TheRouteSetter.Api.Controllers;

/// <summary>
/// Gestisce vie, revisioni, anteprime e transizioni di stato.
/// </summary>
[ApiController]
[Route("api/routes")]
public sealed class RoutesController : ControllerBase
{
    private const int MaxRevisionBodyBytes = 2 * 1024 * 1024;
    private readonly IRouteStore store;

    /// <summary>
    /// Inizializza il controller con l'archivio delle vie.
    /// </summary>
    public RoutesController(IRouteStore store)
    {
        this.store = store;
    }

    /// <summary>
    /// Restituisce il dettaglio della via con l'elenco delle revisioni.
    /// </summary>
    [HttpGet("{routeId}")]
    [ProducesResponseType<RouteDetail>(StatusCodes.Status200OK)]
    [ProducesResponseType<ErrorResponse>(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<RouteDetail>> Get(string routeId, CancellationToken cancellationToken) =>
        Ok(await store.GetRouteAsync(routeId, cancellationToken));

    /// <summary>
    /// Aggiorna nome e descrizione della via.
    /// </summary>
    [HttpPut("{routeId}")]
    [ProducesResponseType<RouteDetail>(StatusCodes.Status200OK)]
    [ProducesResponseType<ErrorResponse>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ErrorResponse>(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<RouteDetail>> Update(
        string routeId,
        [FromBody] RouteWriteRequest request,
        CancellationToken cancellationToken) =>
        Ok(await store.UpdateRouteAsync(routeId, request, cancellationToken));

    /// <summary>
    /// Elimina una via che non e mai stata montata.
    /// </summary>
    /// <response code="204">Via eliminata.</response>
    /// <response code="409">La via e stata montata e resta nello storico.</response>
    [HttpDelete("{routeId}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ErrorResponse>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ErrorResponse>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Delete(string routeId, CancellationToken cancellationToken)
    {
        await store.DeleteRouteAsync(routeId, cancellationToken);
        return NoContent();
    }

    /// <summary>
    /// Crea una nuova revisione InCorso come copia della revisione montata.
    /// </summary>
    /// <response code="201">Revisione creata.</response>
    /// <response code="409">La via non e montata oppure ha gia una revisione aperta.</response>
    [HttpPost("{routeId}/revisions")]
    [ProducesResponseType<Revision>(StatusCodes.Status201Created)]
    [ProducesResponseType<ErrorResponse>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ErrorResponse>(StatusCodes.Status409Conflict)]
    public async Task<ActionResult<Revision>> CreateRevision(string routeId, CancellationToken cancellationToken)
    {
        var revision = await store.CreateRevisionAsync(routeId, cancellationToken);
        return Created($"/api/routes/{revision.RouteId}/revisions/{revision.Number}", revision);
    }

    /// <summary>
    /// Restituisce la revisione completa di camera e prese.
    /// </summary>
    [HttpGet("{routeId}/revisions/{n:int}")]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    [ProducesResponseType<Revision>(StatusCodes.Status200OK)]
    [ProducesResponseType<ErrorResponse>(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<Revision>> GetRevision(string routeId, int n, CancellationToken cancellationToken) =>
        Ok(await store.GetRevisionAsync(routeId, n, cancellationToken));

    /// <summary>
    /// Sostituisce camera e prese di una revisione InCorso; la versione aumenta di 1.
    /// </summary>
    /// <response code="200">Revisione aggiornata.</response>
    /// <response code="400">Contenuto non valido.</response>
    /// <response code="409">Revisione non InCorso oppure expectedVersion diversa dalla versione corrente.</response>
    [HttpPut("{routeId}/revisions/{n:int}")]
    [RequestSizeLimit(MaxRevisionBodyBytes)]
    [ProducesResponseType<Revision>(StatusCodes.Status200OK)]
    [ProducesResponseType<ErrorResponse>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ErrorResponse>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ErrorResponse>(StatusCodes.Status409Conflict)]
    [ProducesResponseType<ErrorResponse>(StatusCodes.Status413PayloadTooLarge)]
    public async Task<ActionResult<Revision>> UpdateRevision(
        string routeId,
        int n,
        [FromBody] RevisionContentRequest request,
        CancellationToken cancellationToken) =>
        Ok(await store.UpdateRevisionAsync(routeId, n, request, cancellationToken));

    /// <summary>
    /// Elimina una revisione aperta (InCorso o Completata) con numero maggiore di 1.
    /// </summary>
    /// <response code="204">Revisione eliminata.</response>
    /// <response code="409">Revisione storica o prima revisione.</response>
    [HttpDelete("{routeId}/revisions/{n:int}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ErrorResponse>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ErrorResponse>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> DeleteRevision(string routeId, int n, CancellationToken cancellationToken)
    {
        await store.DeleteRevisionAsync(routeId, n, cancellationToken);
        return NoContent();
    }

    /// <summary>
    /// Scarica l'anteprima JPEG della revisione.
    /// </summary>
    [HttpGet("{routeId}/revisions/{n:int}/preview")]
    [Produces("image/jpeg")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType<ErrorResponse>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetPreview(string routeId, int n, CancellationToken cancellationToken) =>
        this.ToImageResult(await store.GetPreviewAsync(routeId, n, cancellationToken));

    /// <summary>
    /// Sostituisce l'anteprima di una revisione InCorso con un corpo binario JPEG di al massimo 1 MB.
    /// Il formato e verificato dai magic byte, non dal Content-Type dichiarato.
    /// </summary>
    /// <response code="200">Anteprima salvata; restituisce il riepilogo della revisione.</response>
    /// <response code="400">Corpo vuoto o non JPEG.</response>
    /// <response code="409">Revisione non InCorso.</response>
    /// <response code="413">Immagine oltre 1 MB.</response>
    [HttpPut("{routeId}/revisions/{n:int}/preview")]
    [BinaryRequestBody("image/jpeg")]
    [RequestSizeLimit(FileSystemRouteStore.MaxPreviewBytes)]
    [ProducesResponseType<RevisionSummary>(StatusCodes.Status200OK)]
    [ProducesResponseType<ErrorResponse>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ErrorResponse>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ErrorResponse>(StatusCodes.Status409Conflict)]
    [ProducesResponseType<ErrorResponse>(StatusCodes.Status413PayloadTooLarge)]
    public async Task<ActionResult<RevisionSummary>> PutPreview(string routeId, int n, CancellationToken cancellationToken)
    {
        await store.GetRevisionAsync(routeId, n, cancellationToken); // 404 prima di leggere il corpo.
        var content = await Request.ReadLimitedAsync(FileSystemRouteStore.MaxPreviewBytes, cancellationToken);
        return Ok(await store.SetPreviewAsync(routeId, n, content, cancellationToken));
    }

    /// <summary>
    /// Applica una transizione di stato: InCorso→Completata (rifiutata con prese non agganciate),
    /// Completata→InCorso, Completata→Montata (l'eventuale montata precedente diventa Smontata con supersededBy),
    /// Montata→Smontata (rifiutata se esiste una revisione aperta). Ogni altra transizione e rifiutata con 409.
    /// </summary>
    /// <response code="200">Transizione applicata; restituisce il dettaglio della via.</response>
    /// <response code="400">Stato di destinazione o versione mancanti o non validi.</response>
    /// <response code="409">Transizione non ammessa oppure expectedVersion diversa dalla versione corrente.</response>
    [HttpPost("{routeId}/revisions/{n:int}/status")]
    [ProducesResponseType<RouteDetail>(StatusCodes.Status200OK)]
    [ProducesResponseType<ErrorResponse>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ErrorResponse>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ErrorResponse>(StatusCodes.Status409Conflict)]
    public async Task<ActionResult<RouteDetail>> ChangeStatus(
        string routeId,
        int n,
        [FromBody] StatusChangeRequest request,
        CancellationToken cancellationToken) =>
        Ok(await store.ChangeStatusAsync(routeId, n, request, cancellationToken));
}
