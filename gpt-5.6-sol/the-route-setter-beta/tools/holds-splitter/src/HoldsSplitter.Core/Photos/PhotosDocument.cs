using System.Text.Json;

namespace HoldsSplitter.Core.Photos;

/// <summary>
/// Contenuto di <c>photos/photos.json</c> della sessione: le foto del pannello, con stato e camera dell'allineamento.
/// </summary>
public sealed class PhotosDocument
{
    /// <summary>Versione dello schema.</summary>
    public int SchemaVersion { get; set; } = 1;

    /// <summary>Numero del prossimo identificativo (<c>p1</c>, <c>p2</c>, …): gli identificativi non vengono riusati.</summary>
    public int NextNumber { get; set; } = 1;

    /// <summary>Foto, nell'ordine di aggiunta.</summary>
    public List<PhotoEntry> Photos { get; set; } = [];
}

/// <summary>Stati di una foto.</summary>
public static class PhotoStatuses
{
    /// <summary>Aggiunta, non ancora allineata.</summary>
    public const string NotAligned = "nonAllineata";

    /// <summary>Allineata: camera e posa disponibili.</summary>
    public const string Aligned = "allineata";

    /// <summary>Allineamento non riuscito (<see cref="PhotoEntry.Message"/> dice perché).</summary>
    public const string Failed = "fallita";
}

/// <summary>Metodi di allineamento.</summary>
public static class PhotoMethods
{
    /// <summary>Automatico.</summary>
    public const string Auto = "auto";

    /// <summary>Da punti indicati dall'utente, poi affinato automaticamente.</summary>
    public const string Manual = "manuale";
}

/// <summary>Una foto del pannello.</summary>
public sealed class PhotoEntry
{
    /// <summary>Identificativo (<c>p1</c>, <c>p2</c>, …).</summary>
    public string Id { get; set; } = string.Empty;

    /// <summary>Nome del file originale nella cartella <c>photos/</c> (<c>&lt;id&gt;.jpg</c> o <c>.png</c>).</summary>
    public string FileName { get; set; } = string.Empty;

    /// <summary>Nome del file caricato dall'utente.</summary>
    public string OriginalName { get; set; } = string.Empty;

    /// <summary>Dimensione del file originale, byte.</summary>
    public long SizeBytes { get; set; }

    /// <summary>Larghezza a piena risoluzione (dopo l'orientamento EXIF), pixel.</summary>
    public int Width { get; set; }

    /// <summary>Altezza a piena risoluzione (dopo l'orientamento EXIF), pixel.</summary>
    public int Height { get; set; }

    /// <summary>Nome dell'anteprima ridotta (JPEG, lato lungo 1600) nella cartella <c>photos/</c>.</summary>
    public string PreviewFileName { get; set; } = string.Empty;

    /// <summary>Larghezza dell'anteprima, pixel.</summary>
    public int PreviewWidth { get; set; }

    /// <summary>Altezza dell'anteprima, pixel.</summary>
    public int PreviewHeight { get; set; }

    /// <summary>Stato: <see cref="PhotoStatuses"/>.</summary>
    public string Status { get; set; } = PhotoStatuses.NotAligned;

    /// <summary>Metodo dell'ultimo allineamento (<see cref="PhotoMethods"/>); <c>null</c> se mai allineata.</summary>
    public string? Method { get; set; }

    /// <summary>Esito leggibile dell'ultimo allineamento (motivo del fallimento o metodo usato).</summary>
    public string? Message { get; set; }

    /// <summary>Camera (intrinseci, distorsione, posa nel riferimento del pannello in mm); solo se allineata.</summary>
    public PhotoCamera? Camera { get; set; }

    /// <summary>
    /// Impronta di <c>analysis/panel.json</c> con cui è stata allineata: se l'analisi cambia la camera non vale più
    /// (la foto torna "non allineata" finché non viene riallineata).
    /// </summary>
    public string? PanelFingerprint { get; set; }

    /// <summary>Qualità misurata dell'allineamento; solo se allineata.</summary>
    public PhotoAlignmentQuality? Quality { get; set; }

    /// <summary>Punti dell'ultimo allineamento manuale (conservati anche se l'allineamento è poi fallito).</summary>
    public List<PhotoManualPoint> ManualPoints { get; set; } = [];

    /// <summary>Focale in pixel dall'EXIF (iniziale per l'allineamento); <c>null</c> se l'EXIF non la indica.</summary>
    public double? FocalPx { get; set; }

    /// <summary>Da dove viene <see cref="FocalPx"/>.</summary>
    public string? FocalSource { get; set; }

    /// <summary>Dati EXIF utili (marca, modello, focale, data…), come letti dal worker.</summary>
    public Dictionary<string, JsonElement>? Exif { get; set; }

    /// <summary>Data e ora di aggiunta (UTC).</summary>
    public DateTimeOffset AddedAt { get; set; }

    /// <summary>Data e ora dell'ultimo allineamento, riuscito o no (UTC).</summary>
    public DateTimeOffset? AlignedAt { get; set; }

    /// <summary>
    /// Gruppo della camera: foto con la stessa macchina, lo stesso obiettivo e la stessa focale condividono gli
    /// intrinseci nell'affinamento comune.
    /// </summary>
    public string CameraGroup()
    {
        string Text(string key) => Exif is not null && Exif.TryGetValue(key, out var value) && value.ValueKind is JsonValueKind.String or JsonValueKind.Number
            ? value.ToString()
            : string.Empty;
        return string.Join("|", Text("make"), Text("model"), Text("lensModel"), Text("focalLengthMm"), $"{Math.Max(Width, Height)}x{Math.Min(Width, Height)}");
    }
}

/// <summary>Coppia di punti dell'allineamento manuale.</summary>
public sealed class PhotoManualPoint
{
    /// <summary>Pixel della foto a piena risoluzione (u, v).</summary>
    public double[] PhotoPx { get; set; } = new double[2];

    /// <summary>Punto del pannello (x, y) in mm; la quota viene dal raster.</summary>
    public double[] PanelMm { get; set; } = new double[2];
}

/// <summary>Qualità di un allineamento, misurata sui punti esclusi dalla stima (20%).</summary>
public sealed class PhotoAlignmentQuality
{
    /// <summary>Errore di riproiezione mediano, pixel della foto a piena risoluzione.</summary>
    public double ReprojectionErrorPx { get; set; }

    /// <summary>Errore di riproiezione al 90° percentile, pixel.</summary>
    public double ReprojectionErrorP90Px { get; set; }

    /// <summary>Errore mediano riportato sul pannello, mm.</summary>
    public double ErrorMm { get; set; }

    /// <summary>Errore al 90° percentile riportato sul pannello, mm.</summary>
    public double ErrorP90Mm { get; set; }

    /// <summary>Corrispondenze foto ↔ modello usate.</summary>
    public int Correspondences { get; set; }

    /// <summary>Punti esclusi dalla stima e usati per misurare l'errore.</summary>
    public int TestPoints { get; set; }

    /// <summary>Vero se l'errore è misurato sugli stessi punti della stima (troppo pochi per escluderne).</summary>
    public bool MeasuredOnFitPoints { get; set; }

    /// <summary>Millimetri sul pannello per pixel della foto (al centro della presa media).</summary>
    public double MmPerPx { get; set; }

    /// <summary>Inclinazione della vista rispetto alla normale del pannello, gradi.</summary>
    public double ViewTiltDeg { get; set; }

    /// <summary>Come sono stati stimati gli intrinseci.</summary>
    public string? Intrinsics { get; set; }

    /// <summary>Come è stata trovata la posa (foto dall'alto, foto già allineate, punti manuali).</summary>
    public string? Via { get; set; }
}
