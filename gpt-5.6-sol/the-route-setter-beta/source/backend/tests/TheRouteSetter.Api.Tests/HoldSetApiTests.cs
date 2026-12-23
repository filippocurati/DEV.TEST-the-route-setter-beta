using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using TheRouteSetter.Api.Models;
using TheRouteSetter.Api.Services.Assets;
using TheRouteSetter.Api.Services.ConvexHull;
using TheRouteSetter.Api.Services.HoldSets;
using TheRouteSetter.Api.Tests.Support;
using Xunit;

namespace TheRouteSetter.Api.Tests;

/// <summary>
/// Verifica set di prese: CRUD, discovery su disco, upload, download, anteprime, eliminazioni e non regressione legacy.
/// </summary>
public sealed class HoldSetApiTests : IDisposable
{
    private static readonly JsonSerializerOptions Web = new(JsonSerializerDefaults.Web);
    private readonly AssetTestData data = new();
    private readonly AssetApiFactory factory;
    private readonly HttpClient client;

    /// <summary>Avvia l'API su una radice temporanea, senza worker collider.</summary>
    public HoldSetApiTests()
    {
        factory = new AssetApiFactory(data.RootPath);
        client = factory.CreateClient();
    }

    private string SetsRoot => Path.Combine(data.RootPath, "hold-sets");

    [Fact]
    public async Task Sets_CreateReadUpdateDelete()
    {
        using (var empty = await client.GetAsync("/api/hold-sets"))
        {
            Assert.Equal(HttpStatusCode.OK, empty.StatusCode);
            Assert.True(empty.Headers.CacheControl?.NoStore);
            Assert.Equal("[]", await empty.Content.ReadAsStringAsync());
        }

        using var created = await client.PostAsJsonAsync("/api/hold-sets", new { name = "  Tecnico giallo  ", description = "  Prese gialle  ", color = "#ffcc00" });
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        var set = (await created.Content.ReadFromJsonAsync<HoldSet>())!;
        Assert.Matches("^set-[0-9a-f]{12}$", set.Id);
        Assert.Equal("Tecnico giallo", set.Name);
        Assert.Equal("Prese gialle", set.Description);
        Assert.Equal("#FFCC00", set.Color);
        Assert.Equal(0, set.HoldCount);
        Assert.Equal(DateTimeKind.Utc, set.CreatedAt.Kind);
        Assert.EndsWith($"/api/hold-sets/{set.Id}", created.Headers.Location!.ToString());

        using (var file = JsonDocument.Parse(File.ReadAllText(Path.Combine(SetsRoot, set.Id, "set.json"))))
        {
            Assert.Equal(set.Id, file.RootElement.GetProperty("id").GetString());
            Assert.Equal("Tecnico giallo", file.RootElement.GetProperty("name").GetString());
            Assert.Equal("Prese gialle", file.RootElement.GetProperty("description").GetString());
            Assert.Equal("#FFCC00", file.RootElement.GetProperty("color").GetString());
            Assert.EndsWith("Z", file.RootElement.GetProperty("createdAt").GetString());
        }

        using (var raw = JsonDocument.Parse(await client.GetStringAsync($"/api/hold-sets/{set.Id}")))
        {
            Assert.Equal(["id", "name", "description", "color", "holdCount", "createdAt"],
                raw.RootElement.EnumerateObject().Select(property => property.Name));
        }

        using var updated = await client.PutAsJsonAsync($"/api/hold-sets/{set.Id}", new { name = "Svasi blu", color = "#0000aa" });
        Assert.Equal(HttpStatusCode.OK, updated.StatusCode);
        var changed = (await updated.Content.ReadFromJsonAsync<HoldSet>())!;
        Assert.Equal((set.Id, "Svasi blu", "", "#0000AA", set.CreatedAt),
            (changed.Id, changed.Name, changed.Description, changed.Color, changed.CreatedAt));

        await Task.Delay(5);
        var second = await CreateSetAsync("Secondo");
        var list = (await client.GetFromJsonAsync<HoldSet[]>("/api/hold-sets"))!;
        Assert.Equal([set.Id, second], list.Select(item => item.Id));
        Assert.Equal(("Svasi blu", ""), (list[0].Name, list[0].Description));

        Assert.Equal(HttpStatusCode.NotFound, (await client.PutAsJsonAsync("/api/hold-sets/set-missing", new { name = "x", color = "#000000" })).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await client.DeleteAsync($"/api/hold-sets/{set.Id}")).StatusCode);
        Assert.False(Directory.Exists(Path.Combine(SetsRoot, set.Id)));
        await AssertErrorAsync(await client.GetAsync($"/api/hold-sets/{set.Id}"), HttpStatusCode.NotFound);
        await AssertErrorAsync(await client.DeleteAsync($"/api/hold-sets/{set.Id}"), HttpStatusCode.NotFound);
        Assert.Equal([second], (await client.GetFromJsonAsync<HoldSet[]>("/api/hold-sets"))!.Select(item => item.Id));
    }

    [Theory]
    [InlineData("{\"name\":\"\",\"color\":\"#FFFFFF\"}")]
    [InlineData("{\"name\":\"   \",\"color\":\"#FFFFFF\"}")]
    [InlineData("{\"color\":\"#FFFFFF\"}")]
    [InlineData("{\"description\":\"solo descrizione\",\"color\":\"#FFFFFF\"}")]
    [InlineData("{\"name\":\"ok\",\"color\":\"#FFF\"}")]
    [InlineData("{\"name\":\"ok\",\"color\":\"red\"}")]
    [InlineData("{\"name\":\"ok\",\"color\":\"#GGGGGG\"}")]
    [InlineData("{\"name\":\"ok\"}")]
    [InlineData("{\"name\":\"ok\",\"color\":\" #FFFFFF\"}")]
    [InlineData("not json")]
    [InlineData("")]
    public async Task Sets_RejectInvalidBodies(string body)
    {
        var existing = await CreateSetAsync("Esistente");
        await AssertErrorAsync(await client.PostAsync("/api/hold-sets", Json(body)), HttpStatusCode.BadRequest);
        await AssertErrorAsync(await client.PutAsync($"/api/hold-sets/{existing}", Json(body)), HttpStatusCode.BadRequest);
        Assert.Single((await client.GetFromJsonAsync<HoldSet[]>("/api/hold-sets"))!);
    }

    [Fact]
    public async Task Sets_NameAndDescriptionLimits()
    {
        using (var created = await client.PostAsJsonAsync("/api/hold-sets", new { name = new string('n', 80), description = new string('a', 500), color = "#123456" }))
        {
            Assert.Equal(HttpStatusCode.Created, created.StatusCode);
            var set = (await created.Content.ReadFromJsonAsync<HoldSet>())!;
            Assert.Equal((80, 500), (set.Name.Length, set.Description.Length));
        }

        using (var noDescription = await client.PostAsJsonAsync("/api/hold-sets", new { name = "Senza descrizione", description = (string?)null, color = "#123456" }))
        {
            Assert.Equal(HttpStatusCode.Created, noDescription.StatusCode);
            Assert.Equal("", (await noDescription.Content.ReadFromJsonAsync<HoldSet>())!.Description);
        }

        await AssertErrorAsync(await client.PostAsJsonAsync("/api/hold-sets", new { name = new string('n', 81), color = "#123456" }), HttpStatusCode.BadRequest);
        await AssertErrorAsync(await client.PostAsJsonAsync("/api/hold-sets", new { name = "ok", description = new string('a', 501), color = "#123456" }), HttpStatusCode.BadRequest);
        Assert.Equal(2, (await client.GetFromJsonAsync<HoldSet[]>("/api/hold-sets"))!.Length);
    }

    [Fact]
    public async Task Discovery_LegacySetJsonWithoutNameUsesFallback()
    {
        var longDescription = new string('d', 90) + new string('e', 210);
        WriteSet("set-lungo", $"{{\"id\":\"set-lungo\",\"description\":\"{longDescription}\",\"color\":\"#010203\",\"createdAt\":\"2026-01-01T00:00:00Z\"}}");
        WriteSet("set-breve", "{\"id\":\"set-breve\",\"description\":\"  Gialle  \",\"color\":\"#010203\",\"createdAt\":\"2026-01-02T00:00:00Z\"}");
        WriteSet("set-muto", "{\"id\":\"set-muto\",\"color\":\"#010203\",\"createdAt\":\"2026-01-03T00:00:00Z\"}");
        WriteSet("set-nome-vuoto", "{\"id\":\"set-nome-vuoto\",\"name\":\"  \",\"description\":\"\",\"color\":\"#010203\",\"createdAt\":\"2026-01-04T00:00:00Z\"}");
        WriteSet("set-nominato", "{\"id\":\"set-nominato\",\"name\":\" Nome \",\"description\":\"Altro\",\"color\":\"#010203\",\"createdAt\":\"2026-01-05T00:00:00Z\"}");

        var sets = (await client.GetFromJsonAsync<HoldSet[]>("/api/hold-sets"))!;
        Assert.Equal(
            [("set-lungo", new string('d', 80), longDescription), ("set-breve", "Gialle", "Gialle"), ("set-muto", "set-muto", ""),
             ("set-nome-vuoto", "set-nome-vuoto", ""), ("set-nominato", "Nome", "Altro")],
            sets.Select(set => (set.Id, set.Name, set.Description)));

        // L'aggiornamento persiste il nome sul set legacy.
        Assert.Equal(HttpStatusCode.OK, (await client.PutAsJsonAsync("/api/hold-sets/set-muto", new { name = "Ora con nome", color = "#010203" })).StatusCode);
        using var file = JsonDocument.Parse(File.ReadAllText(Path.Combine(SetsRoot, "set-muto", "set.json")));
        Assert.Equal("Ora con nome", file.RootElement.GetProperty("name").GetString());
    }

    [Fact]
    public async Task Discovery_ReadsSetsOnDiskAndIgnoresInvalidFolders()
    {
        WriteSet("set-giallo", "{\"id\":\"set-giallo\",\"description\":\"Gialle\",\"color\":\"#ffff00\",\"createdAt\":\"2026-01-02T00:00:00Z\"}");
        WriteHold("set-giallo", "Hold10", "dieci.glb");
        WriteHold("set-giallo", "Hold2", "due.glb", preview: "PREV_due.png");
        Directory.CreateDirectory(Path.Combine(SetsRoot, "set-giallo", "holds", "Hold3")); // senza GLB
        WriteHold("set-giallo", "hold4", "minuscolo.glb");
        WriteSet("set-rosso", "{\"id\":\"altro\",\"description\":\"Rosse\",\"color\":\"#FF0000\",\"createdAt\":\"2026-01-01T00:00:00Z\"}");
        WriteSet("Bad_Name", "{\"id\":\"Bad_Name\",\"description\":\"x\",\"color\":\"#FF0000\",\"createdAt\":\"2026-01-01T00:00:00Z\"}");
        WriteSet("set-rotto", "{ non json");
        WriteSet("set-colore", "{\"id\":\"set-colore\",\"description\":\"x\",\"color\":\"rosso\",\"createdAt\":\"2026-01-01T00:00:00Z\"}");
        Directory.CreateDirectory(Path.Combine(SetsRoot, "set-vuoto"));

        var sets = (await client.GetFromJsonAsync<HoldSet[]>("/api/hold-sets"))!;
        Assert.Equal([("set-rosso", 0), ("set-giallo", 2)], sets.Select(set => (set.Id, set.HoldCount)));
        Assert.Equal("#FFFF00", sets[1].Color);
        Assert.Equal(new DateTime(2026, 1, 2, 0, 0, 0, DateTimeKind.Utc), sets[1].CreatedAt);

        using var raw = JsonDocument.Parse(await client.GetStringAsync("/api/hold-sets/set-giallo/holds"));
        var first = raw.RootElement[0];
        Assert.Equal(["id", "name", "type", "anchoring", "color", "previewUrl", "modelUrl", "colliderUrl", "colliderStatus", "optionalAssetUrls", "colliderFailureReason"],
            first.EnumerateObject().Select(property => property.Name));
        var holds = raw.RootElement.Deserialize<HoldSetHoldManifest[]>(Web)!;
        Assert.Equal(["Hold2", "Hold10"], holds.Select(hold => hold.Id));
        Assert.Equal("due", holds[0].Name);
        Assert.All(holds, hold => Assert.Equal(((string?)null, (string?)null, (string?)null), (hold.Type, hold.Anchoring, hold.Color)));
        Assert.Equal("/api/hold-sets/set-giallo/holds/Hold2/preview", holds[0].PreviewUrl);
        Assert.Equal("/api/hold-sets/set-giallo/holds/Hold2/model", holds[0].ModelUrl);
        Assert.Null(holds[1].PreviewUrl);
        Assert.All(holds, hold => Assert.Empty(hold.OptionalAssetUrls));
        Assert.All(holds, hold => Assert.Equal(ColliderAvailability.Missing, hold.ColliderStatus));
        await AssertErrorAsync(await client.GetAsync("/api/hold-sets/set-rotto"), HttpStatusCode.NotFound);
        await AssertErrorAsync(await client.GetAsync("/api/hold-sets/set-vuoto/holds"), HttpStatusCode.NotFound);
    }

    [Fact]
    public void Service_AcceptsAbsoluteHoldSetsDirectory()
    {
        var external = Path.Combine(Path.GetTempPath(), $"hold-sets-{Guid.NewGuid():N}");
        try
        {
            Directory.CreateDirectory(Path.Combine(external, "set-abs"));
            File.WriteAllText(Path.Combine(external, "set-abs", "set.json"),
                "{\"id\":\"set-abs\",\"description\":\"Assoluto\",\"color\":\"#010203\",\"createdAt\":\"2026-01-01T00:00:00Z\"}");
            var service = new FileSystemHoldSetService(
                Options.Create(new AssetStorageOptions { RootPath = data.RootPath, HoldSetsDirectory = external }),
                new TestWebHostEnvironment { ContentRootPath = data.RootPath }, new ColliderJobStore(),
                NullLogger<FileSystemHoldSetService>.Instance, new AssetDirectoryReader());
            Assert.Equal("set-abs", Assert.Single(service.GetSets()).Id);
            Assert.False(Directory.Exists(SetsRoot));
        }
        finally
        {
            Directory.Delete(external, recursive: true);
        }
    }

    [Fact]
    public async Task Upload_StoresFilesAndReturnsManifest()
    {
        var setId = await CreateSetAsync("Upload");
        var model = Glb();
        var preview = Png();
        using var response = await client.PostAsync($"/api/hold-sets/{setId}/holds", Upload(model, "C:\\Users\\x\\Presa Gialla #1.glb", preview));
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var hold = (await response.Content.ReadFromJsonAsync<HoldSetHoldManifest>())!;
        Assert.Equal(("Hold1", "Presa Gialla #1"), (hold.Id, hold.Name));
        Assert.Equal(("tacca", "bullone", (string?)null), (hold.Type, hold.Anchoring, hold.Color));
        Assert.Equal($"/api/hold-sets/{setId}/holds/Hold1/preview", hold.PreviewUrl);
        Assert.Equal($"/api/hold-sets/{setId}/holds/Hold1/model", hold.ModelUrl);
        Assert.Null(hold.ColliderUrl);
        Assert.Equal(ColliderAvailability.Pending, hold.ColliderStatus);
        Assert.Empty(hold.OptionalAssetUrls);
        Assert.Null(hold.ColliderFailureReason);

        var directory = Path.Combine(SetsRoot, setId, "holds", "Hold1");
        Assert.Equal(model, File.ReadAllBytes(Path.Combine(directory, "Presa_Gialla__1.glb")));
        Assert.Equal(preview, File.ReadAllBytes(Path.Combine(directory, "PREV_Presa_Gialla__1.png")));
        Assert.Equal(["PREV_Presa_Gialla__1.png", "Presa_Gialla__1.glb", "hold.json"],
            Directory.GetFiles(directory).Select(Path.GetFileName).Order(StringComparer.Ordinal));

        using var second = await client.PostAsync($"/api/hold-sets/{setId}/holds", Upload(Glb(), "../../..\\evil.glb"));
        var secondHold = (await second.Content.ReadFromJsonAsync<HoldSetHoldManifest>())!;
        Assert.Equal(("Hold2", "evil", (string?)null), (secondHold.Id, secondHold.Name, secondHold.PreviewUrl));
        using var third = await client.PostAsync($"/api/hold-sets/{setId}/holds", Upload(Glb(), "PREV_x.glb"));
        Assert.Equal("PREV_x", (await third.Content.ReadFromJsonAsync<HoldSetHoldManifest>())!.Name);
        Assert.True(File.Exists(Path.Combine(SetsRoot, setId, "holds", "Hold3", "hold-PREV_x.glb")));
        using var fourth = await client.PostAsync($"/api/hold-sets/{setId}/holds", Upload(Glb(), "###.glb"));
        Assert.Equal("###", (await fourth.Content.ReadFromJsonAsync<HoldSetHoldManifest>())!.Name);
        Assert.True(File.Exists(Path.Combine(SetsRoot, setId, "holds", "Hold4", "model.glb")));

        Assert.Equal(["Hold1", "Hold2", "Hold3", "Hold4"],
            Directory.GetDirectories(Path.Combine(SetsRoot, setId, "holds")).Select(Path.GetFileName).Order());
        Assert.Empty(StagingEntries());
        Assert.Equal(4, (await client.GetFromJsonAsync<HoldSet>($"/api/hold-sets/{setId}"))!.HoldCount);

        using var download = await client.GetAsync(hold.ModelUrl);
        Assert.Equal(HttpStatusCode.OK, download.StatusCode);
        Assert.Equal("model/gltf-binary", download.Content.Headers.ContentType?.MediaType);
        Assert.True(download.Headers.CacheControl?.NoCache);
        Assert.NotNull(download.Headers.ETag);
        Assert.Equal(model, await download.Content.ReadAsByteArrayAsync());
        using var previewDownload = await client.GetAsync(hold.PreviewUrl);
        Assert.Equal("image/png", previewDownload.Content.Headers.ContentType?.MediaType);
        Assert.Equal(preview, await previewDownload.Content.ReadAsByteArrayAsync());

        using var range = new HttpRequestMessage(HttpMethod.Get, hold.ModelUrl);
        range.Headers.Range = new RangeHeaderValue(0, 3);
        using var partial = await client.SendAsync(range);
        Assert.Equal(HttpStatusCode.PartialContent, partial.StatusCode);
        Assert.Equal("glTF"u8.ToArray(), await partial.Content.ReadAsByteArrayAsync());
        await AssertErrorAsync(await client.GetAsync($"/api/hold-sets/{setId}/holds/Hold2/preview"), HttpStatusCode.NotFound);
        await AssertErrorAsync(await client.GetAsync($"/api/hold-sets/{setId}/holds/Hold1/collider"), HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task Upload_RejectsInvalidRequestsWithoutWritingFiles()
    {
        var setId = await CreateSetAsync("Invalidi");
        var url = $"/api/hold-sets/{setId}/holds";
        var version1 = Glb();
        version1[4] = 1;

        await AssertErrorAsync(await client.PostAsync(url, new MultipartFormDataContent()), HttpStatusCode.BadRequest);
        await AssertErrorAsync(await client.PostAsync(url, Upload(Glb(), "x.glb", field: "file")), HttpStatusCode.BadRequest);
        await AssertErrorAsync(await client.PostAsync(url, Upload([], "x.glb")), HttpStatusCode.BadRequest);
        await AssertErrorAsync(await client.PostAsync(url, Upload("glTF"u8.ToArray(), "x.glb")), HttpStatusCode.BadRequest);
        await AssertErrorAsync(await client.PostAsync(url, Upload("NOTAGLBFILE"u8.ToArray(), "x.glb")), HttpStatusCode.BadRequest);
        await AssertErrorAsync(await client.PostAsync(url, Upload(version1, "x.glb")), HttpStatusCode.BadRequest);
        await AssertErrorAsync(await client.PostAsync(url, Upload(Glb(), "x.glb", "GIF89a-not-png"u8.ToArray())), HttpStatusCode.BadRequest);
        await AssertErrorAsync(await client.PostAsync(url, Upload(Glb(), "x.glb", [])), HttpStatusCode.BadRequest);
        await AssertErrorAsync(await client.PostAsync(url, Upload(Glb(), "x.glb", Png((int)HoldSetRules.MaxPreviewBytes + 1))), HttpStatusCode.BadRequest);
        await AssertErrorAsync(await client.PostAsync(url, Json("{\"model\":\"x\"}")), HttpStatusCode.UnsupportedMediaType);

        foreach (var missing in new[] { "set-missing", "Set-Upper", "..%2F..%2Fholds", "a%5Cb", "-set", new string('a', 64) })
        {
            await AssertErrorAsync(await client.PostAsync($"/api/hold-sets/{missing}/holds", Upload(Glb(), "x.glb")), HttpStatusCode.NotFound);
            await AssertErrorAsync(await client.GetAsync($"/api/hold-sets/{missing}/holds"), HttpStatusCode.NotFound);
        }

        Assert.False(Directory.Exists(Path.Combine(SetsRoot, setId, "holds")) && Directory.GetDirectories(Path.Combine(SetsRoot, setId, "holds")).Length > 0);
        Assert.Empty(StagingEntries());
        Assert.Equal(["Hold1", "Hold2"], (await client.GetFromJsonAsync<HoldManifest[]>("/api/holds"))!.Select(hold => hold.Id));
    }

    [Fact]
    public async Task Upload_OversizedModelIsRejectedWithErrorResponse()
    {
        var setId = await CreateSetAsync("Grande");
        var model = new byte[HoldSetRules.MaxModelBytes + 1];
        Glb().AsSpan(0, 12).CopyTo(model);
        using var response = await client.PostAsync($"/api/hold-sets/{setId}/holds", Upload(model, "grande.glb"));
        Assert.Contains(response.StatusCode, new[] { HttpStatusCode.BadRequest, HttpStatusCode.RequestEntityTooLarge });
        await AssertErrorAsync(response, response.StatusCode);
        Assert.Empty(StagingEntries());
    }

    [Fact]
    public async Task Upload_ConcurrentRequestsReceiveDistinctNumbers()
    {
        var setId = await CreateSetAsync("Concorrenza");
        var responses = await Task.WhenAll(Enumerable.Range(0, 8)
            .Select(index => client.PostAsync($"/api/hold-sets/{setId}/holds", Upload(Glb(), $"presa{index}.glb"))));
        var ids = new List<string>();
        foreach (var response in responses)
        {
            Assert.Equal(HttpStatusCode.Created, response.StatusCode);
            ids.Add((await response.Content.ReadFromJsonAsync<HoldSetHoldManifest>())!.Id);
            response.Dispose();
        }

        Assert.Equal(Enumerable.Range(1, 8).Select(number => $"Hold{number}"), ids.OrderBy(id => int.Parse(id[4..])));
    }

    [Fact]
    public async Task DeleteHold_ReusesLastNumberWithFreshPendingState()
    {
        var setId = await CreateSetAsync("Riuso");
        var url = $"/api/hold-sets/{setId}/holds";
        await client.PostAsync(url, Upload(Glb(), "a.glb"));
        await client.PostAsync(url, Upload(Glb(), "b.glb"));
        var jobs = factory.Services.GetRequiredService<IColliderJobStore>();
        jobs.SetFailed($"{setId}/Hold2", ColliderFailureReasons.DegenerateGeometry);
        Assert.Equal(ColliderAvailability.Failed, (await client.GetFromJsonAsync<HoldStatus[]>($"{url}/status"))![1].ColliderStatus);

        Assert.Equal(HttpStatusCode.NoContent, (await client.DeleteAsync($"{url}/Hold2")).StatusCode);
        Assert.False(Directory.Exists(Path.Combine(SetsRoot, setId, "holds", "Hold2")));
        Assert.Equal(ColliderProcessingStatus.Missing, jobs.GetStatus($"{setId}/Hold2", false));
        await AssertErrorAsync(await client.DeleteAsync($"{url}/Hold2"), HttpStatusCode.NotFound);
        await AssertErrorAsync(await client.DeleteAsync($"{url}/..%2F..%2Fset.json"), HttpStatusCode.NotFound);

        using var reused = await client.PostAsync(url, Upload(Glb(), "c.glb"));
        var hold = (await reused.Content.ReadFromJsonAsync<HoldSetHoldManifest>())!;
        Assert.Equal(("Hold2", "c", ColliderAvailability.Pending, (string?)null), (hold.Id, hold.Name, hold.ColliderStatus, hold.ColliderFailureReason));

        Assert.Equal(HttpStatusCode.NoContent, (await client.DeleteAsync($"{url}/Hold1")).StatusCode);
        using var next = await client.PostAsync(url, Upload(Glb(), "d.glb"));
        Assert.Equal("Hold3", (await next.Content.ReadFromJsonAsync<HoldSetHoldManifest>())!.Id);
        Assert.Equal(["Hold2", "Hold3"], (await client.GetFromJsonAsync<HoldSetHoldManifest[]>(url))!.Select(item => item.Id));
    }

    [Fact]
    public async Task ReplacePreview_SubstitutesPngAndValidates()
    {
        var setId = await CreateSetAsync("Anteprime");
        var url = $"/api/hold-sets/{setId}/holds";
        await client.PostAsync(url, Upload(Glb(), "uno.glb"));
        var replacement = Png(64);

        using (var put = await client.PutAsync($"{url}/Hold1/preview", PreviewForm(replacement)))
        {
            Assert.Equal(HttpStatusCode.NoContent, put.StatusCode);
        }

        var hold = Assert.Single((await client.GetFromJsonAsync<HoldSetHoldManifest[]>(url))!);
        Assert.Equal($"{url}/Hold1/preview", hold.PreviewUrl);
        Assert.Equal(replacement, await client.GetByteArrayAsync(hold.PreviewUrl));

        var second = Png(128);
        Assert.Equal(HttpStatusCode.NoContent, (await client.PutAsync($"{url}/Hold1/preview", PreviewForm(second))).StatusCode);
        Assert.Equal(second, await client.GetByteArrayAsync(hold.PreviewUrl));
        Assert.Equal(["PREV_uno.png", "hold.json", "uno.glb"],
            Directory.GetFiles(Path.Combine(SetsRoot, setId, "holds", "Hold1")).Select(Path.GetFileName).Order(StringComparer.Ordinal));

        await AssertErrorAsync(await client.PutAsync($"{url}/Hold1/preview", PreviewForm("not a png"u8.ToArray())), HttpStatusCode.BadRequest);
        await AssertErrorAsync(await client.PutAsync($"{url}/Hold1/preview", new MultipartFormDataContent()), HttpStatusCode.BadRequest);
        await AssertErrorAsync(await client.PutAsync($"{url}/Hold9/preview", PreviewForm(Png())), HttpStatusCode.NotFound);
        await AssertErrorAsync(await client.PutAsync($"/api/hold-sets/set-missing/holds/Hold1/preview", PreviewForm(Png())), HttpStatusCode.NotFound);
        Assert.Equal(second, await client.GetByteArrayAsync(hold.PreviewUrl));
    }

    [Fact]
    public async Task Status_AndColliderDownloadFollowJobState()
    {
        var setId = await CreateSetAsync("Stato");
        var url = $"/api/hold-sets/{setId}/holds";
        await client.PostAsync(url, Upload(Glb(), "uno.glb"));
        using (var response = await client.GetAsync($"{url}/status"))
        {
            Assert.True(response.Headers.CacheControl?.NoStore);
            using var document = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
            var status = Assert.Single(document.RootElement.EnumerateArray());
            Assert.Equal(["id", "colliderStatus", "colliderUrl", "colliderFailureReason"], status.EnumerateObject().Select(property => property.Name));
            Assert.Equal("Pending", status.GetProperty("colliderStatus").GetString());
        }

        var colliderPath = Path.Combine(SetsRoot, setId, "holds", "Hold1", "collider.json");
        File.WriteAllText(colliderPath, "{\"vertices\":[]}");
        await AssertErrorAsync(await client.GetAsync($"{url}/Hold1/collider"), HttpStatusCode.NotFound);

        factory.Services.GetRequiredService<IColliderJobStore>().SetStatus($"{setId}/Hold1", ColliderProcessingStatus.Ready);
        var ready = Assert.Single((await client.GetFromJsonAsync<HoldStatus[]>($"{url}/status"))!);
        Assert.Equal((ColliderAvailability.Ready, $"{url}/Hold1/collider"), (ready.ColliderStatus, ready.ColliderUrl));
        using var collider = await client.GetAsync(ready.ColliderUrl);
        Assert.Equal(HttpStatusCode.OK, collider.StatusCode);
        Assert.Equal("application/json", collider.Content.Headers.ContentType?.MediaType);
        Assert.True(collider.Headers.CacheControl?.NoCache);

        // La chiave del set non si confonde con la presa legacy Hold1.
        var legacy = (await client.GetFromJsonAsync<HoldStatus[]>("/api/holds/status"))!;
        Assert.Equal(ColliderAvailability.Ready, legacy[0].ColliderStatus); // fallback legacy: collider presente prima della discovery
        Assert.Equal(ColliderAvailability.Missing, legacy[1].ColliderStatus);
        await AssertErrorAsync(await client.GetAsync("/api/hold-sets/set-missing/holds/status"), HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task DeleteSet_RemovesFolderAndJobStates()
    {
        var setId = await CreateSetAsync("Da eliminare");
        await client.PostAsync($"/api/hold-sets/{setId}/holds", Upload(Glb(), "uno.glb", Png()));
        var jobs = factory.Services.GetRequiredService<IColliderJobStore>();
        jobs.SetStatus($"{setId}/Hold1", ColliderProcessingStatus.Ready);

        Assert.Equal(HttpStatusCode.NoContent, (await client.DeleteAsync($"/api/hold-sets/{setId}")).StatusCode);
        Assert.Equal(ColliderProcessingStatus.Missing, jobs.GetStatus($"{setId}/Hold1", false));
        Assert.Equal([".staging"], Directory.GetDirectories(SetsRoot).Select(Path.GetFileName));
        await AssertErrorAsync(await client.GetAsync($"/api/hold-sets/{setId}/holds/Hold1/model"), HttpStatusCode.NotFound);
        await AssertErrorAsync(await client.PostAsync($"/api/hold-sets/{setId}/holds", Upload(Glb(), "x.glb")), HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task LegacyCatalog_IsUnchangedBySets()
    {
        var before = await client.GetStringAsync("/api/holds");
        var setId = await CreateSetAsync("Legacy");
        await client.PostAsync($"/api/hold-sets/{setId}/holds", Upload(Glb(), "uno.glb", Png()));
        Assert.Equal(before, await client.GetStringAsync("/api/holds"));
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/api/holds/Hold1/model")).StatusCode);
        Assert.False(File.Exists(Path.Combine(data.RootPath, "holds", "Hold4", "uno.glb")));
    }

    [Theory]
    [InlineData("hold.glb", "hold")]
    [InlineData("Hold.GLB", "Hold")]
    [InlineData("/etc/passwd", "passwd")]
    [InlineData("..\\..\\x y.glb", "x_y")]
    [InlineData("...", "model")]
    [InlineData(null, "model")]
    [InlineData("prev_x.glb", "hold-prev_x")]
    [InlineData("à.glb", "model")]
    public void SanitizeModelName_KeepsOnlySafeBaseName(string? input, string expected) =>
        Assert.Equal(expected, HoldSetRules.SanitizeModelName(input));

    [Fact]
    public void JobStore_DiscardsResultsOfObsoleteJobs()
    {
        var store = new ColliderJobStore();
        store.SetPending("set-a/Hold1", "old.glb");
        Assert.True(store.TryDequeue(out var old));
        store.Remove("set-a/Hold1");
        Assert.False(store.IsCurrent(old!));
        store.SetPending("set-a/Hold1", "new.glb");
        Assert.False(store.TryComplete(old!, ColliderProcessingStatus.Failed, ColliderFailureReasons.Internal));
        Assert.Equal(ColliderProcessingStatus.Pending, store.GetStatus("set-a/Hold1", false));
        Assert.True(store.TryDequeue(out var current));
        Assert.True(store.TryComplete(current!, ColliderProcessingStatus.Ready));
        Assert.False(store.TryComplete(current!, ColliderProcessingStatus.Failed));
        Assert.Equal(ColliderProcessingStatus.Ready, store.GetStatus("set-a/Hold1", false));
    }

    [Fact]
    public async Task HoldOptions_ReturnsFullOrderedLists()
    {
        using var response = await client.GetAsync("/api/hold-options");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.True(response.Headers.CacheControl?.MaxAge > TimeSpan.Zero);
        using var document = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.Equal(["holdTypes", "anchorings"], document.RootElement.EnumerateObject().Select(property => property.Name));
        Assert.Equal(["code", "label"], document.RootElement.GetProperty("holdTypes")[0].EnumerateObject().Select(property => property.Name));

        var options = document.RootElement.Deserialize<HoldOptionsResponse>(Web)!;
        Assert.Equal(
            [("maniglione", "Maniglione (jug)"), ("tacca", "Tacca (crimp)"), ("lista", "Lista / regletta (edge)"),
             ("svaso", "Svaso (sloper)"), ("pinza", "Pinza (pinch)"), ("rovescio", "Rovescio (undercling)"),
             ("laterale", "Laterale (sidepull)"), ("buco", "Buco / tasca (pocket)"), ("monodito", "Monodito"),
             ("bidito", "Bidito"), ("corno", "Corno (horn)"), ("appoggio", "Appoggio / piede (foothold)"),
             ("macro", "Macro"), ("volume", "Volume")],
            options.HoldTypes.Select(option => (option.Code, option.Label)));
        Assert.Equal([("viti", "Viti"), ("bullone", "Bullone"), ("viti-e-bullone", "Viti e bullone")],
            options.Anchorings.Select(option => (option.Code, option.Label)));
    }

    [Theory]
    [InlineData(null, "bullone", null, null)]
    [InlineData("tacca", null, null, null)]
    [InlineData("", "bullone", null, null)]
    [InlineData("Tacca", "bullone", null, null)]
    [InlineData("jug", "bullone", null, null)]
    [InlineData("tacca", "vite", null, null)]
    [InlineData("tacca", "viti e bullone", null, null)]
    [InlineData("tacca", "bullone", "#FFF", null)]
    [InlineData("tacca", "bullone", "rosso", null)]
    [InlineData("tacca", "bullone", " #FFFFFF", null)]
    [InlineData("tacca", "bullone", null, 81)]
    public async Task Upload_RejectsInvalidDetailsWithoutWritingFiles(string? type, string? anchoring, string? color, int? nameLength)
    {
        var setId = await CreateSetAsync("Anagrafica");
        var fields = new Dictionary<string, string>();
        if (type is not null)
        {
            fields["type"] = type;
        }

        if (anchoring is not null)
        {
            fields["anchoring"] = anchoring;
        }

        if (color is not null)
        {
            fields["color"] = color;
        }

        if (nameLength is not null)
        {
            fields["name"] = new string('n', nameLength.Value);
        }

        await AssertErrorAsync(await client.PostAsync($"/api/hold-sets/{setId}/holds", Upload(Glb(), "x.glb", fields: fields)), HttpStatusCode.BadRequest);
        Assert.False(Directory.Exists(Path.Combine(SetsRoot, setId, "holds")) && Directory.GetDirectories(Path.Combine(SetsRoot, setId, "holds")).Length > 0);
        Assert.Empty(StagingEntries());
    }

    [Fact]
    public async Task Upload_WritesHoldJsonAndReturnsDetails()
    {
        var setId = await CreateSetAsync("Anagrafica");
        var url = $"/api/hold-sets/{setId}/holds";
        var fields = new Dictionary<string, string>
        {
            ["type"] = "svaso", ["anchoring"] = "viti-e-bullone", ["name"] = "  Svaso a goccia  ", ["color"] = "#abcdef",
        };
        using (var response = await client.PostAsync(url, Upload(Glb(), "svaso.glb", Png(), fields: fields)))
        {
            Assert.Equal(HttpStatusCode.Created, response.StatusCode);
            using var raw = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
            Assert.Equal(["id", "name", "type", "anchoring", "color", "previewUrl", "modelUrl", "colliderUrl", "colliderStatus", "optionalAssetUrls", "colliderFailureReason"],
                raw.RootElement.EnumerateObject().Select(property => property.Name));
            var hold = raw.RootElement.Deserialize<HoldSetHoldManifest>(Web)!;
            Assert.Equal(("Hold1", "Svaso a goccia", "svaso", "viti-e-bullone", "#ABCDEF"), (hold.Id, hold.Name, hold.Type, hold.Anchoring, hold.Color));
            Assert.Empty(hold.OptionalAssetUrls);
        }

        using (var file = JsonDocument.Parse(File.ReadAllText(Path.Combine(SetsRoot, setId, "holds", "Hold1", "hold.json"))))
        {
            Assert.Equal(["name", "type", "anchoring", "color"], file.RootElement.EnumerateObject().Select(property => property.Name));
            Assert.Equal("Svaso a goccia", file.RootElement.GetProperty("name").GetString());
            Assert.Equal("#ABCDEF", file.RootElement.GetProperty("color").GetString());
        }

        // Nome a 80 caratteri ammesso; nome assente o vuoto: nome del file senza estensione, colore null.
        var longName = new string('n', 80);
        using (var named = await client.PostAsync(url, Upload(Glb(), "x.glb", fields: new Dictionary<string, string> { ["type"] = "volume", ["anchoring"] = "viti", ["name"] = longName })))
        {
            Assert.Equal(longName, (await named.Content.ReadFromJsonAsync<HoldSetHoldManifest>())!.Name);
        }

        using (var unnamed = await client.PostAsync(url, Upload(Glb(), "C:\\prese\\Presa Blu (2).GLB", fields: new Dictionary<string, string> { ["type"] = "pinza", ["anchoring"] = "viti", ["name"] = "   " })))
        {
            var hold = (await unnamed.Content.ReadFromJsonAsync<HoldSetHoldManifest>())!;
            Assert.Equal(("Hold3", "Presa Blu (2)", "pinza", "viti", (string?)null), (hold.Id, hold.Name, hold.Type, hold.Anchoring, hold.Color));
            Assert.True(File.Exists(Path.Combine(SetsRoot, setId, "holds", "Hold3", "Presa_Blu__2.glb")));
            using var file = JsonDocument.Parse(File.ReadAllText(Path.Combine(SetsRoot, setId, "holds", "Hold3", "hold.json")));
            Assert.Equal(JsonValueKind.Null, file.RootElement.GetProperty("color").ValueKind);
        }

        var longFile = new string('f', 120) + ".glb";
        using (var truncated = await client.PostAsync(url, Upload(Glb(), longFile)))
        {
            Assert.Equal(new string('f', 80), (await truncated.Content.ReadFromJsonAsync<HoldSetHoldManifest>())!.Name);
        }

        var holds = (await client.GetFromJsonAsync<HoldSetHoldManifest[]>(url))!;
        Assert.Equal(["Svaso a goccia", longName, "Presa Blu (2)", new string('f', 80)], holds.Select(hold => hold.Name));
        Assert.All(holds, hold => Assert.Empty(hold.OptionalAssetUrls));
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync(holds[0].ModelUrl)).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync(holds[0].PreviewUrl)).StatusCode);
    }

    [Fact]
    public async Task Discovery_InvalidHoldJsonKeepsHoldWithNullFields()
    {
        WriteSet("set-anagrafica", "{\"id\":\"set-anagrafica\",\"name\":\"Anagrafica\",\"color\":\"#112233\",\"createdAt\":\"2026-01-01T00:00:00Z\"}");
        WriteHold("set-anagrafica", "Hold1", "assente.glb");
        WriteHold("set-anagrafica", "Hold2", "rotto.glb", holdJson: "{ non json");
        WriteHold("set-anagrafica", "Hold3", "ignoti.glb", holdJson: "{\"name\":\"\",\"type\":\"jug\",\"anchoring\":\"colla\",\"color\":\"giallo\"}");
        WriteHold("set-anagrafica", "Hold4", "parziale.glb", holdJson: "{\"name\":\" Parziale \",\"type\":\"corno\",\"anchoring\":\"VITI\",\"color\":\"#00ff00\"}");
        WriteHold("set-anagrafica", "Hold5", "tipi.glb", holdJson: "{\"name\":5,\"type\":\"tacca\"}");
        WriteHold("set-anagrafica", "Hold6", "array.glb", holdJson: "[]");

        var holds = (await client.GetFromJsonAsync<HoldSetHoldManifest[]>("/api/hold-sets/set-anagrafica/holds"))!;
        Assert.Equal(
            [("Hold1", "assente", null, null, null), ("Hold2", "rotto", null, null, null), ("Hold3", "ignoti", null, null, null),
             ("Hold4", "Parziale", "corno", null, "#00FF00"), ("Hold5", "tipi", null, null, null), ("Hold6", "array", null, null, null)],
            holds.Select(hold => (hold.Id, hold.Name, hold.Type, hold.Anchoring, hold.Color)));
        Assert.All(holds, hold => Assert.Empty(hold.OptionalAssetUrls));
        Assert.Equal(6, (await client.GetFromJsonAsync<HoldSet>("/api/hold-sets/set-anagrafica"))!.HoldCount);
    }

    [Fact]
    public async Task UpdateHold_ChangesDetailsAndPreservesColor()
    {
        var setId = await CreateSetAsync("Modifica");
        var url = $"/api/hold-sets/{setId}/holds";
        var fields = new Dictionary<string, string> { ["type"] = "tacca", ["anchoring"] = "bullone", ["color"] = "#F2C200" };
        await client.PostAsync(url, Upload(Glb(), "uno.glb", Png(), fields: fields));
        var holdDirectory = Path.Combine(SetsRoot, setId, "holds", "Hold1");
        var modelBefore = File.ReadAllBytes(Path.Combine(holdDirectory, "uno.glb"));

        using (var updated = await client.PutAsJsonAsync($"{url}/Hold1", new { name = "  Maniglione giallo ", type = "maniglione", anchoring = "viti-e-bullone" }))
        {
            Assert.Equal(HttpStatusCode.OK, updated.StatusCode);
            var hold = (await updated.Content.ReadFromJsonAsync<HoldSetHoldManifest>())!;
            Assert.Equal(("Hold1", "Maniglione giallo", "maniglione", "viti-e-bullone", "#F2C200"), (hold.Id, hold.Name, hold.Type, hold.Anchoring, hold.Color));
            Assert.Equal($"{url}/Hold1/preview", hold.PreviewUrl);
        }

        var listed = Assert.Single((await client.GetFromJsonAsync<HoldSetHoldManifest[]>(url))!);
        Assert.Equal(("Maniglione giallo", "maniglione", "#F2C200"), (listed.Name, listed.Type, listed.Color));
        Assert.Equal(["PREV_uno.png", "hold.json", "uno.glb"], Directory.GetFiles(holdDirectory).Select(Path.GetFileName).Order(StringComparer.Ordinal));
        Assert.Equal(modelBefore, File.ReadAllBytes(Path.Combine(holdDirectory, "uno.glb")));

        // Il nome di display non cambia il nome dei file: la nuova anteprima segue il GLB.
        Assert.Equal(HttpStatusCode.NoContent, (await client.PutAsync($"{url}/Hold1/preview", PreviewForm(Png(64)))).StatusCode);
        Assert.Equal(["PREV_uno.png", "hold.json", "uno.glb"], Directory.GetFiles(holdDirectory).Select(Path.GetFileName).Order(StringComparer.Ordinal));

        // Cambiare il colore del set non tocca le prese.
        Assert.Equal(HttpStatusCode.OK, (await client.PutAsJsonAsync($"/api/hold-sets/{setId}", new { name = "Modifica", color = "#0000FF" })).StatusCode);
        Assert.Equal("#F2C200", Assert.Single((await client.GetFromJsonAsync<HoldSetHoldManifest[]>(url))!).Color);
    }

    [Fact]
    public async Task UpdateHold_CreatesMissingHoldJson()
    {
        WriteSet("set-vecchio", "{\"id\":\"set-vecchio\",\"description\":\"Vecchio\",\"color\":\"#112233\",\"createdAt\":\"2026-01-01T00:00:00Z\"}");
        WriteHold("set-vecchio", "Hold1", "vecchia.glb");
        using var updated = await client.PutAsJsonAsync("/api/hold-sets/set-vecchio/holds/Hold1", new { name = "Vecchia", type = "appoggio", anchoring = "viti" });
        Assert.Equal(HttpStatusCode.OK, updated.StatusCode);
        var hold = (await updated.Content.ReadFromJsonAsync<HoldSetHoldManifest>())!;
        Assert.Equal(("Vecchia", "appoggio", "viti", (string?)null), (hold.Name, hold.Type, hold.Anchoring, hold.Color));
        using var file = JsonDocument.Parse(File.ReadAllText(Path.Combine(SetsRoot, "set-vecchio", "holds", "Hold1", "hold.json")));
        Assert.Equal(["name", "type", "anchoring", "color"], file.RootElement.EnumerateObject().Select(property => property.Name));
        Assert.Equal(JsonValueKind.Null, file.RootElement.GetProperty("color").ValueKind);
        Assert.Equal(["hold.json", "vecchia.glb"], Directory.GetFiles(Path.Combine(SetsRoot, "set-vecchio", "holds", "Hold1")).Select(Path.GetFileName).Order(StringComparer.Ordinal));
    }

    [Theory]
    [InlineData("{\"type\":\"tacca\",\"anchoring\":\"viti\"}")]
    [InlineData("{\"name\":\"  \",\"type\":\"tacca\",\"anchoring\":\"viti\"}")]
    [InlineData("{\"name\":\"ok\",\"anchoring\":\"viti\"}")]
    [InlineData("{\"name\":\"ok\",\"type\":\"tacca\"}")]
    [InlineData("{\"name\":\"ok\",\"type\":\"TACCA\",\"anchoring\":\"viti\"}")]
    [InlineData("{\"name\":\"ok\",\"type\":\"tacca\",\"anchoring\":\"chiodi\"}")]
    [InlineData("not json")]
    [InlineData("")]
    public async Task UpdateHold_RejectsInvalidBodies(string body)
    {
        var setId = await CreateSetAsync("Invalidi");
        var url = $"/api/hold-sets/{setId}/holds";
        await client.PostAsync(url, Upload(Glb(), "uno.glb"));
        var before = File.ReadAllText(Path.Combine(SetsRoot, setId, "holds", "Hold1", "hold.json"));
        await AssertErrorAsync(await client.PutAsync($"{url}/Hold1", Json(body)), HttpStatusCode.BadRequest);
        Assert.Equal(before, File.ReadAllText(Path.Combine(SetsRoot, setId, "holds", "Hold1", "hold.json")));
    }

    [Fact]
    public async Task UpdateHold_NameLengthAndMissingResources()
    {
        var setId = await CreateSetAsync("Limiti");
        var url = $"/api/hold-sets/{setId}/holds";
        await client.PostAsync(url, Upload(Glb(), "uno.glb"));
        Assert.Equal(HttpStatusCode.OK, (await client.PutAsJsonAsync($"{url}/Hold1", new { name = new string('n', 80), type = "buco", anchoring = "viti" })).StatusCode);
        await AssertErrorAsync(await client.PutAsJsonAsync($"{url}/Hold1", new { name = new string('n', 81), type = "buco", anchoring = "viti" }), HttpStatusCode.BadRequest);

        var body = new { name = "ok", type = "tacca", anchoring = "viti" };
        foreach (var missing in new[] { $"{url}/Hold9", $"{url}/hold1", $"{url}/..%2F..%2Fset.json", "/api/hold-sets/set-missing/holds/Hold1", "/api/hold-sets/Set-Upper/holds/Hold1" })
        {
            await AssertErrorAsync(await client.PutAsJsonAsync(missing, body), HttpStatusCode.NotFound);
        }

        Directory.CreateDirectory(Path.Combine(SetsRoot, setId, "holds", "Hold7")); // senza GLB
        await AssertErrorAsync(await client.PutAsJsonAsync($"{url}/Hold7", body), HttpStatusCode.NotFound);
        Assert.False(File.Exists(Path.Combine(SetsRoot, setId, "holds", "Hold7", "hold.json")));
    }

    /// <summary>Elimina client, host e radice temporanea.</summary>
    public void Dispose()
    {
        client.Dispose();
        factory.Dispose();
        data.Dispose();
    }

    private async Task<string> CreateSetAsync(string name)
    {
        using var response = await client.PostAsJsonAsync("/api/hold-sets", new { name, color = "#00FF00" });
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<HoldSet>())!.Id;
    }

    private string[] StagingEntries()
    {
        var staging = Path.Combine(SetsRoot, ".staging");
        return Directory.Exists(staging) ? Directory.GetFileSystemEntries(staging) : [];
    }

    private void WriteSet(string folder, string json)
    {
        Directory.CreateDirectory(Path.Combine(SetsRoot, folder));
        File.WriteAllText(Path.Combine(SetsRoot, folder, "set.json"), json);
    }

    private void WriteHold(string setId, string holdId, string model, string? preview = null, string? holdJson = null)
    {
        var directory = Path.Combine(SetsRoot, setId, "holds", holdId);
        Directory.CreateDirectory(directory);
        File.WriteAllBytes(Path.Combine(directory, model), Glb());
        if (preview is not null)
        {
            File.WriteAllBytes(Path.Combine(directory, preview), Png());
        }

        if (holdJson is not null)
        {
            File.WriteAllText(Path.Combine(directory, "hold.json"), holdJson);
        }
    }

    internal static byte[] Glb() => SyntheticGlb.Create([new SyntheticGlbNode(SyntheticGlb.Tetrahedron)]);

    internal static byte[] Png(int length = 32)
    {
        var bytes = new byte[length];
        new byte[] { 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A }.CopyTo(bytes, 0);
        for (var index = 8; index < length; index++)
        {
            bytes[index] = (byte)(index * 7);
        }

        return bytes;
    }

    /// <summary>
    /// Compone l'upload di una presa; senza campi espliciti invia type=tacca e anchoring=bullone.
    /// </summary>
    internal static MultipartFormDataContent Upload(
        byte[] model,
        string fileName,
        byte[]? preview = null,
        string field = "model",
        IReadOnlyDictionary<string, string>? fields = null)
    {
        var content = new MultipartFormDataContent { { new ByteArrayContent(model), field, fileName } };
        if (preview is not null)
        {
            content.Add(new ByteArrayContent(preview), "preview", "preview.png");
        }

        foreach (var (key, value) in fields ?? DefaultFields)
        {
            content.Add(new StringContent(value), key);
        }

        return content;
    }

    private static readonly Dictionary<string, string> DefaultFields = new() { ["type"] = "tacca", ["anchoring"] = "bullone" };

    private static MultipartFormDataContent PreviewForm(byte[] preview) =>
        new() { { new ByteArrayContent(preview), "preview", "preview.png" } };

    private static StringContent Json(string body) => new(body, Encoding.UTF8, "application/json");

    private static async Task AssertErrorAsync(HttpResponseMessage response, HttpStatusCode expected)
    {
        using (response)
        {
            Assert.Equal(expected, response.StatusCode);
            var error = JsonSerializer.Deserialize<ErrorResponse>(await response.Content.ReadAsStringAsync(), Web);
            Assert.NotNull(error);
            Assert.True(Guid.TryParse(error.ErrorId, out _));
            Assert.False(string.IsNullOrEmpty(error.Message));
        }
    }
}
