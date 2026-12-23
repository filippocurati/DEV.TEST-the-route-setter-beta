namespace TheRouteSetter.Api.Services.Routes;

/// <summary>
/// Formato immagine riconosciuto dai magic byte.
/// </summary>
/// <param name="Extension">Estensione del file salvato, senza punto.</param>
/// <param name="ContentType">Tipo MIME servito.</param>
public sealed record ImageFormat(string Extension, string ContentType);

/// <summary>
/// Riconosce JPEG, PNG e WebP dal contenuto, ignorando il Content-Type dichiarato.
/// </summary>
public static class ImageSignatures
{
    /// <summary>JPEG.</summary>
    public static readonly ImageFormat Jpeg = new("jpg", "image/jpeg");

    /// <summary>PNG.</summary>
    public static readonly ImageFormat Png = new("png", "image/png");

    /// <summary>WebP.</summary>
    public static readonly ImageFormat Webp = new("webp", "image/webp");

    /// <summary>Formati ammessi, nell'ordine di riconoscimento.</summary>
    public static IReadOnlyList<ImageFormat> All { get; } = [Jpeg, Png, Webp];

    /// <summary>
    /// Restituisce il formato riconosciuto oppure null.
    /// </summary>
    public static ImageFormat? Detect(ReadOnlySpan<byte> content)
    {
        if (content.Length >= 3 && content[0] == 0xFF && content[1] == 0xD8 && content[2] == 0xFF)
        {
            return Jpeg;
        }

        if (content.StartsWith(new byte[] { 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A }))
        {
            return Png;
        }

        if (content.Length >= 12 && content[..4].SequenceEqual("RIFF"u8) && content.Slice(8, 4).SequenceEqual("WEBP"u8))
        {
            return Webp;
        }

        return null;
    }
}
