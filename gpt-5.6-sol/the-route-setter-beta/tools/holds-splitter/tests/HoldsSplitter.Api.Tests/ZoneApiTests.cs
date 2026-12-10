using System.Net;
using System.Net.Http.Json;
using System.Text.Json.Nodes;
using Xunit.Abstractions;

namespace HoldsSplitter.Api.Tests;

/// <summary>
/// API delle zone (§6.9, §9.2): prese lucide attivabili senza rifare l'elaborazione, proposta, salvataggio con i controlli,
/// zone non più valide dopo una nuova ricostruzione, rimozione. Il finto worker trasferisce i colori di scansione.
/// </summary>
public sealed class ZoneApiTests(ApiFactory factory, ITestOutputHelper output) : IClassFixture<ApiFactory>
{
    [Fact]
    public async Task ZonesFollowTheGlossySettingAndTheReconstruction()
    {
        factory.Worker.TransferScanColors = true;
        var client = factory.CreateClient();
        var id = await ApiCalls.CreateAnalyzedSession(client, factory.ModelPath, "Zone API");
        Assert.Equal(HttpStatusCode.Accepted, (await client.PostAsJsonAsync($"/api/sessions/{id}/extract", new { })).StatusCode);
        Assert.Equal("completed", (string?)(await ApiCalls.WaitForJob(client))["state"]);
        var holds = (await (await client.GetAsync($"/api/sessions/{id}/holds")).Json())["holds"]!.AsArray()
            .Select(hold => (int)hold!["id"]!).ToList();
        var first = holds[0];

        // Prese lucide non attive: la lettura funziona, il resto è rifiutato.
        var zones = await (await client.GetAsync($"/api/sessions/{id}/holds/{first}/zones")).Json();
        Assert.False((bool)zones["enabled"]!);
        Assert.Equal("none", (string?)zones["state"]);
        Assert.False((bool)zones["used"]!);
        Assert.Single(zones["materials"]!.AsArray());
        Assert.Equal(HttpStatusCode.Conflict, (await client.PostAsync($"/api/sessions/{id}/holds/{first}/zones/propose", null)).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, (await client.PutAsJsonAsync($"/api/sessions/{id}/holds/{first}/zones", new { reconFingerprint = "x", labels = new[] { 0 } })).StatusCode);

        // Attivazione senza rifare l'elaborazione: nessuna nuova richiesta al worker, prese ancora ricostruite.
        var requests = factory.Worker.Requests.Count;
        Assert.Equal(HttpStatusCode.OK, (await client.PatchAsJsonAsync($"/api/sessions/{id}", new { hasGlossyHolds = true })).StatusCode);
        Assert.Equal(requests, factory.Worker.Requests.Count);
        var afterToggle = (await (await client.GetAsync($"/api/sessions/{id}/holds")).Json())["holds"]!.AsArray();
        Assert.All(afterToggle, hold => Assert.True((bool)hold!["hasReconstruction"]!));

        // Proposta su tutte le prese: almeno una a due colori e almeno una senza proposta.
        int? proposedId = null;
        JsonNode? proposal = null;
        var refused = 0;
        foreach (var hid in holds)
        {
            var response = await client.PostAsync($"/api/sessions/{id}/holds/{hid}/zones/propose", null);
            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
            var body = await response.Json();
            var item = body["proposal"]!;
            output.WriteLine($"presa {hid}: {(bool)item["proposed"]!} — {(string?)item["message"]}");
            if ((bool)item["proposed"]!)
            {
                proposedId ??= hid;
                proposal ??= body;
            }
            else
            {
                refused++;
                Assert.Null(item["labels"]);
            }
        }

        Assert.NotNull(proposedId);
        Assert.True(refused > 0);
        var hidZones = proposedId!.Value;
        var url = $"/api/sessions/{id}/holds/{hidZones}/zones";
        var fingerprint = (string)proposal!["reconFingerprint"]!;
        var labels = proposal["proposal"]!["labels"]!.AsArray().Select(label => (int)label!).ToArray();
        Assert.Equal(fingerprint, (string?)(await (await client.GetAsync(url)).Json())["reconFingerprint"]);

        // Controlli del salvataggio.
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PutAsync(url, JsonContent.Create<object?>(null))).StatusCode);
        Assert.Equal((HttpStatusCode)422, (await client.PutAsJsonAsync(url, new { reconFingerprint = fingerprint, labels = labels[1..] })).StatusCode);
        var wrongValue = labels.ToArray();
        wrongValue[0] = 2;
        Assert.Equal((HttpStatusCode)422, (await client.PutAsJsonAsync(url, new { reconFingerprint = fingerprint, labels = wrongValue })).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, (await client.PutAsJsonAsync(url, new { reconFingerprint = "0000", labels })).StatusCode);

        // Salvataggio valido: due materiali come nell'export.
        var put = await client.PutAsJsonAsync(url, new { reconFingerprint = fingerprint, labels, source = "proposta" });
        Assert.Equal(HttpStatusCode.OK, put.StatusCode);
        var saved = await put.Json();
        Assert.Equal("valid", (string?)saved["state"]);
        Assert.True((bool)saved["used"]!);
        Assert.Equal("proposta", (string?)saved["source"]);
        Assert.Equal(labels, saved["labels"]!.AsArray().Select(label => (int)label!).ToArray());
        var materials = saved["materials"]!.AsArray();
        Assert.Equal(["grip", "lucido"], materials.Select(material => (string?)material!["name"]));
        Assert.Equal(0.9, (double)materials[0]!["roughness"]!, 3);
        Assert.Equal(0.25, (double)materials[1]!["roughness"]!, 3);
        Assert.Equal(0, (int)saved["glossySmoothingIterations"]!);
        var summary = (await (await client.GetAsync($"/api/sessions/{id}/holds/{hidZones}")).Json())["hold"]!;
        Assert.True((bool)summary["zones"]!["used"]!);
        Assert.False((bool)summary["hasPreview"]!);

        // Levigatura della zona lucida: salvata con le zone, da 0 a 100, cambia la revisione (anteprima da rifare).
        Assert.Equal((HttpStatusCode)422, (await client.PutAsJsonAsync(url, new { reconFingerprint = fingerprint, labels, glossySmoothingIterations = 101 })).StatusCode);
        Assert.Equal((HttpStatusCode)422, (await client.PutAsJsonAsync(url, new { reconFingerprint = fingerprint, labels, glossySmoothingIterations = -1 })).StatusCode);
        var smoothed = await (await client.PutAsJsonAsync(url, new { reconFingerprint = fingerprint, labels, source = "proposta", glossySmoothingIterations = 12 })).Json();
        Assert.Equal(12, (int)smoothed["glossySmoothingIterations"]!);
        Assert.NotEqual((string?)saved["revision"], (string?)smoothed["revision"]);
        Assert.Equal(fingerprint, (string?)smoothed["reconFingerprint"]);
        var smoothedSummary = (await (await client.GetAsync($"/api/sessions/{id}/holds/{hidZones}")).Json())["hold"]!;
        Assert.Equal(12, (int)smoothedSummary["zones"]!["glossySmoothingIterations"]!);
        Assert.Equal(12, (int)(await (await client.GetAsync(url)).Json())["glossySmoothingIterations"]!);
        Assert.Equal("normale", (string?)smoothed["glossySmoothingStrength"]);
        Assert.Equal((HttpStatusCode)422, (await client.PutAsJsonAsync(url, new { reconFingerprint = fingerprint, labels, glossySmoothingIterations = 12, glossySmoothingStrength = "media" })).StatusCode);
        var strong = await (await client.PutAsJsonAsync(url, new { reconFingerprint = fingerprint, labels, source = "proposta", glossySmoothingIterations = 12, glossySmoothingStrength = "forte" })).Json();
        Assert.Equal("forte", (string?)strong["glossySmoothingStrength"]);
        Assert.NotEqual((string?)smoothed["revision"], (string?)strong["revision"]);
        Assert.Equal("forte", (string?)(await (await client.GetAsync($"/api/sessions/{id}/holds/{hidZones}")).Json())["hold"]!["zones"]!["glossySmoothingStrength"]);
        var back = await (await client.PutAsJsonAsync(url, new { reconFingerprint = fingerprint, labels, source = "proposta" })).Json();
        Assert.Equal(0, (int)back["glossySmoothingIterations"]!);
        Assert.Equal("normale", (string?)back["glossySmoothingStrength"]);
        Assert.Equal((string?)saved["revision"], (string?)back["revision"]);

        // Prese lucide disattivate: zone conservate su disco ma non usate; riattivate: di nuovo usate.
        await client.PatchAsJsonAsync($"/api/sessions/{id}", new { hasGlossyHolds = false });
        var off = await (await client.GetAsync(url)).Json();
        Assert.False((bool)off["used"]!);
        Assert.Equal("valid", (string?)off["state"]);
        Assert.Single(off["materials"]!.AsArray());
        Assert.Single(Directory.GetFiles(factory.SessionsRoot, "zones.json", SearchOption.AllDirectories));
        await client.PatchAsJsonAsync($"/api/sessions/{id}", new { hasGlossyHolds = true });
        Assert.True((bool)(await (await client.GetAsync(url)).Json())["used"]!);

        // Nuova ricostruzione con colori diversi: zone non più valide, presa non esportabile finché non si rifanno.
        factory.Worker.TransferScanColors = false;
        Assert.Equal(HttpStatusCode.Accepted, (await client.PostAsync($"/api/sessions/{id}/holds/{hidZones}/rebuild", null)).StatusCode);
        Assert.Equal("completed", (string?)(await ApiCalls.WaitForJob(client))["state"]);
        var stale = await (await client.GetAsync(url)).Json();
        Assert.Equal("stale", (string?)stale["state"]);
        Assert.False((bool)stale["used"]!);
        Assert.Null(stale["labels"]);
        Assert.NotEqual(fingerprint, (string?)stale["reconFingerprint"]);
        var staleHold = (await (await client.GetAsync($"/api/sessions/{id}/holds/{hidZones}")).Json())["hold"]!;
        Assert.Equal("stale", (string?)staleHold["zones"]!["state"]);
        Assert.False((bool)staleHold["exportable"]!);
        Assert.Equal(HttpStatusCode.Conflict, (await client.PutAsJsonAsync(url, new { reconFingerprint = fingerprint, labels })).StatusCode);

        // Rimozione: nessuna zona.
        var deleted = await client.DeleteAsync(url);
        Assert.Equal(HttpStatusCode.OK, deleted.StatusCode);
        Assert.Equal("none", (string?)(await deleted.Json())["state"]);
        Assert.Empty(Directory.GetFiles(factory.SessionsRoot, "zones.json", SearchOption.AllDirectories));
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync($"/api/sessions/{id}/holds/9999/zones")).StatusCode);
    }
}
