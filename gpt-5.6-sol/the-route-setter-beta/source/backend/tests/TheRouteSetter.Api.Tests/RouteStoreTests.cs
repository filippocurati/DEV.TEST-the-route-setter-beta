using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using TheRouteSetter.Api.Middleware;
using TheRouteSetter.Api.Models;
using TheRouteSetter.Api.Services.Routes;
using TheRouteSetter.Api.Tests.Support;
using Xunit;

namespace TheRouteSetter.Api.Tests;

/// <summary>
/// Test unitari dell'archivio vie su file e delle regole di supporto.
/// </summary>
public sealed class RouteStoreTests : IDisposable
{
    private readonly string root = Path.Combine(Path.GetTempPath(), $"route-store-{Guid.NewGuid():N}");

    [Fact]
    public async Task TwoInstances_ShareTheSameFolder()
    {
        string routeId;
        using (var first = CreateStore())
        {
            var zone = await first.CreateZoneAsync(new ZoneWriteRequest("Zona", "Descrizione"), CancellationToken.None);
            await first.SetZonePhotoAsync(zone.Id, RouteApiIntegrationTests.PngBytes, CancellationToken.None);
            var route = await first.CreateRouteAsync(zone.Id, new RouteWriteRequest("Via", null), CancellationToken.None);
            routeId = route.Id;
            await first.UpdateRevisionAsync(routeId, 1, new RevisionContentRequest(1, new CameraPlacementRequest([1, 2, 3], [4, 5, 6]),
                [new HoldPlacementRequest("Hold5", "attached", [1, 2, 3], [0, 0, 0, 1], [0, 0, 1], [1, 2, 0], 7, 0.5)]), CancellationToken.None);
            await first.ChangeStatusAsync(routeId, 1, new StatusChangeRequest(RevisionStatus.Completata, 2), CancellationToken.None);
        }

        using var second = CreateStore();
        var zones = await second.ListZonesAsync(CancellationToken.None);
        var loaded = Assert.Single(zones);
        Assert.Equal(("Zona", "Descrizione", 1), (loaded.Name, loaded.Description, loaded.RouteCount));
        Assert.Equal("image/png", (await second.GetZonePhotoAsync(loaded.Id, CancellationToken.None)).ContentType);
        var revision = await second.GetRevisionAsync(routeId, 1, CancellationToken.None);
        Assert.Equal((RevisionStatus.Completata, 3), (revision.Status, revision.Version));
        var hold = Assert.Single(revision.Holds);
        Assert.Equal(("Hold5", "attached", 7, 0.5), (hold.HoldId, hold.PhysicalState, hold.ContactFeatureId, hold.TwistRadians));
        Assert.Equal(new[] { 1.0, 2.0, 0.0 }, hold.ContactPoint);
        Assert.Equal(new[] { 4.0, 5.0, 6.0 }, revision.Camera!.Target);
        Assert.Equal(RevisionStatus.Completata, (await second.GetRouteAsync(routeId, CancellationToken.None)).Status);
    }

    [Fact]
    public async Task UnknownFoldersCorruptFilesAndTemporaries_AreIgnored()
    {
        using var store = CreateStore();
        var zone = await store.CreateZoneAsync(new ZoneWriteRequest("Zona", null), CancellationToken.None);
        var zones = Path.Combine(root, "zones");
        Directory.CreateDirectory(Path.Combine(zones, "not-an-id"));
        File.WriteAllText(Path.Combine(zones, "not-an-id", "zone.json"), "{}");
        var corrupt = Guid.NewGuid().ToString("N");
        Directory.CreateDirectory(Path.Combine(zones, corrupt));
        File.WriteAllText(Path.Combine(zones, corrupt, "zone.json"), "{ troncato");
        Directory.CreateDirectory(Path.Combine(zones, $"{zone.Id}.deleted-{Guid.NewGuid():N}"));
        File.WriteAllText(Path.Combine(zones, zone.Id, $"zone.json.{Guid.NewGuid():N}.tmp"), "{}");

        Assert.Equal(zone.Id, Assert.Single(await store.ListZonesAsync(CancellationToken.None)).Id);
        var missing = await Assert.ThrowsAsync<RouteOperationException>(() => store.GetZoneAsync(corrupt, CancellationToken.None));
        Assert.Equal(404, missing.StatusCode);
    }

    [Fact]
    public async Task ConcurrentWrites_AreSerializedWithoutLosingVersions()
    {
        using var store = CreateStore();
        var zone = await store.CreateZoneAsync(new ZoneWriteRequest("Zona", null), CancellationToken.None);
        var route = await store.CreateRouteAsync(zone.Id, new RouteWriteRequest("Via", null), CancellationToken.None);

        // Tutte usano expectedVersion 1: esattamente una deve riuscire, le altre ricevono 409.
        var attempts = Enumerable.Range(1, 8).Select(index => Task.Run(async () =>
        {
            try
            {
                await store.UpdateRevisionAsync(route.Id, 1, new RevisionContentRequest(1, null,
                    [new HoldPlacementRequest($"Hold{index}", "detached", [0, 0, 0], [0, 0, 0, 1], null, null, null, 0)]), CancellationToken.None);
                return 200;
            }
            catch (RouteOperationException exception)
            {
                return exception.StatusCode;
            }
        })).ToArray();

        var results = await Task.WhenAll(attempts);
        Assert.Equal(1, results.Count(status => status == 200));
        Assert.Equal(7, results.Count(status => status == 409));
        Assert.Equal(2, (await store.GetRevisionAsync(route.Id, 1, CancellationToken.None)).Version);
    }

    [Fact]
    public void RelativeRoot_IsResolvedAgainstContentRoot()
    {
        using var store = new FileSystemRouteStore(
            Options.Create(new RouteStorageOptions()),
            new TestWebHostEnvironment { ContentRootPath = Path.Combine(root, "a", "b", "c", "d") },
            NullLogger<FileSystemRouteStore>.Instance);
        Assert.Equal(Path.Combine(root, "routes-data"), store.RootPath);
    }

    [Theory]
    [InlineData("0123456789abcdef0123456789abcdef", true)]
    [InlineData("0123456789ABCDEF0123456789ABCDEF", false)]
    [InlineData("0123456789abcdef0123456789abcdef\n", false)]
    [InlineData("0123456789abcdef0123456789abcde", false)]
    [InlineData("01234567-89ab-cdef-0123-456789abcdef", false)]
    [InlineData("..", false)]
    [InlineData("../0123456789abcdef0123456789abcd", false)]
    [InlineData("", false)]
    [InlineData(null, false)]
    public void Ids_AreValidatedBeforeDiskAccess(string? id, bool valid) =>
        Assert.Equal(valid, RouteValidation.IsValidId(id));

    [Fact]
    public void ImageSignatures_DetectByContent()
    {
        Assert.Equal(ImageSignatures.Jpeg, ImageSignatures.Detect(RouteApiIntegrationTests.JpegBytes));
        Assert.Equal(ImageSignatures.Png, ImageSignatures.Detect(RouteApiIntegrationTests.PngBytes));
        Assert.Equal(ImageSignatures.Webp, ImageSignatures.Detect(RouteApiIntegrationTests.WebpBytes));
        Assert.Null(ImageSignatures.Detect("RIFF....WAVE"u8));
        Assert.Null(ImageSignatures.Detect([0xFF, 0xD8]));
        Assert.Null(ImageSignatures.Detect([]));
    }

    [Theory]
    [InlineData("POST", "/api/logs", 32768L)]
    [InlineData("PUT", "/api/zones/abc/photo", 10L * 1024 * 1024)]
    [InlineData("PUT", "/API/Zones/abc/Photo", 10L * 1024 * 1024)]
    [InlineData("PUT", "/api/routes/abc/revisions/2/preview", 1024L * 1024)]
    [InlineData("GET", "/api/zones/abc/photo", null)]
    [InlineData("PUT", "/api/routes/abc/revisions/2", null)]
    [InlineData("PUT", "/api/zones/abc", null)]
    public void BodyLimits_ApplyOnlyToTheirEndpoints(string method, string path, long? expected)
    {
        var context = new DefaultHttpContext();
        context.Request.Method = method;
        context.Request.Path = path;
        Assert.Equal(expected, RequestBodyLimits.For(context.Request));
    }

    private FileSystemRouteStore CreateStore() => new(
        Options.Create(new RouteStorageOptions { RootPath = root }),
        new TestWebHostEnvironment { ContentRootPath = root },
        NullLogger<FileSystemRouteStore>.Instance);

    public void Dispose()
    {
        if (Directory.Exists(root))
        {
            Directory.Delete(root, recursive: true);
        }
    }
}
