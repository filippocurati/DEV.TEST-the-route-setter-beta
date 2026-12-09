using Microsoft.AspNetCore.Mvc;
using TheRouteSetter.Api.Models;
using TheRouteSetter.Api.Services.Assets;
using TheRouteSetter.Api.Services.ConvexHull;

namespace TheRouteSetter.Api.Controllers;

/// <summary>
/// Espone il manifest e i file statici delle prese valide.
/// </summary>
[ApiController]
[Route("api/holds")]
public sealed class HoldsController : ControllerBase
{
    private readonly IAssetCatalogService assets;

    /// <summary>
    /// Inizializza il controller con il servizio di discovery asset.
    /// </summary>
    public HoldsController(IAssetCatalogService assets)
    {
        this.assets = assets;
    }

    /// <summary>
    /// Restituisce il catalogo leggero senza includere i modelli GLB.
    /// </summary>
    [HttpGet]
    [ProducesResponseType<IReadOnlyList<HoldManifest>>(StatusCodes.Status200OK)]
    public ActionResult<IReadOnlyList<HoldManifest>> GetAll() => Ok(assets.GetHolds());

    /// <summary>Restituisce solo readiness corrente e motivo dell'eventuale fallimento, senza metadati o letture GLB.</summary>
    [HttpGet("status")]
    [ProducesResponseType<IReadOnlyList<HoldStatus>>(StatusCodes.Status200OK)]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public ActionResult<IReadOnlyList<HoldStatus>> GetStatus() => Ok(assets.GetHoldStatuses());

    /// <summary>
    /// Scarica su richiesta il modello GLB della presa indicata.
    /// </summary>
    [HttpGet("{id}/model")]
    [Produces("model/gltf-binary")]
    [ProducesResponseType(StatusCodes.Status206PartialContent)]
    [ProducesResponseType<ErrorResponse>(StatusCodes.Status416RangeNotSatisfiable)]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public IActionResult GetModel(string id) => this.ToFileResult(assets.GetHoldModel(id));

    /// <summary>
    /// Scarica l'immagine di anteprima della presa indicata.
    /// </summary>
    [HttpGet("{id}/preview")]
    [ProducesResponseType(StatusCodes.Status206PartialContent)]
    [ProducesResponseType<ErrorResponse>(StatusCodes.Status416RangeNotSatisfiable)]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public IActionResult GetPreview(string id) => this.ToFileResult(assets.GetHoldPreview(id));

    /// <summary>
    /// Scarica il collider pre-calcolato quando disponibile.
    /// </summary>
    [HttpGet("{id}/collider")]
    [Produces("application/json")]
    [ProducesResponseType(StatusCodes.Status206PartialContent)]
    [ProducesResponseType<ErrorResponse>(StatusCodes.Status416RangeNotSatisfiable)]
    [ProducesResponseType<ColliderDocument>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public IActionResult GetCollider(string id) => this.ToFileResult(assets.GetHoldCollider(id));

    /// <summary>
    /// Scarica un asset opzionale scoperto nella cartella della presa.
    /// </summary>
    [HttpGet("{id}/assets/{fileName}")]
    [ProducesResponseType(StatusCodes.Status206PartialContent)]
    [ProducesResponseType<ErrorResponse>(StatusCodes.Status416RangeNotSatisfiable)]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public IActionResult GetOptionalAsset(string id, string fileName) =>
        this.ToFileResult(assets.GetHoldOptionalAsset(id, fileName));
}
