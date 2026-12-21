using Microsoft.AspNetCore.Mvc;
using TheRouteSetter.Api.Models;
using TheRouteSetter.Api.Services.HoldSets;

namespace TheRouteSetter.Api.Controllers;

/// <summary>
/// Espone gli elenchi chiusi dell'anagrafica prese (tipologie e ancoraggi).
/// </summary>
[ApiController]
[Route("api/hold-options")]
public sealed class HoldOptionsController : ControllerBase
{
    /// <summary>
    /// Restituisce tipologie e ancoraggi ammessi nell'ordine di presentazione.
    /// </summary>
    [HttpGet]
    [ProducesResponseType<HoldOptionsResponse>(StatusCodes.Status200OK)]
    [ResponseCache(Duration = 300, Location = ResponseCacheLocation.Any)]
    public ActionResult<HoldOptionsResponse> GetOptions() => Ok(HoldCatalogOptions.Response);
}
