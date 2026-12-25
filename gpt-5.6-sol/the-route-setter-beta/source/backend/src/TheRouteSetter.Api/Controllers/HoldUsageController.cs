using Microsoft.AspNetCore.Mvc;
using TheRouteSetter.Api.Models;
using TheRouteSetter.Api.Services.Routes;

namespace TheRouteSetter.Api.Controllers;

/// <summary>
/// Espone in quali vie compaiono le prese dei set, per distinguere quelle disponibili da quelle usate.
/// </summary>
[ApiController]
[Route("api/hold-usage")]
public sealed class HoldUsageController : ControllerBase
{
    private readonly IRouteStore store;

    /// <summary>
    /// Inizializza il controller con l'archivio delle vie.
    /// </summary>
    public HoldUsageController(IRouteStore store)
    {
        this.store = store;
    }

    /// <summary>
    /// Elenca le prese presenti nelle revisioni InCorso, Completata e Montata delle vie di tutte le zone.
    /// Una presa e usata se compare in una revisione Completata o Montata.
    /// </summary>
    /// <param name="setId">Set a cui limitare l'elenco; assente per tutti i set.</param>
    /// <param name="cancellationToken">Annullamento della richiesta.</param>
    [HttpGet]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    [ProducesResponseType<IReadOnlyList<HoldUsageEntry>>(StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<HoldUsageEntry>>> Get([FromQuery] string? setId, CancellationToken cancellationToken) =>
        Ok(await store.ListHoldUsageAsync(setId, cancellationToken));
}
