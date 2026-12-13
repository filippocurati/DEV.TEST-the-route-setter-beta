using System.Net;
using System.Net.Http.Json;

namespace HoldsSplitter.Api.Tests;

/// <summary>
/// Verifica di fase 0: l'API si avvia e risponde al controllo di stato.
/// </summary>
public sealed class HealthEndpointTests : IClassFixture<ApiFactory>
{
    private readonly ApiFactory _factory;

    /// <summary>
    /// Riceve la factory condivisa dell'applicazione (radice delle sessioni temporanea: i test non toccano <c>sessions/</c>).
    /// </summary>
    public HealthEndpointTests(ApiFactory factory) => _factory = factory;

    /// <summary>
    /// <c>GET /api/health</c> restituisce 200 con stato "ok".
    /// </summary>
    [Fact]
    public async Task HealthReturnsOk()
    {
        using var client = _factory.CreateClient();
        var response = await client.GetAsync("/api/health");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await response.Content.ReadFromJsonAsync<HealthResponse>();
        Assert.Equal("ok", body?.Status);
    }

    /// <summary>Un percorso <c>/api</c> sconosciuto risponde 404 in JSON.</summary>
    [Fact]
    public async Task UnknownApiPathIsJson404()
    {
        using var client = _factory.CreateClient();
        var response = await client.GetAsync("/api/inesistente");
        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        Assert.NotNull((await response.Json())["error"]);
    }
}
