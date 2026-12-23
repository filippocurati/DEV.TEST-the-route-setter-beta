using System.Buffers.Binary;
using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;
using TheRouteSetter.Api.Models;
using TheRouteSetter.Api.Services.Assets;

namespace TheRouteSetter.Api.Services.HoldSets;

/// <summary>
/// Regole condivise di validazione e naming dei set di prese, applicate prima di comporre qualsiasi percorso.
/// </summary>
public static partial class HoldSetRules
{
    /// <summary>Dimensione massima del modello GLB caricato: 50 MB.</summary>
    public const long MaxModelBytes = 50L * 1024 * 1024;

    /// <summary>Dimensione massima dell'anteprima PNG caricata: 5 MB.</summary>
    public const long MaxPreviewBytes = 5L * 1024 * 1024;

    /// <summary>Lunghezza massima della descrizione del set dopo il trim.</summary>
    public const int MaxDescriptionLength = 500;

    /// <summary>Lunghezza massima del nome di un set o di una presa dopo il trim.</summary>
    public const int MaxNameLength = 80;

    /// <summary>Lunghezza massima del nome base del modello salvato.</summary>
    private const int MaxModelNameLength = 100;

    private static ReadOnlySpan<byte> PngSignature => [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A];

    /// <summary>
    /// Verifica che l'identificativo del set rispetti il naming sicuro per le cartelle.
    /// </summary>
    public static bool IsValidSetId(string? setId) => setId is not null && SetIdPattern().IsMatch(setId);

    /// <summary>
    /// Verifica il naming Hold&lt;numero&gt; con numero rappresentabile, restituendo il numero.
    /// </summary>
    public static bool TryParseHoldId(string? holdId, out int number)
    {
        number = 0;
        if (holdId is null)
        {
            return false;
        }

        var match = FileSystemAssetCatalogService.HoldDirectoryName().Match(holdId);
        return match.Success
            && int.TryParse(match.Groups[1].Value, NumberStyles.None, CultureInfo.InvariantCulture, out number);
    }

    /// <summary>
    /// Chiave del job collider di una presa di un set, distinta dagli identificativi legacy Hold&lt;n&gt;.
    /// </summary>
    public static string JobKey(string setId, string holdId) => $"{setId}/{holdId}";

    /// <summary>
    /// Genera un nuovo identificativo di set nel formato set- seguito da 12 caratteri esadecimali.
    /// </summary>
    public static string NewSetId() => $"set-{Guid.NewGuid():N}"[..16];

    /// <summary>
    /// Valida e normalizza nome (trim, 1..80 caratteri), descrizione facoltativa (trim, 0..500, null come vuota)
    /// e colore (#RRGGBB maiuscolo).
    /// </summary>
    public static bool TryNormalize(HoldSetRequest? request, out string name, out string description, out string color)
    {
        description = request?.Description?.Trim() ?? string.Empty;
        color = request?.Color?.ToUpperInvariant() ?? string.Empty;
        return TryNormalizeName(request?.Name, out name)
            && description.Length <= MaxDescriptionLength
            && IsValidColor(color);
    }

    /// <summary>
    /// Valida e normalizza un nome obbligatorio di set o presa: trim, da 1 a 80 caratteri.
    /// </summary>
    public static bool TryNormalizeName(string? value, out string name)
    {
        name = value?.Trim() ?? string.Empty;
        return name.Length is >= 1 and <= MaxNameLength;
    }

    /// <summary>
    /// Valida e normalizza l'anagrafica modificabile di una presa: nome obbligatorio, tipologia e ancoraggio ammessi.
    /// </summary>
    public static bool TryNormalizeHoldDetails(HoldDetailsRequest? request, out string name, out string type, out string anchoring)
    {
        type = request?.Type ?? string.Empty;
        anchoring = request?.Anchoring ?? string.Empty;
        return TryNormalizeName(request?.Name, out name)
            && HoldCatalogOptions.IsValidType(type)
            && HoldCatalogOptions.IsValidAnchoring(anchoring);
    }

    /// <summary>
    /// Valida i campi testo dell'upload di una presa: tipologia e ancoraggio obbligatori; nome facoltativo
    /// (assente o vuoto: nome del file caricato senza estensione); colore facoltativo #RRGGBB maiuscolo.
    /// </summary>
    public static bool TryNormalizeUploadDetails(
        string? originalFileName,
        string? name,
        string? type,
        string? anchoring,
        string? color,
        out HoldDetails details)
    {
        details = null!;
        if (!HoldCatalogOptions.IsValidType(type) || !HoldCatalogOptions.IsValidAnchoring(anchoring))
        {
            return false;
        }

        string normalizedName;
        if (string.IsNullOrWhiteSpace(name))
        {
            normalizedName = DefaultHoldName(originalFileName);
        }
        else if (!TryNormalizeName(name, out normalizedName))
        {
            return false;
        }

        string? normalizedColor = null;
        if (!string.IsNullOrEmpty(color))
        {
            if (!IsValidColor(color))
            {
                return false;
            }

            normalizedColor = color.ToUpperInvariant();
        }

        details = new HoldDetails(normalizedName, type!, anchoring!, normalizedColor);
        return true;
    }

    /// <summary>
    /// Nome di display predefinito di una presa caricata: nome del file senza percorso ne estensione .glb,
    /// non sanificato ma privo di caratteri di controllo e limitato a 80 caratteri; fallback sul nome sanificato.
    /// </summary>
    public static string DefaultHoldName(string? originalFileName)
    {
        var name = (originalFileName ?? string.Empty).Split('/', '\\')[^1];
        if (name.EndsWith(".glb", StringComparison.OrdinalIgnoreCase))
        {
            name = name[..^4];
        }

        name = new string(name.Where(character => !char.IsControl(character)).ToArray()).Trim();
        if (name.Length > MaxNameLength)
        {
            name = name[..MaxNameLength].TrimEnd();
        }

        return name.Length > 0 ? name : SanitizeModelName(originalFileName);
    }

    /// <summary>
    /// Verifica il formato colore #RRGGBB.
    /// </summary>
    public static bool IsValidColor(string? color) => color is not null && ColorPattern().IsMatch(color);

    /// <summary>
    /// Ricava dal nome file caricato un nome base sicuro: solo nome, caratteri [A-Za-z0-9._-], fallback model.
    /// </summary>
    public static string SanitizeModelName(string? fileName)
    {
        // Solo l'ultimo segmento, qualunque separatore usi il client.
        var name = (fileName ?? string.Empty).Split('/', '\\')[^1];
        if (name.EndsWith(".glb", StringComparison.OrdinalIgnoreCase))
        {
            name = name[..^4];
        }

        var builder = new StringBuilder(name.Length);
        foreach (var character in name)
        {
            builder.Append(char.IsAsciiLetterOrDigit(character) || character is '-' or '_' or '.' ? character : '_');
        }

        var sanitized = builder.ToString().Trim('.', '_', '-');
        if (sanitized.Length > MaxModelNameLength)
        {
            sanitized = sanitized[..MaxModelNameLength].TrimEnd('.', '_', '-');
        }

        if (sanitized.Length == 0)
        {
            return "model";
        }

        // Un modello con prefisso PREV_ verrebbe scambiato per l'anteprima dalla discovery.
        return sanitized.StartsWith("PREV_", StringComparison.OrdinalIgnoreCase) ? $"hold-{sanitized}" : sanitized;
    }

    /// <summary>
    /// Verifica l'intestazione GLB: magic glTF nei primi 4 byte e versione 2 nei successivi 4 (little endian).
    /// </summary>
    public static async Task<bool> HasGlbHeaderAsync(Stream stream, CancellationToken cancellationToken)
    {
        var header = new byte[8];
        var read = await stream.ReadAtLeastAsync(header, header.Length, throwOnEndOfStream: false, cancellationToken);
        return read == header.Length
            && header.AsSpan(0, 4).SequenceEqual("glTF"u8)
            && BinaryPrimitives.ReadUInt32LittleEndian(header.AsSpan(4, 4)) == 2;
    }

    /// <summary>
    /// Verifica la firma PNG di 8 byte.
    /// </summary>
    public static async Task<bool> HasPngSignatureAsync(Stream stream, CancellationToken cancellationToken)
    {
        var header = new byte[PngSignature.Length];
        var read = await stream.ReadAtLeastAsync(header, header.Length, throwOnEndOfStream: false, cancellationToken);
        return read == header.Length && header.AsSpan().SequenceEqual(PngSignature);
    }

    /// <summary>Naming sicuro degli identificativi di set.</summary>
    [GeneratedRegex(@"\A[a-z0-9][a-z0-9-]{0,62}\z", RegexOptions.CultureInvariant)]
    private static partial Regex SetIdPattern();

    /// <summary>Colore esadecimale #RRGGBB.</summary>
    [GeneratedRegex(@"\A#[0-9a-fA-F]{6}\z", RegexOptions.CultureInvariant)]
    private static partial Regex ColorPattern();
}
