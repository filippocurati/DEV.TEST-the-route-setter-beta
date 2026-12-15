using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json.Nodes;
using HoldsSplitter.Core.Imaging;

namespace HoldsSplitter.Api.Tests;

/// <summary>
/// API della fase 3 (§9.2, §10.2): "conferma e dividi", elenco e dettaglio delle prese, ritocchi, ricostruzione
/// singola, modello del visualizzatore, anteprime, export e ritorno all'identificazione. Il worker è il finto.
/// </summary>
public sealed class HoldApiTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    [Fact]
    public async Task ConfirmAndSplitReviewAndExport()
    {
        var client = factory.CreateClient();
        var id = await ApiCalls.CreateAnalyzedSession(client, factory.ModelPath, "Revisione API");

        // Prima dell'estrazione non ci sono prese da ricostruire.
        var empty = await (await client.GetAsync($"/api/sessions/{id}/holds")).Json();
        Assert.All(empty["holds"]!.AsArray(), hold => Assert.False((bool)hold!["extracted"]!));
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync($"/api/sessions/{id}/holds/1/model")).StatusCode);

        // Conferma e dividi.
        var start = await client.PostAsJsonAsync($"/api/sessions/{id}/extract", new { });
        Assert.Equal(HttpStatusCode.Accepted, start.StatusCode);
        var job = await ApiCalls.WaitForJob(client);
        Assert.Equal("completed", (string?)job["state"]);
        Assert.Equal("extraction", (string?)job["kind"]);
        var extracted = job["result"]!["extracted"]!.AsArray().Count;
        Assert.Equal(5, extracted);
        Assert.Equal(extracted, job["result"]!["reconstructed"]!.AsArray().Count);

        var list = await (await client.GetAsync($"/api/sessions/{id}/holds")).Json();
        var holds = list["holds"]!.AsArray();
        Assert.Equal(5, holds.Count);
        Assert.All(holds, hold =>
        {
            Assert.True((bool)hold!["upToDate"]!);
            Assert.True((bool)hold["hasReconstruction"]!);
            Assert.NotNull(hold["reconstructedAreaRatio"]);
            Assert.NotNull(hold["noDataFraction"]);
            Assert.NotNull(hold["touchesBorder"]);
            Assert.Contains((string?)hold["status"], new[] { "valid", "toReview" });
        });
        Assert.Equal(0, (int)list["toExtract"]!);
        var hid = (int)holds.First(hold => (string?)hold!["status"] == "valid")!["id"]!;
        var other = (int)holds.First(hold => (int)hold!["id"]! != hid)!["id"]!;

        // Dettaglio e modello del visualizzatore.
        var detail = await (await client.GetAsync($"/api/sessions/{id}/holds/{hid}")).Json();
        Assert.True((bool)detail["regionExists"]!);
        Assert.NotNull(detail["metrics"]);
        var model = await client.GetAsync($"/api/sessions/{id}/holds/{hid}/model");
        Assert.Equal(HttpStatusCode.OK, model.StatusCode);
        Assert.Equal("model/gltf-binary", model.Content.Headers.ContentType?.MediaType);
        var bytes = await model.Content.ReadAsByteArrayAsync();
        Assert.Equal("glTF"u8.ToArray(), bytes[..4]);
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync($"/api/sessions/{id}/holds/9999")).StatusCode);

        // Ritocchi: valori non validi → 422; validi → modifiche in attesa di ricostruzione.
        var invalid = await client.PatchAsJsonAsync($"/api/sessions/{id}/holds/{hid}", new { cutHeightMm = 50 });
        Assert.Equal((HttpStatusCode)422, invalid.StatusCode);
        Assert.Contains("taglio", (string?)(await invalid.Json())["error"] ?? string.Empty, StringComparison.OrdinalIgnoreCase);
        var patch = await client.PatchAsJsonAsync($"/api/sessions/{id}/holds/{hid}", new
        {
            name = "Presa rivista",
            cutHeightMm = 2.5,
            smoothingIterations = 4,
            targetTriangles = 16000,
            corrections = new[] { new { mode = "fill", center = new[] { 1.0, 2.0, 10.0 }, radiusMm = 4.0 } },
        });
        Assert.Equal(HttpStatusCode.OK, patch.StatusCode);
        var patched = await patch.Json();
        Assert.Equal("Presa rivista", (string?)patched["name"]);
        Assert.True((bool)patched["pendingChanges"]!);
        Assert.Equal(4, patched["pendingChangeList"]!.AsArray().Count);

        // Zona lucida come superficie tesa: fuori dai limiti → 422; "annulla le modifiche" torna all'ultima ricostruzione.
        foreach (var bad in new object[]
        {
            new { glossyFill = new { mode = "sempre" } },
            new { glossyFill = new { islands = "tutte" } },
            new { glossyFill = new { coverageThreshold = 0.99 } },
            new { glossyFill = new { coverageWindowMm = 1.0 } },
            new { glossyFill = new { surface = "sferica" } },
        })
        {
            var rejected = await client.PatchAsJsonAsync($"/api/sessions/{id}/holds/{hid}", bad);
            Assert.Equal((HttpStatusCode)422, rejected.StatusCode);
            Assert.Contains("zona lucida", (string?)(await rejected.Json())["error"] ?? string.Empty, StringComparison.OrdinalIgnoreCase);
        }

        var glossyPatch = await (await client.PatchAsJsonAsync($"/api/sessions/{id}/holds/{hid}", new { glossyFill = new { mode = "on", islands = "discard", surface = "biharmonic" } })).Json();
        Assert.Equal("biharmonic", (string?)glossyPatch["settings"]!["glossyFill"]!["surface"]);
        Assert.True((bool)glossyPatch["glossyFillActive"]!);
        Assert.Equal("discard", (string?)glossyPatch["settings"]!["glossyFill"]!["islands"]);
        Assert.Equal(5, glossyPatch["pendingChangeList"]!.AsArray().Count);
        var reverted = await (await client.PatchAsJsonAsync($"/api/sessions/{id}/holds/{hid}", new { revertToLastReconstruction = true })).Json();
        Assert.False((bool)reverted["pendingChanges"]!);
        Assert.NotEqual(2.5, (double)reverted["settings"]!["cutHeightMm"]!);
        patch = await client.PatchAsJsonAsync($"/api/sessions/{id}/holds/{hid}", new
        {
            cutHeightMm = 2.5,
            smoothingIterations = 4,
            targetTriangles = 16000,
            corrections = new[] { new { mode = "fill", center = new[] { 1.0, 2.0, 10.0 }, radiusMm = 4.0 } },
        });
        Assert.True((bool)(await patch.Json())["pendingChanges"]!);

        // Ricostruzione singola: applica i parametri e i ritocchi.
        var requestsBefore = factory.Worker.Requests.Count;
        Assert.Equal(HttpStatusCode.Accepted, (await client.PostAsync($"/api/sessions/{id}/holds/{hid}/rebuild", null)).StatusCode);
        job = await ApiCalls.WaitForJob(client);
        Assert.Equal("completed", (string?)job["state"]);
        Assert.Equal(requestsBefore + 1, factory.Worker.Requests.Count);
        var rebuilt = await (await client.GetAsync($"/api/sessions/{id}/holds/{hid}")).Json();
        Assert.False((bool)rebuilt["hold"]!["pendingChanges"]!);
        Assert.Equal("Presa rivista", (string?)rebuilt["hold"]!["name"]);

        // Anteprime: controlli del server.
        Assert.Equal((HttpStatusCode)422, (await PutPreview(client, id, hid, Preview(transparent: false))).StatusCode);
        Assert.Equal((HttpStatusCode)422, (await PutPreview(client, id, hid, Preview(true, 800, 600))).StatusCode);
        Assert.Equal((HttpStatusCode)422, (await PutPreview(client, id, hid, "non sono un png"u8.ToArray())).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync($"/api/sessions/{id}/holds/{hid}/preview")).StatusCode);
        var png = Preview(transparent: true);
        var saved = await PutPreview(client, id, hid, png);
        Assert.Equal(HttpStatusCode.OK, saved.StatusCode);
        Assert.True((double)(await saved.Json())["transparentFraction"]! > 0.5);
        var served = await client.GetAsync($"/api/sessions/{id}/holds/{hid}/preview");
        Assert.Equal(png, await served.Content.ReadAsByteArrayAsync());
        Assert.True((bool)(await (await client.GetAsync($"/api/sessions/{id}/holds/{hid}")).Json())["hold"]!["hasPreview"]!);

        // Scarto di un'altra presa.
        var discard = await client.PatchAsJsonAsync($"/api/sessions/{id}/holds/{other}", new { status = "discarded" });
        Assert.Equal("discarded", (string?)(await discard.Json())["status"]);
        Assert.Equal((HttpStatusCode)409, (await client.PostAsync($"/api/sessions/{id}/holds/{other}/rebuild", null)).StatusCode);

        // Export: percorso relativo rifiutato; poi export vero solo delle valide.
        var relative = await client.PostAsJsonAsync($"/api/sessions/{id}/export", new { targetDirectory = "relativo\\holds" });
        Assert.Equal(HttpStatusCode.BadRequest, relative.StatusCode);
        var target = Path.Combine(factory.Directory, "export-" + id);
        var exportStart = await client.PostAsJsonAsync($"/api/sessions/{id}/export", new { targetDirectory = target });
        Assert.Equal(HttpStatusCode.Accepted, exportStart.StatusCode);
        job = await ApiCalls.WaitForJob(client);
        Assert.Equal("completed", (string?)job["state"]);
        Assert.Equal("export", (string?)job["kind"]);
        Assert.Contains("Riavvia", (string?)job["result"]!["message"]);
        var exported = job["result"]!["exported"]!.AsArray();
        var validCount = (await (await client.GetAsync($"/api/sessions/{id}/holds")).Json())["holds"]!.AsArray()
            .Count(hold => (string?)hold!["status"] == "valid");
        Assert.Equal(validCount, exported.Count);
        Assert.DoesNotContain(exported, entry => (int)entry!["holdId"]! == other);
        var withPreview = exported.Single(entry => (int)entry!["holdId"]! == hid)!;
        var number = (int)withPreview["number"]!;
        Assert.Equal(png, File.ReadAllBytes(Path.Combine(target, $"Hold{number}", $"PREV_hold{number}.png")));
        Assert.True(File.Exists(Path.Combine(target, $"Hold{number}", $"hold{number}.glb")));
        Assert.Equal(exported.Count, Directory.GetDirectories(target).Length);

        // Un secondo export non sovrascrive: la numerazione prosegue.
        Assert.Equal(HttpStatusCode.Accepted, (await client.PostAsJsonAsync($"/api/sessions/{id}/export", new { targetDirectory = target })).StatusCode);
        job = await ApiCalls.WaitForJob(client);
        var again = job["result"]!["exported"]!.AsArray().Select(entry => (int)entry!["number"]!).ToList();
        Assert.All(again, value => Assert.True(value > exported.Max(entry => (int)entry!["number"]!)));
        Assert.Equal(2 * exported.Count, Directory.GetDirectories(target).Length);

        // export.json accumula la corrispondenza di tutti gli export della sessione.
        var exportJson = await (await client.GetAsync($"/api/sessions/{id}/export")).Json();
        Assert.Equal(2 * exported.Count, exportJson["entries"]!.AsArray().Count);
    }

    [Fact]
    public async Task ExtractionBlocksEditsAndCanBeCanceled()
    {
        var client = factory.CreateClient();
        var id = await ApiCalls.CreateAnalyzedSession(client, factory.ModelPath, "Annullamento API");
        factory.Worker.ResetStarted();
        factory.Worker.Delay = TimeSpan.FromMinutes(5);
        try
        {
            Assert.Equal(HttpStatusCode.Accepted, (await client.PostAsJsonAsync($"/api/sessions/{id}/extract", new { })).StatusCode);
            await factory.Worker.Started.Task.WaitAsync(TimeSpan.FromSeconds(60));
            Assert.Equal(HttpStatusCode.Conflict, (await client.PostAsJsonAsync($"/api/sessions/{id}/extract", new { })).StatusCode);
            var someHold = (int)(await (await client.GetAsync($"/api/sessions/{id}/holds")).Json())["holds"]!.AsArray()[0]!["id"]!;
            Assert.Equal(HttpStatusCode.Conflict, (await client.PatchAsJsonAsync($"/api/sessions/{id}/holds/{someHold}", new { name = "x" })).StatusCode);
            Assert.Equal(HttpStatusCode.OK, (await client.PostAsync("/api/jobs/current/cancel", null)).StatusCode);
            var job = await ApiCalls.WaitForJob(client);
            Assert.Equal("canceled", (string?)job["state"]);
        }
        finally
        {
            factory.Worker.Delay = TimeSpan.Zero;
        }

        var session = await (await client.GetAsync($"/api/sessions/{id}")).Json();
        Assert.Contains("interrupted", session.ToJsonString(), StringComparison.Ordinal);

        // Dopo l'annullamento si riprende: si ricostruiscono le prese rimaste senza ricostruzione.
        Assert.Equal(HttpStatusCode.Accepted, (await client.PostAsJsonAsync($"/api/sessions/{id}/extract", new { })).StatusCode);
        var resumed = await ApiCalls.WaitForJob(client);
        Assert.Equal("completed", (string?)resumed["state"]);
        var holds = (await (await client.GetAsync($"/api/sessions/{id}/holds")).Json())["holds"]!.AsArray();
        Assert.All(holds, hold => Assert.True((bool)hold!["hasReconstruction"]!));
    }

    [Fact]
    public async Task ReturnToIdentificationKeepsUnchangedHolds()
    {
        var client = factory.CreateClient();
        var id = await ApiCalls.CreateAnalyzedSession(client, factory.ModelPath, "Ritorno API");
        Assert.Equal(HttpStatusCode.Accepted, (await client.PostAsJsonAsync($"/api/sessions/{id}/extract", new { })).StatusCode);
        Assert.Equal("completed", (string?)(await ApiCalls.WaitForJob(client))["state"]);
        var holds = (await (await client.GetAsync($"/api/sessions/{id}/holds")).Json())["holds"]!.AsArray();
        var kept = (int)holds[0]!["id"]!;
        var deleted = (int)holds[1]!["id"]!;
        await client.PatchAsJsonAsync($"/api/sessions/{id}/holds/{kept}", new { name = "Conservata", status = "toReview", smoothingIterations = 6 });

        var delete = await client.PostAsJsonAsync($"/api/sessions/{id}/regions/ops", new { op = "delete", id = deleted });
        Assert.Equal(HttpStatusCode.OK, delete.StatusCode);
        var after = (await (await client.GetAsync($"/api/sessions/{id}/holds")).Json())["holds"]!.AsArray();
        Assert.DoesNotContain(after, hold => (int)hold!["id"]! == deleted);
        Assert.Equal((HttpStatusCode)409, (await client.PostAsync($"/api/sessions/{id}/holds/{deleted}/rebuild", null)).StatusCode);

        var requestsBefore = factory.Worker.Requests.Count;
        Assert.Equal(HttpStatusCode.Accepted, (await client.PostAsJsonAsync($"/api/sessions/{id}/extract", new { })).StatusCode);
        var job = await ApiCalls.WaitForJob(client);
        Assert.Equal("completed", (string?)job["state"]);
        Assert.Empty(job["result"]!["extracted"]!.AsArray());
        Assert.Empty(job["result"]!["reconstructed"]!.AsArray());
        Assert.Equal(requestsBefore, factory.Worker.Requests.Count);
        var keptHold = after.Single(hold => (int)hold!["id"]! == kept)!;
        Assert.Equal("Conservata", (string?)keptHold["name"]);
        Assert.Equal("toReview", (string?)keptHold["status"]);
        Assert.Equal(6, (int)keptHold["settings"]!["smoothingIterations"]!);

        // Estrazione di regioni indicate: id inesistente → 422.
        Assert.Equal((HttpStatusCode)422, (await client.PostAsJsonAsync($"/api/sessions/{id}/extract", new { ids = new[] { deleted } })).StatusCode);
    }

    private static async Task<HttpResponseMessage> PutPreview(HttpClient client, string id, int hid, byte[] png)
    {
        var content = new ByteArrayContent(png);
        content.Headers.ContentType = new MediaTypeHeaderValue("image/png");
        return await client.PutAsync($"/api/sessions/{id}/holds/{hid}/preview", content);
    }

    private static byte[] Preview(bool transparent, int width = 1280, int height = 720)
    {
        var rgba = new byte[width * height * 4];
        for (var y = 0; y < height; y++)
        {
            for (var x = 0; x < width; x++)
            {
                var k = (y * width + x) * 4;
                var inside = x > width / 3 && x < 2 * width / 3 && y > height / 4 && y < 3 * height / 4;
                rgba[k] = 180;
                rgba[k + 1] = 60;
                rgba[k + 2] = 60;
                rgba[k + 3] = inside || !transparent ? (byte)255 : (byte)0;
            }
        }

        return PngWriter.EncodeRgba(width, height, rgba);
    }
}
