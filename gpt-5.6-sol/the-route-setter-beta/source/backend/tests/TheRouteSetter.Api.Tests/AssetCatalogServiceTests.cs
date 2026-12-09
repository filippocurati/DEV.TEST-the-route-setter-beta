using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using TheRouteSetter.Api.Models;
using TheRouteSetter.Api.Services.Assets;
using TheRouteSetter.Api.Tests.Support;
using Xunit;

namespace TheRouteSetter.Api.Tests;

/// <summary>
/// Verifica la discovery file system indipendentemente dal livello HTTP.
/// </summary>
public sealed class AssetCatalogServiceTests : IDisposable
{
    private readonly AssetTestData data = new();
    private readonly RecordingLogger logger = new();
    private readonly FileSystemAssetCatalogService service;

    /// <summary>
    /// Inizializza il servizio sulla gerarchia temporanea.
    /// </summary>
    public AssetCatalogServiceTests()
    {
        service = CreateService(data.RootPath, logger);
    }

    private static FileSystemAssetCatalogService CreateService(string rootPath, RecordingLogger logger) => new(
        Options.Create(new AssetStorageOptions
        {
            RootPath = rootPath,
            MainWallDirectory = "main-wall",
            HoldsDirectory = "holds"
        }),
        new TestWebHostEnvironment { ContentRootPath = rootPath },
        new TestColliderJobStore(),
        logger,
        new AssetDirectoryReader());

    /// <summary>
    /// Verifica naming, ordinamento e scarto delle cartelle prive di GLB.
    /// </summary>
    [Fact]
    public void GetHolds_ReturnsOnlyValidHoldDirectoriesWithModels()
    {
        var holds = service.GetHolds();

        Assert.Collection(
            holds,
            hold => Assert.Equal("Hold1", hold.Id),
            hold => Assert.Equal("Hold2", hold.Id));
    }

    /// <summary>
    /// Verifica che preview, collider e asset opzionali siano rilevati senza leggere il GLB.
    /// </summary>
    [Fact]
    public void GetHolds_DescribesAvailableAndMissingOptionalFiles()
    {
        var holds = service.GetHolds();

        var complete = holds[0];
        Assert.Equal("/api/holds/Hold1/preview", complete.PreviewUrl);
        Assert.Equal("/api/holds/Hold1/model", complete.ModelUrl);
        Assert.Equal("/api/holds/Hold1/collider", complete.ColliderUrl);
        Assert.Equal(ColliderAvailability.Ready, complete.ColliderStatus);
        Assert.Equal(["/api/holds/Hold1/assets/material.bin"], complete.OptionalAssetUrls);

        var modelOnly = holds[1];
        Assert.Null(modelOnly.PreviewUrl);
        Assert.Null(modelOnly.ColliderUrl);
        Assert.Equal(ColliderAvailability.Missing, modelOnly.ColliderStatus);
        Assert.Empty(modelOnly.OptionalAssetUrls);
    }

    /// <summary>
    /// Verifica che l'accesso non consenta ID o nomi file esterni alla discovery.
    /// </summary>
    [Fact]
    public void AssetAccess_RejectsInvalidIdentifiersAndTraversal()
    {
        Assert.Null(service.GetHoldModel("hold4"));
        Assert.Null(service.GetHoldModel("../Hold1"));
        Assert.Null(service.GetHoldOptionalAsset("Hold1", "../wall.glb"));
        Assert.Null(service.GetHoldOptionalAsset("Hold1", "hold1.glb"));
    }

    /// <summary>
    /// Verifica che download e manifest usino lo stesso file anche con estensione maiuscola e piu GLB presenti.
    /// </summary>
    [Fact]
    public void ModelAndPreviewDownloads_UseFilesResolvedByManifest()
    {
        var directory = Path.Combine(data.RootPath, "holds", "Hold7");
        Directory.CreateDirectory(directory);
        File.WriteAllText(Path.Combine(directory, "b-model.GLB"), "FIRST");
        File.WriteAllText(Path.Combine(directory, "c-model.glb"), "SECOND");
        File.WriteAllText(Path.Combine(directory, "prev_photo.png"), "PREVIEW");

        var hold = Assert.Single(service.GetHolds(), item => item.Id == "Hold7");

        Assert.Equal("b-model.GLB", Path.GetFileName(service.GetHoldModel("Hold7")!.Path));
        Assert.Equal("model/gltf-binary", service.GetHoldModel("Hold7")!.ContentType);
        Assert.Equal("prev_photo.png", Path.GetFileName(service.GetHoldPreview("Hold7")!.Path));
        Assert.Equal(["/api/holds/Hold7/assets/c-model.glb"], hold.OptionalAssetUrls);
        Assert.Null(service.GetHoldPreview("Hold2"));
    }

    /// <summary>
    /// Verifica che i temporanei della scrittura atomica del collider non siano esposti come asset opzionali.
    /// </summary>
    [Fact]
    public void ColliderTemporaryFiles_AreNotOptionalAssets()
    {
        var temporary = $"collider.json.{Guid.NewGuid():N}.tmp";
        File.WriteAllText(Path.Combine(data.RootPath, "holds", "Hold1", temporary), "{");

        Assert.Equal(["/api/holds/Hold1/assets/material.bin"], service.GetHolds()[0].OptionalAssetUrls);
        Assert.Null(service.GetHoldOptionalAsset("Hold1", temporary));
        Assert.NotNull(service.GetHoldOptionalAsset("Hold1", "material.bin"));
    }

    /// <summary>
    /// Verifica che cartelle scartate e scelte ambigue siano segnalate una sola volta, non a ogni richiesta.
    /// </summary>
    [Fact]
    public void SkippedFoldersAndAmbiguousModels_AreWarnedOnce()
    {
        foreach (var name in new[] { "Hold_3", "Presa3" })
        {
            Directory.CreateDirectory(Path.Combine(data.RootPath, "holds", name));
        }

        File.WriteAllText(Path.Combine(data.RootPath, "holds", "Hold2", "extra.glb"), "SECOND");
        File.WriteAllText(Path.Combine(data.RootPath, "main-wall", "another-wall.glb"), "SECOND");
        var startupLogger = new RecordingLogger();
        var catalog = CreateService(data.RootPath, startupLogger);

        for (var request = 0; request < 3; request++)
        {
            catalog.GetHolds();
            catalog.GetHoldStatuses();
            catalog.GetHoldModel("Hold2");
            catalog.GetWall();
        }

        Assert.Contains(startupLogger.Entries, entry => entry.Level == LogLevel.Information && entry.Message.Contains(data.RootPath));
        var warnings = startupLogger.Entries.Where(entry => entry.Level == LogLevel.Warning).Select(entry => entry.Message).ToArray();
        Assert.Equal(6, warnings.Length);
        Assert.Single(warnings, message => message.Contains("another-wall.glb"));
        foreach (var folder in new[] { "hold4", "Hold_3", "Presa3" })
        {
            Assert.Single(warnings, message => message.Contains($"Cartella {folder} ignorata"));
        }

        Assert.Single(warnings, message => message.Contains("Presa Hold3 ignorata"));
        Assert.Single(warnings, message => message.Contains("Presa Hold2") && message.Contains("extra.glb"));
    }

    /// <summary>
    /// Verifica che una radice asset priva delle cartelle attese sia segnalata all'avvio.
    /// </summary>
    [Fact]
    public void MissingAssetDirectories_AreWarnedAtStartup()
    {
        var emptyRoot = Path.Combine(data.RootPath, "empty-root");
        Directory.CreateDirectory(emptyRoot);
        var startupLogger = new RecordingLogger();

        var catalog = CreateService(emptyRoot, startupLogger);

        Assert.Null(catalog.GetWall());
        Assert.Empty(catalog.GetHolds());
        var warnings = startupLogger.Entries.Where(entry => entry.Level == LogLevel.Warning).Select(entry => entry.Message).ToArray();
        Assert.Equal(2, warnings.Length);
        Assert.Single(warnings, message => message.Contains(Path.Combine(emptyRoot, "main-wall")));
        Assert.Single(warnings, message => message.Contains(Path.Combine(emptyRoot, "holds")));
    }

    /// <summary>Raccoglie livello e testo dei log emessi dal servizio.</summary>
    private sealed class RecordingLogger : ILogger<FileSystemAssetCatalogService>
    {
        public List<(LogLevel Level, string Message)> Entries { get; } = [];
        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;
        public bool IsEnabled(LogLevel level) => true;
        public void Log<TState>(LogLevel level, EventId eventId, TState state, Exception? exception, Func<TState, Exception?, string> formatter) =>
            Entries.Add((level, formatter(state, exception)));
    }

    /// <summary>
    /// Elimina la gerarchia temporanea al termine di ogni test.
    /// </summary>
    public void Dispose() => data.Dispose();
}
