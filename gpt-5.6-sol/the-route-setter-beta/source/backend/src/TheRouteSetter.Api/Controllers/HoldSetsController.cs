using Microsoft.AspNetCore.Mvc;
using TheRouteSetter.Api.Models;
using TheRouteSetter.Api.Services.ConvexHull;
using TheRouteSetter.Api.Services.HoldSets;
using TheRouteSetter.Api.Services.Routes;

namespace TheRouteSetter.Api.Controllers;

/// <summary>
/// Gestisce i set di prese: metadati, caricamento delle prese dal client, anteprime e collider.
/// </summary>
[ApiController]
[Route("api/hold-sets")]
public sealed class HoldSetsController : ControllerBase
{
    /// <summary>Limite del body di upload presa: modello, anteprima e overhead multipart.</summary>
    private const long MaxUploadRequestBytes = HoldSetRules.MaxModelBytes + HoldSetRules.MaxPreviewBytes + 1024 * 1024;

    /// <summary>Limite del body di sostituzione anteprima.</summary>
    private const long MaxPreviewRequestBytes = HoldSetRules.MaxPreviewBytes + 1024 * 1024;

    private readonly IHoldSetService holdSets;
    private readonly IRouteStore routes;

    /// <summary>
    /// Inizializza il controller con il servizio dei set di prese e l'archivio delle vie che li usano.
    /// </summary>
    public HoldSetsController(IHoldSetService holdSets, IRouteStore routes)
    {
        this.holdSets = holdSets;
        this.routes = routes;
    }

    /// <summary>
    /// Elenca i set ordinati per data di creazione e identificativo.
    /// </summary>
    [HttpGet]
    [ProducesResponseType<IReadOnlyList<HoldSet>>(StatusCodes.Status200OK)]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public ActionResult<IReadOnlyList<HoldSet>> GetSets() => Ok(holdSets.GetSets());

    /// <summary>
    /// Crea un set vuoto con nome (1..80 caratteri), descrizione facoltativa (fino a 500) e colore #RRGGBB.
    /// </summary>
    [HttpPost]
    [ProducesResponseType<HoldSet>(StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<HoldSet>> CreateSet([FromBody] HoldSetRequest request, CancellationToken cancellationToken)
    {
        if (!HoldSetRules.TryNormalize(request, out var name, out var description, out var color))
        {
            return BadRequest();
        }

        var set = await holdSets.CreateSetAsync(name, description, color, cancellationToken);
        return CreatedAtAction(nameof(GetSet), new { setId = set.Id }, set);
    }

    /// <summary>
    /// Restituisce un set.
    /// </summary>
    [HttpGet("{setId}")]
    [ProducesResponseType<HoldSet>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public ActionResult<HoldSet> GetSet(string setId) =>
        holdSets.GetSet(setId) is { } set ? Ok(set) : NotFound();

    /// <summary>
    /// Aggiorna nome, descrizione e colore di un set; le prese non vengono modificate.
    /// </summary>
    [HttpPut("{setId}")]
    [ProducesResponseType<HoldSet>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<HoldSet>> UpdateSet(
        string setId,
        [FromBody] HoldSetRequest request,
        CancellationToken cancellationToken)
    {
        if (!HoldSetRules.TryNormalize(request, out var name, out var description, out var color))
        {
            return BadRequest();
        }

        var set = await holdSets.UpdateSetAsync(setId, name, description, color, cancellationToken);
        return set is null ? NotFound() : Ok(set);
    }

    /// <summary>
    /// Elimina un set con tutte le sue prese e i relativi stati collider.
    /// </summary>
    /// <response code="409">Il set e usato da almeno una via.</response>
    [HttpDelete("{setId}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ErrorResponse>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> DeleteSet(string setId, CancellationToken cancellationToken)
    {
        if (await routes.FindRouteUsingHoldSetAsync(setId, null, cancellationToken) is { } routeName)
        {
            throw RouteOperationException.Conflict($"Il set e usato dalla via \"{routeName}\": non puo essere eliminato.");
        }

        return await holdSets.DeleteSetAsync(setId, cancellationToken) ? NoContent() : NotFound();
    }

    /// <summary>
    /// Restituisce il manifest delle prese del set ordinate per numero.
    /// </summary>
    [HttpGet("{setId}/holds")]
    [ProducesResponseType<IReadOnlyList<HoldSetHoldManifest>>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public ActionResult<IReadOnlyList<HoldSetHoldManifest>> GetHolds(string setId) =>
        holdSets.GetHolds(setId) is { } holds ? Ok(holds) : NotFound();

    /// <summary>
    /// Restituisce solo la readiness corrente dei collider delle prese del set.
    /// </summary>
    [HttpGet("{setId}/holds/status")]
    [ProducesResponseType<IReadOnlyList<HoldStatus>>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public ActionResult<IReadOnlyList<HoldStatus>> GetHoldStatuses(string setId) =>
        holdSets.GetHoldStatuses(setId) is { } statuses ? Ok(statuses) : NotFound();

    /// <summary>
    /// Carica una presa nel set: campo file model (GLB 2.0, massimo 50 MB), campo file preview facoltativo (PNG, massimo 5 MB),
    /// campi testo type e anchoring obbligatori (codici di GET /api/hold-options), name facoltativo (1..80 caratteri,
    /// predefinito il nome del file senza estensione) e color facoltativo (#RRGGBB, colore rilevato della presa).
    /// La presa riceve il primo numero libero e il collider viene generato in background.
    /// </summary>
    [HttpPost("{setId}/holds")]
    [RequestSizeLimit(MaxUploadRequestBytes)]
    [RequestFormLimits(MultipartBodyLengthLimit = HoldSetRules.MaxModelBytes)]
    [ProducesResponseType<HoldSetHoldManifest>(StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status413PayloadTooLarge)]
    public async Task<ActionResult<HoldSetHoldManifest>> UploadHold(
        string setId,
        IFormFile? model,
        IFormFile? preview,
        [FromForm] string? type,
        [FromForm] string? anchoring,
        [FromForm] string? name,
        [FromForm] string? color,
        CancellationToken cancellationToken)
    {
        if (holdSets.GetSet(setId) is null)
        {
            return NotFound();
        }

        if (!await IsValidModelAsync(model, cancellationToken)
            || (preview is not null && !await IsValidPreviewAsync(preview, cancellationToken))
            || !HoldSetRules.TryNormalizeUploadDetails(model!.FileName, name, type, anchoring, color, out var details))
        {
            return BadRequest();
        }

        await using var modelStream = model.OpenReadStream();
        await using var previewStream = preview?.OpenReadStream();
        var manifest = await holdSets.AddHoldAsync(setId, model.FileName, modelStream, previewStream, details, cancellationToken);
        return manifest is null ? NotFound() : StatusCode(StatusCodes.Status201Created, manifest);
    }

    /// <summary>
    /// Aggiorna l'anagrafica di una presa del set: nome (1..80 caratteri), tipologia e ancoraggio (codici di GET /api/hold-options).
    /// Il colore rilevato al caricamento viene conservato.
    /// </summary>
    [HttpPut("{setId}/holds/{id}")]
    [ProducesResponseType<HoldSetHoldManifest>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<HoldSetHoldManifest>> UpdateHold(
        string setId,
        string id,
        [FromBody] HoldDetailsRequest request,
        CancellationToken cancellationToken)
    {
        if (holdSets.GetHoldModel(setId, id) is null)
        {
            return NotFound();
        }

        if (!HoldSetRules.TryNormalizeHoldDetails(request, out var name, out var type, out var anchoring))
        {
            return BadRequest();
        }

        var manifest = await holdSets.UpdateHoldDetailsAsync(setId, id, name, type, anchoring, cancellationToken);
        return manifest is null ? NotFound() : Ok(manifest);
    }

    /// <summary>
    /// Sostituisce l'anteprima della presa con il campo file preview (PNG, massimo 5 MB).
    /// </summary>
    [HttpPut("{setId}/holds/{id}/preview")]
    [RequestSizeLimit(MaxPreviewRequestBytes)]
    [RequestFormLimits(MultipartBodyLengthLimit = HoldSetRules.MaxPreviewBytes)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status413PayloadTooLarge)]
    public async Task<IActionResult> ReplacePreview(
        string setId,
        string id,
        IFormFile? preview,
        CancellationToken cancellationToken)
    {
        if (holdSets.GetHoldModel(setId, id) is null)
        {
            return NotFound();
        }

        if (!await IsValidPreviewAsync(preview, cancellationToken))
        {
            return BadRequest();
        }

        await using var previewStream = preview!.OpenReadStream();
        return await holdSets.ReplacePreviewAsync(setId, id, previewStream, cancellationToken) ? NoContent() : NotFound();
    }

    /// <summary>
    /// Elimina una presa del set e il suo stato collider.
    /// Una presa usata da una via resta: il suo numero verrebbe riassegnato e la via mostrerebbe un'altra presa.
    /// </summary>
    /// <response code="409">La presa e usata da almeno una revisione di una via.</response>
    [HttpDelete("{setId}/holds/{id}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ErrorResponse>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> DeleteHold(string setId, string id, CancellationToken cancellationToken)
    {
        if (await routes.FindRouteUsingHoldSetAsync(setId, id, cancellationToken) is { } routeName)
        {
            throw RouteOperationException.Conflict($"La presa e usata dalla via \"{routeName}\": non puo essere eliminata.");
        }

        return await holdSets.DeleteHoldAsync(setId, id, cancellationToken) ? NoContent() : NotFound();
    }

    /// <summary>
    /// Scarica il modello GLB di una presa del set.
    /// </summary>
    [HttpGet("{setId}/holds/{id}/model")]
    [Produces("model/gltf-binary")]
    [ProducesResponseType(StatusCodes.Status206PartialContent)]
    [ProducesResponseType<ErrorResponse>(StatusCodes.Status416RangeNotSatisfiable)]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public IActionResult GetModel(string setId, string id) => this.ToFileResult(holdSets.GetHoldModel(setId, id));

    /// <summary>
    /// Scarica l'anteprima di una presa del set.
    /// </summary>
    [HttpGet("{setId}/holds/{id}/preview")]
    [ProducesResponseType(StatusCodes.Status206PartialContent)]
    [ProducesResponseType<ErrorResponse>(StatusCodes.Status416RangeNotSatisfiable)]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public IActionResult GetPreview(string setId, string id) => this.ToFileResult(holdSets.GetHoldPreview(setId, id));

    /// <summary>
    /// Scarica il collider di una presa del set quando lo stato e Ready.
    /// </summary>
    [HttpGet("{setId}/holds/{id}/collider")]
    [Produces("application/json")]
    [ProducesResponseType(StatusCodes.Status206PartialContent)]
    [ProducesResponseType<ErrorResponse>(StatusCodes.Status416RangeNotSatisfiable)]
    [ProducesResponseType<ColliderDocument>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public IActionResult GetCollider(string setId, string id) => this.ToFileResult(holdSets.GetHoldCollider(setId, id));

    /// <summary>Verifica presenza, dimensione e intestazione GLB 2.0 del modello caricato.</summary>
    private static async Task<bool> IsValidModelAsync(IFormFile? model, CancellationToken cancellationToken)
    {
        if (model is null || model.Length is <= 0 or > HoldSetRules.MaxModelBytes)
        {
            return false;
        }

        await using var stream = model.OpenReadStream();
        return await HoldSetRules.HasGlbHeaderAsync(stream, cancellationToken);
    }

    /// <summary>Verifica presenza, dimensione e firma PNG dell'anteprima caricata.</summary>
    private static async Task<bool> IsValidPreviewAsync(IFormFile? preview, CancellationToken cancellationToken)
    {
        if (preview is null || preview.Length is <= 0 or > HoldSetRules.MaxPreviewBytes)
        {
            return false;
        }

        await using var stream = preview.OpenReadStream();
        return await HoldSetRules.HasPngSignatureAsync(stream, cancellationToken);
    }
}
