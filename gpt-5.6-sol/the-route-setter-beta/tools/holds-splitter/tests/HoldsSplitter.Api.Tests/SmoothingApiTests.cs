using System.Net;
using System.Net.Http.Json;
using System.Text.Json.Nodes;

namespace HoldsSplitter.Api.Tests;

/// <summary>
/// API del quadro unico delle levigature, della mesh esatta per il browser e della gomma (messa a punto della
/// ricostruzione nella PATCH della presa).
/// </summary>
public sealed class SmoothingApiTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    [Fact]
    public async Task SmoothingPanelReconMeshAndEraser()
    {
        var client = factory.CreateClient();
        var id = await ApiCalls.CreateAnalyzedSession(client, factory.ModelPath, "Levigatura API");
        Assert.Equal(HttpStatusCode.Accepted, (await client.PostAsJsonAsync($"/api/sessions/{id}/extract", new { })).StatusCode);
        Assert.Equal("completed", (string?)(await ApiCalls.WaitForJob(client))["state"]);
        var hid = (int)(await (await client.GetAsync($"/api/sessions/{id}/holds")).Json())["holds"]!.AsArray()[0]!["id"]!;
        var url = $"/api/sessions/{id}/holds/{hid}/smoothing";

        // Lettura: ordine, valori salvati, chi si applica subito e chi richiede "Rigenera la presa".
        var overview = await (await client.GetAsync(url)).Json();
        Assert.Equal(["lisciaQui", "ricostruzione", "presa", "zonaLucida"], overview["order"]!.AsArray().Select(item => (string)item!));
        Assert.Equal("rigenera", (string?)overview["reconstruction"]!["applies"]);
        Assert.Equal("rigenera", (string?)overview["localSmooth"]!["applies"]);
        Assert.Equal("subito", (string?)overview["hold"]!["applies"]);
        Assert.Equal(0, (int)overview["hold"]!["level"]!);
        Assert.False((bool)overview["glossy"]!["available"]!);
        var summary = await HoldSummary(client, id, hid);
        Assert.Null(summary["shapeSmoothing"]);
        var versionBefore = (string)summary["version"]!;

        // Mesh esatta: float32 e uint32 in base64, coerenti con i conteggi.
        var mesh = await (await client.GetAsync($"/api/sessions/{id}/holds/{hid}/recon-mesh")).Json();
        var vertexCount = (int)mesh["vertexCount"]!;
        Assert.True(vertexCount > 0);
        Assert.Equal(vertexCount * 12, Convert.FromBase64String((string)mesh["positionsF32"]!).Length);
        Assert.Equal((int)mesh["triangleCount"]! * 12, Convert.FromBase64String((string)mesh["trianglesU32"]!).Length);
        Assert.False(string.IsNullOrEmpty((string?)mesh["reconFingerprint"]));
        Assert.True((double)mesh["fixedBelowZMm"]! > 0);
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync($"/api/sessions/{id}/holds/99999/recon-mesh")).StatusCode);

        // Errori: corpo nullo 400, valori fuori dai limiti 422, zona lucida non disponibile 409.
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PatchAsync(url, JsonContent.Create<object?>(null))).StatusCode);
        Assert.Equal((HttpStatusCode)422, (await client.PatchAsJsonAsync(url, new { hold = new { level = 101 } })).StatusCode);
        Assert.Equal((HttpStatusCode)422, (await client.PatchAsJsonAsync(url, new { hold = new { strokes = new { add = new[] { new { kind = "x", radiusMm = 2, points = new[] { new[] { 0.0, 0, 5 } } } } } } })).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, (await client.PatchAsJsonAsync(url, new { glossy = new { iterations = 3 } })).StatusCode);

        // Levigatura della presa: si applica subito, ha le misure, entra nel riepilogo e nella chiave dell'anteprima.
        var response = await client.PatchAsJsonAsync(url, new { hold = new { level = 35, strokes = new { add = new[] { new { kind = "proteggi", radiusMm = 4, points = new[] { new[] { 0.0, 0, 5 } } } } } } });
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        overview = await response.Json();
        Assert.Equal(35, (int)overview["hold"]!["level"]!);
        Assert.Equal("m1", (string?)overview["hold"]!["strokes"]![0]!["id"]);
        Assert.NotNull(overview["hold"]!["metrics"]);
        Assert.Contains("non necessariamente vera", (string?)overview["hold"]!["notice"]);
        var key = (string)overview["hold"]!["key"]!;
        summary = await HoldSummary(client, id, hid);
        Assert.Equal(key, (string?)summary["shapeSmoothing"]!["key"]);
        Assert.Equal(1, (int)summary["shapeSmoothing"]!["strokes"]!);
        Assert.Equal(versionBefore, (string?)summary["version"]);
        // Senza misure (più veloce).
        overview = await (await client.GetAsync(url + "?metrics=false")).Json();
        Assert.Null(overview["hold"]!["metrics"]);

        // Gomma: messa a punto della ricostruzione, con "da rigenerare" e 422 sui valori non validi.
        var holdUrl = $"/api/sessions/{id}/holds/{hid}";
        Assert.Equal((HttpStatusCode)422, (await client.PatchAsJsonAsync(holdUrl, new { eraser = new { add = new[] { new { radiusMm = 0.01, points = new[] { new[] { 0.0, 0, 5 } } } } } })).StatusCode);
        response = await client.PatchAsJsonAsync(holdUrl, new { eraser = new { add = new[] { new { radiusMm = 2.5, points = new[] { new[] { 0.0, 0, 5 }, new[] { 4.0, 0, 5 } } } } } });
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        summary = await HoldSummary(client, id, hid);
        Assert.Equal(1, (int)summary["eraserStrokes"]!);
        Assert.True((bool)summary["pendingChanges"]!);
        Assert.Contains(summary["pendingChangeList"]!.AsArray(), item => ((string)item!).StartsWith("gomma: 0 → 1 tratti", StringComparison.Ordinal));
        Assert.Equal("g1", (string?)summary["settings"]!["eraserStrokes"]![0]!["id"]);
        response = await client.PatchAsJsonAsync(holdUrl, new { eraser = new { remove = new[] { "g1" } } });
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        summary = await HoldSummary(client, id, hid);
        Assert.Equal(0, (int)summary["eraserStrokes"]!);
        Assert.Null(summary["settings"]!["eraserStrokes"]);
        Assert.Equal((HttpStatusCode)422, (await client.PatchAsJsonAsync(holdUrl, new { eraser = new { remove = new[] { "g1" } } })).StatusCode);
    }

    private static async Task<JsonNode> HoldSummary(HttpClient client, string id, int hid) =>
        (await (await client.GetAsync($"/api/sessions/{id}/holds")).Json())["holds"]!.AsArray().First(hold => (int)hold!["id"]! == hid)!;
}
