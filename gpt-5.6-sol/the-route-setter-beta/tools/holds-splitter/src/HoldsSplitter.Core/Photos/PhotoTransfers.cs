using System.Globalization;
using System.Numerics;
using System.Security.Cryptography;
using System.Text;
using HoldsSplitter.Core.Holds;
using HoldsSplitter.Core.Ply;
using HoldsSplitter.Core.Raster;
using HoldsSplitter.Core.Zones;

namespace HoldsSplitter.Core.Photos;

/// <summary>Tipi di riporto dalla foto.</summary>
public static class TransferKinds
{
    /// <summary>Zona grip o lucido sui triangoli sotto il contorno.</summary>
    public const string Zone = "zona";

    /// <summary>Colore campionato dalla foto.</summary>
    public const string Color = "colore";

    /// <summary>Forma (faccia piana o superficie curva): entra nei parametri di ricostruzione.</summary>
    public const string Shape = "forma";
}

/// <summary>Ambiti di un riporto di colore.</summary>
public static class ColorScopes
{
    /// <summary>Solo i triangoli sotto il contorno.</summary>
    public const string Selection = "selezione";

    /// <summary>Tutta la zona grip (materiale grip).</summary>
    public const string GripZone = "zonaGrip";

    /// <summary>Tutta la zona lucida (materiale lucido).</summary>
    public const string GlossyZone = "zonaLucida";

    /// <summary>Ambiti validi.</summary>
    public static readonly IReadOnlyList<string> All = [Selection, GripZone, GlossyZone];
}

/// <summary>
/// Contenuto di <c>holds/&lt;id&gt;/photo-transfers.json</c>: riporti di zona e di colore della presa, nell'ordine in
/// cui si applicano, con il risultato sulla ricostruzione attuale. Le forme stanno in <c>hold.json</c>
/// (<see cref="ReconstructionSettings.PhotoShapes"/>) ma condividono il contatore degli identificativi.
/// </summary>
public sealed class PhotoTransfersDocument
{
    /// <summary>Versione dello schema.</summary>
    public int SchemaVersion { get; set; } = 1;

    /// <summary>Numero del prossimo identificativo (<c>r1</c>, <c>r2</c>, …), condiviso con le forme.</summary>
    public int NextNumber { get; set; } = 1;

    /// <summary>
    /// Zone di partenza su cui si applicano i riporti di zona, per una ricostruzione: le zone salvate prima del primo
    /// riporto (o dopo l'ultima modifica a mano); etichette <c>null</c> = tutto grip.
    /// </summary>
    public ZonesBaseSnapshot? ZonesBase { get; set; }

    /// <summary>Riporti di zona e di colore, nell'ordine di applicazione.</summary>
    public List<PhotoTransfer> Transfers { get; set; } = [];
}

/// <summary>Zone di partenza dei riporti di zona.</summary>
public sealed class ZonesBaseSnapshot
{
    /// <summary>Impronta di <c>recon.ply</c> a cui si riferiscono le etichette.</summary>
    public string ReconFingerprint { get; set; } = string.Empty;

    /// <summary>Etichette (0 grip, 1 lucido) o <c>null</c> = tutto grip.</summary>
    public int[]? Labels { get; set; }
}

/// <summary>Un riporto di zona o di colore.</summary>
public sealed class PhotoTransfer
{
    /// <summary>Identificativo (<c>r&lt;n&gt;</c>).</summary>
    public string Id { get; set; } = string.Empty;

    /// <summary><c>zona</c> o <c>colore</c>.</summary>
    public string Kind { get; set; } = TransferKinds.Zone;

    /// <summary>Foto su cui è stato tracciato il contorno.</summary>
    public string PhotoId { get; set; } = string.Empty;

    /// <summary>Contorno: poligono in pixel della foto a piena risoluzione.</summary>
    public List<double[]> ContourPx { get; set; } = [];

    /// <summary>Per <c>zona</c>: <c>grip</c> o <c>lucido</c>.</summary>
    public string? Zone { get; set; }

    /// <summary>Per <c>colore</c>: <c>selezione</c>, <c>zonaGrip</c> o <c>zonaLucida</c>.</summary>
    public string? Scope { get; set; }

    /// <summary>Per <c>colore</c>: colore applicato, sRGB 0–255 (campionato o indicato dall'utente).</summary>
    public int[]? ColorSrgb { get; set; }

    /// <summary>Per <c>colore</c>: <c>foto</c> (campionato) o <c>utente</c> (indicato).</summary>
    public string? ColorSource { get; set; }

    /// <summary>Per <c>colore</c>: dettagli del campionamento (pixel usati, dispersione).</summary>
    public SampledColor? Sampled { get; set; }

    /// <summary>Coseno minimo per i triangoli radenti; <c>null</c> = predefinito del worker (0,26, circa 75°).</summary>
    public double? MinCos { get; set; }

    /// <summary>Camera della foto usata (copia: il riporto non cambia se la foto viene riallineata).</summary>
    public PhotoCamera Camera { get; set; } = new();

    /// <summary>Data e ora di creazione (UTC).</summary>
    public DateTimeOffset CreatedAt { get; set; }

    /// <summary>Risultato sulla ricostruzione indicata; non vale più se la presa è stata rigenerata.</summary>
    public TransferApplication? Result { get; set; }
}

/// <summary>Risultato di un riporto su una ricostruzione.</summary>
public sealed class TransferApplication
{
    /// <summary>Impronta di <c>recon.ply</c>.</summary>
    public string ReconFingerprint { get; set; } = string.Empty;

    /// <summary>Triangoli scelti (indici di <c>recon.ply</c> e di <c>view.glb</c>).</summary>
    public int[] Triangles { get; set; } = [];

    /// <summary>Numero di triangoli scelti.</summary>
    public int TriangleCount { get; set; }

    /// <summary>Area dei triangoli scelti, mm².</summary>
    public double AreaMm2 { get; set; }

    /// <summary>Triangoli con il baricentro dentro il contorno.</summary>
    public int InsideContour { get; set; }

    /// <summary>Scartati perché nascosti nella foto.</summary>
    public int HiddenTriangles { get; set; }

    /// <summary>Scartati perché troppo radenti.</summary>
    public int GrazingTriangles { get; set; }

    /// <summary>Avvisi.</summary>
    public List<string> Warnings { get; set; } = [];

    /// <summary>Data e ora del calcolo (UTC).</summary>
    public DateTimeOffset AppliedAt { get; set; }
}

/// <summary>Richiesta di un nuovo riporto (dall'API o dalla riga di comando).</summary>
public sealed class NewTransferRequest
{
    /// <summary>Foto.</summary>
    public string? PhotoId { get; set; }

    /// <summary><c>zona</c>, <c>colore</c> o <c>forma</c>.</summary>
    public string? Kind { get; set; }

    /// <summary>Contorno in pixel della foto a piena risoluzione (almeno 3 punti).</summary>
    public List<double[]>? ContourPx { get; set; }

    /// <summary>Per <c>zona</c>: <c>grip</c> o <c>lucido</c>.</summary>
    public string? Zone { get; set; }

    /// <summary>Per <c>colore</c>: ambito (predefinito <c>selezione</c>).</summary>
    public string? Scope { get; set; }

    /// <summary>Per <c>colore</c>: colore sRGB da usare al posto di quello campionato (facoltativo).</summary>
    public int[]? ColorSrgb { get; set; }

    /// <summary>Per <c>forma</c>: <c>piana</c> o <c>curva</c>.</summary>
    public string? Shape { get; set; }

    /// <summary>Per <c>forma</c>: margine dallo spigolo, mm (0–10, predefinito 1).</summary>
    public double? EdgeMarginMm { get; set; }

    /// <summary>Per <c>zona</c> e <c>colore</c>: coseno minimo dei triangoli (0,05–0,95), facoltativo.</summary>
    public double? MinCos { get; set; }
}

/// <summary>Esito dell'aggiunta di un riporto.</summary>
/// <param name="Transfer">Riporto di zona o colore, se di quel tipo.</param>
/// <param name="Shape">Forma, se di quel tipo (applicata da "Rigenera la presa").</param>
/// <param name="ZonesUpdated">Vero se <c>zones.json</c> è stato riscritto.</param>
public sealed record TransferAdded(PhotoTransfer? Transfer, PhotoShapeSetting? Shape, bool ZonesUpdated);

/// <summary>Esito di "riapplica i riporti dalla foto".</summary>
/// <param name="Applied">Riporti ricalcolati.</param>
/// <param name="Failed">Riporti non ricalcolati, con il motivo.</param>
/// <param name="ZonesUpdated">Vero se <c>zones.json</c> è stato riscritto.</param>
/// <param name="CamerasUpdated">Riporti (e forme) la cui camera è stata aggiornata dall'allineamento attuale della foto.</param>
/// <param name="Warnings">Avvisi.</param>
public sealed record TransferReapplyResult(IReadOnlyList<string> Applied, IReadOnlyList<string> Failed, bool ZonesUpdated, IReadOnlyList<string> CamerasUpdated, IReadOnlyList<string> Warnings);

/// <summary>Aspetto finale di una presa con i riporti di colore: materiali e materiale per triangolo.</summary>
/// <param name="Materials">Materiali (zona 0 grip, 1 lucido, ≥ 2 colori dalla foto su una selezione).</param>
/// <param name="TriangleMaterial">Per triangolo di <c>recon.ply</c>, la <see cref="ZoneMaterial.Zone"/> del suo materiale; <c>null</c> se c'è un solo materiale.</param>
/// <param name="ColorKey">Revisione dei riporti di colore usati (vuota se nessuno): entra nella chiave dell'anteprima.</param>
/// <param name="StaleColorTransfers">Riporti di colore su una selezione calcolati per una ricostruzione precedente (da riapplicare).</param>
/// <param name="IgnoredColorTransfers">Riporti di colore senza effetto (ad esempio zona lucida senza zone in uso).</param>
public sealed record PhotoAppearance(
    IReadOnlyList<ZoneMaterial> Materials, int[]? TriangleMaterial, string ColorKey,
    IReadOnlyList<string> StaleColorTransfers, IReadOnlyList<string> IgnoredColorTransfers);

/// <summary>
/// Riporti dalla foto di una presa: zona e colore (subito, calcolati dal worker sulla ricostruzione attuale) e forma
/// (nei parametri di ricostruzione, applicata da "Rigenera la presa").
/// </summary>
public static class PhotoTransfers
{
    /// <summary>Nome del file nella cartella della presa.</summary>
    public const string FileName = "photo-transfers.json";

    /// <summary>Punti massimi di un contorno.</summary>
    public const int MaxContourPoints = 5000;

    /// <summary>Riporti massimi per presa (zona, colore e forma insieme).</summary>
    public const int MaxTransfers = 100;

    private static readonly Dictionary<string, SemaphoreSlim> Locks = new(StringComparer.OrdinalIgnoreCase);

    /// <summary>Legge i riporti (documento vuoto se il file manca).</summary>
    public static PhotoTransfersDocument Read(string holdDirectory) =>
        JsonFiles.ReadIfExists<PhotoTransfersDocument>(Path.Combine(holdDirectory, FileName)) ?? new PhotoTransfersDocument();

    /// <summary>Scrive i riporti.</summary>
    public static void Save(string holdDirectory, PhotoTransfersDocument document) =>
        JsonFiles.WriteAtomic(Path.Combine(holdDirectory, FileName), document);

    /// <summary>Vero se il risultato del riporto vale per la ricostruzione indicata.</summary>
    public static bool IsCurrent(PhotoTransfer transfer, string? reconFingerprint) =>
        reconFingerprint is not null && transfer.Result is { } result && result.ReconFingerprint == reconFingerprint &&
        result.Triangles.Length == result.TriangleCount;

    /// <summary>
    /// Vero se il riporto va riapplicato sulla ricostruzione indicata: zona e colore su una selezione calcolati su
    /// un'altra ricostruzione. Un colore su una zona vale comunque (non dipende dai triangoli).
    /// </summary>
    public static bool NeedsReapply(PhotoTransfer transfer, string? reconFingerprint) =>
        !IsCurrent(transfer, reconFingerprint) &&
        !(transfer.Kind == TransferKinds.Color && transfer.Scope != ColorScopes.Selection && transfer.Result is not null);

    /// <summary>Controlla un contorno: almeno 3 punti finiti, al più <see cref="MaxContourPoints"/>, dentro la foto (con 1 px di tolleranza).</summary>
    public static List<double[]> ValidateContour(IReadOnlyList<double[]>? contour, int width, int height)
    {
        if (contour is null || contour.Count < 3)
        {
            throw new ArgumentException("Il contorno deve avere almeno 3 punti [u, v] in pixel della foto a piena risoluzione.");
        }

        if (contour.Count > MaxContourPoints)
        {
            throw new ArgumentException($"Il contorno ha troppi punti (al più {MaxContourPoints}).");
        }

        var result = new List<double[]>();
        foreach (var point in contour)
        {
            if (point is not { Length: 2 } || point.Any(value => !double.IsFinite(value)))
            {
                throw new ArgumentException("Ogni punto del contorno deve essere [u, v] numerico.");
            }

            if (point[0] < -1 || point[1] < -1 || point[0] > width || point[1] > height)
            {
                throw new ArgumentException($"Il punto ({point[0]:0.#}, {point[1]:0.#}) del contorno è fuori dalla foto ({width}×{height}).");
            }

            result.Add([Math.Round(point[0], 2), Math.Round(point[1], 2)]);
        }

        var area = 0.0;
        for (var k = 0; k < result.Count; k++)
        {
            var a = result[k];
            var b = result[(k + 1) % result.Count];
            area += a[0] * b[1] - b[0] * a[1];
        }

        if (Math.Abs(area) / 2 < 4)
        {
            throw new ArgumentException("Il contorno racchiude un'area nulla.");
        }

        return result;
    }

    /// <summary>
    /// Aggiunge un riporto. Zona e colore sono calcolati subito sulla ricostruzione attuale (il worker sceglie i
    /// triangoli visibili sotto il contorno e campiona il colore); la zona riscrive <c>zones.json</c> (origine
    /// <c>foto</c>). La forma entra nei parametri di ricostruzione (messa a punto da applicare con "Rigenera la presa").
    /// <see cref="ArgumentException"/> per valori non validi (422), <see cref="InvalidOperationException"/> per uno stato
    /// che non lo permette (409), <see cref="KeyNotFoundException"/> per una foto inesistente.
    /// </summary>
    public static async Task<TransferAdded> AddAsync(
        string sessionDirectory, string holdDirectory, NewTransferRequest request, bool glossyEnabled, IPhotoWorker worker, CancellationToken cancellationToken)
    {
        var kind = request.Kind ?? throw new ArgumentException("Indica il tipo del riporto: 'zona', 'colore' o 'forma'.");
        if (kind is not (TransferKinds.Zone or TransferKinds.Color or TransferKinds.Shape))
        {
            throw new ArgumentException("Tipo del riporto non valido: 'zona', 'colore' o 'forma'.");
        }

        if (string.IsNullOrWhiteSpace(request.PhotoId))
        {
            throw new ArgumentException("Indica la foto (photoId).");
        }

        var photos = PhotoStore.Read(sessionDirectory);
        var photo = PhotoStore.Find(photos, request.PhotoId) ?? throw new KeyNotFoundException($"Foto {request.PhotoId} inesistente.");
        var camera = PhotoStore.RequireAlignedCamera(sessionDirectory, photos, photo.Id).Clone();
        var contour = ValidateContour(request.ContourPx, photo.Width, photo.Height);
        if (request.MinCos is { } minCos && (!double.IsFinite(minCos) || minCos < 0.05 || minCos > 0.95))
        {
            throw new ArgumentException("minCos deve essere tra 0,05 e 0,95.");
        }

        var holdPath = Path.Combine(holdDirectory, HoldDocument.FileNames.Hold);
        var total = Read(holdDirectory).Transfers.Count + (JsonFiles.ReadIfExists<HoldDocument>(holdPath)?.Reconstruction.PhotoShapesOrEmpty.Count ?? 0);
        if (total >= MaxTransfers)
        {
            throw new ArgumentException($"Al più {MaxTransfers} riporti per presa.");
        }

        if (kind == TransferKinds.Shape)
        {
            var shape = request.Shape ?? PhotoShapeSetting.ShapeFlat;
            if (!PhotoShapeSetting.Shapes.Contains(shape))
            {
                throw new ArgumentException("Forma non valida: 'piana' (faccia piana) o 'curva' (superficie liscia curva).");
            }

            var margin = request.EdgeMarginMm ?? PhotoShapeSetting.DefaultEdgeMarginMm;
            if (!double.IsFinite(margin) || margin < 0 || margin > PhotoShapeSetting.MaxEdgeMarginMm)
            {
                throw new ArgumentException(string.Format(ItalianNumbers.Format, "Il margine dallo spigolo deve essere tra 0 e {0:0} mm.", PhotoShapeSetting.MaxEdgeMarginMm));
            }

            var gate = Lock(holdDirectory);
            await gate.WaitAsync(cancellationToken).ConfigureAwait(false);
            try
            {
                var document = Read(holdDirectory);
                var setting = new PhotoShapeSetting
                {
                    Id = NewId(document),
                    PhotoId = photo.Id,
                    ContourPx = contour,
                    Shape = shape,
                    EdgeMarginMm = Math.Round(margin, 2),
                    Camera = camera,
                    CreatedAt = DateTimeOffset.UtcNow,
                };
                var hold = JsonFiles.Read<HoldDocument>(holdPath);
                hold.Reconstruction.PhotoShapes ??= [];
                hold.Reconstruction.PhotoShapes.Add(setting);
                Save(holdDirectory, document);
                JsonFiles.WriteAtomic(holdPath, hold);
                return new TransferAdded(null, setting, false);
            }
            finally
            {
                gate.Release();
            }
        }

        var transfer = new PhotoTransfer
        {
            Kind = kind,
            PhotoId = photo.Id,
            ContourPx = contour,
            Camera = camera,
            MinCos = request.MinCos,
            CreatedAt = DateTimeOffset.UtcNow,
        };
        if (kind == TransferKinds.Zone)
        {
            if (request.Zone is not ("grip" or "lucido"))
            {
                throw new ArgumentException("Zona non valida: 'grip' o 'lucido'.");
            }

            if (!glossyEnabled)
            {
                throw new InvalidOperationException("Le prese lucide non sono attive in questa sessione: attivale nelle impostazioni della sessione per usare le zone.");
            }

            transfer.Zone = request.Zone;
        }
        else
        {
            var scope = request.Scope ?? ColorScopes.Selection;
            if (!ColorScopes.All.Contains(scope))
            {
                throw new ArgumentException("Ambito del colore non valido: 'selezione', 'zonaGrip' o 'zonaLucida'.");
            }

            if (request.ColorSrgb is { } color && (color.Length != 3 || color.Any(value => value is < 0 or > 255)))
            {
                throw new ArgumentException("Il colore deve essere [r, g, b] con valori tra 0 e 255.");
            }

            transfer.Scope = scope;
        }

        var fingerprint = HoldZones.ReconFingerprint(holdDirectory)
            ?? throw new InvalidOperationException("La presa non è ricostruita: i riporti di zona e di colore lavorano sulla mesh ricostruita.");
        var output = (await RunWorkerAsync(sessionDirectory, holdDirectory, [transfer], kind == TransferKinds.Color, photos, worker, cancellationToken).ConfigureAwait(false))[0];
        if (!output.Ok)
        {
            throw new ArgumentException($"Riporto non calcolabile: {output.Error}");
        }

        if (output.TriangleCount == 0 && (kind == TransferKinds.Zone || transfer.Scope == ColorScopes.Selection))
        {
            throw new ArgumentException("Nessun triangolo visibile della presa sotto il contorno (fuori dalla presa, nascosto o troppo radente).");
        }

        transfer.Result = ToApplication(output, fingerprint);
        if (kind == TransferKinds.Color)
        {
            transfer.Sampled = output.Color;
            if (request.ColorSrgb is { } chosen)
            {
                transfer.ColorSrgb = [.. chosen];
                transfer.ColorSource = "utente";
            }
            else
            {
                transfer.ColorSrgb = output.Color?.Srgb ?? throw new ArgumentException("Colore non campionabile dalla foto sotto il contorno.");
                transfer.ColorSource = "foto";
            }
        }

        var lockGate = Lock(holdDirectory);
        await lockGate.WaitAsync(cancellationToken).ConfigureAwait(false);
        try
        {
            if (HoldZones.ReconFingerprint(holdDirectory) != fingerprint)
            {
                throw new InvalidOperationException("La presa è stata ricostruita durante il calcolo del riporto: riprova.");
            }

            var document = Read(holdDirectory);
            transfer.Id = NewId(document);
            document.Transfers.Add(transfer);
            var zonesUpdated = kind == TransferKinds.Zone && ApplyZones(holdDirectory, document, fingerprint, ZonesBaseChoice.Auto);
            Save(holdDirectory, document);
            return new TransferAdded(transfer, null, zonesUpdated);
        }
        finally
        {
            lockGate.Release();
        }
    }

    /// <summary>
    /// Elimina un riporto. Una forma esce dai parametri di ricostruzione (messa a punto da applicare); un riporto di zona
    /// riscrive le zone (zone di partenza più i riporti rimasti) solo se le zone attuali sono quelle dei riporti
    /// (origine <c>foto</c>): zone ritoccate a mano dopo restano come sono. Falso se il riporto non c'era.
    /// </summary>
    public static async Task<(bool Found, bool ZonesUpdated)> DeleteAsync(string holdDirectory, string transferId, bool glossyEnabled, CancellationToken cancellationToken = default)
    {
        var gate = Lock(holdDirectory);
        await gate.WaitAsync(cancellationToken).ConfigureAwait(false);
        try
        {
            var holdPath = Path.Combine(holdDirectory, HoldDocument.FileNames.Hold);
            var hold = JsonFiles.Read<HoldDocument>(holdPath);
            var shape = hold.Reconstruction.PhotoShapesOrEmpty.FirstOrDefault(item => string.Equals(item.Id, transferId, StringComparison.OrdinalIgnoreCase));
            if (shape is not null)
            {
                hold.Reconstruction.PhotoShapes!.Remove(shape);
                if (hold.Reconstruction.PhotoShapes.Count == 0)
                {
                    hold.Reconstruction.PhotoShapes = null;
                }

                JsonFiles.WriteAtomic(holdPath, hold);
                return (true, false);
            }

            var document = Read(holdDirectory);
            var transfer = document.Transfers.FirstOrDefault(item => string.Equals(item.Id, transferId, StringComparison.OrdinalIgnoreCase));
            if (transfer is null)
            {
                return (false, false);
            }

            document.Transfers.Remove(transfer);
            var zonesUpdated = false;
            if (transfer.Kind == TransferKinds.Zone && glossyEnabled)
            {
                var zones = HoldZones.Read(holdDirectory);
                if (zones.State == ZonesState.Valid && zones.Document!.Source == HoldZones.Sources.Photo)
                {
                    zonesUpdated = ApplyZones(holdDirectory, document, zones.ReconFingerprint!, ZonesBaseChoice.Auto);
                }
            }

            Save(holdDirectory, document);
            return (true, zonesUpdated);
        }
        finally
        {
            gate.Release();
        }
    }

    /// <summary>Zone di partenza per "riapplica".</summary>
    public enum ZonesBaseChoice
    {
        /// <summary>
        /// Le zone attuali se valide e non dei riporti (ritoccate a mano o proposta salvata), altrimenti quelle registrate
        /// per questa ricostruzione; se la ricostruzione è cambiata e prima la partenza non era "tutto grip", la proposta
        /// automatica sulla ricostruzione attuale; altrimenti tutto grip.
        /// </summary>
        Auto,

        /// <summary>Tutto grip.</summary>
        Grip,

        /// <summary>La proposta automatica delle zone sulla ricostruzione attuale.</summary>
        Proposal,
    }

    /// <summary>
    /// "Riapplica i riporti dalla foto": ricalcola triangoli (e zone) di tutti i riporti di zona e colore sulla
    /// ricostruzione attuale, dai contorni salvati. Con <paramref name="updateCameras"/> la camera di ogni riporto (e
    /// di ogni forma, che diventa una messa a punto) è presa dall'allineamento attuale della foto, se allineata.
    /// </summary>
    public static async Task<TransferReapplyResult> ReapplyAsync(
        string sessionDirectory, string holdDirectory, bool updateCameras, ZonesBaseChoice zonesBase, bool glossyEnabled, IPhotoWorker worker,
        CancellationToken cancellationToken)
    {
        var fingerprint = HoldZones.ReconFingerprint(holdDirectory)
            ?? throw new InvalidOperationException("La presa non è ricostruita: i riporti di zona e di colore lavorano sulla mesh ricostruita.");
        var photos = PhotoStore.Read(sessionDirectory);
        var panel = PhotoStore.PanelFingerprint(sessionDirectory);
        var document = Read(holdDirectory);
        var camerasUpdated = new List<string>();
        var warnings = new List<string>();
        if (updateCameras)
        {
            foreach (var transfer in document.Transfers)
            {
                if (PhotoStore.Find(photos, transfer.PhotoId) is { } entry && PhotoStore.Describe(entry, panel).Aligned && !entry.Camera!.SameAs(transfer.Camera))
                {
                    transfer.Camera = entry.Camera.Clone();
                    camerasUpdated.Add(transfer.Id);
                }
            }
        }

        var outputs = document.Transfers.Count == 0
            ? []
            : await RunWorkerAsync(sessionDirectory, holdDirectory, document.Transfers, false, photos, worker, cancellationToken).ConfigureAwait(false);
        var applied = new List<string>();
        var failed = new List<string>();
        var gate = Lock(holdDirectory);
        await gate.WaitAsync(cancellationToken).ConfigureAwait(false);
        try
        {
            if (HoldZones.ReconFingerprint(holdDirectory) != fingerprint)
            {
                throw new InvalidOperationException("La presa è stata ricostruita durante il calcolo dei riporti: riprova.");
            }

            var current = Read(holdDirectory);
            foreach (var transfer in current.Transfers)
            {
                var index = document.Transfers.FindIndex(item => item.Id == transfer.Id);
                if (index < 0)
                {
                    continue;
                }

                var output = outputs[index];
                transfer.Camera = document.Transfers[index].Camera;
                if (output.Ok && (output.TriangleCount > 0 || (transfer.Kind == TransferKinds.Color && transfer.Scope != ColorScopes.Selection)))
                {
                    transfer.Result = ToApplication(output, fingerprint);
                    applied.Add(transfer.Id);
                }
                else
                {
                    transfer.Result = null;
                    failed.Add($"{transfer.Id}: {output.Error ?? "nessun triangolo visibile sotto il contorno"}");
                }
            }

            var zonesUpdated = false;
            if (current.Transfers.Any(transfer => transfer.Kind == TransferKinds.Zone))
            {
                if (glossyEnabled)
                {
                    zonesUpdated = ApplyZones(holdDirectory, current, fingerprint, zonesBase);
                }
                else
                {
                    warnings.Add("prese lucide non attive nella sessione: i riporti di zona sono ricalcolati ma le zone non sono riscritte");
                }
            }

            Save(holdDirectory, current);

            if (updateCameras)
            {
                var holdPath = Path.Combine(holdDirectory, HoldDocument.FileNames.Hold);
                var hold = JsonFiles.Read<HoldDocument>(holdPath);
                var changed = false;
                foreach (var shape in hold.Reconstruction.PhotoShapesOrEmpty)
                {
                    if (PhotoStore.Find(photos, shape.PhotoId) is { } entry && PhotoStore.Describe(entry, panel).Aligned && !entry.Camera!.SameAs(shape.Camera))
                    {
                        shape.Camera = entry.Camera.Clone();
                        camerasUpdated.Add(shape.Id);
                        changed = true;
                    }
                }

                if (changed)
                {
                    JsonFiles.WriteAtomic(holdPath, hold);
                    warnings.Add("camere delle forme aggiornate: servono \"Rigenera la presa\"");
                }
            }

            return new TransferReapplyResult(applied, failed, zonesUpdated, camerasUpdated, warnings);
        }
        finally
        {
            gate.Release();
        }
    }

    /// <summary>
    /// Aspetto finale con i riporti di colore. <paramref name="zoneLabels"/> sono le etichette delle zone in uso
    /// (<c>null</c> = finitura unica). I riporti con ambito <c>zonaGrip</c>/<c>zonaLucida</c> cambiano il colore del
    /// materiale di quella zona; quelli su una selezione aggiungono un materiale (stessa rugosità della zona sotto) per i
    /// loro triangoli. I successivi prevalgono. Il colore dalla foto è usato così com'è (il lucido non è scurito).
    /// </summary>
    public static PhotoAppearance Appearance(string holdDirectory, PlyMesh mesh, IReadOnlyList<int>? zoneLabels, Vector3 meanColorLinear, string? reconFingerprint)
    {
        var baseMaterials = HoldZones.Materials(mesh, zoneLabels, meanColorLinear).ToList();
        var document = File.Exists(Path.Combine(holdDirectory, FileName)) ? Read(holdDirectory) : null;
        var colors = document?.Transfers.Where(transfer => transfer.Kind == TransferKinds.Color && transfer.ColorSrgb is { Length: 3 }).ToList() ?? [];
        if (colors.Count == 0)
        {
            return new PhotoAppearance(baseMaterials, null, string.Empty, [], []);
        }

        var stale = new List<string>();
        var ignored = new List<string>();
        var labels = zoneLabels is null ? new int[mesh.TriangleCount] : zoneLabels.ToArray();
        var baseOf = (int[])labels.Clone();
        var extra = new Dictionary<int, ZoneMaterial>();
        var key = new StringBuilder();
        key.Append(reconFingerprint).Append('|');
        for (var k = 0; k < colors.Count; k++)
        {
            var transfer = colors[k];
            var linear = new Vector4(
                ColorSpace.SrgbByteToLinear((byte)transfer.ColorSrgb![0]),
                ColorSpace.SrgbByteToLinear((byte)transfer.ColorSrgb[1]),
                ColorSpace.SrgbByteToLinear((byte)transfer.ColorSrgb[2]), 1);
            key.Append(transfer.Id).Append(':').Append(transfer.Scope).Append(':').Append(string.Join(",", transfer.ColorSrgb)).Append(';');
            switch (transfer.Scope)
            {
                case ColorScopes.GripZone:
                case ColorScopes.GlossyZone:
                {
                    var zone = transfer.Scope == ColorScopes.GripZone ? 0 : 1;
                    var index = baseMaterials.FindIndex(material => material.Zone == zone);
                    if (index < 0)
                    {
                        ignored.Add(transfer.Id);
                        continue;
                    }

                    baseMaterials[index] = baseMaterials[index] with { BaseColorLinear = linear };
                    break;
                }

                default:
                {
                    if (!IsCurrent(transfer, reconFingerprint) || transfer.Result!.Triangles.Any(t => t < 0 || t >= labels.Length))
                    {
                        stale.Add(transfer.Id);
                        continue;
                    }

                    foreach (var t in transfer.Result!.Triangles)
                    {
                        var zone = baseOf[t];
                        var id = 2 + (2 * k) + zone;
                        if (!extra.ContainsKey(id))
                        {
                            extra[id] = new ZoneMaterial(id, $"{(zone == 1 ? "lucido" : "grip")}-foto-{transfer.Id}", linear,
                                zone == 1 ? HoldZones.GlossyRoughness : HoldZones.GripRoughness);
                        }

                        labels[t] = id;
                    }

                    key.Append(Convert.ToHexString(SHA256.HashData(Encoding.ASCII.GetBytes(string.Join(",", transfer.Result.Triangles))), 0, 6)).Append(';');
                    break;
                }
            }
        }

        var used = new HashSet<int>(labels);
        var materials = baseMaterials.Where(material => used.Contains(material.Zone)).ToList();
        if (materials.Count == 0)
        {
            materials.Add(baseMaterials[0]);
        }

        materials.AddRange(extra.Values.Where(material => used.Contains(material.Zone)).OrderBy(material => material.Zone));
        var colorKey = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(key.ToString())), 0, 8).ToLowerInvariant();
        var perTriangle = materials.Count > 1 || zoneLabels is not null ? labels : null;
        return new PhotoAppearance(materials, perTriangle, colorKey, stale, ignored);
    }

    /// <summary>
    /// Chiave dell'aspetto finale (anteprima ed export): zone in uso più i riporti di colore più la levigatura della presa
    /// (<see cref="Smoothing.SmoothingPanel.AppearanceSuffix"/>). Senza riporti di colore e senza levigatura della presa è
    /// <see cref="HoldZones.AppearanceKey"/> (le anteprime già generate restano valide).
    /// </summary>
    public static string AppearanceKey(string holdDirectory, bool glossyEnabled) =>
        ColorAppearanceKey(holdDirectory, glossyEnabled) + Smoothing.SmoothingPanel.AppearanceSuffix(holdDirectory);

    private static string ColorAppearanceKey(string holdDirectory, bool glossyEnabled)
    {
        var zonesKey = HoldZones.AppearanceKey(holdDirectory, glossyEnabled);
        var path = Path.Combine(holdDirectory, FileName);
        if (!File.Exists(path) || !File.Exists(Path.Combine(holdDirectory, HoldDocument.FileNames.Recon)))
        {
            return zonesKey;
        }

        var document = Read(holdDirectory);
        if (!document.Transfers.Any(transfer => transfer.Kind == TransferKinds.Color))
        {
            return zonesKey;
        }

        var (appearance, _) = FinalAppearance(holdDirectory, glossyEnabled);
        return appearance.ColorKey.Length == 0 ? zonesKey : $"{zonesKey}|foto:{appearance.ColorKey}";
    }

    /// <summary>
    /// Aspetto finale della presa ricostruita: zone in uso (prese lucide attive e zone valide) e riporti di colore.
    /// Restituisce anche le etichette delle zone usate (<c>null</c> = nessuna).
    /// </summary>
    public static (PhotoAppearance Appearance, int[]? ZoneLabels) FinalAppearance(string holdDirectory, bool glossyEnabled, PlyMesh? mesh = null)
    {
        mesh ??= PlyReader.Read(Path.Combine(holdDirectory, HoldDocument.FileNames.Recon));
        var hold = JsonFiles.Read<HoldDocument>(Path.Combine(holdDirectory, HoldDocument.FileNames.Hold));
        var metrics = JsonFiles.ReadIfExists<Reconstruction.ReconstructionMetrics>(Path.Combine(holdDirectory, HoldDocument.FileNames.Metrics));
        var zones = glossyEnabled ? HoldZones.Read(holdDirectory) : null;
        var labels = zones?.State == ZonesState.Valid ? zones.Document!.Labels : null;
        var fingerprint = HoldZones.ReconFingerprint(holdDirectory);
        return (Appearance(holdDirectory, mesh, labels, HoldZones.MeanColorLinear(metrics, hold), fingerprint), labels);
    }

    /// <summary>Riporti di colore su una selezione da riapplicare (ricostruzione cambiata): bloccano l'export della presa.</summary>
    public static IReadOnlyList<string> StaleSelectionColors(string holdDirectory)
    {
        if (!File.Exists(Path.Combine(holdDirectory, FileName)))
        {
            return [];
        }

        var fingerprint = HoldZones.ReconFingerprint(holdDirectory);
        return Read(holdDirectory).Transfers
            .Where(transfer => transfer.Kind == TransferKinds.Color && transfer.Scope == ColorScopes.Selection && !IsCurrent(transfer, fingerprint))
            .Select(transfer => transfer.Id)
            .ToList();
    }

    /// <summary>
    /// Riscrive le zone: zone di partenza più i riporti di zona validi per la ricostruzione, nell'ordine. Le zone di
    /// partenza sono le zone attuali se valide e non dei riporti (ritoccate a mano o proposta salvata), altrimenti
    /// quelle registrate per questa ricostruzione, altrimenti tutto grip (o la scelta indicata). Senza riporti di zona
    /// validi le zone tornano quelle di partenza (eliminate se di partenza era tutto grip senza zone).
    /// </summary>
    private static bool ApplyZones(string holdDirectory, PhotoTransfersDocument document, string fingerprint, ZonesBaseChoice choice)
    {
        var zones = HoldZones.Read(holdDirectory);
        int[]? baseLabels;
        switch (choice)
        {
            case ZonesBaseChoice.Grip:
                baseLabels = null;
                break;
            case ZonesBaseChoice.Proposal:
                baseLabels = HoldZones.Propose(holdDirectory).Labels;
                break;
            default:
                if (zones.State == ZonesState.Valid && zones.Document!.Source != HoldZones.Sources.Photo)
                {
                    baseLabels = zones.Document.Labels;
                }
                else if (document.ZonesBase is { } snapshot && snapshot.ReconFingerprint == fingerprint)
                {
                    baseLabels = snapshot.Labels;
                }
                else if (document.ZonesBase is { Labels: not null })
                {
                    // Ricostruzione cambiata e le zone di partenza di prima non erano "tutto grip": le etichette vecchie
                    // non valgono sui triangoli nuovi, quindi si riparte dalla proposta automatica (se riesce).
                    baseLabels = HoldZones.Propose(holdDirectory).Labels;
                }
                else
                {
                    baseLabels = null;
                }

                break;
        }

        document.ZonesBase = new ZonesBaseSnapshot { ReconFingerprint = fingerprint, Labels = baseLabels };
        var zoneTransfers = document.Transfers.Where(transfer => transfer.Kind == TransferKinds.Zone && IsCurrent(transfer, fingerprint)).ToList();
        var smoothing = zones.Document?.GlossySmoothingIterations ?? 0;
        var strength = zones.Document?.GlossySmoothingStrength;
        if (zoneTransfers.Count == 0)
        {
            if (baseLabels is null)
            {
                return HoldZones.Delete(holdDirectory);
            }

            HoldZones.Save(holdDirectory, fingerprint, baseLabels, HoldZones.Sources.Manual, smoothing, strength);
            return true;
        }

        var mesh = PlyReader.Read(Path.Combine(holdDirectory, HoldDocument.FileNames.Recon));
        var labels = baseLabels is { } existing && existing.Length == mesh.TriangleCount ? (int[])existing.Clone() : new int[mesh.TriangleCount];
        foreach (var transfer in zoneTransfers)
        {
            var value = transfer.Zone == "lucido" ? 1 : 0;
            foreach (var t in transfer.Result!.Triangles)
            {
                if (t >= 0 && t < labels.Length)
                {
                    labels[t] = value;
                }
            }
        }

        HoldZones.Save(holdDirectory, fingerprint, labels, HoldZones.Sources.Photo, smoothing, strength);
        return true;
    }

    private static async Task<List<TransferRunOutput>> RunWorkerAsync(
        string sessionDirectory, string holdDirectory, IReadOnlyList<PhotoTransfer> transfers, bool sampleColor, PhotosDocument photos, IPhotoWorker worker,
        CancellationToken cancellationToken)
    {
        var request = new TransferRunRequest
        {
            SessionDirectory = Path.GetFullPath(sessionDirectory),
            HoldDirectory = Path.GetFullPath(holdDirectory),
            MeshFile = HoldDocument.FileNames.Recon,
            Transfers = transfers.Select((transfer, index) => new TransferRunItem
            {
                Id = string.IsNullOrEmpty(transfer.Id) ? $"nuovo-{index}" : transfer.Id,
                Camera = transfer.Camera,
                ContourPx = transfer.ContourPx,
                MinCos = transfer.MinCos,
                SampleColor = sampleColor,
                PhotoPath = sampleColor && PhotoStore.Find(photos, transfer.PhotoId) is { } entry ? Path.GetFullPath(PhotoStore.OriginalPath(sessionDirectory, entry)) : null,
            }).ToList(),
        };
        var result = await worker.TransferAsync(request, cancellationToken).ConfigureAwait(false);
        if (result.Transfers.Count != transfers.Count)
        {
            throw new PhotoWorkerException("Il worker non ha restituito un esito per ogni riporto.");
        }

        var mesh = PlyReader.Read(Path.Combine(holdDirectory, HoldDocument.FileNames.Recon));
        foreach (var output in result.Transfers)
        {
            if (output.Triangles.Any(t => t < 0 || t >= mesh.TriangleCount) || output.Triangles.Length != output.TriangleCount)
            {
                throw new PhotoWorkerException("Il worker ha restituito triangoli non validi per la ricostruzione attuale.");
            }
        }

        return result.Transfers;
    }

    private static TransferApplication ToApplication(TransferRunOutput output, string fingerprint) => new()
    {
        ReconFingerprint = fingerprint,
        Triangles = output.Triangles,
        TriangleCount = output.TriangleCount,
        AreaMm2 = output.AreaMm2,
        InsideContour = output.InsideContour,
        HiddenTriangles = output.HiddenTriangles,
        GrazingTriangles = output.GrazingTriangles,
        Warnings = output.Warnings,
        AppliedAt = DateTimeOffset.UtcNow,
    };

    private static string NewId(PhotoTransfersDocument document)
    {
        var id = $"r{document.NextNumber.ToString(CultureInfo.InvariantCulture)}";
        document.NextNumber++;
        return id;
    }

    private static SemaphoreSlim Lock(string holdDirectory)
    {
        var key = Path.GetFullPath(holdDirectory);
        lock (Locks)
        {
            if (!Locks.TryGetValue(key, out var gate))
            {
                gate = new SemaphoreSlim(1, 1);
                Locks[key] = gate;
            }

            return gate;
        }
    }
}
