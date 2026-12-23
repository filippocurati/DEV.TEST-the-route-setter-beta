using System.Collections.Concurrent;
using System.Text.Json;
using Microsoft.AspNetCore.StaticFiles;
using Microsoft.Extensions.Options;
using TheRouteSetter.Api.Models;
using TheRouteSetter.Api.Services.Assets;
using TheRouteSetter.Api.Services.ConvexHull;

namespace TheRouteSetter.Api.Services.HoldSets;

/// <summary>
/// Implementa i set di prese nella cartella hold-sets: &lt;setId&gt;/set.json e &lt;setId&gt;/holds/Hold&lt;n&gt;.
/// Le scritture passano da cartelle o file temporanei rinominati a contenuto completo, cosi la discovery
/// concorrente non vede mai file parziali; le operazioni che modificano un set sono serializzate per set.
/// </summary>
public sealed class FileSystemHoldSetService : IHoldSetService
{
    private const string SetFileName = "set.json";
    private const string HoldsFolderName = "holds";
    private const string ColliderFileName = "collider.json";
    private const string HoldFileName = "hold.json";
    private const string PreviewPrefix = "PREV_";

    /// <summary>Cartella delle scritture in corso: il punto iniziale la esclude dalla discovery.</summary>
    private const string StagingFolderName = ".staging";

    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web) { WriteIndented = true };
    private readonly string rootDirectory;
    private readonly IColliderJobStore colliderJobs;
    private readonly ILogger<FileSystemHoldSetService> logger;
    private readonly AssetDirectoryReader directories;
    private readonly FileExtensionContentTypeProvider contentTypes = new();
    private readonly ConcurrentDictionary<string, SemaphoreSlim> setLocks = new(StringComparer.Ordinal);
    private readonly ConcurrentDictionary<string, byte> reportedFolders = new(StringComparer.Ordinal);

    /// <summary>
    /// Inizializza il servizio risolvendo la cartella dei set rispetto alla radice asset (o come percorso assoluto).
    /// </summary>
    public FileSystemHoldSetService(
        IOptions<AssetStorageOptions> options,
        IWebHostEnvironment environment,
        IColliderJobStore colliderJobs,
        ILogger<FileSystemHoldSetService> logger,
        AssetDirectoryReader directories)
    {
        var rootPath = Path.GetFullPath(options.Value.RootPath, environment.ContentRootPath);
        rootDirectory = Path.GetFullPath(options.Value.HoldSetsDirectory, rootPath);
        this.colliderJobs = colliderJobs;
        this.logger = logger;
        this.directories = directories;
        logger.LogInformation("Cartella set prese risolta: {HoldSetsDirectory}", rootDirectory);
    }

    /// <inheritdoc />
    public IReadOnlyList<HoldSet> GetSets() => EnumerateSetDirectories()
        .Select(ReadSet).OfType<SetDescriptor>()
        .Select(set => set.ToModel(CountHolds(set)))
        .OrderBy(set => set.CreatedAt)
        .ThenBy(set => set.Id, StringComparer.Ordinal)
        .ToArray();

    /// <inheritdoc />
    public HoldSet? GetSet(string setId)
    {
        var set = ResolveSet(setId);
        return set?.ToModel(CountHolds(set));
    }

    /// <inheritdoc />
    public async Task<HoldSet> CreateSetAsync(string name, string description, string color, CancellationToken cancellationToken)
    {
        string setId;
        do
        {
            setId = HoldSetRules.NewSetId();
        }
        while (Directory.Exists(SetDirectory(setId)));

        var createdAt = TruncateToMilliseconds(DateTime.UtcNow);
        var staging = CreateStagingDirectory();
        try
        {
            await WriteJsonFileAsync(Path.Combine(staging, SetFileName),
                new SetFile(setId, name, description, color, createdAt), cancellationToken);
            Directory.Move(staging, SetDirectory(setId));
        }
        finally
        {
            TryDeleteDirectory(staging);
        }

        return new HoldSet(setId, name, description, color, 0, createdAt);
    }

    /// <inheritdoc />
    public async Task<HoldSet?> UpdateSetAsync(string setId, string name, string description, string color, CancellationToken cancellationToken)
    {
        if (!HoldSetRules.IsValidSetId(setId))
        {
            return null;
        }

        using var setLock = await LockSetAsync(setId, cancellationToken);
        var set = ResolveSet(setId);
        if (set is null)
        {
            return null;
        }

        // Il colore del set e indicativo: le prese e la loro anagrafica non vengono toccate.
        var updated = set with { Name = name, Description = description, Color = color };
        await ReplaceJsonFileAsync(Path.Combine(set.Directory, SetFileName),
            new SetFile(setId, name, description, color, set.CreatedAt), cancellationToken);
        return updated.ToModel(CountHolds(updated));
    }

    /// <inheritdoc />
    public async Task<bool> DeleteSetAsync(string setId, CancellationToken cancellationToken)
    {
        if (!HoldSetRules.IsValidSetId(setId))
        {
            return false;
        }

        using var setLock = await LockSetAsync(setId, cancellationToken);
        var set = ResolveSet(setId);
        if (set is null)
        {
            return false;
        }

        var holdIds = ListHoldDirectories(set).Select(Path.GetFileName).OfType<string>().ToArray();
        var removed = Path.Combine(rootDirectory, $".deleting-{Guid.NewGuid():N}");
        await MoveDirectoryWithRetryAsync(set.Directory, removed);
        foreach (var holdId in holdIds)
        {
            colliderJobs.Remove(HoldSetRules.JobKey(setId, holdId));
        }

        await DeleteDirectoryWithRetryAsync(removed);
        return true;
    }

    /// <inheritdoc />
    public IReadOnlyList<HoldSetHoldManifest>? GetHolds(string setId)
    {
        var set = ResolveSet(setId);
        return set is null ? null : DiscoverHolds(set, readDetails: true).Select(hold => hold.Manifest).ToArray();
    }

    /// <inheritdoc />
    public IReadOnlyList<HoldStatus>? GetHoldStatuses(string setId)
    {
        var set = ResolveSet(setId);
        return set is null
            ? null
            : DiscoverHolds(set).Select(hold => new HoldStatus(hold.Manifest.Id, hold.Manifest.ColliderStatus,
                hold.Manifest.ColliderUrl, hold.Manifest.ColliderFailureReason)).ToArray();
    }

    /// <inheritdoc />
    public IReadOnlyList<HoldModelAsset> GetHoldModels() => EnumerateSetDirectories()
        .Select(ReadSet).OfType<SetDescriptor>()
        .SelectMany(set => DiscoverHolds(set)
            .Select(hold => new HoldModelAsset(HoldSetRules.JobKey(set.Id, hold.Manifest.Id), hold.ModelPath)))
        .ToArray();

    /// <inheritdoc />
    public async Task<HoldSetHoldManifest?> AddHoldAsync(
        string setId,
        string? originalFileName,
        Stream model,
        Stream? preview,
        HoldDetails details,
        CancellationToken cancellationToken)
    {
        if (ResolveSet(setId) is null)
        {
            return null;
        }

        // I file vengono scritti fuori dal lock in una cartella esclusa dalla discovery,
        // poi la cartella completa (modello, anteprima e hold.json) viene rinominata in Hold<n> con un'unica operazione.
        var name = HoldSetRules.SanitizeModelName(originalFileName);
        var modelFileName = $"{name}.glb";
        var staging = CreateStagingDirectory();
        try
        {
            await CopyToFileAsync(model, Path.Combine(staging, modelFileName), cancellationToken);
            if (preview is not null)
            {
                await CopyToFileAsync(preview, Path.Combine(staging, $"{PreviewPrefix}{name}.png"), cancellationToken);
            }

            await WriteJsonFileAsync(Path.Combine(staging, HoldFileName),
                new HoldFile(details.Name, details.Type, details.Anchoring, details.Color), cancellationToken);

            using var setLock = await LockSetAsync(setId, cancellationToken);
            var set = ResolveSet(setId);
            if (set is null)
            {
                return null;
            }

            var holdsDirectory = Path.Combine(set.Directory, HoldsFolderName);
            Directory.CreateDirectory(holdsDirectory);
            var holdId = $"Hold{NextHoldNumber(set)}";
            var target = Path.Combine(holdsDirectory, holdId);
            var key = HoldSetRules.JobKey(setId, holdId);

            // Pending prima della comparsa della cartella: un numero riutilizzato non mostra lo stato precedente.
            colliderJobs.SetStatus(key, ColliderProcessingStatus.Pending);
            try
            {
                Directory.Move(staging, target);
            }
            catch
            {
                colliderJobs.Remove(key);
                throw;
            }

            colliderJobs.SetPending(key, Path.Combine(target, modelFileName));
            return ReadHold(set, target, readDetails: true)?.Manifest
                ?? throw new IOException("La presa appena salvata non e leggibile.");
        }
        finally
        {
            TryDeleteDirectory(staging);
        }
    }

    /// <inheritdoc />
    public async Task<HoldSetHoldManifest?> UpdateHoldDetailsAsync(
        string setId,
        string holdId,
        string name,
        string type,
        string anchoring,
        CancellationToken cancellationToken)
    {
        if (!HoldSetRules.IsValidSetId(setId) || !HoldSetRules.TryParseHoldId(holdId, out _))
        {
            return null;
        }

        using var setLock = await LockSetAsync(setId, cancellationToken);
        var set = ResolveSet(setId);
        var directory = set is null ? null : Path.Combine(set.Directory, HoldsFolderName, holdId);
        var hold = directory is not null && Directory.Exists(directory) ? ReadHold(set!, directory, readDetails: true) : null;
        if (hold is null)
        {
            return null;
        }

        // Il colore rilevato al caricamento e informativo e non modificabile: si conserva quello valido gia presente.
        await ReplaceJsonFileAsync(Path.Combine(hold.Directory, HoldFileName),
            new HoldFile(name, type, anchoring, hold.Manifest.Color), cancellationToken);
        return ReadHold(set!, hold.Directory, readDetails: true)?.Manifest;
    }

    /// <inheritdoc />
    public async Task<bool> ReplacePreviewAsync(string setId, string holdId, Stream preview, CancellationToken cancellationToken)
    {
        if (!HoldSetRules.IsValidSetId(setId) || !HoldSetRules.TryParseHoldId(holdId, out _))
        {
            return false;
        }

        using var setLock = await LockSetAsync(setId, cancellationToken);
        var hold = ResolveHold(setId, holdId);
        if (hold is null)
        {
            return false;
        }

        // Il temporaneo non inizia con PREV_, quindi la discovery non lo scambia per l'anteprima.
        // Il nome dell'anteprima segue il nome del file GLB, non il nome di display di hold.json.
        var target = Path.Combine(hold.Directory, $"{PreviewPrefix}{Path.GetFileNameWithoutExtension(hold.ModelPath)}.png");
        var temporary = Path.Combine(hold.Directory, $".preview-{Guid.NewGuid():N}.tmp");
        try
        {
            await CopyToFileAsync(preview, temporary, cancellationToken);
            File.Move(temporary, target, overwrite: true);
        }
        finally
        {
            TryDeleteFile(temporary);
        }

        foreach (var stale in directories.GetFiles(hold.Directory).Where(path => IsPreview(path)
                     && !string.Equals(Path.GetFileName(path), Path.GetFileName(target), StringComparison.OrdinalIgnoreCase)))
        {
            TryDeleteFile(stale);
        }

        return true;
    }

    /// <inheritdoc />
    public async Task<bool> DeleteHoldAsync(string setId, string holdId, CancellationToken cancellationToken)
    {
        if (!HoldSetRules.IsValidSetId(setId) || !HoldSetRules.TryParseHoldId(holdId, out _))
        {
            return false;
        }

        using var setLock = await LockSetAsync(setId, cancellationToken);
        var set = ResolveSet(setId);
        var directory = set is null ? null : Path.Combine(set.Directory, HoldsFolderName, holdId);
        if (directory is null || !Directory.Exists(directory))
        {
            return false;
        }

        var removed = Path.Combine(set!.Directory, HoldsFolderName, $".deleting-{Guid.NewGuid():N}");
        await MoveDirectoryWithRetryAsync(directory, removed);
        colliderJobs.Remove(HoldSetRules.JobKey(setId, holdId));
        await DeleteDirectoryWithRetryAsync(removed);
        return true;
    }

    /// <inheritdoc />
    public AssetFile? GetHoldModel(string setId, string holdId)
    {
        var path = ResolveHold(setId, holdId)?.ModelPath;
        return path is null ? null : CreateAsset(path, "model/gltf-binary");
    }

    /// <inheritdoc />
    public AssetFile? GetHoldPreview(string setId, string holdId)
    {
        var path = ResolveHold(setId, holdId)?.PreviewPath;
        return path is null ? null : CreateAsset(path);
    }

    /// <inheritdoc />
    public AssetFile? GetHoldCollider(string setId, string holdId)
    {
        var hold = ResolveHold(setId, holdId);
        var path = hold is null ? null : Path.Combine(hold.Directory, ColliderFileName);
        return path is not null
            && File.Exists(path)
            && colliderJobs.GetStatus(HoldSetRules.JobKey(setId, holdId), colliderFileExists: true) == ColliderProcessingStatus.Ready
                ? CreateAsset(path, "application/json")
                : null;
    }

    /// <summary>Percorso della cartella di un set con identificativo gia validato.</summary>
    private string SetDirectory(string setId) => Path.Combine(rootDirectory, setId);

    /// <summary>Elenca le cartelle candidate, isolando i guasti I/O della radice.</summary>
    private string[] EnumerateSetDirectories()
    {
        if (!Directory.Exists(rootDirectory))
        {
            return [];
        }

        try
        {
            return directories.GetDirectories(rootDirectory);
        }
        catch (Exception exception) when (exception is IOException or UnauthorizedAccessException)
        {
            LogDiscoveryFailure(exception);
            return [];
        }
    }

    /// <summary>Risolve un set esistente e valido a partire da un identificativo non fidato.</summary>
    private SetDescriptor? ResolveSet(string setId)
    {
        if (!HoldSetRules.IsValidSetId(setId))
        {
            return null;
        }

        var directory = SetDirectory(setId);
        return Directory.Exists(directory) ? ReadSet(directory) : null;
    }

    /// <summary>Risolve una presa valida di un set a partire da identificativi non fidati.</summary>
    private HoldDescriptor? ResolveHold(string setId, string holdId)
    {
        if (!HoldSetRules.TryParseHoldId(holdId, out _))
        {
            return null;
        }

        var set = ResolveSet(setId);
        var directory = set is null ? null : Path.Combine(set.Directory, HoldsFolderName, holdId);
        return directory is not null && Directory.Exists(directory) ? ReadHold(set!, directory) : null;
    }

    /// <summary>
    /// Legge set.json; cartelle con nome non valido o senza metadati validi vengono ignorate con un solo warning.
    /// </summary>
    private SetDescriptor? ReadSet(string directory)
    {
        var folder = Path.GetFileName(directory);
        if (folder.StartsWith('.'))
        {
            return null; // Scritture o eliminazioni in corso.
        }

        if (!HoldSetRules.IsValidSetId(folder))
        {
            ReportInvalidFolder(folder, "nome non valido");
            return null;
        }

        SetFile? file;
        try
        {
            var path = Path.Combine(directory, SetFileName);
            file = File.Exists(path) ? JsonSerializer.Deserialize<SetFile>(File.ReadAllBytes(path), JsonOptions) : null;
        }
        catch (Exception exception) when (exception is JsonException or IOException or UnauthorizedAccessException)
        {
            file = null;
        }

        if (file is null || !HoldSetRules.IsValidColor(file.Color))
        {
            ReportInvalidFolder(folder, "set.json mancante o non valido");
            return null;
        }

        var description = file.Description?.Trim() ?? string.Empty;
        if (description.Length > HoldSetRules.MaxDescriptionLength)
        {
            description = description[..HoldSetRules.MaxDescriptionLength].TrimEnd();
        }

        // Set creati prima dell'introduzione del nome: si ricava dalla descrizione, oppure dall'identificativo.
        if (!HoldSetRules.TryNormalizeName(file.Name, out var name))
        {
            name = description.Length > 0
                ? description[..Math.Min(description.Length, HoldSetRules.MaxNameLength)].TrimEnd()
                : folder;
        }

        if (!string.Equals(file.Id, folder, StringComparison.Ordinal))
        {
            ReportInvalidFolder(folder, "id in set.json diverso dal nome cartella, viene usato il nome cartella", ignored: false);
        }

        var createdAt = file.CreatedAt is { } value
            ? value.Kind == DateTimeKind.Unspecified ? DateTime.SpecifyKind(value, DateTimeKind.Utc) : value.ToUniversalTime()
            : Directory.GetCreationTimeUtc(directory);
        return new SetDescriptor(folder, directory, name, description, file.Color!.ToUpperInvariant(), TruncateToMilliseconds(createdAt));
    }

    /// <summary>Registra una sola volta per cartella e motivo un'anomalia dei set su disco.</summary>
    private void ReportInvalidFolder(string folder, string reason, bool ignored = true)
    {
        if (reportedFolders.TryAdd($"{folder}|{reason}", 0))
        {
            logger.LogWarning(ignored ? "Set prese {Folder} ignorato: {Reason}" : "Set prese {Folder}: {Reason}", folder, reason);
        }
    }

    /// <summary>Elenca le cartelle Hold&lt;n&gt; del set, valide o meno.</summary>
    private string[] ListHoldDirectories(SetDescriptor set)
    {
        var holdsDirectory = Path.Combine(set.Directory, HoldsFolderName);
        if (!Directory.Exists(holdsDirectory))
        {
            return [];
        }

        try
        {
            return directories.GetDirectories(holdsDirectory)
                .Where(path => HoldSetRules.TryParseHoldId(Path.GetFileName(path), out _)).ToArray();
        }
        catch (Exception exception) when (exception is IOException or UnauthorizedAccessException)
        {
            LogDiscoveryFailure(exception);
            return [];
        }
    }

    /// <summary>Descrive le prese valide del set in ordine numerico; l'anagrafica si legge solo se richiesta.</summary>
    private IReadOnlyList<HoldDescriptor> DiscoverHolds(SetDescriptor set, bool readDetails = false) => ListHoldDirectories(set)
        .Select(directory => ReadHold(set, directory, readDetails)).OfType<HoldDescriptor>()
        .OrderBy(hold => hold.Number)
        .ThenBy(hold => hold.Manifest.Id, StringComparer.Ordinal)
        .ToArray();

    /// <summary>Conta le prese valide del set.</summary>
    private int CountHolds(SetDescriptor set) => DiscoverHolds(set).Count;

    /// <summary>Primo numero dopo il massimo tra le cartelle Hold&lt;n&gt; esistenti, valide o meno.</summary>
    private int NextHoldNumber(SetDescriptor set)
    {
        var max = ListHoldDirectories(set)
            .Select(path => HoldSetRules.TryParseHoldId(Path.GetFileName(path), out var number) ? number : 0)
            .DefaultIfEmpty(0).Max();
        return checked(max + 1);
    }

    /// <summary>
    /// Compone il manifest di una presa dai nomi dei file, dallo stato del job collider e, se richiesto,
    /// dall'anagrafica in hold.json, senza leggere il GLB. Senza readDetails i campi anagrafici valgono null.
    /// </summary>
    private HoldDescriptor? ReadHold(SetDescriptor set, string directory, bool readDetails = false)
    {
        var id = Path.GetFileName(directory);
        if (!HoldSetRules.TryParseHoldId(id, out var number))
        {
            return null;
        }

        string[] files;
        try
        {
            files = directories.GetFiles(directory).Order(StringComparer.OrdinalIgnoreCase).ToArray();
        }
        catch (Exception exception) when (exception is IOException or UnauthorizedAccessException)
        {
            LogDiscoveryFailure(exception);
            return null;
        }

        var modelPath = files.FirstOrDefault(path => Path.GetExtension(path).Equals(".glb", StringComparison.OrdinalIgnoreCase));
        if (modelPath is null)
        {
            return null;
        }

        var previewPath = files.FirstOrDefault(IsPreview);
        var key = HoldSetRules.JobKey(set.Id, id);
        var status = colliderJobs.GetStatus(key, File.Exists(Path.Combine(directory, ColliderFileName)));
        var availability = status switch
        {
            ColliderProcessingStatus.Pending => ColliderAvailability.Pending,
            ColliderProcessingStatus.Ready => ColliderAvailability.Ready,
            ColliderProcessingStatus.Failed => ColliderAvailability.Failed,
            _ => ColliderAvailability.Missing
        };
        var details = readDetails ? ReadHoldDetails(set.Id, id, directory) : null;
        var baseUrl = $"/api/hold-sets/{Uri.EscapeDataString(set.Id)}/holds/{Uri.EscapeDataString(id)}";
        var manifest = new HoldSetHoldManifest(
            id,
            details?.Name ?? Path.GetFileNameWithoutExtension(modelPath),
            details?.Type,
            details?.Anchoring,
            details?.Color,
            previewPath is null ? null : $"{baseUrl}/preview",
            $"{baseUrl}/model",
            availability == ColliderAvailability.Ready ? $"{baseUrl}/collider" : null,
            availability,
            [],
            availability == ColliderAvailability.Failed ? colliderJobs.GetFailureReason(key) : null);
        return new HoldDescriptor(number, directory, modelPath, previewPath, manifest);
    }

    /// <summary>
    /// Legge hold.json: file assente o illeggibile, o singoli valori non validi, producono campi null
    /// senza scartare la presa, con un solo warning per presa e motivo.
    /// </summary>
    private HoldFile ReadHoldDetails(string setId, string holdId, string directory)
    {
        HoldFile? file;
        try
        {
            var path = Path.Combine(directory, HoldFileName);
            file = File.Exists(path) ? JsonSerializer.Deserialize<HoldFile>(File.ReadAllBytes(path), JsonOptions) : null;
            if (file is null)
            {
                ReportInvalidHold(setId, holdId, File.Exists(path) ? "hold.json non valido" : "hold.json mancante");
                return new HoldFile(null, null, null, null);
            }
        }
        catch (Exception exception) when (exception is JsonException or IOException or UnauthorizedAccessException)
        {
            ReportInvalidHold(setId, holdId, "hold.json illeggibile");
            return new HoldFile(null, null, null, null);
        }

        var name = HoldSetRules.TryNormalizeName(file.Name, out var normalized) ? normalized : null;
        var type = HoldCatalogOptions.IsValidType(file.Type) ? file.Type : null;
        var anchoring = HoldCatalogOptions.IsValidAnchoring(file.Anchoring) ? file.Anchoring : null;
        var color = HoldSetRules.IsValidColor(file.Color) ? file.Color!.ToUpperInvariant() : null;
        if (name is null || type is null || anchoring is null || (file.Color is not null && color is null))
        {
            ReportInvalidHold(setId, holdId, "hold.json con valori mancanti o non ammessi");
        }

        return new HoldFile(name, type, anchoring, color);
    }

    /// <summary>Registra una sola volta per presa e motivo un'anomalia dell'anagrafica su disco.</summary>
    private void ReportInvalidHold(string setId, string holdId, string reason)
    {
        if (reportedFolders.TryAdd($"{setId}/{holdId}|{reason}", 0))
        {
            logger.LogWarning("Presa {Hold} del set {Folder}: {Reason}, i campi non validi valgono null", holdId, setId, reason);
        }
    }

    /// <summary>Riconosce l'anteprima dal prefisso PREV_, come nel catalogo legacy.</summary>
    private static bool IsPreview(string path) =>
        Path.GetFileName(path).StartsWith(PreviewPrefix, StringComparison.OrdinalIgnoreCase);

    /// <summary>Acquisisce il lock asincrono del set; il rilascio avviene al dispose.</summary>
    private async Task<IDisposable> LockSetAsync(string setId, CancellationToken cancellationToken)
    {
        var gate = setLocks.GetOrAdd(setId, _ => new SemaphoreSlim(1, 1));
        await gate.WaitAsync(cancellationToken);
        return new Releaser(gate);
    }

    /// <summary>Crea una cartella temporanea univoca sotto la radice dei set, esclusa dalla discovery.</summary>
    private string CreateStagingDirectory()
    {
        var path = Path.Combine(rootDirectory, StagingFolderName, Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(path);
        return path;
    }

    /// <summary>Scrive un documento JSON (set.json o hold.json) in camelCase su un file nuovo.</summary>
    private static async Task WriteJsonFileAsync<T>(string path, T file, CancellationToken cancellationToken)
    {
        await using var stream = new FileStream(path, FileMode.CreateNew, FileAccess.Write, FileShare.None, 4096, useAsync: true);
        await JsonSerializer.SerializeAsync(stream, file, JsonOptions, cancellationToken);
    }

    /// <summary>
    /// Sostituisce atomicamente un documento JSON: scrittura su temporaneo nella stessa cartella e rinomina.
    /// Il temporaneo non ha estensione .glb ne prefisso PREV_, quindi la discovery lo ignora.
    /// </summary>
    private static async Task ReplaceJsonFileAsync<T>(string path, T file, CancellationToken cancellationToken)
    {
        var temporary = $"{path}.{Guid.NewGuid():N}.tmp";
        try
        {
            await WriteJsonFileAsync(temporary, file, cancellationToken);
            File.Move(temporary, path, overwrite: true);
        }
        finally
        {
            TryDeleteFile(temporary);
        }
    }

    /// <summary>Copia uno stream su un file nuovo.</summary>
    private static async Task CopyToFileAsync(Stream source, string path, CancellationToken cancellationToken)
    {
        await using var stream = new FileStream(path, FileMode.CreateNew, FileAccess.Write, FileShare.None, 81920, useAsync: true);
        await source.CopyToAsync(stream, cancellationToken);
    }

    /// <summary>
    /// Rinomina una cartella ritentando brevemente: su Windows fallisce se un file interno e aperto, ad esempio dal worker collider.
    /// </summary>
    private static async Task MoveDirectoryWithRetryAsync(string source, string destination)
    {
        for (var attempt = 0; ; attempt++)
        {
            try
            {
                Directory.Move(source, destination);
                return;
            }
            catch (Exception exception) when (exception is IOException or UnauthorizedAccessException && attempt < 40)
            {
                await Task.Delay(50);
            }
        }
    }

    /// <summary>Elimina una cartella gia esclusa dalla discovery; un residuo non blocca l'operazione.</summary>
    private async Task DeleteDirectoryWithRetryAsync(string path)
    {
        for (var attempt = 0; Directory.Exists(path); attempt++)
        {
            try
            {
                Directory.Delete(path, recursive: true);
            }
            catch (Exception exception) when (exception is IOException or UnauthorizedAccessException)
            {
                if (attempt >= 40)
                {
                    logger.LogWarning(exception, "Cartella eliminata non rimossa del tutto: {Folder}", Path.GetFileName(path));
                    return;
                }

                await Task.Delay(50);
            }
        }
    }

    /// <summary>Elimina una cartella temporanea se ancora presente, senza propagare errori.</summary>
    private static void TryDeleteDirectory(string path)
    {
        try
        {
            if (Directory.Exists(path))
            {
                Directory.Delete(path, recursive: true);
            }
        }
        catch (Exception exception) when (exception is IOException or UnauthorizedAccessException)
        {
            // Residuo in .staging, ignorato dalla discovery.
        }
    }

    /// <summary>Elimina un file se presente, senza propagare errori.</summary>
    private static void TryDeleteFile(string path)
    {
        try
        {
            File.Delete(path);
        }
        catch (Exception exception) when (exception is IOException or UnauthorizedAccessException)
        {
            // Temporaneo residuo, ignorato dalla discovery.
        }
    }

    /// <summary>Registra un guasto I/O della discovery con identificativo correlabile.</summary>
    private void LogDiscoveryFailure(Exception exception) => logger.LogError(exception,
        "Discovery set prese non riuscita, errore {ErrorId}", Guid.NewGuid().ToString("N"));

    /// <summary>Crea un riferimento scaricabile determinando il tipo MIME del file.</summary>
    private AssetFile CreateAsset(string path, string? fallbackContentType = null) =>
        new(path, contentTypes.TryGetContentType(path, out var detected)
            ? detected
            : fallbackContentType ?? "application/octet-stream");

    /// <summary>Tronca ai millisecondi per un ISO 8601 compatto e stabile.</summary>
    private static DateTime TruncateToMilliseconds(DateTime value) =>
        new(value.Ticks - value.Ticks % TimeSpan.TicksPerMillisecond, DateTimeKind.Utc);

    /// <summary>Contenuto persistito di set.json.</summary>
    private sealed record SetFile(string? Id, string? Name, string? Description, string? Color, DateTime? CreatedAt);

    /// <summary>Contenuto persistito di hold.json: anagrafica della presa.</summary>
    private sealed record HoldFile(string? Name, string? Type, string? Anchoring, string? Color);

    /// <summary>Set valido risolto su disco.</summary>
    private sealed record SetDescriptor(string Id, string Directory, string Name, string Description, string Color, DateTime CreatedAt)
    {
        /// <summary>Converte nel modello pubblico.</summary>
        public HoldSet ToModel(int holdCount) => new(Id, Name, Description, Color, holdCount, CreatedAt);
    }

    /// <summary>Presa valida di un set con i percorsi interni autorizzati.</summary>
    private sealed record HoldDescriptor(
        int Number,
        string Directory,
        string ModelPath,
        string? PreviewPath,
        HoldSetHoldManifest Manifest);

    /// <summary>Rilascia il lock del set una sola volta.</summary>
    private sealed class Releaser(SemaphoreSlim gate) : IDisposable
    {
        private int released;

        /// <inheritdoc />
        public void Dispose()
        {
            if (Interlocked.Exchange(ref released, 1) == 0)
            {
                gate.Release();
            }
        }
    }
}
