using System.Collections.Concurrent;
using System.Numerics;
using System.Security.Cryptography;
using HoldsSplitter.Core.Holds;
using HoldsSplitter.Core.Ply;
using HoldsSplitter.Core.Reconstruction;
using HoldsSplitter.Core.Raster;

namespace HoldsSplitter.Core.Zones;

/// <summary>
/// Contenuto di <c>holds/&lt;id&gt;/zones.json</c> (§6.9): un'etichetta per triangolo della mesh ricostruita
/// (0 = grip, 1 = lucido), nell'ordine dei triangoli di <c>recon.ply</c>, con l'impronta di <c>recon.ply</c>.
/// </summary>
public sealed class ZonesDocument
{
    /// <summary>Versione dello schema.</summary>
    public int SchemaVersion { get; set; } = 1;

    /// <summary>Impronta SHA-256 di <c>recon.ply</c> a cui si riferiscono le etichette.</summary>
    public string ReconFingerprint { get; set; } = string.Empty;

    /// <summary>Numero di triangoli di <c>recon.ply</c>.</summary>
    public int TriangleCount { get; set; }

    /// <summary>Etichetta per triangolo: 0 = grip, 1 = lucido.</summary>
    public int[] Labels { get; set; } = [];

    /// <summary>Origine: <c>proposta</c> (proposta automatica salvata senza ritocchi), <c>manuale</c> o <c>foto</c> (riporti di zona dalla foto).</summary>
    public string Source { get; set; } = HoldZones.Sources.Manual;

    /// <summary>Revisione: cambia a ogni salvataggio con etichette diverse; rende obsoleta l'anteprima.</summary>
    public string Revision { get; set; } = string.Empty;

    /// <summary>Quota dell'area della mesh nella zona lucida.</summary>
    public double GlossyFraction { get; set; }

    /// <summary>
    /// Passate di levigatura della zona lucida (0 = nessuna, fino a <see cref="ZoneSmoothing.MaxIterations"/>), applicate
    /// da export e anteprima senza riscrivere <c>recon.ply</c> (vedi <see cref="ZoneSmoothing"/>).
    /// </summary>
    public int GlossySmoothingIterations { get; set; }

    /// <summary>Intensità della levigatura: <c>normale</c> (Taubin) o <c>forte</c> (laplaciano), vedi <see cref="ZoneSmoothing.Strengths"/>.</summary>
    public string GlossySmoothingStrength { get; set; } = ZoneSmoothing.Strengths.Normal;

    /// <summary>Data e ora del salvataggio (UTC).</summary>
    public DateTimeOffset UpdatedAt { get; set; }
}

/// <summary>Stato delle zone di una presa rispetto alla ricostruzione attuale.</summary>
public enum ZonesState
{
    /// <summary>Nessuna zona salvata: finitura unica.</summary>
    None,

    /// <summary>Zone salvate per la ricostruzione attuale.</summary>
    Valid,

    /// <summary>Zone salvate per una ricostruzione precedente: non più valide.</summary>
    Stale,
}

/// <summary>
/// Stato letto delle zone.
/// </summary>
/// <param name="State">Stato rispetto a <c>recon.ply</c>.</param>
/// <param name="Document">Documento salvato, se c'è.</param>
/// <param name="ReconFingerprint">Impronta della ricostruzione attuale; <c>null</c> se la presa non è ricostruita.</param>
public sealed record ZonesStatus(ZonesState State, ZonesDocument? Document, string? ReconFingerprint);

/// <summary>Materiale di una primitiva esportata (§5.3).</summary>
/// <param name="Zone">0 = grip, 1 = lucido.</param>
/// <param name="Name">Nome del materiale nel GLB.</param>
/// <param name="BaseColorLinear">Colore del materiale in lineare (<c>baseColorFactor</c>).</param>
/// <param name="Roughness"><c>roughnessFactor</c>.</param>
public sealed record ZoneMaterial(int Zone, string Name, Vector4 BaseColorLinear, float Roughness);

/// <summary>
/// Zone grip e lucido di una presa (§6.9): lettura, salvataggio, proposta automatica, materiali dell'export.
/// </summary>
public static class HoldZones
{
    /// <summary>Nome del file delle zone nella cartella della presa.</summary>
    public const string FileName = "zones.json";

    /// <summary>Rugosità del materiale grip (§5.3).</summary>
    public const float GripRoughness = 0.9f;

    /// <summary>Rugosità del materiale lucido (§5.3).</summary>
    public const float GlossyRoughness = 0.25f;

    /// <summary>Fattore del colore del materiale lucido (§5.3).</summary>
    public const float GlossyColorFactor = 0.85f;

    /// <summary>Origini del documento delle zone.</summary>
    public static class Sources
    {
        /// <summary>Proposta automatica salvata senza modifiche.</summary>
        public const string Proposal = "proposta";

        /// <summary>Zone corrette o disegnate dall'utente.</summary>
        public const string Manual = "manuale";

        /// <summary>Zone scritte dai riporti di zona dalla foto (zone di partenza più i riporti, vedi <see cref="Photos.PhotoTransfers"/>).</summary>
        public const string Photo = "foto";
    }

    private static readonly ConcurrentDictionary<string, (long Length, DateTime WriteTime, string Hash)> FingerprintCache = new(StringComparer.OrdinalIgnoreCase);

    /// <summary>
    /// Impronta SHA-256 di <c>recon.ply</c> (esadecimale minuscolo), oppure <c>null</c> se non c'è. Il calcolo è tenuto
    /// in memoria finché dimensione e data del file non cambiano.
    /// </summary>
    public static string? ReconFingerprint(string holdDirectory)
    {
        var path = Path.GetFullPath(Path.Combine(holdDirectory, HoldDocument.FileNames.Recon));
        var info = new FileInfo(path);
        if (!info.Exists)
        {
            return null;
        }

        if (FingerprintCache.TryGetValue(path, out var cached) && cached.Length == info.Length && cached.WriteTime == info.LastWriteTimeUtc)
        {
            return cached.Hash;
        }

        var hash = Convert.ToHexString(SHA256.HashData(SafeFile.ReadAllBytesShared(path))).ToLowerInvariant();
        FingerprintCache[path] = (info.Length, info.LastWriteTimeUtc, hash);
        return hash;
    }

    /// <summary>Legge le zone salvate e le confronta con la ricostruzione attuale.</summary>
    public static ZonesStatus Read(string holdDirectory)
    {
        var fingerprint = ReconFingerprint(holdDirectory);
        ZonesDocument? document;
        try
        {
            document = JsonFiles.ReadIfExists<ZonesDocument>(Path.Combine(holdDirectory, FileName));
        }
        catch (InvalidDataException)
        {
            document = null;
        }

        if (document is null)
        {
            return new ZonesStatus(ZonesState.None, null, fingerprint);
        }

        var valid = fingerprint is not null && document.ReconFingerprint == fingerprint && document.Labels.Length == document.TriangleCount;
        return new ZonesStatus(valid ? ZonesState.Valid : ZonesState.Stale, document, fingerprint);
    }

    /// <summary>
    /// Salva le zone. Solleva <see cref="InvalidOperationException"/> se la presa non è ricostruita o se la ricostruzione
    /// è cambiata (impronta diversa da <paramref name="reconFingerprint"/>), <see cref="ArgumentException"/> se le
    /// etichette non sono una per triangolo con valori 0 o 1 o se le passate di levigatura della zona lucida
    /// (<paramref name="glossySmoothingIterations"/>) non sono tra 0 e 100 o l'intensità
    /// (<paramref name="glossySmoothingStrength"/>, nulla = <c>normale</c>) non è <c>normale</c> o <c>forte</c>.
    /// </summary>
    public static ZonesDocument Save(
        string holdDirectory, string? reconFingerprint, IReadOnlyList<int>? labels, string? source = null, int glossySmoothingIterations = 0,
        string? glossySmoothingStrength = null)
    {
        if (glossySmoothingIterations is < 0 or > ZoneSmoothing.MaxIterations)
        {
            throw new ArgumentException($"Levigatura della zona lucida: indica un numero intero di passate tra 0 e {ZoneSmoothing.MaxIterations}.");
        }

        var strength = glossySmoothingStrength ?? ZoneSmoothing.Strengths.Normal;
        if (!ZoneSmoothing.Strengths.IsValid(strength))
        {
            throw new ArgumentException("Intensità della levigatura: 'normale' o 'forte'.");
        }

        var current = ReconFingerprint(holdDirectory)
            ?? throw new InvalidOperationException("La presa non è ricostruita: le zone si disegnano sulla mesh ricostruita.");
        if (string.IsNullOrEmpty(reconFingerprint) || !string.Equals(reconFingerprint, current, StringComparison.OrdinalIgnoreCase))
        {
            throw new InvalidOperationException("La presa è stata ricostruita dopo l'apertura delle zone: ricarica la presa e rifai le zone.");
        }

        var mesh = PlyReader.Read(Path.Combine(holdDirectory, HoldDocument.FileNames.Recon));
        if (labels is null || labels.Count != mesh.TriangleCount)
        {
            throw new ArgumentException($"Servono {mesh.TriangleCount} etichette, una per triangolo della mesh ricostruita (ricevute {labels?.Count ?? 0}).");
        }

        if (labels.Any(label => label is not (0 or 1)))
        {
            throw new ArgumentException("Le etichette delle zone devono valere 0 (grip) o 1 (lucido).");
        }

        var values = labels.ToArray();
        var document = new ZonesDocument
        {
            ReconFingerprint = current,
            TriangleCount = mesh.TriangleCount,
            Labels = values,
            Source = source is Sources.Proposal or Sources.Photo ? source : Sources.Manual,
            Revision = Revision(current, values, glossySmoothingIterations, strength),
            GlossyFraction = Math.Round(ZoneMeshTools.AreaFractions(mesh.Positions, mesh.Triangles, values)[1], 4),
            GlossySmoothingIterations = glossySmoothingIterations,
            GlossySmoothingStrength = strength,
            UpdatedAt = DateTimeOffset.UtcNow,
        };
        JsonFiles.WriteAtomic(Path.Combine(holdDirectory, FileName), document);
        return document;
    }

    /// <summary>Elimina le zone salvate: la presa torna a finitura unica. Vero se c'era un file.</summary>
    public static bool Delete(string holdDirectory)
    {
        var path = Path.Combine(holdDirectory, FileName);
        if (!File.Exists(path))
        {
            return false;
        }

        File.Delete(path);
        return true;
    }

    /// <summary>Proposta automatica sulla ricostruzione attuale (non salvata).</summary>
    public static ZoneProposal Propose(string holdDirectory, ZoneProposalOptions? options = null)
    {
        var path = Path.Combine(holdDirectory, HoldDocument.FileNames.Recon);
        if (!File.Exists(path))
        {
            throw new InvalidOperationException("La presa non è ricostruita: la proposta delle zone lavora sulla mesh ricostruita.");
        }

        return ZoneProposer.Propose(PlyReader.Read(path), options);
    }

    /// <summary>
    /// Chiave delle zone usate per l'aspetto finale (anteprima ed export): vuota se le zone non si usano (prese lucide
    /// disattivate o zone assenti o non valide), altrimenti la revisione delle zone. L'anteprima vale solo per la chiave
    /// con cui è stata generata.
    /// </summary>
    public static string AppearanceKey(string holdDirectory, bool glossyEnabled)
    {
        if (!glossyEnabled)
        {
            return string.Empty;
        }

        var status = Read(holdDirectory);
        return status.State == ZonesState.Valid ? $"zone:{status.Document!.Revision}" : string.Empty;
    }

    /// <summary>
    /// Materiali dell'export (§5.3, §6.10) per le etichette indicate: uno per ogni zona presente, nell'ordine grip,
    /// lucido. Ciascuno ha il colore medio della propria zona (regola del worker); il lucido è moltiplicato per 0,85.
    /// Con una sola zona il colore è quello medio della presa (<paramref name="meanColorLinear"/>), come per la
    /// finitura unica. Senza etichette: un materiale grip con il colore medio.
    /// </summary>
    public static IReadOnlyList<ZoneMaterial> Materials(PlyMesh mesh, IReadOnlyList<int>? labels, Vector3 meanColorLinear)
    {
        var hasGrip = labels is null || labels.Any(label => label == 0);
        var hasGlossy = labels is not null && labels.Any(label => label == 1);
        var means = hasGrip && hasGlossy ? ZoneMeshTools.ZoneMeanColors(mesh, labels!) : new Vector3?[2];
        var result = new List<ZoneMaterial>();
        if (hasGrip)
        {
            result.Add(new ZoneMaterial(0, "grip", new Vector4(means[0] ?? meanColorLinear, 1), GripRoughness));
        }

        if (hasGlossy)
        {
            result.Add(new ZoneMaterial(1, "lucido", new Vector4((means[1] ?? meanColorLinear) * GlossyColorFactor, 1), GlossyRoughness));
        }

        return result;
    }

    /// <summary>Colore medio lineare della presa da <c>metrics.json</c>, oppure dal colore della regione.</summary>
    public static Vector3 MeanColorLinear(ReconstructionMetrics? metrics, HoldDocument hold) =>
        metrics?.MeanColorLinear is { Length: 3 } linear
            ? new Vector3((float)linear[0], (float)linear[1], (float)linear[2])
            : new Vector3(
                ColorSpace.SrgbByteToLinear((byte)hold.MeanColorSrgb[0]),
                ColorSpace.SrgbByteToLinear((byte)hold.MeanColorSrgb[1]),
                ColorSpace.SrgbByteToLinear((byte)hold.MeanColorSrgb[2]));

    /// <summary>
    /// Mesh dell'aspetto finale (export e anteprima): <c>recon.ply</c> con la zona lucida levigata secondo le zone
    /// salvate; <paramref name="mesh"/> stessa senza levigatura.
    /// </summary>
    public static PlyMesh FinalMesh(PlyMesh mesh, ZonesDocument document) =>
        document.GlossySmoothingIterations > 0 && document.Labels.Length == mesh.TriangleCount
            ? ZoneSmoothing.Smooth(mesh, document.Labels, document.GlossySmoothingIterations, document.GlossySmoothingStrength == ZoneSmoothing.Strengths.Strong)
            : mesh;

    private static string Revision(string fingerprint, int[] labels, int smoothing, string strength)
    {
        var bytes = new byte[labels.Length];
        for (var t = 0; t < labels.Length; t++)
        {
            bytes[t] = (byte)labels[t];
        }

        // Senza levigatura la revisione resta quella delle versioni precedenti (anteprime già generate ancora valide).
        var text = strength == ZoneSmoothing.Strengths.Strong ? $"|levigatura:{smoothing}:forte" : $"|levigatura:{smoothing}";
        byte[] extra = smoothing > 0 ? [.. System.Text.Encoding.ASCII.GetBytes(text)] : [];
        var hash = SHA256.HashData([.. Convert.FromHexString(fingerprint), .. bytes, .. extra]);
        return Convert.ToHexString(hash, 0, 8).ToLowerInvariant();
    }
}
