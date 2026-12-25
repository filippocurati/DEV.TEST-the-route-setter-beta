using System.Globalization;
using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.Extensions.Options;
using TheRouteSetter.Api.Models;

namespace TheRouteSetter.Api.Services.Routes;

/// <summary>
/// Dati di una zona salvati in zone.json.
/// </summary>
/// <param name="Id">Identificativo della zona.</param>
/// <param name="Name">Nome.</param>
/// <param name="Description">Descrizione.</param>
/// <param name="CreatedAt">Istante di creazione (UTC).</param>
/// <param name="UpdatedAt">Istante dell'ultima modifica (UTC).</param>
internal sealed record ZoneRecord(string Id, string Name, string Description, DateTimeOffset CreatedAt, DateTimeOffset UpdatedAt);

/// <summary>
/// Dati di una via salvati in route.json.
/// </summary>
/// <param name="Id">Identificativo della via.</param>
/// <param name="ZoneId">Identificativo della zona.</param>
/// <param name="Name">Nome.</param>
/// <param name="Description">Descrizione.</param>
/// <param name="CreatedAt">Istante di creazione (UTC).</param>
/// <param name="UpdatedAt">Istante dell'ultima modifica dei dati anagrafici (UTC).</param>
/// <param name="ChainNumber">Numero della catena; assente nei file salvati prima della sua introduzione.</param>
/// <param name="HoldSetId">Set di prese della via; assente nelle vie sul catalogo legacy.</param>
internal sealed record RouteRecord(
    string Id,
    string ZoneId,
    string Name,
    string Description,
    DateTimeOffset CreatedAt,
    DateTimeOffset UpdatedAt,
    string? ChainNumber = null,
    string? HoldSetId = null);

/// <summary>
/// Archivio su file JSON: zones/{zoneId}/zone.json e photo.&lt;ext&gt;,
/// zones/{zoneId}/routes/{routeId}/route.json, .../revisions/{n}/revision.json e preview.jpg.
/// Ogni identificativo e validato prima di comporre un percorso; le scritture sono atomiche e serializzate nel processo.
/// </summary>
public sealed class FileSystemRouteStore : IRouteStore, IDisposable
{
    /// <summary>Dimensione massima della foto di zona (10 MB).</summary>
    public const int MaxPhotoBytes = 10 * 1024 * 1024;

    /// <summary>Dimensione massima dell'anteprima di revisione (1 MB).</summary>
    public const int MaxPreviewBytes = 1024 * 1024;

    private const string ZoneFileName = "zone.json";
    private const string RouteFileName = "route.json";
    private const string RevisionFileName = "revision.json";
    private const string PreviewFileName = "preview.jpg";
    private const string PhotoBaseName = "photo";
    private const string RoutesDirectoryName = "routes";
    private const string RevisionsDirectoryName = "revisions";

    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web)
    {
        Converters = { new JsonStringEnumConverter() }
    };

    private readonly SemaphoreSlim writeLock = new(1, 1);
    private readonly string zonesDirectory;
    private readonly ILogger<FileSystemRouteStore> logger;

    /// <summary>
    /// Inizializza l'archivio risolvendo la radice rispetto al content root del backend.
    /// </summary>
    public FileSystemRouteStore(
        IOptions<RouteStorageOptions> options,
        IWebHostEnvironment environment,
        ILogger<FileSystemRouteStore> logger)
    {
        RootPath = Path.GetFullPath(options.Value.RootPath, environment.ContentRootPath);
        zonesDirectory = Path.Combine(RootPath, "zones");
        this.logger = logger;
        logger.LogInformation("Archivio vie: {RouteStorageRoot}", RootPath);
    }

    /// <summary>Percorso assoluto della cartella dati.</summary>
    public string RootPath { get; }

    /// <inheritdoc />
    public async Task<IReadOnlyList<ZoneResponse>> ListZonesAsync(CancellationToken cancellationToken)
    {
        var zones = new List<ZoneResponse>();
        foreach (var zoneId in ChildIds(zonesDirectory))
        {
            var zone = await ReadJsonAsync<ZoneRecord>(Path.Combine(zonesDirectory, zoneId, ZoneFileName), cancellationToken);
            if (zone is not null)
            {
                zones.Add(ToResponse(zone));
            }
        }

        return zones.OrderBy(zone => zone.CreatedAt).ThenBy(zone => zone.Id, StringComparer.Ordinal).ToArray();
    }

    /// <inheritdoc />
    public async Task<ZoneResponse> GetZoneAsync(string zoneId, CancellationToken cancellationToken) =>
        ToResponse(await LoadZoneAsync(zoneId, cancellationToken));

    /// <inheritdoc />
    public async Task<ZoneResponse> CreateZoneAsync(ZoneWriteRequest request, CancellationToken cancellationToken)
    {
        var (name, description) = RouteValidation.NormalizeText(request.Name, request.Description);
        await writeLock.WaitAsync(cancellationToken);
        try
        {
            var now = DateTimeOffset.UtcNow;
            var zone = new ZoneRecord(NewId(), name, description, now, now);
            await WriteJsonAsync(Path.Combine(ZoneDirectory(zone.Id), ZoneFileName), zone);
            return ToResponse(zone);
        }
        finally
        {
            writeLock.Release();
        }
    }

    /// <inheritdoc />
    public async Task<ZoneResponse> UpdateZoneAsync(string zoneId, ZoneWriteRequest request, CancellationToken cancellationToken)
    {
        await writeLock.WaitAsync(cancellationToken);
        try
        {
            var zone = await LoadZoneAsync(zoneId, cancellationToken);
            var (name, description) = RouteValidation.NormalizeText(request.Name, request.Description);
            var updated = zone with { Name = name, Description = description, UpdatedAt = DateTimeOffset.UtcNow };
            await WriteJsonAsync(Path.Combine(ZoneDirectory(zone.Id), ZoneFileName), updated);
            return ToResponse(updated);
        }
        finally
        {
            writeLock.Release();
        }
    }

    /// <inheritdoc />
    public async Task DeleteZoneAsync(string zoneId, CancellationToken cancellationToken)
    {
        await writeLock.WaitAsync(cancellationToken);
        try
        {
            var zone = await LoadZoneAsync(zoneId, cancellationToken);
            if (CountRoutes(zone.Id) > 0)
            {
                throw RouteOperationException.Conflict("La zona contiene vie: non puo essere eliminata.");
            }

            DeleteDirectory(ZoneDirectory(zone.Id));
        }
        finally
        {
            writeLock.Release();
        }
    }

    /// <inheritdoc />
    public async Task<StoredImage> GetZonePhotoAsync(string zoneId, CancellationToken cancellationToken)
    {
        var zone = await LoadZoneAsync(zoneId, cancellationToken);
        var photo = FindPhoto(zone.Id) ?? throw RouteOperationException.NotFound();
        return await ReadImageAsync(photo.Path, photo.Format.ContentType, cancellationToken);
    }

    /// <inheritdoc />
    public async Task<ZoneResponse> SetZonePhotoAsync(string zoneId, byte[] content, CancellationToken cancellationToken)
    {
        if (content.Length > MaxPhotoBytes)
        {
            throw RouteOperationException.TooLarge();
        }

        var format = ImageSignatures.Detect(content)
            ?? throw RouteOperationException.BadRequest("Formato immagine non supportato: usare JPEG, PNG o WebP.");
        await writeLock.WaitAsync(cancellationToken);
        try
        {
            var zone = await LoadZoneAsync(zoneId, cancellationToken);
            var directory = ZoneDirectory(zone.Id);
            await WriteAtomicallyAsync(Path.Combine(directory, $"{PhotoBaseName}.{format.Extension}"), content);
            foreach (var other in ImageSignatures.All.Where(item => item != format))
            {
                File.Delete(Path.Combine(directory, $"{PhotoBaseName}.{other.Extension}"));
            }

            var updated = zone with { UpdatedAt = DateTimeOffset.UtcNow };
            await WriteJsonAsync(Path.Combine(directory, ZoneFileName), updated);
            return ToResponse(updated);
        }
        finally
        {
            writeLock.Release();
        }
    }

    /// <inheritdoc />
    public async Task<IReadOnlyList<RouteSummary>> ListRoutesAsync(string zoneId, CancellationToken cancellationToken)
    {
        var zone = await LoadZoneAsync(zoneId, cancellationToken);
        var summaries = new List<RouteSummary>();
        foreach (var route in await LoadRoutesAsync(zone.Id, cancellationToken))
        {
            var detail = BuildDetail(route.Record, route.Directory, await LoadRevisionsAsync(route.Directory, cancellationToken));
            summaries.Add(ToSummary(detail));
        }

        return summaries;
    }

    /// <inheritdoc />
    public async Task<RouteDetail> CreateRouteAsync(string zoneId, RouteWriteRequest request, CancellationToken cancellationToken)
    {
        await writeLock.WaitAsync(cancellationToken);
        try
        {
            var zone = await LoadZoneAsync(zoneId, cancellationToken);
            var (name, description) = RouteValidation.NormalizeText(request.Name, request.Description);
            var chainNumber = RouteValidation.NormalizeChainNumber(request.ChainNumber);
            var now = DateTimeOffset.UtcNow;
            var route = new RouteRecord(NewId(), zone.Id, name, description, now, now, chainNumber, request.HoldSetId);
            var routeDirectory = RouteDirectory(zone.Id, route.Id);
            var first = new Revision(route.Id, 1, RevisionStatus.InCorso, 1, now, now,
                [new StatusChange(RevisionStatus.InCorso, now)], null, null, []);

            // La revisione precede route.json: una via e visibile solo quando e completa.
            await WriteJsonAsync(Path.Combine(RevisionDirectory(routeDirectory, 1), RevisionFileName), first);
            await WriteJsonAsync(Path.Combine(routeDirectory, RouteFileName), route);
            return BuildDetail(route, routeDirectory, [first]);
        }
        finally
        {
            writeLock.Release();
        }
    }

    /// <inheritdoc />
    public async Task<IReadOnlyList<PlacedHoldsEntry>> GetPlacedHoldsAsync(
        string zoneId,
        string? excludeRouteId,
        CancellationToken cancellationToken)
    {
        var zone = await LoadZoneAsync(zoneId, cancellationToken);
        var entries = new List<PlacedHoldsEntry>();
        foreach (var route in await LoadRoutesAsync(zone.Id, cancellationToken))
        {
            if (string.Equals(route.Record.Id, excludeRouteId, StringComparison.Ordinal))
            {
                continue;
            }

            foreach (var revision in await LoadRevisionsAsync(route.Directory, cancellationToken))
            {
                if (revision.Status is RevisionStatus.Completata or RevisionStatus.Montata)
                {
                    entries.Add(new PlacedHoldsEntry(route.Record.Id, route.Record.Name, revision.Number, revision.Status,
                        revision.Holds, route.Record.HoldSetId));
                }
            }
        }

        return entries;
    }

    /// <inheritdoc />
    public async Task<string?> FindRouteUsingHoldSetAsync(string setId, string? holdId, CancellationToken cancellationToken)
    {
        foreach (var zoneId in ChildIds(zonesDirectory))
        {
            foreach (var route in await LoadRoutesAsync(zoneId, cancellationToken))
            {
                if (!string.Equals(route.Record.HoldSetId, setId, StringComparison.Ordinal))
                {
                    continue;
                }

                if (holdId is null || (await LoadRevisionsAsync(route.Directory, cancellationToken))
                    .Any(revision => revision.Holds.Any(hold => string.Equals(hold.HoldId, holdId, StringComparison.Ordinal))))
                {
                    return route.Record.Name;
                }
            }
        }

        return null;
    }

    /// <inheritdoc />
    public async Task<IReadOnlyList<HoldUsageEntry>> ListHoldUsageAsync(string? setId, CancellationToken cancellationToken)
    {
        var entries = new List<HoldUsageEntry>();
        foreach (var zone in await ListZonesAsync(cancellationToken))
        {
            foreach (var route in await LoadRoutesAsync(zone.Id, cancellationToken))
            {
                if (route.Record.HoldSetId is not { } routeSetId
                    || (setId is not null && !string.Equals(routeSetId, setId, StringComparison.Ordinal)))
                {
                    continue;
                }

                foreach (var revision in await LoadRevisionsAsync(route.Directory, cancellationToken))
                {
                    if (revision.Status == RevisionStatus.Smontata)
                    {
                        continue;
                    }

                    entries.AddRange(revision.Holds.Select(hold => new HoldUsageEntry(
                        routeSetId, hold.HoldId, route.Record.Id, route.Record.Name, zone.Id, zone.Name, revision.Number, revision.Status)));
                }
            }
        }

        return entries;
    }

    /// <summary>
    /// Rifiuta il passaggio se una presa del set e gia in una revisione completata o montata di un'altra via.
    /// Le vie sul catalogo legacy non hanno un set e restano escluse.
    /// </summary>
    private async Task EnsureHoldsAvailableAsync(RouteRecord route, Revision revision, CancellationToken cancellationToken)
    {
        if (route.HoldSetId is null || revision.Holds.Count == 0)
        {
            return;
        }

        var holdIds = revision.Holds.Select(hold => hold.HoldId).ToHashSet(StringComparer.Ordinal);
        var conflict = (await ListHoldUsageAsync(route.HoldSetId, cancellationToken)).FirstOrDefault(entry =>
            entry.RouteId != route.Id
            && entry.Status is RevisionStatus.Completata or RevisionStatus.Montata
            && holdIds.Contains(entry.HoldId));
        if (conflict is not null)
        {
            throw RouteOperationException.Conflict($"Alcune prese sono gia usate nella via \"{conflict.RouteName}\": sostituirle prima di continuare.");
        }
    }

    /// <inheritdoc />
    public async Task<RouteDetail> GetRouteAsync(string routeId, CancellationToken cancellationToken)
    {
        var route = await FindRouteAsync(routeId, cancellationToken);
        return BuildDetail(route.Record, route.Directory, await LoadRevisionsAsync(route.Directory, cancellationToken));
    }

    /// <inheritdoc />
    public async Task<RouteDetail> UpdateRouteAsync(string routeId, RouteWriteRequest request, CancellationToken cancellationToken)
    {
        await writeLock.WaitAsync(cancellationToken);
        try
        {
            var route = await FindRouteAsync(routeId, cancellationToken);
            var (name, description) = RouteValidation.NormalizeText(request.Name, request.Description);
            if (request.HoldSetId is not null && !string.Equals(request.HoldSetId, route.Record.HoldSetId, StringComparison.Ordinal))
            {
                throw RouteOperationException.Conflict("Il set di prese si sceglie alla creazione della via e non si puo cambiare.");
            }

            var chainNumber = RouteValidation.NormalizeChainNumber(request.ChainNumber);
            var updated = route.Record with
            {
                Name = name,
                Description = description,
                ChainNumber = chainNumber,
                UpdatedAt = DateTimeOffset.UtcNow,
            };
            await WriteJsonAsync(Path.Combine(route.Directory, RouteFileName), updated);
            return BuildDetail(updated, route.Directory, await LoadRevisionsAsync(route.Directory, cancellationToken));
        }
        finally
        {
            writeLock.Release();
        }
    }

    /// <inheritdoc />
    public async Task DeleteRouteAsync(string routeId, CancellationToken cancellationToken)
    {
        await writeLock.WaitAsync(cancellationToken);
        try
        {
            var route = await FindRouteAsync(routeId, cancellationToken);
            var revisions = await LoadRevisionsAsync(route.Directory, cancellationToken);
            if (revisions.Any(WasMounted))
            {
                throw RouteOperationException.Conflict("Una via gia montata resta nello storico e non puo essere eliminata.");
            }

            DeleteDirectory(route.Directory);
        }
        finally
        {
            writeLock.Release();
        }
    }

    /// <inheritdoc />
    public async Task<Revision> CreateRevisionAsync(string routeId, CancellationToken cancellationToken)
    {
        await writeLock.WaitAsync(cancellationToken);
        try
        {
            var route = await FindRouteAsync(routeId, cancellationToken);
            var revisions = await LoadRevisionsAsync(route.Directory, cancellationToken);
            if (revisions.Any(IsOpen))
            {
                throw RouteOperationException.Conflict("La via ha gia una revisione aperta.");
            }

            var mounted = revisions.FirstOrDefault(item => item.Status == RevisionStatus.Montata)
                ?? throw RouteOperationException.Conflict("Si puo creare una nuova revisione solo da una via montata.");
            var now = DateTimeOffset.UtcNow;
            var number = revisions.Max(item => item.Number) + 1;
            var created = new Revision(route.Record.Id, number, RevisionStatus.InCorso, 1, now, now,
                [new StatusChange(RevisionStatus.InCorso, now)], null, mounted.Camera, mounted.Holds);
            var directory = RevisionDirectory(route.Directory, number);
            await WriteJsonAsync(Path.Combine(directory, RevisionFileName), created);

            // Il contenuto e una copia della montata: lo e anche l'anteprima, finche non viene rigenerata.
            var mountedPreview = Path.Combine(RevisionDirectory(route.Directory, mounted.Number), PreviewFileName);
            if (File.Exists(mountedPreview))
            {
                await WriteAtomicallyAsync(Path.Combine(directory, PreviewFileName), await ReadBytesAsync(mountedPreview, cancellationToken));
            }

            return created;
        }
        finally
        {
            writeLock.Release();
        }
    }

    /// <inheritdoc />
    public async Task<Revision> GetRevisionAsync(string routeId, int number, CancellationToken cancellationToken)
    {
        var route = await FindRouteAsync(routeId, cancellationToken);
        return await LoadRevisionAsync(route.Directory, number, cancellationToken);
    }

    /// <inheritdoc />
    public async Task<Revision> UpdateRevisionAsync(
        string routeId,
        int number,
        RevisionContentRequest request,
        CancellationToken cancellationToken)
    {
        await writeLock.WaitAsync(cancellationToken);
        try
        {
            var route = await FindRouteAsync(routeId, cancellationToken);
            var revision = await LoadRevisionAsync(route.Directory, number, cancellationToken);
            var (camera, holds) = RouteValidation.ValidateContent(request);
            var expectedVersion = request.ExpectedVersion
                ?? throw RouteOperationException.BadRequest("Il contenuto della via non e valido.");
            if (revision.Status != RevisionStatus.InCorso)
            {
                throw RouteOperationException.Conflict("Solo una revisione in corso puo essere modificata.");
            }

            EnsureVersion(revision, expectedVersion);
            var updated = revision with
            {
                Version = revision.Version + 1,
                UpdatedAt = DateTimeOffset.UtcNow,
                Camera = camera,
                Holds = holds
            };
            await WriteJsonAsync(Path.Combine(RevisionDirectory(route.Directory, number), RevisionFileName), updated);
            return updated;
        }
        finally
        {
            writeLock.Release();
        }
    }

    /// <inheritdoc />
    public async Task DeleteRevisionAsync(string routeId, int number, CancellationToken cancellationToken)
    {
        await writeLock.WaitAsync(cancellationToken);
        try
        {
            var route = await FindRouteAsync(routeId, cancellationToken);
            var revision = await LoadRevisionAsync(route.Directory, number, cancellationToken);
            if (revision.Number <= 1 || !IsOpen(revision))
            {
                throw RouteOperationException.Conflict("Si possono eliminare solo le revisioni aperte successive alla prima.");
            }

            DeleteDirectory(RevisionDirectory(route.Directory, number));
        }
        finally
        {
            writeLock.Release();
        }
    }

    /// <inheritdoc />
    public async Task<StoredImage> GetPreviewAsync(string routeId, int number, CancellationToken cancellationToken)
    {
        var route = await FindRouteAsync(routeId, cancellationToken);
        await LoadRevisionAsync(route.Directory, number, cancellationToken);
        var path = Path.Combine(RevisionDirectory(route.Directory, number), PreviewFileName);
        if (!File.Exists(path))
        {
            throw RouteOperationException.NotFound();
        }

        return await ReadImageAsync(path, ImageSignatures.Jpeg.ContentType, cancellationToken);
    }

    /// <inheritdoc />
    public async Task<RevisionSummary> SetPreviewAsync(string routeId, int number, byte[] content, CancellationToken cancellationToken)
    {
        if (content.Length > MaxPreviewBytes)
        {
            throw RouteOperationException.TooLarge();
        }

        if (ImageSignatures.Detect(content) != ImageSignatures.Jpeg)
        {
            throw RouteOperationException.BadRequest("L'anteprima deve essere un'immagine JPEG.");
        }

        await writeLock.WaitAsync(cancellationToken);
        try
        {
            var route = await FindRouteAsync(routeId, cancellationToken);
            var revision = await LoadRevisionAsync(route.Directory, number, cancellationToken);
            if (revision.Status != RevisionStatus.InCorso)
            {
                throw RouteOperationException.Conflict("Solo una revisione in corso puo essere modificata.");
            }

            await WriteAtomicallyAsync(Path.Combine(RevisionDirectory(route.Directory, number), PreviewFileName), content);
            return ToRevisionSummary(route.Record.Id, route.Directory, revision);
        }
        finally
        {
            writeLock.Release();
        }
    }

    /// <inheritdoc />
    public async Task<RouteDetail> ChangeStatusAsync(
        string routeId,
        int number,
        StatusChangeRequest request,
        CancellationToken cancellationToken)
    {
        if (request.Target is not { } target || !Enum.IsDefined(target) || request.ExpectedVersion is not { } expectedVersion)
        {
            throw RouteOperationException.BadRequest("La richiesta di cambio stato non e valida.");
        }

        await writeLock.WaitAsync(cancellationToken);
        try
        {
            var route = await FindRouteAsync(routeId, cancellationToken);
            var revisions = await LoadRevisionsAsync(route.Directory, cancellationToken);
            var revision = revisions.FirstOrDefault(item => item.Number == number) ?? throw RouteOperationException.NotFound();
            EnsureVersion(revision, expectedVersion);

            var now = DateTimeOffset.UtcNow;
            Revision? superseded = null;
            switch (revision.Status, target)
            {
                case (RevisionStatus.InCorso, RevisionStatus.Completata):
                    if (revision.Holds.Any(hold => hold.PhysicalState == RouteValidation.Detached))
                    {
                        throw RouteOperationException.Conflict("Agganciare alla parete tutte le prese prima di completare la via.");
                    }

                    await EnsureHoldsAvailableAsync(route.Record, revision, cancellationToken);
                    break;
                case (RevisionStatus.Completata, RevisionStatus.InCorso):
                    break;
                case (RevisionStatus.Completata, RevisionStatus.Montata):
                    // Copre le vie completate prima dell'introduzione della regola.
                    await EnsureHoldsAvailableAsync(route.Record, revision, cancellationToken);
                    superseded = revisions.FirstOrDefault(item => item.Status == RevisionStatus.Montata && item.Number != number);
                    break;
                case (RevisionStatus.Montata, RevisionStatus.Smontata):
                    if (revisions.Any(IsOpen))
                    {
                        throw RouteOperationException.Conflict("La via ha una revisione aperta: eliminarla prima di smontare la via.");
                    }

                    break;
                default:
                    throw RouteOperationException.Conflict("Il passaggio di stato richiesto non e consentito.");
            }

            var replacements = new Dictionary<int, Revision>();
            if (superseded is not null)
            {
                // La vecchia montata e scritta per prima: un'interruzione non lascia mai due revisioni montate.
                var dismounted = WithStatus(superseded, RevisionStatus.Smontata, now) with { SupersededBy = number };
                await WriteJsonAsync(Path.Combine(RevisionDirectory(route.Directory, dismounted.Number), RevisionFileName), dismounted);
                replacements[dismounted.Number] = dismounted;
            }

            var changed = WithStatus(revision, target, now);
            await WriteJsonAsync(Path.Combine(RevisionDirectory(route.Directory, number), RevisionFileName), changed);
            replacements[number] = changed;

            var current = revisions.Select(item => replacements.GetValueOrDefault(item.Number, item)).ToArray();
            return BuildDetail(route.Record, route.Directory, current);
        }
        finally
        {
            writeLock.Release();
        }
    }

    /// <summary>Rilascia il lock delle scritture.</summary>
    public void Dispose() => writeLock.Dispose();

    private static bool IsOpen(Revision revision) => revision.Status is RevisionStatus.InCorso or RevisionStatus.Completata;

    private static bool WasMounted(Revision revision) =>
        revision.Status is RevisionStatus.Montata or RevisionStatus.Smontata
        || revision.StatusHistory.Any(change => change.Status is RevisionStatus.Montata or RevisionStatus.Smontata);

    private static Revision WithStatus(Revision revision, RevisionStatus status, DateTimeOffset now) => revision with
    {
        Status = status,
        Version = revision.Version + 1,
        UpdatedAt = now,
        StatusHistory = [.. revision.StatusHistory, new StatusChange(status, now)]
    };

    private static void EnsureVersion(Revision revision, int expectedVersion)
    {
        if (revision.Version != expectedVersion)
        {
            throw RouteOperationException.Conflict("La via e stata modificata nel frattempo: ricaricarla prima di continuare.");
        }
    }

    private static string NewId() => Guid.NewGuid().ToString("N");

    private string ZoneDirectory(string zoneId) => Path.Combine(zonesDirectory, zoneId);

    private string RouteDirectory(string zoneId, string routeId) =>
        Path.Combine(ZoneDirectory(zoneId), RoutesDirectoryName, routeId);

    private static string RevisionDirectory(string routeDirectory, int number) =>
        Path.Combine(routeDirectory, RevisionsDirectoryName, number.ToString(CultureInfo.InvariantCulture));

    /// <summary>Sottocartelle con nome conforme agli identificativi generati; le altre sono ignorate.</summary>
    private static IEnumerable<string> ChildIds(string directory) => Directory.Exists(directory)
        ? Directory.EnumerateDirectories(directory).Select(Path.GetFileName).OfType<string>().Where(RouteValidation.IsValidId)
        : [];

    private async Task<ZoneRecord> LoadZoneAsync(string zoneId, CancellationToken cancellationToken)
    {
        if (!RouteValidation.IsValidId(zoneId))
        {
            throw RouteOperationException.NotFound();
        }

        var zone = await ReadJsonAsync<ZoneRecord>(Path.Combine(ZoneDirectory(zoneId), ZoneFileName), cancellationToken);
        return zone ?? throw RouteOperationException.NotFound();
    }

    private sealed record LocatedRoute(RouteRecord Record, string Directory);

    private async Task<LocatedRoute> FindRouteAsync(string routeId, CancellationToken cancellationToken)
    {
        if (!RouteValidation.IsValidId(routeId))
        {
            throw RouteOperationException.NotFound();
        }

        foreach (var zoneId in ChildIds(zonesDirectory))
        {
            var directory = RouteDirectory(zoneId, routeId);
            var record = await ReadJsonAsync<RouteRecord>(Path.Combine(directory, RouteFileName), cancellationToken);
            if (record is not null)
            {
                return new LocatedRoute(record, directory);
            }
        }

        throw RouteOperationException.NotFound();
    }

    private async Task<IReadOnlyList<LocatedRoute>> LoadRoutesAsync(string zoneId, CancellationToken cancellationToken)
    {
        var routes = new List<LocatedRoute>();
        foreach (var routeId in ChildIds(Path.Combine(ZoneDirectory(zoneId), RoutesDirectoryName)))
        {
            var directory = RouteDirectory(zoneId, routeId);
            var record = await ReadJsonAsync<RouteRecord>(Path.Combine(directory, RouteFileName), cancellationToken);
            if (record is not null)
            {
                routes.Add(new LocatedRoute(record, directory));
            }
        }

        return routes.OrderBy(route => route.Record.CreatedAt).ThenBy(route => route.Record.Id, StringComparer.Ordinal).ToArray();
    }

    private int CountRoutes(string zoneId) => ChildIds(Path.Combine(ZoneDirectory(zoneId), RoutesDirectoryName))
        .Count(routeId => File.Exists(Path.Combine(RouteDirectory(zoneId, routeId), RouteFileName)));

    private async Task<IReadOnlyList<Revision>> LoadRevisionsAsync(string routeDirectory, CancellationToken cancellationToken)
    {
        var directory = Path.Combine(routeDirectory, RevisionsDirectoryName);
        var revisions = new List<Revision>();
        if (!Directory.Exists(directory))
        {
            return revisions;
        }

        foreach (var name in Directory.EnumerateDirectories(directory).Select(Path.GetFileName))
        {
            if (int.TryParse(name, NumberStyles.None, CultureInfo.InvariantCulture, out var number)
                && number > 0
                && number.ToString(CultureInfo.InvariantCulture) == name)
            {
                var revision = await ReadJsonAsync<Revision>(Path.Combine(directory, name!, RevisionFileName), cancellationToken);
                if (revision is not null)
                {
                    revisions.Add(revision);
                }
            }
        }

        return revisions.OrderBy(revision => revision.Number).ToArray();
    }

    private async Task<Revision> LoadRevisionAsync(string routeDirectory, int number, CancellationToken cancellationToken)
    {
        if (number < 1)
        {
            throw RouteOperationException.NotFound();
        }

        var revision = await ReadJsonAsync<Revision>(
            Path.Combine(RevisionDirectory(routeDirectory, number), RevisionFileName), cancellationToken);
        return revision ?? throw RouteOperationException.NotFound();
    }

    private ZoneResponse ToResponse(ZoneRecord zone)
    {
        var photo = FindPhoto(zone.Id);
        var photoUrl = photo is null ? null : $"/api/zones/{zone.Id}/photo?v={VersionTag(photo.Value.Path)}";
        return new ZoneResponse(zone.Id, zone.Name, zone.Description, photoUrl, CountRoutes(zone.Id), zone.CreatedAt, zone.UpdatedAt);
    }

    private (string Path, ImageFormat Format)? FindPhoto(string zoneId)
    {
        foreach (var format in ImageSignatures.All)
        {
            var path = Path.Combine(ZoneDirectory(zoneId), $"{PhotoBaseName}.{format.Extension}");
            if (File.Exists(path))
            {
                return (path, format);
            }
        }

        return null;
    }

    private static string VersionTag(string path) =>
        File.GetLastWriteTimeUtc(path).Ticks.ToString(CultureInfo.InvariantCulture);

    private static string? PreviewUrl(string routeId, string routeDirectory, int number)
    {
        var path = Path.Combine(RevisionDirectory(routeDirectory, number), PreviewFileName);
        return File.Exists(path) ? $"/api/routes/{routeId}/revisions/{number}/preview?v={VersionTag(path)}" : null;
    }

    private static RevisionSummary ToRevisionSummary(string routeId, string routeDirectory, Revision revision) => new(
        revision.Number,
        revision.Status,
        revision.Version,
        revision.Holds.Count,
        PreviewUrl(routeId, routeDirectory, revision.Number),
        revision.SupersededBy,
        revision.CreatedAt,
        revision.UpdatedAt,
        revision.StatusHistory);

    private static RouteDetail BuildDetail(RouteRecord route, string routeDirectory, IReadOnlyList<Revision> revisions)
    {
        // Stato effettivo: la montata se esiste, altrimenti l'ultima revisione.
        var determining = revisions.FirstOrDefault(item => item.Status == RevisionStatus.Montata) ?? revisions.LastOrDefault();
        var open = revisions.FirstOrDefault(IsOpen);
        var shown = open ?? determining;
        var updatedAt = revisions.Select(item => item.UpdatedAt).Append(route.UpdatedAt).Max();
        return new RouteDetail(
            route.Id,
            route.ZoneId,
            route.Name,
            route.Description,
            determining?.Status ?? RevisionStatus.InCorso,
            open is not null && open.Number != determining?.Number ? new OpenRevisionInfo(open.Number, open.Status) : null,
            determining?.Number ?? 0,
            shown is null ? null : PreviewUrl(route.Id, routeDirectory, shown.Number),
            shown?.Holds.Count ?? 0,
            route.CreatedAt,
            updatedAt,
            revisions.Select(item => ToRevisionSummary(route.Id, routeDirectory, item)).ToArray(),
            route.ChainNumber ?? string.Empty,
            route.HoldSetId);
    }

    private static RouteSummary ToSummary(RouteDetail detail) => new(
        detail.Id, detail.ZoneId, detail.Name, detail.Description, detail.Status, detail.OpenRevision,
        detail.CurrentRevision, detail.PreviewUrl, detail.HoldCount, detail.CreatedAt, detail.UpdatedAt, detail.ChainNumber,
        detail.HoldSetId);

    private async Task<T?> ReadJsonAsync<T>(string path, CancellationToken cancellationToken) where T : class
    {
        try
        {
            await using var stream = OpenShared(path);
            return await JsonSerializer.DeserializeAsync<T>(stream, JsonOptions, cancellationToken);
        }
        catch (Exception exception) when (exception is FileNotFoundException or DirectoryNotFoundException)
        {
            return null;
        }
        catch (JsonException exception)
        {
            logger.LogWarning(exception, "File dell'archivio vie non leggibile, ignorato: {RouteStorageFile}", path);
            return null;
        }
    }

    private static async Task<byte[]> ReadBytesAsync(string path, CancellationToken cancellationToken)
    {
        await using var stream = OpenShared(path);
        using var buffer = new MemoryStream();
        await stream.CopyToAsync(buffer, cancellationToken);
        return buffer.ToArray();
    }

    private static async Task<StoredImage> ReadImageAsync(string path, string contentType, CancellationToken cancellationToken)
    {
        try
        {
            var lastModified = new DateTimeOffset(File.GetLastWriteTimeUtc(path), TimeSpan.Zero);
            return new StoredImage(await ReadBytesAsync(path, cancellationToken), contentType, lastModified);
        }
        catch (Exception exception) when (exception is FileNotFoundException or DirectoryNotFoundException)
        {
            throw RouteOperationException.NotFound();
        }
    }

    /// <summary>Le letture condividono anche l'eliminazione, cosi non bloccano la sostituzione atomica di un file.</summary>
    private static FileStream OpenShared(string path) => new(
        path,
        FileMode.Open,
        FileAccess.Read,
        FileShare.ReadWrite | FileShare.Delete,
        bufferSize: 81920,
        useAsync: true);

    private static async Task WriteJsonAsync<T>(string path, T value) =>
        await WriteAtomicallyAsync(path, JsonSerializer.SerializeToUtf8Bytes(value, JsonOptions));

    /// <summary>
    /// Scrive su un file temporaneo e lo sostituisce al file finale solo a contenuto completo.
    /// </summary>
    private static async Task WriteAtomicallyAsync(string path, byte[] content)
    {
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        var temporaryPath = $"{path}.{Guid.NewGuid():N}.tmp";
        try
        {
            await using (var stream = new FileStream(
                temporaryPath,
                FileMode.CreateNew,
                FileAccess.Write,
                FileShare.None,
                bufferSize: 81920,
                useAsync: true))
            {
                await stream.WriteAsync(content);
            }

            // Su Windows la sostituzione puo fallire per un istante se un lettore esterno tiene aperto il file.
            for (var attempt = 0; ; attempt++)
            {
                try
                {
                    File.Move(temporaryPath, path, overwrite: true);
                    break;
                }
                catch (Exception exception) when (exception is IOException or UnauthorizedAccessException && attempt < 9)
                {
                    await Task.Delay(20);
                }
            }
        }
        finally
        {
            if (File.Exists(temporaryPath))
            {
                File.Delete(temporaryPath);
            }
        }
    }

    /// <summary>
    /// Rinomina la cartella con un nome non riconosciuto dall'archivio e poi la elimina:
    /// un'eliminazione interrotta non lascia dati parziali visibili.
    /// </summary>
    private void DeleteDirectory(string directory)
    {
        var tombstone = $"{directory}.deleted-{Guid.NewGuid():N}";
        Directory.Move(directory, tombstone);
        try
        {
            Directory.Delete(tombstone, recursive: true);
        }
        catch (Exception exception) when (exception is IOException or UnauthorizedAccessException)
        {
            logger.LogWarning(exception, "Cartella eliminata solo in parte, ignorata dall'archivio: {RouteStorageDirectory}", tombstone);
        }
    }
}
