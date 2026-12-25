using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using TheRouteSetter.Api.Models;
using TheRouteSetter.Api.Tests.Support;
using Xunit;

namespace TheRouteSetter.Api.Tests;

/// <summary>
/// Verifica via HTTP l'anagrafica vie: zone, vie, revisioni, stati, immagini e prese piazzate.
/// </summary>
public sealed class RouteApiIntegrationTests : IAsyncLifetime
{
    internal static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web)
    {
        Converters = { new JsonStringEnumConverter() }
    };

    internal static readonly byte[] JpegBytes = [0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46, 0x00, 0x01];
    internal static readonly byte[] PngBytes = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00, 0x00, 0x0D];
    internal static readonly byte[] WebpBytes = [.. "RIFF"u8.ToArray(), 0x24, 0x00, 0x00, 0x00, .. "WEBPVP8 "u8.ToArray()];

    private readonly IsolatedApiFactory factory = new();
    private HttpClient client = null!;

    /// <summary>Avvia l'host isolato.</summary>
    public Task InitializeAsync()
    {
        client = factory.CreateClient();
        return Task.CompletedTask;
    }

    /// <summary>Rilascia host e cartella temporanea.</summary>
    public async Task DisposeAsync()
    {
        client.Dispose();
        await factory.DisposeAsync();
    }

    [Fact]
    public async Task Zones_CrudWithinIsolatedStorage()
    {
        using var created = await client.PostAsJsonAsync("/api/zones", new { name = "  Settore nord  ", description = "Pannelli inclinati" });
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        var zone = (await created.Content.ReadFromJsonAsync<ZoneResponse>(Json))!;
        Assert.Matches("^[0-9a-f]{32}$", zone.Id);
        Assert.Equal($"/api/zones/{zone.Id}", created.Headers.Location?.OriginalString);
        Assert.Equal("Settore nord", zone.Name);
        Assert.Equal("Pannelli inclinati", zone.Description);
        Assert.Null(zone.PhotoUrl);
        Assert.Equal(0, zone.RouteCount);
        Assert.True(File.Exists(Path.Combine(factory.RouteStorageRoot, "zones", zone.Id, "zone.json")));

        using (var document = JsonDocument.Parse(await created.Content.ReadAsStringAsync()))
        {
            Assert.Equal(new[] { "createdAt", "description", "id", "name", "photoUrl", "routeCount", "updatedAt" },
                document.RootElement.EnumerateObject().Select(item => item.Name).Order().ToArray());
        }

        var second = await CreateZoneAsync("Settore sud");
        var all = await client.GetFromJsonAsync<ZoneResponse[]>("/api/zones", Json);
        Assert.Equal(new[] { zone.Id, second.Id }, all!.Select(item => item.Id));

        using var updated = await client.PutAsJsonAsync($"/api/zones/{zone.Id}", new { name = "Settore est", description = (string?)null });
        Assert.Equal(HttpStatusCode.OK, updated.StatusCode);
        var changed = (await updated.Content.ReadFromJsonAsync<ZoneResponse>(Json))!;
        Assert.Equal("Settore est", changed.Name);
        Assert.Equal(string.Empty, changed.Description);
        Assert.True(changed.UpdatedAt >= zone.UpdatedAt);
        Assert.Equal("Settore est", (await client.GetFromJsonAsync<ZoneResponse>($"/api/zones/{zone.Id}", Json))!.Name);

        using var deleted = await client.DeleteAsync($"/api/zones/{zone.Id}");
        Assert.Equal(HttpStatusCode.NoContent, deleted.StatusCode);
        await AssertErrorAsync(await client.GetAsync($"/api/zones/{zone.Id}"), 404);
        await AssertErrorAsync(await client.DeleteAsync($"/api/zones/{zone.Id}"), 404);
        Assert.Single((await client.GetFromJsonAsync<ZoneResponse[]>("/api/zones", Json))!);
    }

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    [InlineData(null)]
    [InlineData("x81")]
    public async Task Zones_RejectInvalidNames(string? name)
    {
        var value = name == "x81" ? new string('x', 81) : name;
        await AssertErrorAsync(await client.PostAsJsonAsync("/api/zones", new { name = value, description = "" }), 400);
        var zone = await CreateZoneAsync("Valida");
        await AssertErrorAsync(await client.PutAsJsonAsync($"/api/zones/{zone.Id}", new { name = value, description = "" }), 400);
        await AssertErrorAsync(await client.PostAsJsonAsync($"/api/zones/{zone.Id}/routes", new { name = value, description = "" }), 400);
    }

    [Fact]
    public async Task Names_AcceptLimitsAndRejectLongDescriptions()
    {
        var zone = await CreateZoneAsync(new string('n', 80), new string('d', 2000));
        Assert.Equal(80, zone.Name.Length);
        await AssertErrorAsync(await client.PostAsJsonAsync("/api/zones", new { name = "Zona", description = new string('d', 2001) }), 400);
        var route = await CreateRouteAsync(zone.Id);
        await AssertErrorAsync(await client.PutAsJsonAsync($"/api/routes/{route.Id}", new { name = "Via", description = new string('d', 2001) }), 400);
        await AssertErrorAsync(await client.PostAsync("/api/zones", new StringContent("{", Encoding.UTF8, "application/json")), 400);
    }

    [Fact]
    public async Task Zone_WithRoutes_CannotBeDeleted()
    {
        var zone = await CreateZoneAsync("Zona");
        var route = await CreateRouteAsync(zone.Id);
        Assert.Equal(1, (await client.GetFromJsonAsync<ZoneResponse>($"/api/zones/{zone.Id}", Json))!.RouteCount);

        var conflict = await AssertErrorAsync(await client.DeleteAsync($"/api/zones/{zone.Id}"), 409);
        Assert.Contains("vie", conflict.Message);
        Assert.Equal(HttpStatusCode.NoContent, (await client.DeleteAsync($"/api/routes/{route.Id}")).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await client.DeleteAsync($"/api/zones/{zone.Id}")).StatusCode);
    }

    [Fact]
    public async Task Routes_CrudAndInitialRevision()
    {
        var zone = await CreateZoneAsync("Zona");
        using var created = await client.PostAsJsonAsync($"/api/zones/{zone.Id}/routes", new { name = " Spigolo ", description = "Prima via" });
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        var route = (await created.Content.ReadFromJsonAsync<RouteDetail>(Json))!;
        Assert.Equal($"/api/routes/{route.Id}", created.Headers.Location?.OriginalString);
        Assert.Equal("Spigolo", route.Name);
        Assert.Equal(zone.Id, route.ZoneId);
        Assert.Equal(RevisionStatus.InCorso, route.Status);
        Assert.Equal(1, route.CurrentRevision);
        Assert.Null(route.OpenRevision);
        Assert.Null(route.PreviewUrl);
        Assert.Equal(0, route.HoldCount);
        var revision = Assert.Single(route.Revisions);
        Assert.Equal((1, RevisionStatus.InCorso, 1, 0), (revision.Number, revision.Status, revision.Version, revision.HoldCount));
        Assert.Null(revision.SupersededBy);
        Assert.Equal(RevisionStatus.InCorso, Assert.Single(revision.StatusHistory).Status);

        using (var document = JsonDocument.Parse(await created.Content.ReadAsStringAsync()))
        {
            Assert.Equal(new[] { "chainNumber", "createdAt", "currentRevision", "description", "holdCount", "holdSetId", "id", "name", "openRevision",
                    "previewUrl", "revisions", "status", "updatedAt", "zoneId" },
                document.RootElement.EnumerateObject().Select(item => item.Name).Order().ToArray());
            Assert.Equal("InCorso", document.RootElement.GetProperty("status").GetString());
            Assert.Equal(new[] { "createdAt", "holdCount", "number", "previewUrl", "status", "statusHistory", "supersededBy", "updatedAt", "version" },
                document.RootElement.GetProperty("revisions")[0].EnumerateObject().Select(item => item.Name).Order().ToArray());
        }

        var full = await GetRevisionAsync(route.Id, 1);
        Assert.Null(full.Camera);
        Assert.Empty(full.Holds);
        Assert.Equal(route.Id, full.RouteId);

        var summaries = await client.GetFromJsonAsync<RouteSummary[]>($"/api/zones/{zone.Id}/routes", Json);
        Assert.Equal(route.Id, Assert.Single(summaries!).Id);
        using (var list = JsonDocument.Parse(await client.GetStringAsync($"/api/zones/{zone.Id}/routes")))
        {
            Assert.False(list.RootElement[0].TryGetProperty("revisions", out _));
        }

        using var updated = await client.PutAsJsonAsync($"/api/routes/{route.Id}", new { name = "Diedro", description = "Rinominata" });
        Assert.Equal(HttpStatusCode.OK, updated.StatusCode);
        Assert.Equal("Diedro", (await updated.Content.ReadFromJsonAsync<RouteDetail>(Json))!.Name);
        Assert.Equal("Rinominata", (await GetRouteAsync(route.Id)).Description);

        await AssertErrorAsync(await client.GetAsync($"/api/zones/{Guid.NewGuid():N}/routes"), 404);
        await AssertErrorAsync(await client.PostAsJsonAsync($"/api/zones/{Guid.NewGuid():N}/routes", new { name = "Via" }), 404);
        await AssertErrorAsync(await client.GetAsync($"/api/routes/{route.Id}/revisions/2"), 404);
        await AssertErrorAsync(await client.GetAsync($"/api/routes/{route.Id}/revisions/0"), 404);
    }

    [Fact]
    public async Task ChainNumber_IsOptionalTrimmedAndLimited()
    {
        var zone = await CreateZoneAsync("Zona");
        var plain = await CreateRouteAsync(zone.Id);
        Assert.Equal(string.Empty, plain.ChainNumber);

        using var created = await client.PostAsJsonAsync($"/api/zones/{zone.Id}/routes", new { name = "Via", description = "", chainNumber = " 12A " });
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        var route = (await created.Content.ReadFromJsonAsync<RouteDetail>(Json))!;
        Assert.Equal("12A", route.ChainNumber);
        Assert.Equal("12A", (await client.GetFromJsonAsync<RouteSummary[]>($"/api/zones/{zone.Id}/routes", Json))!
            .Single(item => item.Id == route.Id).ChainNumber);

        using var updated = await client.PutAsJsonAsync($"/api/routes/{route.Id}", new { name = "Via", description = "", chainNumber = new string('9', 20) });
        Assert.Equal(new string('9', 20), (await updated.Content.ReadFromJsonAsync<RouteDetail>(Json))!.ChainNumber);
        // Un aggiornamento senza il campo lo azzera: il client invia sempre tutti i dati anagrafici.
        using var cleared = await client.PutAsJsonAsync($"/api/routes/{route.Id}", new { name = "Via", description = "" });
        Assert.Equal(string.Empty, (await cleared.Content.ReadFromJsonAsync<RouteDetail>(Json))!.ChainNumber);

        var tooLong = await AssertErrorAsync(
            await client.PutAsJsonAsync($"/api/routes/{route.Id}", new { name = "Via", description = "", chainNumber = new string('9', 21) }), 400);
        Assert.Contains("catena", tooLong.Message);
        await AssertErrorAsync(
            await client.PostAsJsonAsync($"/api/zones/{zone.Id}/routes", new { name = "Via", chainNumber = new string('9', 21) }), 400);
    }

    [Fact]
    public async Task ChainNumber_IsEmptyForRoutesSavedBeforeItsIntroduction()
    {
        var zone = await CreateZoneAsync("Zona");
        using var created = await client.PostAsJsonAsync($"/api/zones/{zone.Id}/routes", new { name = "Storica", description = "", chainNumber = "7" });
        var route = (await created.Content.ReadFromJsonAsync<RouteDetail>(Json))!;
        var file = Path.Combine(factory.RouteStorageRoot, "zones", zone.Id, "routes", route.Id, "route.json");
        var node = System.Text.Json.Nodes.JsonNode.Parse(await File.ReadAllTextAsync(file))!.AsObject();
        Assert.True(node.Remove("chainNumber"));
        Assert.True(node.Remove("holdSetId"));
        await File.WriteAllTextAsync(file, node.ToJsonString());

        var legacy = await GetRouteAsync(route.Id);
        Assert.Equal(("Storica", string.Empty), (legacy.Name, legacy.ChainNumber));
        Assert.Null(legacy.HoldSetId);
    }

    [Fact]
    public async Task HoldSet_IsChosenAtCreationReturnedEverywhereAndCannotChange()
    {
        var zone = await CreateZoneAsync("Zona");
        var red = await CreateHoldSetAsync("Rosso");
        var blue = await CreateHoldSetAsync("Blu");
        var route = await CreateRouteWithSetAsync(zone.Id, red);
        Assert.Equal(red, route.HoldSetId);
        Assert.Equal(red, (await GetRouteAsync(route.Id)).HoldSetId);
        Assert.Equal(red, Assert.Single((await client.GetFromJsonAsync<RouteSummary[]>($"/api/zones/{zone.Id}/routes", Json))!).HoldSetId);

        var version = (await PutContentAsync(route.Id, 1, 1, [Hold(1)])).Version;
        await ChangeStatusAsync(route.Id, 1, RevisionStatus.Completata, version);
        var placed = await client.GetFromJsonAsync<PlacedHoldsEntry[]>($"/api/zones/{zone.Id}/placed-holds", Json);
        Assert.Equal(red, Assert.Single(placed!).HoldSetId);

        // Il set assente o uguale e accettato e resta quello scelto; un altro set e rifiutato.
        using (var renamed = await client.PutAsJsonAsync($"/api/routes/{route.Id}", new { name = "Rinominata", description = "" }))
        {
            Assert.Equal(red, (await renamed.Content.ReadFromJsonAsync<RouteDetail>(Json))!.HoldSetId);
        }

        using (var same = await client.PutAsJsonAsync($"/api/routes/{route.Id}", new { name = "Rinominata", description = "", holdSetId = red }))
        {
            Assert.Equal(HttpStatusCode.OK, same.StatusCode);
        }

        await AssertErrorAsync(await client.PutAsJsonAsync($"/api/routes/{route.Id}", new { name = "Altra", description = "", holdSetId = blue }), 409);
        Assert.Equal(("Rinominata", red), ((await GetRouteAsync(route.Id)).Name, (await GetRouteAsync(route.Id)).HoldSetId));

        // Lo stesso set puo servire piu vie (regola provvisoria REQ-VIE-012).
        Assert.Equal(red, (await CreateRouteWithSetAsync(zone.Id, red)).HoldSetId);
    }

    [Theory]
    [InlineData("set-inesistente")]
    [InlineData("../routes-data")]
    [InlineData("")]
    public async Task HoldSet_UnknownIsRejectedWithoutCreatingTheRoute(string holdSetId)
    {
        var zone = await CreateZoneAsync("Zona");
        await AssertErrorAsync(await client.PostAsJsonAsync($"/api/zones/{zone.Id}/routes", new { name = "Via", holdSetId }), 400);
        Assert.Empty((await client.GetFromJsonAsync<RouteSummary[]>($"/api/zones/{zone.Id}/routes", Json))!);
    }

    [Fact]
    public async Task HoldSet_UsedByARouteCannotLoseItselfOrTheHoldsInUse()
    {
        var zone = await CreateZoneAsync("Zona");
        var setId = await CreateHoldSetAsync("Usato");
        var free = await CreateHoldSetAsync("Libero");
        await UploadHoldAsync(setId);
        await UploadHoldAsync(setId);
        await UploadHoldAsync(free);
        var route = await CreateRouteWithSetAsync(zone.Id, setId);
        await PutContentAsync(route.Id, 1, 1, [Hold(1)]);

        var setError = await AssertErrorAsync(await client.DeleteAsync($"/api/hold-sets/{setId}"), 409);
        Assert.Contains("Via", setError.Message);
        await AssertErrorAsync(await client.DeleteAsync($"/api/hold-sets/{setId}/holds/Hold1"), 409);

        // Prese non usate e set di nessuna via si eliminano come prima, anche se l'id della presa coincide.
        using (var unusedHold = await client.DeleteAsync($"/api/hold-sets/{setId}/holds/Hold2"))
        using (var otherSet = await client.DeleteAsync($"/api/hold-sets/{free}/holds/Hold1"))
        using (var unusedSet = await client.DeleteAsync($"/api/hold-sets/{free}"))
        {
            Assert.All(new[] { unusedHold, otherSet, unusedSet }, response => Assert.Equal(HttpStatusCode.NoContent, response.StatusCode));
        }

        using var removed = await client.DeleteAsync($"/api/routes/{route.Id}");
        Assert.Equal(HttpStatusCode.NoContent, removed.StatusCode);
        using var deleted = await client.DeleteAsync($"/api/hold-sets/{setId}");
        Assert.Equal(HttpStatusCode.NoContent, deleted.StatusCode);
    }

    [Fact]
    public async Task HoldUsage_ListsOpenAndPlacedRevisionsOfAllZonesButNotDismountedOnesOrLegacyRoutes()
    {
        var first = await CreateZoneAsync("Prima");
        var second = await CreateZoneAsync("Seconda");
        var red = await CreateHoldSetAsync("Rosso");
        var blue = await CreateHoldSetAsync("Blu");
        var placed = await CreateRouteWithSetAsync(first.Id, red);
        await PutContentAsync(placed.Id, 1, 1, [Hold(1)]);
        await ChangeStatusAsync(placed.Id, 1, RevisionStatus.Completata, 2);
        var open = await CreateRouteWithSetAsync(second.Id, blue);
        await PutContentAsync(open.Id, 1, 1, [Hold(1), Hold(2)]);
        await PutContentAsync((await CreateRouteAsync(first.Id)).Id, 1, 1, [Hold(3)]);

        var all = await GetHoldUsageAsync();
        Assert.Equal(3, all.Count);
        var entry = Assert.Single(await GetHoldUsageAsync(red));
        Assert.Equal(new HoldUsageEntry(red, "Hold1", placed.Id, "Via", first.Id, "Prima", 1, RevisionStatus.Completata), entry);
        Assert.All(await GetHoldUsageAsync(blue), item => Assert.Equal(("Seconda", RevisionStatus.InCorso), (item.ZoneName, item.Status)));

        await ChangeStatusAsync(placed.Id, 1, RevisionStatus.Montata, 3);
        Assert.Equal(RevisionStatus.Montata, Assert.Single(await GetHoldUsageAsync(red)).Status);
        await ChangeStatusAsync(placed.Id, 1, RevisionStatus.Smontata, 4);
        Assert.Empty(await GetHoldUsageAsync(red));
    }

    [Fact]
    public async Task HoldUsage_HoldInACompletedOrMountedRouteBlocksOtherRoutesUntilReleased()
    {
        var setId = await CreateHoldSetAsync("Rosso");
        var first = await CreateRouteWithSetAsync((await CreateZoneAsync("Prima")).Id, setId);
        var second = await CreateRouteWithSetAsync((await CreateZoneAsync("Seconda")).Id, setId);
        var otherSet = await CreateRouteWithSetAsync(first.ZoneId, await CreateHoldSetAsync("Blu"));

        // In lavorazione la stessa presa puo stare in piu vie.
        await PutContentAsync(first.Id, 1, 1, [Hold(1)]);
        await PutContentAsync(second.Id, 1, 1, [Hold(1), Hold(2)]);
        await PutContentAsync(otherSet.Id, 1, 1, [Hold(1)]);
        await ChangeStatusAsync(first.Id, 1, RevisionStatus.Completata, 2);
        await ChangeStatusAsync(otherSet.Id, 1, RevisionStatus.Completata, 2);

        var completed = await AssertErrorAsync(await PostStatusAsync(second.Id, 1, RevisionStatus.Completata, 2), 409);
        Assert.Contains("gia usate nella via", completed.Message);
        Assert.Equal((RevisionStatus.InCorso, 2), ((await GetRevisionAsync(second.Id, 1)).Status, (await GetRevisionAsync(second.Id, 1)).Version));

        // Le revisioni della stessa via non si bloccano fra loro.
        await ChangeStatusAsync(first.Id, 1, RevisionStatus.Montata, 3);
        await AssertErrorAsync(await PostStatusAsync(second.Id, 1, RevisionStatus.Completata, 2), 409);
        using (var revision = await client.PostAsync($"/api/routes/{first.Id}/revisions", null))
        {
            Assert.True(revision.IsSuccessStatusCode);
        }

        await ChangeStatusAsync(first.Id, 2, RevisionStatus.Completata, (await GetRevisionAsync(first.Id, 2)).Version);
        await ChangeStatusAsync(first.Id, 2, RevisionStatus.Montata, (await GetRevisionAsync(first.Id, 2)).Version);

        // Lo smontaggio libera la presa.
        await ChangeStatusAsync(first.Id, 2, RevisionStatus.Smontata, (await GetRevisionAsync(first.Id, 2)).Version);
        Assert.Equal(RevisionStatus.Completata, (await ChangeStatusAsync(second.Id, 1, RevisionStatus.Completata, 2)).Status);
    }

    [Fact]
    public async Task Transitions_AllowedPathAndHistory()
    {
        var route = await CreateRouteAsync((await CreateZoneAsync("Zona")).Id);
        await PutContentAsync(route.Id, 1, 1, [Hold(1), Hold(2)]);

        var completed = await ChangeStatusAsync(route.Id, 1, RevisionStatus.Completata, 2);
        Assert.Equal(RevisionStatus.Completata, completed.Status);
        Assert.Equal(3, completed.Revisions[0].Version);
        var reopened = await ChangeStatusAsync(route.Id, 1, RevisionStatus.InCorso, 3);
        Assert.Equal(RevisionStatus.InCorso, reopened.Status);
        await ChangeStatusAsync(route.Id, 1, RevisionStatus.Completata, 4);
        var mounted = await ChangeStatusAsync(route.Id, 1, RevisionStatus.Montata, 5);
        Assert.Equal(RevisionStatus.Montata, mounted.Status);
        var dismounted = await ChangeStatusAsync(route.Id, 1, RevisionStatus.Smontata, 6);
        Assert.Equal(RevisionStatus.Smontata, dismounted.Status);
        Assert.Null(dismounted.Revisions[0].SupersededBy);
        Assert.Equal(
            new[] { RevisionStatus.InCorso, RevisionStatus.Completata, RevisionStatus.InCorso, RevisionStatus.Completata, RevisionStatus.Montata, RevisionStatus.Smontata },
            dismounted.Revisions[0].StatusHistory.Select(item => item.Status));
        Assert.Equal(2, (await GetRevisionAsync(route.Id, 1)).Holds.Count);
    }

    [Theory]
    [InlineData(RevisionStatus.InCorso, RevisionStatus.InCorso)]
    [InlineData(RevisionStatus.InCorso, RevisionStatus.Montata)]
    [InlineData(RevisionStatus.InCorso, RevisionStatus.Smontata)]
    [InlineData(RevisionStatus.Completata, RevisionStatus.Completata)]
    [InlineData(RevisionStatus.Completata, RevisionStatus.Smontata)]
    [InlineData(RevisionStatus.Montata, RevisionStatus.InCorso)]
    [InlineData(RevisionStatus.Montata, RevisionStatus.Completata)]
    [InlineData(RevisionStatus.Montata, RevisionStatus.Montata)]
    [InlineData(RevisionStatus.Smontata, RevisionStatus.InCorso)]
    [InlineData(RevisionStatus.Smontata, RevisionStatus.Completata)]
    [InlineData(RevisionStatus.Smontata, RevisionStatus.Montata)]
    [InlineData(RevisionStatus.Smontata, RevisionStatus.Smontata)]
    public async Task Transitions_ForbiddenAreRejectedWithoutChanges(RevisionStatus from, RevisionStatus to)
    {
        var route = await CreateRouteAsync((await CreateZoneAsync("Zona")).Id);
        var version = await BringToAsync(route.Id, from);

        var error = await AssertErrorAsync(await PostStatusAsync(route.Id, 1, to, version), 409);
        Assert.Contains("non e consentito", error.Message);
        var revision = await GetRevisionAsync(route.Id, 1);
        Assert.Equal((from, version), (revision.Status, revision.Version));
    }

    [Fact]
    public async Task Completion_IsRejectedWithDetachedHolds()
    {
        var route = await CreateRouteAsync((await CreateZoneAsync("Zona")).Id);
        await PutContentAsync(route.Id, 1, 1, [Hold(1), Hold(2, "detached")]);

        var error = await AssertErrorAsync(await PostStatusAsync(route.Id, 1, RevisionStatus.Completata, 2), 409);
        Assert.Contains("prese", error.Message);
        Assert.Equal(RevisionStatus.InCorso, (await GetRevisionAsync(route.Id, 1)).Status);

        await PutContentAsync(route.Id, 1, 2, [Hold(1), Hold(2)]);
        Assert.Equal(RevisionStatus.Completata, (await ChangeStatusAsync(route.Id, 1, RevisionStatus.Completata, 3)).Status);
    }

    [Fact]
    public async Task NewRevision_CopiesMountedAndSupersedesItWhenMounted()
    {
        var route = await CreateRouteAsync((await CreateZoneAsync("Zona")).Id);
        await AssertErrorAsync(await client.PostAsync($"/api/routes/{route.Id}/revisions", null), 409);
        await PutContentAsync(route.Id, 1, 1, [Hold(1), Hold(2)], camera: true);
        await PutPreviewAsync(route.Id, 1, JpegBytes);
        await ChangeStatusAsync(route.Id, 1, RevisionStatus.Completata, 2);
        await AssertErrorAsync(await client.PostAsync($"/api/routes/{route.Id}/revisions", null), 409);
        await ChangeStatusAsync(route.Id, 1, RevisionStatus.Montata, 3);

        using var created = await client.PostAsync($"/api/routes/{route.Id}/revisions", null);
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        Assert.Equal($"/api/routes/{route.Id}/revisions/2", created.Headers.Location?.OriginalString);
        var second = (await created.Content.ReadFromJsonAsync<Revision>(Json))!;
        Assert.Equal((2, RevisionStatus.InCorso, 1), (second.Number, second.Status, second.Version));
        Assert.Equal(new[] { "Hold1", "Hold2" }, second.Holds.Select(hold => hold.HoldId));
        Assert.Equal(new[] { 1.0, 2.0, 3.0 }, second.Camera!.Position);

        var detail = await GetRouteAsync(route.Id);
        Assert.Equal(RevisionStatus.Montata, detail.Status);
        Assert.Equal(1, detail.CurrentRevision);
        Assert.Equal(new OpenRevisionInfo(2, RevisionStatus.InCorso), detail.OpenRevision);
        Assert.StartsWith($"/api/routes/{route.Id}/revisions/2/preview?v=", detail.PreviewUrl);
        Assert.Equal(JpegBytes, await client.GetByteArrayAsync(detail.PreviewUrl));

        await AssertErrorAsync(await client.PostAsync($"/api/routes/{route.Id}/revisions", null), 409);
        var blocked = await AssertErrorAsync(await PostStatusAsync(route.Id, 1, RevisionStatus.Smontata, 4), 409);
        Assert.Contains("revisione aperta", blocked.Message);
        await AssertErrorAsync(await PutContentRawAsync(route.Id, 1, 4, [Hold(3)]), 409);

        await PutContentAsync(route.Id, 2, 1, [Hold(1), Hold(3)]);
        var completed = await ChangeStatusAsync(route.Id, 2, RevisionStatus.Completata, 2);
        Assert.Equal(RevisionStatus.Montata, completed.Status);
        Assert.Equal(new OpenRevisionInfo(2, RevisionStatus.Completata), completed.OpenRevision);

        var mounted = await ChangeStatusAsync(route.Id, 2, RevisionStatus.Montata, 3);
        Assert.Equal(RevisionStatus.Montata, mounted.Status);
        Assert.Equal(2, mounted.CurrentRevision);
        Assert.Null(mounted.OpenRevision);
        Assert.Equal(2, mounted.HoldCount);
        var old = mounted.Revisions.Single(item => item.Number == 1);
        Assert.Equal((RevisionStatus.Smontata, 2, 5), (old.Status, old.SupersededBy, old.Version));
        Assert.Equal(RevisionStatus.Smontata, old.StatusHistory[^1].Status);
        var stored = await GetRevisionAsync(route.Id, 1);
        Assert.Equal((RevisionStatus.Smontata, (int?)2), (stored.Status, stored.SupersededBy));
        Assert.Equal(new[] { "Hold1", "Hold2" }, stored.Holds.Select(hold => hold.HoldId));

        // La via resta montata: una terza revisione e ammessa.
        using var third = await client.PostAsync($"/api/routes/{route.Id}/revisions", null);
        Assert.Equal(HttpStatusCode.Created, third.StatusCode);
        Assert.Equal(new[] { "Hold1", "Hold3" }, (await third.Content.ReadFromJsonAsync<Revision>(Json))!.Holds.Select(hold => hold.HoldId));
    }

    [Fact]
    public async Task DismountedRoute_IsHistoryOnly()
    {
        var route = await CreateRouteAsync((await CreateZoneAsync("Zona")).Id);
        await BringToAsync(route.Id, RevisionStatus.Smontata);
        await AssertErrorAsync(await client.PostAsync($"/api/routes/{route.Id}/revisions", null), 409);
        await AssertErrorAsync(await client.DeleteAsync($"/api/routes/{route.Id}"), 409);
        await AssertErrorAsync(await client.DeleteAsync($"/api/routes/{route.Id}/revisions/1"), 409);
        Assert.Equal(RevisionStatus.Smontata, (await GetRouteAsync(route.Id)).Status);
    }

    [Fact]
    public async Task Deletion_FollowsHistoryRules()
    {
        var zone = await CreateZoneAsync("Zona");
        var draft = await CreateRouteAsync(zone.Id);
        await BringToAsync(draft.Id, RevisionStatus.Completata);
        await AssertErrorAsync(await client.DeleteAsync($"/api/routes/{draft.Id}/revisions/1"), 409);
        Assert.Equal(HttpStatusCode.NoContent, (await client.DeleteAsync($"/api/routes/{draft.Id}")).StatusCode);
        await AssertErrorAsync(await client.GetAsync($"/api/routes/{draft.Id}"), 404);
        Assert.False(Directory.EnumerateFileSystemEntries(Path.Combine(factory.RouteStorageRoot, "zones", zone.Id, "routes")).Any());

        var mounted = await CreateRouteAsync(zone.Id);
        await BringToAsync(mounted.Id, RevisionStatus.Montata);
        await AssertErrorAsync(await client.DeleteAsync($"/api/routes/{mounted.Id}"), 409);
        await AssertErrorAsync(await client.DeleteAsync($"/api/routes/{mounted.Id}/revisions/1"), 409);
        Assert.Equal(HttpStatusCode.Created, (await client.PostAsync($"/api/routes/{mounted.Id}/revisions", null)).StatusCode);
        await ChangeStatusAsync(mounted.Id, 2, RevisionStatus.Completata, 1);
        Assert.Equal(HttpStatusCode.NoContent, (await client.DeleteAsync($"/api/routes/{mounted.Id}/revisions/2")).StatusCode);
        await AssertErrorAsync(await client.DeleteAsync($"/api/routes/{mounted.Id}/revisions/2"), 404);
        var detail = await GetRouteAsync(mounted.Id);
        Assert.Single(detail.Revisions);
        Assert.Null(detail.OpenRevision);

        // Eliminata la revisione aperta, lo smontaggio manuale torna ammesso.
        Assert.Equal(RevisionStatus.Smontata, (await ChangeStatusAsync(mounted.Id, 1, RevisionStatus.Smontata, detail.Revisions[0].Version)).Status);
        await AssertErrorAsync(await client.DeleteAsync($"/api/routes/{mounted.Id}"), 409);
        await AssertErrorAsync(await client.DeleteAsync($"/api/zones/{zone.Id}"), 409);
    }

    [Fact]
    public async Task VersionConflicts_AreRejected()
    {
        var route = await CreateRouteAsync((await CreateZoneAsync("Zona")).Id);
        var saved = await PutContentAsync(route.Id, 1, 1, [Hold(1)]);
        Assert.Equal(2, saved.Version);

        var stale = await AssertErrorAsync(await PutContentRawAsync(route.Id, 1, 1, [Hold(2)]), 409);
        Assert.Contains("modificata nel frattempo", stale.Message);
        await AssertErrorAsync(await PostStatusAsync(route.Id, 1, RevisionStatus.Completata, 1), 409);
        var current = await GetRevisionAsync(route.Id, 1);
        Assert.Equal((2, RevisionStatus.InCorso, "Hold1"), (current.Version, current.Status, current.Holds.Single().HoldId));
    }

    [Theory]
    [InlineData(RevisionStatus.Completata)]
    [InlineData(RevisionStatus.Montata)]
    [InlineData(RevisionStatus.Smontata)]
    public async Task ContentAndPreview_AreEditableOnlyInCorso(RevisionStatus status)
    {
        var route = await CreateRouteAsync((await CreateZoneAsync("Zona")).Id);
        var version = await BringToAsync(route.Id, status);

        var error = await AssertErrorAsync(await PutContentRawAsync(route.Id, 1, version, [Hold(9)]), 409);
        Assert.Contains("in corso", error.Message);
        await AssertErrorAsync(await PutBytesAsync($"/api/routes/{route.Id}/revisions/1/preview", JpegBytes, "image/jpeg"), 409);
        Assert.DoesNotContain((await GetRevisionAsync(route.Id, 1)).Holds, hold => hold.HoldId == "Hold9");
    }

    public static TheoryData<string> InvalidContents => new()
    {
        """{"expectedVersion":1,"camera":null,"holds":[HOLDHold1,HOLDHold1]}""",
        """{"expectedVersion":1,"camera":null,"holds":[HOLDhold1]}""",
        """{"expectedVersion":1,"camera":null,"holds":[HOLDHold1a]}""",
        """{"expectedVersion":1,"camera":null,"holds":[HOLD../Hold1]}""",
        """{"expectedVersion":1,"camera":null,"holds":[HOLDHold]}""",
        """{"expectedVersion":1,"camera":null,"holds":[{"holdId":"Hold1","physicalState":"attached","position":[1e400,0,0],"rotation":[0,0,0,1],"attachmentNormal":null,"contactPoint":null,"contactFeatureId":null,"twistRadians":0}]}""",
        """{"expectedVersion":1,"camera":null,"holds":[{"holdId":"Hold1","physicalState":"attached","position":[0,0,0],"rotation":[0,0,0,1],"attachmentNormal":null,"contactPoint":null,"contactFeatureId":null,"twistRadians":-1e999}]}""",
        """{"expectedVersion":1,"camera":null,"holds":[{"holdId":"Hold1","physicalState":"attached","position":[0,0,"NaN"],"rotation":[0,0,0,1],"attachmentNormal":null,"contactPoint":null,"contactFeatureId":null,"twistRadians":0}]}""",
        """{"expectedVersion":1,"camera":null,"holds":[{"holdId":"Hold1","physicalState":"attached","position":[0,0],"rotation":[0,0,0,1],"attachmentNormal":null,"contactPoint":null,"contactFeatureId":null,"twistRadians":0}]}""",
        """{"expectedVersion":1,"camera":null,"holds":[{"holdId":"Hold1","physicalState":"attached","position":[0,0,0],"rotation":[0,0,1],"attachmentNormal":null,"contactPoint":null,"contactFeatureId":null,"twistRadians":0}]}""",
        """{"expectedVersion":1,"camera":null,"holds":[{"holdId":"Hold1","physicalState":"attached","position":[0,0,0],"rotation":[0,0,0,1],"attachmentNormal":[0,1],"contactPoint":null,"contactFeatureId":null,"twistRadians":0}]}""",
        """{"expectedVersion":1,"camera":null,"holds":[{"holdId":"Hold1","physicalState":"loose","position":[0,0,0],"rotation":[0,0,0,1],"attachmentNormal":null,"contactPoint":null,"contactFeatureId":null,"twistRadians":0}]}""",
        """{"expectedVersion":1,"camera":null,"holds":[{"holdId":"Hold1","physicalState":"attached","position":[0,0,0],"rotation":[0,0,0,1],"attachmentNormal":null,"contactPoint":null,"contactFeatureId":null}]}""",
        """{"expectedVersion":1,"camera":null,"holds":[null]}""",
        """{"expectedVersion":1,"camera":{"position":[0,0,0],"target":[0,0]},"holds":[]}""",
        """{"expectedVersion":1,"camera":null}""",
        """{"camera":null,"holds":[]}""",
        """{"expectedVersion":1,"camera":null,"holds":[]""",
    };

    [Theory]
    [MemberData(nameof(InvalidContents))]
    public async Task Content_InvalidPayloadsAreRejected(string template)
    {
        var route = await CreateRouteAsync((await CreateZoneAsync("Zona")).Id);
        var payload = System.Text.RegularExpressions.Regex.Replace(template, "HOLD([^,\\]]+)", match =>
            JsonSerializer.Serialize(Hold(1)).Replace("\"Hold1\"", JsonSerializer.Serialize(match.Groups[1].Value)));
        using var content = new StringContent(payload, Encoding.UTF8, "application/json");
        await AssertErrorAsync(await client.PutAsync($"/api/routes/{route.Id}/revisions/1", content), 400);
        var revision = await GetRevisionAsync(route.Id, 1);
        Assert.Equal((1, 0), (revision.Version, revision.Holds.Count));
    }

    [Fact]
    public async Task Content_AcceptsUpTo500HoldsAndRejectsMore()
    {
        var route = await CreateRouteAsync((await CreateZoneAsync("Zona")).Id);
        var error = await AssertErrorAsync(await PutContentRawAsync(route.Id, 1, 1, Enumerable.Range(1, 501).Select(index => Hold(index)).ToArray()), 400);
        Assert.Contains("500", error.Message);
        var saved = await PutContentAsync(route.Id, 1, 1, Enumerable.Range(1, 500).Select(index => Hold(index)).ToArray());
        Assert.Equal(500, saved.Holds.Count);
        Assert.Equal(500, (await GetRouteAsync(route.Id)).HoldCount);
    }

    [Fact]
    public async Task Content_RoundTripsEveryField()
    {
        var route = await CreateRouteAsync((await CreateZoneAsync("Zona")).Id);
        var saved = await PutContentAsync(route.Id, 1, 1, [Hold(7), Hold(8, "detached")], camera: true);
        using var response = await client.GetAsync($"/api/routes/{route.Id}/revisions/1");
        Assert.True(response.Headers.CacheControl?.NoStore);
        using var document = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        var root = document.RootElement;
        Assert.Equal(new[] { "camera", "createdAt", "holds", "number", "routeId", "status", "statusHistory", "supersededBy", "updatedAt", "version" },
            root.EnumerateObject().Select(item => item.Name).Order().ToArray());
        var hold = root.GetProperty("holds")[0];
        Assert.Equal(new[] { "attachmentNormal", "contactFeatureId", "contactPoint", "holdId", "physicalState", "position", "rotation", "twistRadians" },
            hold.EnumerateObject().Select(item => item.Name).Order().ToArray());
        Assert.Equal("attached", hold.GetProperty("physicalState").GetString());
        Assert.Equal(0.7, hold.GetProperty("position")[0].GetDouble(), 10);
        Assert.Equal(3, hold.GetProperty("contactFeatureId").GetInt32());
        Assert.Equal(0.25, hold.GetProperty("twistRadians").GetDouble());
        var detached = root.GetProperty("holds")[1];
        Assert.Equal("detached", detached.GetProperty("physicalState").GetString());
        Assert.Equal(JsonValueKind.Null, detached.GetProperty("attachmentNormal").ValueKind);
        Assert.Equal(JsonValueKind.Null, detached.GetProperty("contactFeatureId").ValueKind);
        Assert.Equal(new[] { 4.0, 5.0, 6.0 }, root.GetProperty("camera").GetProperty("target").EnumerateArray().Select(item => item.GetDouble()));
        Assert.Equal(saved.Version, root.GetProperty("version").GetInt32());
    }

    [Theory]
    [InlineData("GET", "/api/zones/..%2F..")]
    [InlineData("GET", "/api/zones/..%2F..%2Foutside")]
    [InlineData("GET", "/api/zones/%2E%2E")]
    [InlineData("GET", "/api/zones/..%5C..%5Coutside")]
    [InlineData("GET", "/api/zones/0123456789ABCDEF0123456789ABCDEF")]
    [InlineData("GET", "/api/zones/0123456789abcdef0123456789abcdef")]
    [InlineData("GET", "/api/zones/0123456789abcdef0123456789abcdef%0A")]
    [InlineData("GET", "/api/zones/..%2F..%2Foutside/photo")]
    [InlineData("GET", "/api/zones/..%2F..%2Foutside/routes")]
    [InlineData("GET", "/api/zones/..%2F..%2Foutside/placed-holds")]
    [InlineData("PUT", "/api/zones/..%2F..%2Foutside")]
    [InlineData("DELETE", "/api/zones/..%2F..%2Foutside")]
    [InlineData("PUT", "/api/zones/..%2F..%2Foutside/photo")]
    [InlineData("POST", "/api/zones/..%2F..%2Foutside/routes")]
    [InlineData("GET", "/api/routes/..%2F..%2Foutside")]
    [InlineData("DELETE", "/api/routes/..%2F..%2Foutside")]
    [InlineData("PUT", "/api/routes/..%2F..%2Foutside")]
    [InlineData("POST", "/api/routes/..%2F..%2Foutside/revisions")]
    [InlineData("GET", "/api/routes/..%2F..%2Foutside/revisions/1")]
    [InlineData("PUT", "/api/routes/..%2F..%2Foutside/revisions/1/preview")]
    [InlineData("GET", "/api/routes/x/revisions/..%2F1")]
    [InlineData("GET", "/api/routes/x/revisions/-1")]
    public async Task MaliciousIds_AreNotFoundWithoutTouchingOutsideRoot(string method, string path)
    {
        // Un dato plausibile fuori dalla radice: non deve mai essere letto, modificato o eliminato.
        var outside = Path.Combine(Path.GetDirectoryName(factory.RouteStorageRoot)!, "outside");
        Directory.CreateDirectory(Path.Combine(outside, "routes"));
        var zoneJson = $$"""{"id":"outside","name":"Fuori","description":"","createdAt":"2026-01-01T00:00:00+00:00","updatedAt":"2026-01-01T00:00:00+00:00"}""";
        File.WriteAllText(Path.Combine(outside, "zone.json"), zoneJson);
        File.WriteAllBytes(Path.Combine(outside, "photo.jpg"), JpegBytes);
        var before = Snapshot(Path.GetDirectoryName(factory.RouteStorageRoot)!);

        using var request = new HttpRequestMessage(new HttpMethod(method), path);
        if (method is "PUT" or "POST")
        {
            request.Content = path.EndsWith("photo") || path.EndsWith("preview")
                ? new ByteArrayContent(JpegBytes)
                : JsonContent.Create(new { name = "Intrusa", description = "" });
        }

        await AssertErrorAsync(await client.SendAsync(request), 404);
        Assert.Equal(before, Snapshot(Path.GetDirectoryName(factory.RouteStorageRoot)!));
        Assert.Equal(zoneJson, File.ReadAllText(Path.Combine(outside, "zone.json")));
    }

    [Fact]
    public async Task ZonePhoto_AcceptsImagesByMagicBytesOnly()
    {
        var zone = await CreateZoneAsync("Zona");
        await AssertErrorAsync(await client.GetAsync($"/api/zones/{zone.Id}/photo"), 404);

        // Content-Type dichiarato falso: conta il contenuto.
        using var png = await PutBytesAsync($"/api/zones/{zone.Id}/photo", PngBytes, "image/jpeg");
        Assert.Equal(HttpStatusCode.OK, png.StatusCode);
        var withPng = (await png.Content.ReadFromJsonAsync<ZoneResponse>(Json))!;
        Assert.StartsWith($"/api/zones/{zone.Id}/photo?v=", withPng.PhotoUrl);
        using (var served = await client.GetAsync(withPng.PhotoUrl))
        {
            Assert.Equal("image/png", served.Content.Headers.ContentType?.MediaType);
            Assert.True(served.Headers.CacheControl?.NoCache);
            Assert.NotNull(served.Headers.ETag);
            Assert.Equal(PngBytes, await served.Content.ReadAsByteArrayAsync());
        }

        using var webp = await PutBytesAsync($"/api/zones/{zone.Id}/photo", WebpBytes, "application/octet-stream");
        var withWebp = (await webp.Content.ReadFromJsonAsync<ZoneResponse>(Json))!;
        Assert.NotEqual(withPng.PhotoUrl, withWebp.PhotoUrl);
        using (var served = await client.GetAsync($"/api/zones/{zone.Id}/photo"))
        {
            Assert.Equal("image/webp", served.Content.Headers.ContentType?.MediaType);
            Assert.Equal(WebpBytes, await served.Content.ReadAsByteArrayAsync());
        }

        using var jpeg = await PutBytesAsync($"/api/zones/{zone.Id}/photo", JpegBytes, null);
        Assert.Equal(HttpStatusCode.OK, jpeg.StatusCode);
        Assert.Equal(new[] { "photo.jpg", "zone.json" },
            Directory.GetFiles(Path.Combine(factory.RouteStorageRoot, "zones", zone.Id)).Select(Path.GetFileName).Order().ToArray());

        await AssertErrorAsync(await PutBytesAsync($"/api/zones/{zone.Id}/photo", "<svg xmlns=\"http://www.w3.org/2000/svg\"/>"u8.ToArray(), "image/png"), 400);
        await AssertErrorAsync(await PutBytesAsync($"/api/zones/{zone.Id}/photo", "GIF89a......"u8.ToArray(), "image/gif"), 400);
        await AssertErrorAsync(await PutBytesAsync($"/api/zones/{zone.Id}/photo", [], "image/jpeg"), 400);
        await AssertErrorAsync(await PutBytesAsync($"/api/zones/{Guid.NewGuid():N}/photo", JpegBytes, "image/jpeg"), 404);
        Assert.Equal("image/jpeg", (await client.GetAsync($"/api/zones/{zone.Id}/photo")).Content.Headers.ContentType?.MediaType);
    }

    [Fact]
    public async Task Images_OverLimitAreRejectedWith413()
    {
        var zone = await CreateZoneAsync("Zona");
        var route = await CreateRouteAsync(zone.Id);

        var photo = new byte[10 * 1024 * 1024 + 1];
        JpegBytes.CopyTo(photo, 0);
        await AssertErrorAsync(await PutBytesAsync($"/api/zones/{zone.Id}/photo", photo, "image/jpeg"), 413);
        var preview = new byte[1024 * 1024 + 1];
        JpegBytes.CopyTo(preview, 0);
        await AssertErrorAsync(await PutBytesAsync($"/api/routes/{route.Id}/revisions/1/preview", preview, "image/jpeg"), 413);

        // Senza Content-Length il limite e applicato durante la lettura.
        using var chunked = new HttpRequestMessage(HttpMethod.Put, $"/api/routes/{route.Id}/revisions/1/preview")
        {
            Content = new StreamContent(new UnknownLengthStream(preview))
        };
        await AssertErrorAsync(await client.SendAsync(chunked), 413);

        Assert.Equal(HttpStatusCode.OK, (await PutBytesAsync($"/api/zones/{zone.Id}/photo", photo[..^1], "image/jpeg")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await PutBytesAsync($"/api/routes/{route.Id}/revisions/1/preview", preview[..^1], "image/jpeg")).StatusCode);
    }

    [Fact]
    public async Task Preview_AcceptsOnlyJpeg()
    {
        var route = await CreateRouteAsync((await CreateZoneAsync("Zona")).Id);
        await AssertErrorAsync(await client.GetAsync($"/api/routes/{route.Id}/revisions/1/preview"), 404);
        await AssertErrorAsync(await PutBytesAsync($"/api/routes/{route.Id}/revisions/1/preview", PngBytes, "image/jpeg"), 400);
        await AssertErrorAsync(await PutBytesAsync($"/api/routes/{route.Id}/revisions/1/preview", "not an image"u8.ToArray(), "image/jpeg"), 400);
        await AssertErrorAsync(await PutBytesAsync($"/api/routes/{route.Id}/revisions/2/preview", JpegBytes, "image/jpeg"), 404);

        using var saved = await PutBytesAsync($"/api/routes/{route.Id}/revisions/1/preview", JpegBytes, "image/jpeg");
        Assert.Equal(HttpStatusCode.OK, saved.StatusCode);
        var summary = (await saved.Content.ReadFromJsonAsync<RevisionSummary>(Json))!;
        Assert.Equal(1, summary.Version);
        Assert.StartsWith($"/api/routes/{route.Id}/revisions/1/preview?v=", summary.PreviewUrl);
        var detail = await GetRouteAsync(route.Id);
        Assert.Equal(summary.PreviewUrl, detail.PreviewUrl);
        Assert.Equal(summary.PreviewUrl, detail.Revisions[0].PreviewUrl);
        using var served = await client.GetAsync(summary.PreviewUrl);
        Assert.Equal("image/jpeg", served.Content.Headers.ContentType?.MediaType);
        Assert.Equal(JpegBytes, await served.Content.ReadAsByteArrayAsync());
    }

    [Fact]
    public async Task PlacedHolds_ListCompletedAndMountedRevisionsOfTheZone()
    {
        var zone = await CreateZoneAsync("Zona");
        var other = await CreateZoneAsync("Altra zona");
        var completed = await CreateRouteAsync(zone.Id, "Completata");
        await PutContentAsync(completed.Id, 1, 1, [Hold(1)]);
        await ChangeStatusAsync(completed.Id, 1, RevisionStatus.Completata, 2);
        var mounted = await CreateRouteAsync(zone.Id, "Montata");
        await PutContentAsync(mounted.Id, 1, 1, [Hold(2)]);
        await ChangeStatusAsync(mounted.Id, 1, RevisionStatus.Completata, 2);
        await ChangeStatusAsync(mounted.Id, 1, RevisionStatus.Montata, 3);
        Assert.Equal(HttpStatusCode.Created, (await client.PostAsync($"/api/routes/{mounted.Id}/revisions", null)).StatusCode);
        var draft = await CreateRouteAsync(zone.Id, "In corso");
        await PutContentAsync(draft.Id, 1, 1, [Hold(3)]);
        var dismounted = await CreateRouteAsync(zone.Id, "Smontata");
        await BringToAsync(dismounted.Id, RevisionStatus.Smontata);
        var elsewhere = await CreateRouteAsync(other.Id, "Altrove");
        await BringToAsync(elsewhere.Id, RevisionStatus.Montata);

        using var response = await client.GetAsync($"/api/zones/{zone.Id}/placed-holds");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.True(response.Headers.CacheControl?.NoStore);
        var entries = (await response.Content.ReadFromJsonAsync<PlacedHoldsEntry[]>(Json))!;
        Assert.Equal(
            new[] { (completed.Id, "Completata", 1, RevisionStatus.Completata, "Hold1"), (mounted.Id, "Montata", 1, RevisionStatus.Montata, "Hold2") },
            entries.Select(item => (item.RouteId, item.RouteName, item.Revision, item.Status, item.Holds.Single().HoldId)));
        using (var document = JsonDocument.Parse(await response.Content.ReadAsStringAsync()))
        {
            Assert.Equal(new[] { "holds", "holdSetId", "revision", "routeId", "routeName", "status" },
                document.RootElement[0].EnumerateObject().Select(item => item.Name).Order().ToArray());
        }

        var excluded = await client.GetFromJsonAsync<PlacedHoldsEntry[]>($"/api/zones/{zone.Id}/placed-holds?excludeRouteId={completed.Id}", Json);
        Assert.Equal(mounted.Id, Assert.Single(excluded!).RouteId);
        var unknown = await client.GetFromJsonAsync<PlacedHoldsEntry[]>($"/api/zones/{zone.Id}/placed-holds?excludeRouteId=..%2F..", Json);
        Assert.Equal(2, unknown!.Length);
        Assert.Empty((await client.GetFromJsonAsync<PlacedHoldsEntry[]>($"/api/zones/{other.Id}/placed-holds?excludeRouteId={elsewhere.Id}", Json))!);
        await AssertErrorAsync(await client.GetAsync($"/api/zones/{Guid.NewGuid():N}/placed-holds"), 404);
    }

    [Fact]
    public async Task Persistence_SurvivesAcrossServiceInstancesOnTheSameFolder()
    {
        var root = Path.Combine(Path.GetTempPath(), $"route-persistence-{Guid.NewGuid():N}");
        Directory.CreateDirectory(root);
        try
        {
            string zoneId, routeId;
            await using (var first = new SharedRootFactory(root))
            {
                using var writer = first.CreateClient();
                using var zoneResponse = await writer.PostAsJsonAsync("/api/zones", new { name = "Persistente", description = "" });
                zoneId = (await zoneResponse.Content.ReadFromJsonAsync<ZoneResponse>(Json))!.Id;
                using var routeResponse = await writer.PostAsJsonAsync($"/api/zones/{zoneId}/routes", new { name = "Via", description = "" });
                routeId = (await routeResponse.Content.ReadFromJsonAsync<RouteDetail>(Json))!.Id;
                using var put = await writer.PutAsJsonAsync($"/api/routes/{routeId}/revisions/1",
                    new { expectedVersion = 1, camera = (object?)null, holds = new[] { Hold(4) } });
                Assert.Equal(HttpStatusCode.OK, put.StatusCode);
            }

            await using var second = new SharedRootFactory(root);
            using var reader = second.CreateClient();
            Assert.Equal("Persistente", Assert.Single((await reader.GetFromJsonAsync<ZoneResponse[]>("/api/zones", Json))!).Name);
            var revision = (await reader.GetFromJsonAsync<Revision>($"/api/routes/{routeId}/revisions/1", Json))!;
            Assert.Equal((2, "Hold4"), (revision.Version, revision.Holds.Single().HoldId));
            Assert.Equal(zoneId, (await reader.GetFromJsonAsync<RouteDetail>($"/api/routes/{routeId}", Json))!.ZoneId);
        }
        finally
        {
            for (var attempt = 0; attempt < 50 && Directory.Exists(root); attempt++)
            {
                try { Directory.Delete(root, recursive: true); }
                catch (IOException) { await Task.Delay(20); }
            }
        }
    }

    [Fact]
    public async Task OpenApi_DocumentsRouteRegistry()
    {
        using var document = JsonDocument.Parse(await client.GetStringAsync("/swagger/v1/swagger.json"));
        var paths = document.RootElement.GetProperty("paths");
        foreach (var path in new[]
                 {
                     "/api/zones", "/api/zones/{zoneId}", "/api/zones/{zoneId}/photo", "/api/zones/{zoneId}/routes",
                     "/api/zones/{zoneId}/placed-holds", "/api/routes/{routeId}", "/api/routes/{routeId}/revisions",
                     "/api/routes/{routeId}/revisions/{n}", "/api/routes/{routeId}/revisions/{n}/preview",
                     "/api/routes/{routeId}/revisions/{n}/status"
                 })
        {
            Assert.True(paths.TryGetProperty(path, out _), path);
        }

        var photo = paths.GetProperty("/api/zones/{zoneId}/photo").GetProperty("put");
        Assert.Equal("binary", photo.GetProperty("requestBody").GetProperty("content").GetProperty("image/png").GetProperty("schema").GetProperty("format").GetString());
        Assert.Contains("ErrorResponse", photo.GetProperty("responses").GetProperty("413").ToString());
        var status = paths.GetProperty("/api/routes/{routeId}/revisions/{n}/status").GetProperty("post").GetProperty("responses");
        Assert.Contains("RouteDetail", status.GetProperty("200").ToString());
        Assert.Contains("ErrorResponse", status.GetProperty("409").ToString());
    }

    private sealed class SharedRootFactory(string root) : IsolatedApiFactory(root);

    private sealed class UnknownLengthStream(byte[] content) : MemoryStream(content)
    {
        public override bool CanSeek => false;
    }

    internal static object Hold(int number, string state = "attached") => new
    {
        holdId = $"Hold{number}",
        physicalState = state,
        position = new[] { 0.1 * number, 1.5, 0.2 },
        rotation = new[] { 0.0, 0.0, 0.0, 1.0 },
        attachmentNormal = state == "attached" ? new[] { 0.0, 0.0, 1.0 } : null,
        contactPoint = state == "attached" ? new[] { 0.1 * number, 1.5, 0.0 } : null,
        contactFeatureId = state == "attached" ? 3 : (int?)null,
        twistRadians = 0.25
    };

    private async Task<ZoneResponse> CreateZoneAsync(string name, string description = "")
    {
        using var response = await client.PostAsJsonAsync("/api/zones", new { name, description });
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<ZoneResponse>(Json))!;
    }

    private async Task<RouteDetail> CreateRouteAsync(string zoneId, string name = "Via")
    {
        using var response = await client.PostAsJsonAsync($"/api/zones/{zoneId}/routes", new { name, description = "" });
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<RouteDetail>(Json))!;
    }

    private async Task<string> CreateHoldSetAsync(string name)
    {
        using var response = await client.PostAsJsonAsync("/api/hold-sets", new { name, color = "#00FF00" });
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<HoldSet>())!.Id;
    }

    private async Task<RouteDetail> CreateRouteWithSetAsync(string zoneId, string holdSetId)
    {
        using var response = await client.PostAsJsonAsync($"/api/zones/{zoneId}/routes", new { name = "Via", description = "", holdSetId });
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<RouteDetail>(Json))!;
    }

    /// <summary>Carica un modello con la sola intestazione GLB valida: basta alle regole dell'archivio.</summary>
    private async Task UploadHoldAsync(string setId)
    {
        byte[] model = [.. "glTF"u8, 2, 0, 0, 0, 12, 0, 0, 0];
        using var form = new MultipartFormDataContent
        {
            { new ByteArrayContent(model), "model", "presa.glb" },
            { new StringContent("tacca"), "type" },
            { new StringContent("bullone"), "anchoring" }
        };
        using var response = await client.PostAsync($"/api/hold-sets/{setId}/holds", form);
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
    }

    private async Task<IReadOnlyList<HoldUsageEntry>> GetHoldUsageAsync(string? setId = null) =>
        (await client.GetFromJsonAsync<HoldUsageEntry[]>("/api/hold-usage" + (setId is null ? "" : $"?setId={setId}"), Json))!;

    private async Task<RouteDetail> GetRouteAsync(string routeId) =>
        (await client.GetFromJsonAsync<RouteDetail>($"/api/routes/{routeId}", Json))!;

    private async Task<Revision> GetRevisionAsync(string routeId, int number) =>
        (await client.GetFromJsonAsync<Revision>($"/api/routes/{routeId}/revisions/{number}", Json))!;

    private Task<HttpResponseMessage> PutContentRawAsync(string routeId, int number, int expectedVersion, object[] holds, bool camera = false) =>
        client.PutAsJsonAsync($"/api/routes/{routeId}/revisions/{number}", new
        {
            expectedVersion,
            camera = camera ? new { position = new[] { 1.0, 2.0, 3.0 }, target = new[] { 4.0, 5.0, 6.0 } } : null,
            holds
        });

    private async Task<Revision> PutContentAsync(string routeId, int number, int expectedVersion, object[] holds, bool camera = false)
    {
        using var response = await PutContentRawAsync(routeId, number, expectedVersion, holds, camera);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var revision = (await response.Content.ReadFromJsonAsync<Revision>(Json))!;
        Assert.Equal(expectedVersion + 1, revision.Version);
        return revision;
    }

    private Task<HttpResponseMessage> PostStatusAsync(string routeId, int number, RevisionStatus target, int expectedVersion) =>
        client.PostAsJsonAsync($"/api/routes/{routeId}/revisions/{number}/status", new { target = target.ToString(), expectedVersion });

    private async Task<RouteDetail> ChangeStatusAsync(string routeId, int number, RevisionStatus target, int expectedVersion)
    {
        using var response = await PostStatusAsync(routeId, number, target, expectedVersion);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var detail = (await response.Content.ReadFromJsonAsync<RouteDetail>(Json))!;
        Assert.Equal(target, detail.Revisions.Single(item => item.Number == number).Status);
        return detail;
    }

    private async Task PutPreviewAsync(string routeId, int number, byte[] content)
    {
        using var response = await PutBytesAsync($"/api/routes/{routeId}/revisions/{number}/preview", content, "image/jpeg");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    /// <summary>Porta la revisione 1 nello stato richiesto e restituisce la versione risultante.</summary>
    private async Task<int> BringToAsync(string routeId, RevisionStatus status)
    {
        var version = (await PutContentAsync(routeId, 1, 1, [Hold(1)])).Version;
        foreach (var step in new[] { RevisionStatus.Completata, RevisionStatus.Montata, RevisionStatus.Smontata })
        {
            if (status == RevisionStatus.InCorso)
            {
                break;
            }

            version = (await ChangeStatusAsync(routeId, 1, step, version)).Revisions[0].Version;
            if (step == status)
            {
                break;
            }
        }

        return version;
    }

    private async Task<HttpResponseMessage> PutBytesAsync(string path, byte[] content, string? contentType)
    {
        var body = new ByteArrayContent(content);
        if (contentType is not null)
        {
            body.Headers.ContentType = new MediaTypeHeaderValue(contentType);
        }

        return await client.PutAsync(path, body);
    }

    private static string[] Snapshot(string directory) => Directory
        .EnumerateFileSystemEntries(directory, "*", SearchOption.AllDirectories)
        .Where(entry => !entry.Contains("test-logs", StringComparison.Ordinal))
        .Select(entry => $"{entry}|{(File.Exists(entry) ? File.GetLastWriteTimeUtc(entry).Ticks : 0)}")
        .Order(StringComparer.Ordinal)
        .ToArray();

    internal static async Task<ErrorResponse> AssertErrorAsync(HttpResponseMessage response, int status)
    {
        using (response)
        {
            Assert.Equal(status, (int)response.StatusCode);
            Assert.Equal("application/json", response.Content.Headers.ContentType?.MediaType);
            var text = await response.Content.ReadAsStringAsync();
            using var document = JsonDocument.Parse(text);
            Assert.Equal(new[] { "errorId", "message", "requestId" },
                document.RootElement.EnumerateObject().Select(item => item.Name).Order().ToArray());
            Assert.DoesNotContain("System.", text);
            Assert.DoesNotContain("routes-data", text);
            Assert.DoesNotContain(Path.GetTempPath().Replace("\\", "\\\\"), text);
            return JsonSerializer.Deserialize<ErrorResponse>(text, Json)!;
        }
    }
}
