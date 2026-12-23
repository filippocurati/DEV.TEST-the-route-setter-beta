using System.Text.RegularExpressions;
using TheRouteSetter.Api.Models;

namespace TheRouteSetter.Api.Services.Routes;

/// <summary>
/// Regole di validazione di identificativi, testi e contenuto delle revisioni.
/// </summary>
public static partial class RouteValidation
{
    /// <summary>Lunghezza massima del nome dopo il trim.</summary>
    public const int MaxNameLength = 80;

    /// <summary>Lunghezza massima della descrizione dopo il trim.</summary>
    public const int MaxDescriptionLength = 2000;

    /// <summary>Lunghezza massima del numero della catena dopo il trim.</summary>
    public const int MaxChainNumberLength = 20;

    /// <summary>Numero massimo di prese in una revisione.</summary>
    public const int MaxHolds = 500;

    /// <summary>Stato fisico di una presa non agganciata.</summary>
    public const string Detached = "detached";

    /// <summary>Stato fisico di una presa agganciata.</summary>
    public const string Attached = "attached";

    /// <summary>
    /// Verifica che l'identificativo sia un GUID in formato N minuscolo: unico controllo prima di ogni accesso a disco.
    /// </summary>
    public static bool IsValidId(string? id) => id is not null && IdPattern().IsMatch(id);

    /// <summary>
    /// Normalizza nome e descrizione, rifiutando valori fuori dai limiti.
    /// </summary>
    public static (string Name, string Description) NormalizeText(string? name, string? description)
    {
        var trimmedName = name?.Trim() ?? string.Empty;
        if (trimmedName.Length is 0 or > MaxNameLength)
        {
            throw RouteOperationException.BadRequest("Il nome e obbligatorio e puo contenere al massimo 80 caratteri.");
        }

        var trimmedDescription = description?.Trim() ?? string.Empty;
        if (trimmedDescription.Length > MaxDescriptionLength)
        {
            throw RouteOperationException.BadRequest("La descrizione puo contenere al massimo 2000 caratteri.");
        }

        return (trimmedName, trimmedDescription);
    }

    /// <summary>
    /// Normalizza il numero della catena, facoltativo: null diventa stringa vuota.
    /// </summary>
    public static string NormalizeChainNumber(string? chainNumber)
    {
        var trimmed = chainNumber?.Trim() ?? string.Empty;
        if (trimmed.Length > MaxChainNumberLength)
        {
            throw RouteOperationException.BadRequest("Il numero della catena puo contenere al massimo 20 caratteri.");
        }

        return trimmed;
    }

    /// <summary>
    /// Valida il contenuto ricevuto e lo converte nel modello salvato.
    /// </summary>
    public static (CameraPlacement? Camera, IReadOnlyList<HoldPlacement> Holds) ValidateContent(RevisionContentRequest request)
    {
        if (request.Holds is null)
        {
            throw Invalid();
        }

        if (request.Holds.Count > MaxHolds)
        {
            throw RouteOperationException.BadRequest("Una via puo contenere al massimo 500 prese.");
        }

        CameraPlacement? camera = null;
        if (request.Camera is not null)
        {
            camera = new CameraPlacement(Vector(request.Camera.Position, 3), Vector(request.Camera.Target, 3));
        }

        var seen = new HashSet<string>(StringComparer.Ordinal);
        var holds = new List<HoldPlacement>(request.Holds.Count);
        foreach (var hold in request.Holds)
        {
            if (hold is null || hold.HoldId is null || !HoldIdPattern().IsMatch(hold.HoldId))
            {
                throw Invalid();
            }

            if (!seen.Add(hold.HoldId))
            {
                throw RouteOperationException.BadRequest("Ogni presa puo comparire una sola volta nella via.");
            }

            if (hold.PhysicalState is not (Detached or Attached) || hold.TwistRadians is not { } twist || !double.IsFinite(twist))
            {
                throw Invalid();
            }

            holds.Add(new HoldPlacement(
                hold.HoldId,
                hold.PhysicalState,
                Vector(hold.Position, 3),
                Vector(hold.Rotation, 4),
                hold.AttachmentNormal is null ? null : Vector(hold.AttachmentNormal, 3),
                hold.ContactPoint is null ? null : Vector(hold.ContactPoint, 3),
                hold.ContactFeatureId,
                twist));
        }

        return (camera, holds);
    }

    /// <summary>Copia un vettore di lunghezza esatta con soli numeri finiti.</summary>
    private static double[] Vector(double[]? values, int length)
    {
        if (values is null || values.Length != length || values.Any(value => !double.IsFinite(value)))
        {
            throw Invalid();
        }

        return [.. values];
    }

    private static RouteOperationException Invalid() =>
        RouteOperationException.BadRequest("Il contenuto della via non e valido.");

    // \z invece di $: $ accetterebbe anche un "\n" finale.
    [GeneratedRegex(@"^[0-9a-f]{32}\z", RegexOptions.CultureInvariant)]
    private static partial Regex IdPattern();

    // Equivale a ^Hold\d+$ limitato alle cifre ASCII.
    [GeneratedRegex(@"^Hold[0-9]+\z", RegexOptions.CultureInvariant)]
    private static partial Regex HoldIdPattern();
}
