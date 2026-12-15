using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using TheRouteSetter.Api.Models;
using TheRouteSetter.Api.Services.ConvexHull;
using TheRouteSetter.Api.Tests.Support;
using Xunit;

namespace TheRouteSetter.Api.Tests;

/// <summary>
/// Verifica con worker, lettore GLB e processore reali che le prese dei set ottengano il collider anche se caricate dopo l'avvio.
/// </summary>
public sealed class HoldSetWorkerTests
{
    [Fact]
    public async Task Worker_ProcessesStartupSetsAndRuntimeUploadsWithoutRestart()
    {
        using var data = new AssetTestData(); // Le prese legacy contengono byte non GLB: falliscono con chiavi Hold<n>.
        var preexisting = Path.Combine(data.RootPath, "hold-sets", "set-disco");
        Directory.CreateDirectory(Path.Combine(preexisting, "holds", "Hold1"));
        File.WriteAllText(Path.Combine(preexisting, "set.json"),
            "{\"id\":\"set-disco\",\"description\":\"Su disco\",\"color\":\"#112233\",\"createdAt\":\"2026-01-01T00:00:00Z\"}");
        File.WriteAllBytes(Path.Combine(preexisting, "holds", "Hold1", "disco.glb"), HoldSetApiTests.Glb());

        await using var factory = new RealPipelineFactory(data.RootPath);
        using var client = factory.CreateClient();

        var startup = await WaitForSettledAsync(client, "set-disco", "Hold1");
        Assert.Equal(ColliderAvailability.Ready, startup.ColliderStatus);
        var legacy = await client.GetFromJsonAsync<HoldStatus[]>("/api/holds/status");
        Assert.Equal(ColliderAvailability.Failed, legacy![0].ColliderStatus);

        using var created = await client.PostAsJsonAsync("/api/hold-sets", new { description = "Runtime", color = "#abcdef" });
        var setId = (await created.Content.ReadFromJsonAsync<HoldSet>())!.Id;
        var url = $"/api/hold-sets/{setId}/holds";
        using var upload = await client.PostAsync(url, HoldSetApiTests.Upload(HoldSetApiTests.Glb(), "runtime.glb"));
        Assert.Equal(HttpStatusCode.Created, upload.StatusCode);
        Assert.Equal(ColliderAvailability.Pending, (await upload.Content.ReadFromJsonAsync<HoldSetHoldManifest>())!.ColliderStatus);

        var ready = await WaitForSettledAsync(client, setId, "Hold1");
        Assert.Equal((ColliderAvailability.Ready, $"{url}/Hold1/collider"), (ready.ColliderStatus, ready.ColliderUrl));
        using (var collider = JsonDocument.Parse(await client.GetStringAsync(ready.ColliderUrl)))
        {
            Assert.StartsWith("sha256:", collider.RootElement.GetProperty("sourceHash").GetString());
            Assert.True(collider.RootElement.GetProperty("indices").GetArrayLength() >= 12);
        }

        // GLB con intestazione valida ma contenuto troncato: fallisce senza fermare il worker.
        var truncated = HoldSetApiTests.Glb()[..40];
        await client.PostAsync(url, HoldSetApiTests.Upload(truncated, "rotto.glb"));
        var failed = await WaitForSettledAsync(client, setId, "Hold2");
        Assert.Equal((ColliderAvailability.Failed, ColliderFailureReasons.UnreadableModel), (failed.ColliderStatus, failed.ColliderFailureReason));

        // Il numero riutilizzato riparte da Pending e viene elaborato di nuovo.
        Assert.Equal(HttpStatusCode.NoContent, (await client.DeleteAsync($"{url}/Hold2")).StatusCode);
        using var reused = await client.PostAsync(url, HoldSetApiTests.Upload(HoldSetApiTests.Glb(), "valido.glb"));
        var reusedHold = (await reused.Content.ReadFromJsonAsync<HoldSetHoldManifest>())!;
        Assert.Equal(("Hold2", ColliderAvailability.Pending, (string?)null), (reusedHold.Id, reusedHold.ColliderStatus, reusedHold.ColliderFailureReason));
        Assert.Equal(ColliderAvailability.Ready, (await WaitForSettledAsync(client, setId, "Hold2")).ColliderStatus);

        // Eliminare il set subito dopo un upload non lascia stati orfani ne ferma il worker.
        await client.PostAsync(url, HoldSetApiTests.Upload(HoldSetApiTests.Glb(), "volatile.glb"));
        Assert.Equal(HttpStatusCode.NoContent, (await client.DeleteAsync($"/api/hold-sets/{setId}")).StatusCode);
        var jobs = factory.Services.GetRequiredService<IColliderJobStore>();
        Assert.NotEqual(ColliderProcessingStatus.Pending, jobs.GetStatus($"{setId}/Hold3", false));
        await client.PostAsync("/api/hold-sets/set-disco/holds", HoldSetApiTests.Upload(HoldSetApiTests.Glb(), "dopo.glb"));
        Assert.Equal(ColliderAvailability.Ready, (await WaitForSettledAsync(client, "set-disco", "Hold2")).ColliderStatus);

        var worker = factory.Services.GetServices<IHostedService>().OfType<ColliderGenerationWorker>().Single();
        Assert.False(worker.ExecuteTask!.IsCompleted);
    }

    /// <summary>Attende in modo limitato che la presa esca dallo stato Pending.</summary>
    private static async Task<HoldStatus> WaitForSettledAsync(HttpClient client, string setId, string holdId)
    {
        for (var attempt = 0; attempt < 500; attempt++)
        {
            var statuses = await client.GetFromJsonAsync<HoldStatus[]>($"/api/hold-sets/{setId}/holds/status");
            var status = statuses!.SingleOrDefault(item => item.Id == holdId);
            if (status is not null && status.ColliderStatus != ColliderAvailability.Pending)
            {
                return status;
            }

            await Task.Delay(20);
        }

        Assert.Fail($"La presa {setId}/{holdId} e rimasta in attesa oltre il timeout.");
        return null!;
    }

    /// <summary>Ospita l'API con worker, lettore GLB e processore di produzione sugli asset temporanei.</summary>
    private sealed class RealPipelineFactory(string root) : IsolatedApiFactory(root);
}
