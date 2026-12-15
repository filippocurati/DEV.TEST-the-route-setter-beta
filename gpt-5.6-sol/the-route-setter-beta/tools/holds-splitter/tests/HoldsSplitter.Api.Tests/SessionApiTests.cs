using System.Net;
using System.Net.Http.Json;
using System.Text.Json.Nodes;
using HoldsSplitter.Api.Jobs;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.DependencyInjection;

namespace HoldsSplitter.Api.Tests;

/// <summary>
/// Sessioni, analisi, file di analisi, regioni, correzione del pannello e lavoro unico via API (§9.2, §10.2),
/// su un modello sintetico. I test di questa classe condividono un'istanza dell'applicazione e vengono eseguiti in sequenza.
/// </summary>
public sealed class SessionApiTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private static async Task<JsonNode> Regions(HttpClient client, string id) =>
        await (await client.GetAsync($"/api/sessions/{id}/analysis/regions.json")).Json();

    [Fact]
    public async Task GlossyRecomputeAndAddWithContainedRegions()
    {
        using var client = factory.CreateClient();
        var id = await ApiCalls.CreateAnalyzedSession(client, factory.ModelPath, "Prese lucide e aggiungi");
        Assert.False((bool)(await Regions(client, id))["mergeGlossyHoles"]!);

        // "Ricalcola" usa l'impostazione "prese lucide" della sessione, non un parametro del client.
        Assert.Equal(HttpStatusCode.OK, (await client.PatchAsJsonAsync($"/api/sessions/{id}", new { hasGlossyHolds = true })).StatusCode);
        var recompute = await client.PostAsJsonAsync($"/api/sessions/{id}/regions/ops", new
        {
            op = "recompute",
            parameters = new { minHeightMm = 4.0, minAreaMm2 = 300.0, openingMm = 1.0 },
        });
        Assert.Equal(HttpStatusCode.OK, recompute.StatusCode);
        var recomputed = await recompute.Json();
        Assert.True((bool)recomputed["regions"]!["mergeGlossyHoles"]!);
        Assert.NotNull(recomputed["notices"]); // il modello sintetico non ha buchi da unire: nessun avviso

        // "Aggiungi" attorno a una regione intera: la regione viene incorporata nella nuova.
        var regions = recomputed["regions"]!["regions"]!.AsArray();
        var target = regions[0]!;
        var targetId = (int)target["id"]!;
        var b = target["boundsMm"]!.AsArray().Select(value => (double)value!).ToArray();
        var add = await client.PostAsJsonAsync($"/api/sessions/{id}/regions/ops", new
        {
            op = "add",
            points = new[] { new { x = b[0] - 3, y = b[1] - 3 }, new { x = b[2] + 3, y = b[1] - 3 }, new { x = b[2] + 3, y = b[3] + 3 }, new { x = b[0] - 3, y = b[3] + 3 } },
        });
        Assert.Equal(HttpStatusCode.OK, add.StatusCode);
        var added = await add.Json();
        Assert.Contains("incorporat", (string?)added["operation"]);
        Assert.DoesNotContain(added["regions"]!["regions"]!.AsArray(), region => (int)region!["id"]! == targetId);
        Assert.Equal(regions.Count, added["regions"]!["regions"]!.AsArray().Count);

        // Annulla: la regione incorporata torna com'era.
        var undo = await (await client.PostAsync($"/api/sessions/{id}/regions/undo", null)).Json();
        Assert.Contains(undo["regions"]!["regions"]!.AsArray(), region => (int)region!["id"]! == targetId);
    }

    [Fact]
    public async Task CreateAnalyzeEditUndoAndReopen()
    {
        using var client = factory.CreateClient();
        var id = await ApiCalls.CreateAnalyzedSession(client, factory.ModelPath, "Flusso completo");

        // Stato della sessione e dell'analisi.
        var detail = await (await client.GetAsync($"/api/sessions/{id}")).Json();
        Assert.Equal("completed", (string?)detail["session"]!["stages"]!["analysis"]!["state"]);
        var analysis = detail["analysis"]!;
        var width = (int)analysis["rasterWidth"]!;
        var height = (int)analysis["rasterHeight"]!;
        Assert.Equal(1.2, (double)analysis["cellMm"]!, 6);
        Assert.Equal(0, (int)analysis["undoDepth"]!);

        // File di analisi: immagini PNG, etichette con la dimensione del raster.
        var photo = await client.GetByteArrayAsync($"/api/sessions/{id}/analysis/orthophoto.png");
        Assert.Equal(new byte[] { 0x89, 0x50, 0x4E, 0x47 }, photo[..4]);
        var labels = await client.GetByteArrayAsync($"/api/sessions/{id}/analysis/labels.bin");
        Assert.Equal(width * height * 2, labels.Length);
        var panel = await (await client.GetAsync($"/api/sessions/{id}/analysis/panel.json")).Json();
        Assert.Equal(width, (int)panel["rasterWidth"]!);

        var regions = await Regions(client, id);
        var list = regions["regions"]!.AsArray();
        Assert.InRange(list.Count, 3, 8);
        var first = (int)list[0]!["id"]!;
        var second = (int)list[1]!["id"]!;

        // Unisci.
        var merge = await client.PostAsJsonAsync($"/api/sessions/{id}/regions/ops", new { op = "merge", ids = new[] { first, second } });
        Assert.Equal(HttpStatusCode.OK, merge.StatusCode);
        var merged = await merge.Json();
        var mergedId = (int)merged["resultIds"]![0]!;
        Assert.Equal(list.Count - 1, merged["regions"]!["regions"]!.AsArray().Count);
        Assert.Equal(1, (int)merged["undoDepth"]!);

        // Dividi la regione unita lungo una spezzata verticale nel mezzo.
        var bounds = merged["regions"]!["regions"]!.AsArray().Single(region => (int)region!["id"]! == mergedId)!["boundsMm"]!.AsArray().Select(value => (double)value!).ToArray();
        var midX = (bounds[0] + bounds[2]) / 2;
        var split = await client.PostAsJsonAsync($"/api/sessions/{id}/regions/ops", new
        {
            op = "split",
            id = mergedId,
            points = new[] { new { x = midX, y = bounds[1] - 5 }, new { x = midX, y = bounds[3] + 5 } },
        });
        Assert.Equal(HttpStatusCode.OK, split.StatusCode);
        Assert.True((await split.Json())["resultIds"]!.AsArray().Count >= 1);

        // Aggiungi un quadrato di sfondo, poi elimina la regione creata.
        var add = await client.PostAsJsonAsync($"/api/sessions/{id}/regions/ops", new
        {
            op = "add",
            points = new[] { new { x = 10.0, y = 10.0 }, new { x = 30.0, y = 10.0 }, new { x = 30.0, y = 30.0 }, new { x = 10.0, y = 30.0 } },
        });
        Assert.Equal(HttpStatusCode.OK, add.StatusCode);
        var added = (int)(await add.Json())["resultIds"]![0]!;
        var delete = await client.PostAsJsonAsync($"/api/sessions/{id}/regions/ops", new { op = "delete", id = added });
        Assert.Equal(HttpStatusCode.OK, delete.StatusCode);
        Assert.Equal(4, (int)(await delete.Json())["undoDepth"]!);

        // Operazioni non valide: 422 con messaggio.
        var invalid = await client.PostAsJsonAsync($"/api/sessions/{id}/regions/ops", new { op = "delete", id = 9999 });
        Assert.Equal(HttpStatusCode.UnprocessableEntity, invalid.StatusCode);
        Assert.Contains("inesistenti", (string?)(await invalid.Json())["error"]);
        Assert.Equal(HttpStatusCode.UnprocessableEntity, (await client.PostAsJsonAsync($"/api/sessions/{id}/regions/ops", new { op = "split", id = first, points = new[] { new { x = 1.0, y = 1.0 } } })).StatusCode);
        Assert.Equal(HttpStatusCode.UnprocessableEntity, (await client.PostAsJsonAsync($"/api/sessions/{id}/regions/ops", new { op = "boh" })).StatusCode);

        // Annulla l'eliminazione: la regione aggiunta torna.
        var undo = await client.PostAsync($"/api/sessions/{id}/regions/undo", null);
        Assert.Equal(HttpStatusCode.OK, undo.StatusCode);
        Assert.Contains((await undo.Json())["regions"]!["regions"]!.AsArray(), region => (int)region!["id"]! == added);
        var stateBefore = (await Regions(client, id)).ToJsonString();
        var labelsBefore = await client.GetByteArrayAsync($"/api/sessions/{id}/analysis/labels.bin");

        // Chiusura e riapertura del server: stesso stato, stessa storia.
        using var reopened = new ReopenedFactory(factory);
        using var other = reopened.CreateClient();
        Assert.Equal(stateBefore, (await Regions(other, id)).ToJsonString());
        Assert.Equal(labelsBefore, await other.GetByteArrayAsync($"/api/sessions/{id}/analysis/labels.bin"));
        var reopenedDetail = await (await other.GetAsync($"/api/sessions/{id}")).Json();
        Assert.Equal(3, (int)reopenedDetail["analysis"]!["undoDepth"]!);
        var sessions = (await (await other.GetAsync("/api/sessions")).Json()).AsArray();
        var summary = sessions.Single(session => (string?)session!["id"] == id)!;
        Assert.Equal("Flusso completo", (string?)summary["name"]);
        Assert.Equal(reopenedDetail["session"]!["stages"]!["analysis"]!["state"]!.ToJsonString(), summary["stages"]!["analysis"]!["state"]!.ToJsonString());
    }

    [Fact]
    public async Task AnalysisFilesComeOnlyFromTheClosedList()
    {
        using var client = factory.CreateClient();
        var id = await ApiCalls.CreateAnalyzedSession(client, factory.ModelPath, "File di analisi");
        foreach (var name in new[] { "height.bin", "count.bin", "color.bin", "..%2Fsession.json", "..%5Csession.json", "panel.json.tmp" })
        {
            Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync($"/api/sessions/{id}/analysis/{name}")).StatusCode);
        }

        foreach (var badId in new[] { "..", "..%2F..", "inesistente", "C%3A" })
        {
            Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync($"/api/sessions/{badId}")).StatusCode);
            Assert.Equal(HttpStatusCode.NotFound, (await client.DeleteAsync($"/api/sessions/{badId}")).StatusCode);
        }
    }

    [Fact]
    public async Task JobIsUniqueAndCancelable()
    {
        using var client = factory.CreateClient();
        var id = await ApiCalls.CreateAnalyzedSession(client, factory.ModelPath, "Lavoro unico");
        var jobs = factory.Services.GetRequiredService<JobManager>();

        // Un lavoro che resta in corso finché non viene annullato, sulla stessa sessione.
        var weights = new Dictionary<string, (double Start, double End)> { ["prova"] = (0, 1) };
        Assert.True(jobs.TryStart("prova", id, "Lavoro di prova", weights, async context =>
        {
            context.Progress.Report(new Core.PipelineProgress("prova", 0.5, "A metà"));
            await Task.Delay(Timeout.Infinite, context.CancellationToken);
        }, out _));

        var current = (await (await client.GetAsync("/api/jobs/current")).Json())["job"]!;
        Assert.Equal("running", (string?)current["state"]);
        await WaitUntil(async () => (double)(await (await client.GetAsync("/api/jobs/current")).Json())["job"]!["fraction"]! == 0.5);

        // Avvii e modifiche durante il lavoro: 409.
        Assert.Equal(HttpStatusCode.Conflict, (await client.PostAsync($"/api/sessions/{id}/analyze", null)).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, (await client.PostAsJsonAsync($"/api/sessions/{id}/regions/ops", new { op = "delete", id = 1 })).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, (await client.PostAsync($"/api/sessions/{id}/regions/undo", null)).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, (await client.PatchAsJsonAsync($"/api/sessions/{id}", new { name = "x" })).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, (await client.DeleteAsync($"/api/sessions/{id}")).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, (await client.PostAsJsonAsync($"/api/sessions/{id}/panel", new { resetCorners = true })).StatusCode);
        var created = await client.PostAsJsonAsync("/api/sessions", ApiCalls.CreateBody(factory.ModelPath, "Durante il lavoro"));
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        var createdBody = await created.Json();
        Assert.Null(createdBody["job"]);
        Assert.Contains("altro lavoro", (string?)createdBody["warning"]);
        Assert.Equal(HttpStatusCode.Conflict, (await client.PostAsync($"/api/sessions/{(string)createdBody["session"]!["session"]!["id"]!}/analyze", null)).StatusCode);

        // La lettura resta possibile.
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync($"/api/sessions/{id}")).StatusCode);
        Assert.True((bool)(await (await client.GetAsync($"/api/sessions/{id}")).Json())["busy"]!);

        // Annullamento.
        var cancel = await client.PostAsync("/api/jobs/current/cancel", null);
        Assert.Equal(HttpStatusCode.OK, cancel.StatusCode);
        var finished = await ApiCalls.WaitForJob(client);
        Assert.Equal("canceled", (string?)finished["state"]);
        Assert.Equal(HttpStatusCode.Conflict, (await client.PostAsync("/api/jobs/current/cancel", null)).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await client.PatchAsJsonAsync($"/api/sessions/{id}", new { name = "Rinominata" })).StatusCode);
    }

    [Fact]
    public async Task AnalysisCanBeCanceledAndRerun()
    {
        using var client = factory.CreateClient();
        var created = await client.PostAsJsonAsync("/api/sessions", ApiCalls.CreateBody(factory.ModelPath, "Annullata", analyze: false));
        var id = (string)(await created.Json())["session"]!["session"]!["id"]!;
        Assert.Equal(HttpStatusCode.Accepted, (await client.PostAsync($"/api/sessions/{id}/analyze", null)).StatusCode);
        await client.PostAsync("/api/jobs/current/cancel", null);
        var job = await ApiCalls.WaitForJob(client);

        // Il sintetico si analizza in fretta: l'annullamento può arrivare a lavoro già concluso.
        var state = (string?)(await (await client.GetAsync($"/api/sessions/{id}")).Json())["session"]!["stages"]!["analysis"]!["state"];
        Assert.Equal((string?)job["state"] == "canceled" ? "interrupted" : "completed", state);

        Assert.Equal(HttpStatusCode.Accepted, (await client.PostAsync($"/api/sessions/{id}/analyze", null)).StatusCode);
        Assert.Equal("completed", (string?)(await ApiCalls.WaitForJob(client))["state"]);
        Assert.Equal("completed", (string?)(await (await client.GetAsync($"/api/sessions/{id}")).Json())["session"]!["stages"]!["analysis"]!["state"]);
    }

    [Fact]
    public async Task PanelCorrectionAndScaleMeasureRerunAnalysis()
    {
        using var client = factory.CreateClient();
        var id = await ApiCalls.CreateAnalyzedSession(client, factory.ModelPath, "Correzione pannello");
        var panel = await (await client.GetAsync($"/api/sessions/{id}/analysis/panel.json")).Json();
        var longMm = (double)panel["longMm"]!;
        var shortMm = (double)panel["shortMm"]!;

        // Quattro angoli rientrati di 10 mm: il rettangolo diventa dell'utente.
        var corners = new[] { new { x = 10.0, y = 10.0 }, new { x = longMm - 10, y = 10.0 }, new { x = longMm - 10, y = shortMm - 10 }, new { x = 10.0, y = shortMm - 10 } };
        Assert.Equal(HttpStatusCode.Accepted, (await client.PostAsJsonAsync($"/api/sessions/{id}/panel", new { corners })).StatusCode);
        Assert.Equal("completed", (string?)(await ApiCalls.WaitForJob(client))["state"]);
        var corrected = await (await client.GetAsync($"/api/sessions/{id}/analysis/panel.json")).Json();
        Assert.Equal("angoliUtente", (string?)corrected["rectangleSource"]);
        Assert.Equal(600, (double)corrected["longMm"]!, 3);

        // Misura di scala: 200 mm misurati tra due punti che sulla vista distano 220 mm.
        var measure = new { a = new { x = 100.0, y = 100.0 }, b = new { x = 320.0, y = 100.0 }, distanceMm = 200.0 };
        Assert.Equal(HttpStatusCode.Accepted, (await client.PostAsJsonAsync($"/api/sessions/{id}/panel", new { scaleMeasure = measure })).StatusCode);
        Assert.Equal("completed", (string?)(await ApiCalls.WaitForJob(client))["state"]);
        var measured = await (await client.GetAsync($"/api/sessions/{id}/analysis/panel.json")).Json();
        Assert.Equal("misuraUtente", (string?)measured["scaleSource"]);
        Assert.Equal((double)corrected["mmPerUnit"]! * 200 / 220, (double)measured["mmPerUnit"]!, 3);
        Assert.Equal("angoliUtente", (string?)measured["rectangleSource"]);

        // Richieste non valide e ripristino.
        Assert.Equal(HttpStatusCode.UnprocessableEntity, (await client.PostAsJsonAsync($"/api/sessions/{id}/panel", new { corners = corners.Take(3) })).StatusCode);
        Assert.Equal(HttpStatusCode.Accepted, (await client.PostAsJsonAsync($"/api/sessions/{id}/panel", new { resetCorners = true, resetScale = true, scaleFrom = "short" })).StatusCode);
        Assert.Equal("completed", (string?)(await ApiCalls.WaitForJob(client))["state"]);
        var reset = await (await client.GetAsync($"/api/sessions/{id}/analysis/panel.json")).Json();
        Assert.Equal("automatico", (string?)reset["rectangleSource"]);
        Assert.Equal("latoCortoDichiarato", (string?)reset["scaleSource"]);
        var session = await (await client.GetAsync($"/api/sessions/{id}")).Json();
        Assert.Null(session["session"]!["parameters"]!["panelCorrection"]);
        Assert.Equal("short", (string?)session["session"]!["parameters"]!["scaleFrom"]);
    }

    [Fact]
    public async Task PatchChangesSettingsAndMarksAnalysisStale()
    {
        using var client = factory.CreateClient();
        var id = await ApiCalls.CreateAnalyzedSession(client, factory.ModelPath, "Impostazioni");

        var glossy = await client.PatchAsJsonAsync($"/api/sessions/{id}", new { name = "Nuovo nome", hasGlossyHolds = true, expectedHolds = 7 });
        Assert.Equal(HttpStatusCode.OK, glossy.StatusCode);
        var body = await glossy.Json();
        Assert.Equal("Nuovo nome", (string?)body["session"]!["name"]);
        Assert.True((bool)body["session"]!["user"]!["hasGlossyHolds"]!);
        Assert.Equal("completed", (string?)body["session"]!["stages"]!["analysis"]!["state"]);
        Assert.Equal(7, (int)(await Regions(client, id))["expectedHolds"]!);

        var cleared = await client.PatchAsJsonAsync($"/api/sessions/{id}", new { expectedHolds = (int?)null });
        Assert.Null((await cleared.Json())["session"]!["user"]!["expectedHolds"]);

        var scale = await client.PatchAsJsonAsync($"/api/sessions/{id}", new { scaleFrom = "short" });
        Assert.Equal("stale", (string?)(await scale.Json())["session"]!["stages"]!["analysis"]!["state"]);

        Assert.Equal(HttpStatusCode.BadRequest, (await client.PatchAsJsonAsync($"/api/sessions/{id}", new { sourcePath = "C:\\altro.glb" })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PatchAsJsonAsync($"/api/sessions/{id}", new { panelShortMm = 900 })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PatchAsJsonAsync($"/api/sessions/{id}", new { name = "" })).StatusCode);
    }

    [Fact]
    public async Task CreateValidatesInputAndDeleteKeepsSource()
    {
        using var client = factory.CreateClient();
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync("/api/sessions", new { name = "", sourcePath = factory.ModelPath, panelLongMm = 600, panelShortMm = 300 })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync("/api/sessions", new { name = "x", sourcePath = factory.ModelPath, panelLongMm = 300, panelShortMm = 600 })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync("/api/sessions", new { name = "x", sourcePath = "modello.glb", panelLongMm = 600, panelShortMm = 300 })).StatusCode);

        var created = await client.PostAsJsonAsync("/api/sessions", ApiCalls.CreateBody(factory.ModelPath, "Da eliminare", analyze: false));
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        var id = (string)(await created.Json())["session"]!["session"]!["id"]!;
        var directory = Path.Combine(factory.SessionsRoot, id);
        Assert.True(Directory.Exists(directory));
        Assert.Equal(HttpStatusCode.Conflict, (await client.PostAsJsonAsync($"/api/sessions/{id}/regions/ops", new { op = "delete", id = 1 })).StatusCode);

        Assert.Equal(HttpStatusCode.NoContent, (await client.DeleteAsync($"/api/sessions/{id}")).StatusCode);
        Assert.False(Directory.Exists(directory));
        Assert.True(File.Exists(factory.ModelPath), "il file sorgente non viene mai toccato");
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync($"/api/sessions/{id}")).StatusCode);
    }

    private static async Task WaitUntil(Func<Task<bool>> condition)
    {
        var deadline = DateTime.UtcNow.AddSeconds(10);
        while (!await condition())
        {
            Assert.True(DateTime.UtcNow < deadline, "condizione non raggiunta in tempo");
            await Task.Delay(20);
        }
    }

    /// <summary>Seconda istanza dell'applicazione sulla stessa radice delle sessioni: simula il riavvio del server.</summary>
    private sealed class ReopenedFactory(ApiFactory original) : Microsoft.AspNetCore.Mvc.Testing.WebApplicationFactory<Program>
    {
        protected override void ConfigureWebHost(Microsoft.AspNetCore.Hosting.IWebHostBuilder builder) =>
            builder.UseSetting("HoldsSplitter:SessionsRoot", original.SessionsRoot);
    }
}
