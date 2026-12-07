using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Mvc.Testing;

namespace HoldsSplitter.Api.Tests;

/// <summary>
/// Verifica di fase 0: l'API si avvia e risponde al controllo di stato.
/// </summary>
public sealed class HealthEndpointTests : IClassFixture<WebApplicationFactory<Program>>
{
    private readonly WebApplicationFactory<Program> _factory;

    /// <summary>
    /// Riceve la factory condivisa dell'applicazione.
    /// </summary>
    public HealthEndpointTests(WebApplicationFactory<Program> factory) => _factory = factory;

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
}
