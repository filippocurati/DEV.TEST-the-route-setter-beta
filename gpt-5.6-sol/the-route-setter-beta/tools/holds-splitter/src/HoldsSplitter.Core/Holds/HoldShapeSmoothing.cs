using System.Security.Cryptography;
using System.Text;

namespace HoldsSplitter.Core.Holds;

/// <summary>
/// Levigatura della presa (<c>shapeSmoothing</c> di <c>hold.json</c>): si applica subito, senza rifare la ricostruzione,
/// con lo stesso principio della levigatura della zona lucida (<c>recon.ply</c> non si riscrive, la forma levigata si
/// ricalcola da <c>recon.ply</c> + queste impostazioni in anteprima ed export). Vale anche con "prese lucide" spento, per
/// questo sta in <c>hold.json</c> e non in <c>zones.json</c>. Assente o livello 0 = nessuna levigatura (prese di prima).
/// I tratti sono in coordinate della presa: restano validi anche dopo "Rigenera la presa".
/// </summary>
public sealed class HoldShapeSmoothing
{
    /// <summary>Livello del potenziometro, 0–100 (0 = spenta); la scala in mm è <see cref="Smoothing.HoldSmoothing.ScaleMm"/>.</summary>
    public int Level { get; set; }

    /// <summary>Sensibilità del riconoscimento degli spigoli, 0–100.</summary>
    public int EdgeSensitivity { get; set; } = Smoothing.HoldSmoothing.DefaultEdgeSensitivity;

    /// <summary>Area facoltativa: tratti <c>leviga</c> e <c>proteggi</c> (id <c>m&lt;n&gt;</c>); vuoto = tutta la presa.</summary>
    public List<BrushStroke> Strokes { get; set; } = [];

    /// <summary>Numero del prossimo tratto (gli id non si riusano).</summary>
    public int NextStrokeNumber { get; set; } = 1;

    /// <summary>Data e ora dell'ultima modifica (UTC).</summary>
    public DateTimeOffset UpdatedAt { get; set; }

    /// <summary>Vero se la levigatura cambia la forma (livello oltre 0).</summary>
    [System.Text.Json.Serialization.JsonIgnore]
    public bool Active => Level > 0;

    /// <summary>Copia indipendente.</summary>
    public HoldShapeSmoothing Clone() => new()
    {
        Level = Level,
        EdgeSensitivity = EdgeSensitivity,
        Strokes = Strokes.Select(stroke => stroke.Clone()).ToList(),
        NextStrokeNumber = NextStrokeNumber,
        UpdatedAt = UpdatedAt,
    };

    /// <summary>
    /// Chiave della forma levigata (vuota se spenta): cambia con livello, sensibilità, tratti e quota della base. Entra
    /// nella chiave dell'aspetto (anteprima) solo se la levigatura è accesa, così le anteprime delle prese che non la
    /// usano restano valide.
    /// </summary>
    public string Key(double fixedBelowZMm)
    {
        if (!Active)
        {
            return string.Empty;
        }

        var text = new StringBuilder();
        text.Append(System.Globalization.CultureInfo.InvariantCulture, $"{Level};{EdgeSensitivity};{fixedBelowZMm:R}");
        foreach (var stroke in Strokes)
        {
            text.Append(System.Globalization.CultureInfo.InvariantCulture, $"|{stroke.Id}:{stroke.Kind}:{stroke.RadiusMm:R}");
            foreach (var point in stroke.Points)
            {
                text.Append(System.Globalization.CultureInfo.InvariantCulture, $":{point[0]:R},{point[1]:R},{point[2]:R}");
            }
        }

        return Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(text.ToString())), 0, 8).ToLowerInvariant();
    }
}
