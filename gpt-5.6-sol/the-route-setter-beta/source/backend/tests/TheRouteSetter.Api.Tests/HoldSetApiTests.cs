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

        using var created = await client.PostAsJsonAsync("/api/hold-sets", new { description = "  Prese gialle  ", color = "#ffcc00" });
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        var set = (await created.Content.ReadFromJsonAsync<HoldSet>())!;
        Assert.Matches("^set-[0-9a-f]{12}$", set.Id);
        Assert.Equal("Prese gialle", set.Description);
        Assert.Equal("#FFCC00", set.Color);
        Assert.Equal(0, set.HoldCount);
        Assert.Equal(DateTimeKind.Utc, set.CreatedAt.Kind);
        Assert.EndsWith($"/api/hold-sets/{set.Id}", created.Headers.Location!.ToString());

        using (var file = JsonDocument.Parse(File.ReadAllText(Path.Combine(SetsRoot, set.Id, "set.json"))))
        {
            Assert.Equal(set.Id, file.RootElement.GetProperty("id").GetString());
            Assert.Equal("Prese gialle", file.RootElement.GetProperty("description").GetString());
            Assert.Equal("#FFCC00", file.RootElement.GetProperty("color").GetString());
            Assert.EndsWith("Z", file.RootElement.GetProperty("createdAt").GetString());
        }

        using (var raw = JsonDocument.Parse(await client.GetStringAsync($"/api/hold-sets/{set.Id}")))
        {
            Assert.Equal(["id", "description", "color", "holdCount", "createdAt"],
                raw.RootElement.EnumerateObject().Select(property => property.Name));
        }

        using var updated = await client.PutAsJsonAsync($"/api/hold-sets/{set.Id}", new { description = "Blu", color = "#0000aa" });
        Assert.Equal(HttpStatusCode.OK, updated.StatusCode);
        var changed = (await updated.Content.ReadFromJsonAsync<HoldSet>())!;
        Assert.Equal((set.Id, "Blu", "#0000AA", set.CreatedAt), (changed.Id, changed.Description, changed.Color, changed.CreatedAt));

        await Task.Delay(5);
        var second = await CreateSetAsync("Secondo");
        var list = (await client.GetFromJsonAsync<HoldSet[]>("/api/hold-sets"))!;
        Assert.Equal([set.Id, second], list.Select(item => item.Id));
        Assert.Equal("Blu", list[0].Description);

        Assert.Equal(HttpStatusCode.NotFound, (await client.PutAsJsonAsync("/api/hold-sets/set-missing", new { description = "x", color = "#000000" })).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await client.DeleteAsync($"/api/hold-sets/{set.Id}")).StatusCode);
        Assert.False(Directory.Exists(Path.Combine(SetsRoot, set.Id)));
        await AssertErrorAsync(await client.GetAsync($"/api/hold-sets/{set.Id}"), HttpStatusCode.NotFound);
        await AssertErrorAsync(await client.DeleteAsync($"/api/hold-sets/{set.Id}"), HttpStatusCode.NotFound);
        Assert.Equal([second], (await client.GetFromJsonAsync<HoldSet[]>("/api/hold-sets"))!.Select(item => item.Id));
    }

    [Theory]
    [InlineData("{\"description\":\"\",\"color\":\"#FFFFFF\"}")]
    [InlineData("{\"description\":\"   \",\"color\":\"#FFFFFF\"}")]
    [InlineData("{\"color\":\"#FFFFFF\"}")]
    [InlineData("{\"description\":\"ok\",\"color\":\"#FFF\"}")]
    [InlineData("{\"description\":\"ok\",\"color\":\"red\"}")]
    [InlineData("{\"description\":\"ok\",\"color\":\"#GGGGGG\"}")]
    [InlineData("{\"description\":\"ok\"}")]
    [InlineData("{\"description\":\"ok\",\"color\":\" #FFFFFF\"}")]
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
    public async Task Sets_DescriptionLengthLimit()
    {
        Assert.Equal(HttpStatusCode.Created, (await client.PostAsJsonAsync("/api/hold-sets", new { description = new string('a', 200), color = "#123456" })).StatusCode);
        await AssertErrorAsync(await client.PostAsJsonAsync("/api/hold-sets", new { description = new string('a', 201), color = "#123456" }), HttpStatusCode.BadRequest);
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
        Assert.Equal(["id", "name", "previewUrl", "modelUrl", "colliderUrl", "colliderStatus", "optionalAssetUrls", "colliderFailureReason"],
            first.EnumerateObject().Select(property => property.Name));
        var holds = raw.RootElement.Deserialize<HoldSetHoldManifest[]>(Web)!;
        Assert.Equal(["Hold2", "Hold10"], holds.Select(hold => hold.Id));
        Assert.Equal("due", holds[0].Name);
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
        Assert.Equal(("Hold1", "Presa_Gialla__1"), (hold.Id, hold.Name));
        Assert.Equal($"/api/hold-sets/{setId}/holds/Hold1/preview", hold.PreviewUrl);
        Assert.Equal($"/api/hold-sets/{setId}/holds/Hold1/model", hold.ModelUrl);
        Assert.Null(hold.ColliderUrl);
        Assert.Equal(ColliderAvailability.Pending, hold.ColliderStatus);
        Assert.Empty(hold.OptionalAssetUrls);
        Assert.Null(hold.ColliderFailureReason);

        var directory = Path.Combine(SetsRoot, setId, "holds", "Hold1");
        Assert.Equal(model, File.ReadAllBytes(Path.Combine(directory, "Presa_Gialla__1.glb")));
        Assert.Equal(preview, File.ReadAllBytes(Path.Combine(directory, "PREV_Presa_Gialla__1.png")));

        using var second = await client.PostAsync($"/api/hold-sets/{setId}/holds", Upload(Glb(), "../../..\\evil.glb"));
        var secondHold = (await second.Content.ReadFromJsonAsync<HoldSetHoldManifest>())!;
        Assert.Equal(("Hold2", "evil", (string?)null), (secondHold.Id, secondHold.Name, secondHold.PreviewUrl));
        using var third = await client.PostAsync($"/api/hold-sets/{setId}/holds", Upload(Glb(), "PREV_x.glb"));
        Assert.Equal("hold-PREV_x", (await third.Content.ReadFromJsonAsync<HoldSetHoldManifest>())!.Name);
        using var fourth = await client.PostAsync($"/api/hold-sets/{setId}/holds", Upload(Glb(), "###.glb"));
        Assert.Equal("model", (await fourth.Content.ReadFromJsonAsync<HoldSetHoldManifest>())!.Name);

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
        Assert.Equal(["PREV_uno.png", "uno.glb"],
            Directory.GetFiles(Path.Combine(SetsRoot, setId, "holds", "Hold1")).Select(Path.GetFileName).Order());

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

    /// <summary>Elimina client, host e radice temporanea.</summary>
    public void Dispose()
    {
        client.Dispose();
        factory.Dispose();
        data.Dispose();
    }

    private async Task<string> CreateSetAsync(string description)
    {
        using var response = await client.PostAsJsonAsync("/api/hold-sets", new { description, color = "#00FF00" });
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

    private void WriteHold(string setId, string holdId, string model, string? preview = null)
    {
        var directory = Path.Combine(SetsRoot, setId, "holds", holdId);
        Directory.CreateDirectory(directory);
        File.WriteAllBytes(Path.Combine(directory, model), Glb());
        if (preview is not null)
        {
            File.WriteAllBytes(Path.Combine(directory, preview), Png());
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

    internal static MultipartFormDataContent Upload(byte[] model, string fileName, byte[]? preview = null, string field = "model")
    {
        var content = new MultipartFormDataContent { { new ByteArrayContent(model), field, fileName } };
        if (preview is not null)
        {
            content.Add(new ByteArrayContent(preview), "preview", "preview.png");
        }

        return content;
    }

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
