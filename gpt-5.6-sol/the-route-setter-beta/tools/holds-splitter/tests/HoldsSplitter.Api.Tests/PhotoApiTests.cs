using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace HoldsSplitter.Api.Tests;

/// <summary>
/// API delle foto e dei riporti dalla foto, con i finti worker (nessun Python, nessuna foto vera): caricamento,
/// immagini, allineamento automatico e manuale come lavori, proiezione di una presa, riporti di colore, zona e forma,
/// forme nelle messe a punto (PATCH con 422, annulla), aspetto finale, eliminazioni.
/// </summary>
public sealed class PhotoApiTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private static MultipartFormDataContent Files(params (string Name, byte[] Bytes)[] files)
    {
        var content = new MultipartFormDataContent();
        foreach (var (name, bytes) in files)
        {
            var part = new ByteArrayContent(bytes);
            part.Headers.ContentType = new MediaTypeHeaderValue("image/jpeg");
            content.Add(part, "files", name);
        }

        return content;
    }

    private static object[] Square() => [new[] { 100.0, 100 }, new[] { 3000.0, 100 }, new[] { 3000.0, 2500 }, new[] { 100.0, 2500 }];

    [Fact]
    public async Task PhotosAlignmentProjectionAndTransfers()
    {
        var client = factory.CreateClient();
        var id = await ApiCalls.CreateAnalyzedSession(client, factory.ModelPath, "Foto API");
        var photos = await (await client.GetAsync($"/api/sessions/{id}/photos")).Json();
        Assert.Empty(photos["photos"]!.AsArray());
        Assert.True((bool)photos["analysisAvailable"]!);
        Assert.Equal(4, (int)photos["minManualPoints"]!);

        // Caricamento: una foto buona, una illeggibile, un formato non accettato.
        var upload = await client.PostAsync($"/api/sessions/{id}/photos", Files(("pannello.jpg", "JPEGFINTO"u8.ToArray()), ("rotta.jpg", "NOFOTO"u8.ToArray()), ("note.txt", [1, 2])));
        Assert.Equal(HttpStatusCode.Created, upload.StatusCode);
        var uploaded = await upload.Json();
        Assert.Single(uploaded["added"]!.AsArray());
        Assert.Equal(2, uploaded["errors"]!.AsArray().Count);
        var photo = uploaded["added"]![0]!;
        Assert.Equal("p1", (string?)photo["id"]);
        Assert.Equal("nonAllineata", (string?)photo["status"]);
        Assert.Equal(4000, (int)photo["width"]!);
        Assert.Equal((HttpStatusCode)422, (await client.PostAsync($"/api/sessions/{id}/photos", Files(("x.gif", [1])))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync($"/api/sessions/{id}/photos", new { })).StatusCode);

        // Immagini.
        var preview = await client.GetAsync($"/api/sessions/{id}/photos/p1/image");
        Assert.Equal(HttpStatusCode.OK, preview.StatusCode);
        Assert.Equal("image/jpeg", preview.Content.Headers.ContentType?.MediaType);
        Assert.Equal("JPEGFINTO"u8.ToArray(), await (await client.GetAsync($"/api/sessions/{id}/photos/p1/image?size=full")).Content.ReadAsByteArrayAsync());
        Assert.Equal(HttpStatusCode.BadRequest, (await client.GetAsync($"/api/sessions/{id}/photos/p1/image?size=enorme")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync($"/api/sessions/{id}/photos/p9/image")).StatusCode);

        // Prese per i riporti.
        Assert.Equal(HttpStatusCode.Accepted, (await client.PostAsJsonAsync($"/api/sessions/{id}/extract", new { })).StatusCode);
        Assert.Equal("completed", (string?)(await ApiCalls.WaitForJob(client))["state"]);
        var hid = (int)(await (await client.GetAsync($"/api/sessions/{id}/holds")).Json())["holds"]![0]!["id"]!;
        Assert.Equal(HttpStatusCode.Conflict, (await client.GetAsync($"/api/sessions/{id}/holds/{hid}/photos/p1/projection")).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, (await client.PostAsJsonAsync($"/api/sessions/{id}/holds/{hid}/photo-transfers", new { photoId = "p1", kind = "colore", contourPx = Square() })).StatusCode);

        // Allineamento automatico (lavoro), poi niente da allineare.
        var align = await client.PostAsJsonAsync($"/api/sessions/{id}/photos/align", new { });
        Assert.Equal(HttpStatusCode.Accepted, align.StatusCode);
        Assert.Equal("photoAlignment", (string?)(await align.Json())["job"]!["kind"]);
        var job = await ApiCalls.WaitForJob(client);
        Assert.Equal("completed", (string?)job["state"]);
        Assert.Equal("allineata", (string?)job["result"]!["photos"]![0]!["status"]);
        photo = await (await client.GetAsync($"/api/sessions/{id}/photos/p1")).Json();
        Assert.Equal("allineata", (string?)photo["status"]);
        Assert.Equal("auto", (string?)photo["method"]);
        Assert.Equal(3500, (double)photo["camera"]!["fx"]!);
        Assert.Equal((HttpStatusCode)422, (await client.PostAsJsonAsync($"/api/sessions/{id}/photos/align", new { })).StatusCode);
        Assert.Equal((HttpStatusCode)422, (await client.PostAsJsonAsync($"/api/sessions/{id}/photos/align", new { photoIds = new[] { "p7" } })).StatusCode);

        // Allineamento manuale: controlli dei punti, poi lavoro.
        var few = new { points = new[] { new { photoPx = new[] { 10.0, 10 }, panelMm = new[] { 10.0, 10 } } } };
        Assert.Equal((HttpStatusCode)422, (await client.PostAsJsonAsync($"/api/sessions/{id}/photos/p1/align-manual", few)).StatusCode);
        var outside = new { points = Enumerable.Range(0, 4).Select(k => new { photoPx = new[] { 100.0 * k + 10, 50 }, panelMm = new[] { 5000.0, 10 } }).ToArray() };
        Assert.Equal((HttpStatusCode)422, (await client.PostAsJsonAsync($"/api/sessions/{id}/photos/p1/align-manual", outside)).StatusCode);
        var good = new { points = Enumerable.Range(0, 6).Select(k => new { photoPx = new[] { 300.0 * k + 100, 200.0 * k + 100 }, panelMm = new[] { 50.0 * k + 20, 30.0 * k + 20 } }).ToArray() };
        Assert.Equal(HttpStatusCode.Accepted, (await client.PostAsJsonAsync($"/api/sessions/{id}/photos/p1/align-manual", good)).StatusCode);
        Assert.Equal("completed", (string?)(await ApiCalls.WaitForJob(client))["state"]);
        photo = await (await client.GetAsync($"/api/sessions/{id}/photos/p1")).Json();
        Assert.Equal("manuale", (string?)photo["method"]);
        Assert.Equal(6, photo["manualPoints"]!.AsArray().Count);
        Assert.Equal("manual", factory.PhotoWorker.AlignRequests.Last(request => request.Photos.Any(item => item.Mode == "manual")).Photos.Single(item => item.Id == "p1").Mode);

        // Presa e foto: elenco delle foto che la vedono e dati di proiezione.
        var holdPhotos = await (await client.GetAsync($"/api/sessions/{id}/holds/{hid}/photos")).Json();
        Assert.Equal("p1", (string?)holdPhotos["photos"]![0]!["photoId"]);
        var projection = await (await client.GetAsync($"/api/sessions/{id}/holds/{hid}/photos/p1/projection")).Json();
        Assert.Equal(3, projection["projectionViewGlb"]!.AsArray().Count);
        Assert.Equal(4, projection["projectionViewGlb"]![0]!.AsArray().Count);
        Assert.Equal(4, projection["holdRectPx"]!.AsArray().Count);
        Assert.Equal(6, projection["surface"]!.AsArray().Count);

        // Riporto di colore su una selezione: subito nell'aspetto finale, con un materiale in più.
        var transfers = $"/api/sessions/{id}/holds/{hid}/photo-transfers";
        Assert.Equal((HttpStatusCode)422, (await client.PostAsJsonAsync(transfers, new { photoId = "p1", kind = "colore", contourPx = new[] { new[] { 1.0, 1 } } })).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await client.PostAsJsonAsync(transfers, new { photoId = "p8", kind = "colore", contourPx = Square() })).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, (await client.PostAsJsonAsync(transfers, new { photoId = "p1", kind = "zona", zone = "lucido", contourPx = Square() })).StatusCode);
        var color = await client.PostAsJsonAsync(transfers, new { photoId = "p1", kind = "colore", contourPx = Square() });
        Assert.Equal(HttpStatusCode.Created, color.StatusCode);
        var colorBody = await color.Json();
        Assert.Equal("r1", (string?)colorBody["item"]!["id"]);
        Assert.Equal("applicato", (string?)colorBody["item"]!["state"]);
        Assert.Equal(200, (int)colorBody["item"]!["colorSrgb"]![0]!);
        var appearance = await (await client.GetAsync($"/api/sessions/{id}/holds/{hid}/appearance")).Json();
        Assert.Equal(2, appearance["materials"]!.AsArray().Count);
        Assert.Equal("grip-foto-r1", (string?)appearance["materials"]![1]!["name"]);
        Assert.Equal(200, (int)appearance["materials"]![1]!["baseColorSrgb"]![0]!);
        Assert.Equal((int)appearance["triangleCount"]!, appearance["triangleMaterial"]!.AsArray().Count);
        Assert.StartsWith("|foto:", (string?)appearance["appearanceKey"], StringComparison.Ordinal);

        // Forma: messa a punto da applicare; PATCH con forma sconosciuta 422; annulla le modifiche la toglie.
        var shape = await client.PostAsJsonAsync(transfers, new { photoId = "p1", kind = "forma", shape = "piana", contourPx = Square() });
        Assert.Equal(HttpStatusCode.Created, shape.StatusCode);
        Assert.Equal("daRigenerare", (string?)(await shape.Json())["item"]!["state"]);
        var holdUrl = $"/api/sessions/{id}/holds/{hid}";
        var summary = (await (await client.GetAsync(holdUrl)).Json())["hold"]!;
        Assert.True((bool)summary["pendingChanges"]!);
        Assert.Contains(summary["pendingChangeList"]!.AsArray(), item => ((string?)item)!.StartsWith("forme dalla foto", StringComparison.Ordinal));
        Assert.Equal(1, (int)summary["photoTransfers"]!["shapes"]!);
        Assert.Equal((HttpStatusCode)422, (await client.PatchAsJsonAsync(holdUrl, new { photoShapes = new[] { new { id = "r9" } } })).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await client.PatchAsJsonAsync(holdUrl, new { photoShapes = new[] { new { id = "r2", shape = "curva", edgeMarginMm = 2.0 } } })).StatusCode);
        var list = await (await client.GetAsync(transfers)).Json();
        Assert.Equal("curva", (string?)list["items"]!.AsArray().Single(item => (string?)item!["id"] == "r2")!["shape"]);
        Assert.True((bool)list["shapesPending"]!);
        Assert.Equal(HttpStatusCode.OK, (await client.PatchAsJsonAsync(holdUrl, new { revertToLastReconstruction = true })).StatusCode);
        list = await (await client.GetAsync(transfers)).Json();
        Assert.DoesNotContain(list["items"]!.AsArray(), item => (string?)item!["kind"] == "forma");

        // Forma di nuovo e "Rigenera la presa": params.json contiene forma e passaggio presa → pannello.
        Assert.Equal(HttpStatusCode.Created, (await client.PostAsJsonAsync(transfers, new { photoId = "p1", kind = "forma", shape = "piana", contourPx = Square() })).StatusCode);
        Assert.Equal(HttpStatusCode.Accepted, (await client.PostAsync($"{holdUrl}/rebuild", null)).StatusCode);
        Assert.Equal("completed", (string?)(await ApiCalls.WaitForJob(client))["state"]);
        var parameters = factory.Worker.Requests.Last(request => request.ParamsJson.Contains(Path.Combine("holds", hid.ToString(System.Globalization.CultureInfo.InvariantCulture)), StringComparison.Ordinal)).ParamsJson;
        using (var json = JsonDocument.Parse(File.ReadAllText(parameters)))
        {
            Assert.Equal("r3", json.RootElement.GetProperty("photoShapes")[0].GetProperty("id").GetString());
            Assert.Equal(2, json.RootElement.GetProperty("panelTransform").GetProperty("originMm").GetArrayLength());
        }

        list = await (await client.GetAsync(transfers)).Json();
        Assert.Equal("applicata", (string?)list["items"]!.AsArray().Single(item => (string?)item!["id"] == "r3")!["state"]);
        Assert.False((bool)list["shapesPending"]!);

        // Riapplica (anche se la ricostruzione è rimasta uguale) e riporti di zona con le prese lucide attive.
        var reapply = await client.PostAsJsonAsync($"{transfers}/reapply", new { updateCameras = true });
        Assert.Equal(HttpStatusCode.OK, reapply.StatusCode);
        Assert.Equal((HttpStatusCode)422, (await client.PostAsJsonAsync($"{transfers}/reapply", new { zonesBase = "boh" })).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await client.PatchAsJsonAsync($"/api/sessions/{id}", new { hasGlossyHolds = true })).StatusCode);
        var zone = await client.PostAsJsonAsync(transfers, new { photoId = "p1", kind = "zona", zone = "lucido", contourPx = Square() });
        Assert.Equal(HttpStatusCode.Created, zone.StatusCode);
        Assert.True((bool)(await zone.Json())["zonesUpdated"]!);
        var zones = await (await client.GetAsync($"{holdUrl}/zones")).Json();
        Assert.Equal("foto", (string?)zones["source"]);
        Assert.True((bool)zones["used"]!);
        var deleted = await client.DeleteAsync($"{transfers}/r4");
        Assert.Equal(HttpStatusCode.OK, deleted.StatusCode);
        Assert.True((bool)(await deleted.Json())["zonesUpdated"]!);
        Assert.Equal("none", (string?)(await (await client.GetAsync($"{holdUrl}/zones")).Json())["state"]);
        Assert.Equal(HttpStatusCode.NotFound, (await client.DeleteAsync($"{transfers}/r4")).StatusCode);

        // Eliminazione della foto: i riporti restano (hanno la loro copia della camera).
        Assert.Equal(HttpStatusCode.OK, (await client.DeleteAsync($"/api/sessions/{id}/photos/p1")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync($"/api/sessions/{id}/photos/p1")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await client.DeleteAsync($"/api/sessions/{id}/photos/p1")).StatusCode);
        list = await (await client.GetAsync(transfers)).Json();
        Assert.Equal(2, list["items"]!.AsArray().Count);
    }

    [Fact]
    public async Task FailedAlignmentIsReportedPerPhoto()
    {
        var client = factory.CreateClient();
        var id = await ApiCalls.CreateAnalyzedSession(client, factory.ModelPath, "Foto API fallita");
        var upload = await (await client.PostAsync($"/api/sessions/{id}/photos", Files(("a.jpg", [1, 2, 3])))).Json();
        var pid = (string)upload["added"]![0]!["id"]!;
        factory.PhotoWorker.FailIds[pid] = true;
        Assert.Equal(HttpStatusCode.Accepted, (await client.PostAsJsonAsync($"/api/sessions/{id}/photos/align", new { })).StatusCode);
        Assert.Equal("completed", (string?)(await ApiCalls.WaitForJob(client))["state"]);
        var photo = await (await client.GetAsync($"/api/sessions/{id}/photos/{pid}")).Json();
        Assert.Equal("fallita", (string?)photo["status"]);
        Assert.Contains("pochi punti", (string?)photo["message"], StringComparison.Ordinal);
        Assert.Null(photo["camera"]);
    }
}
