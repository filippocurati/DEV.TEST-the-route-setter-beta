namespace TheRouteSetter.Api.Services.Routes;

/// <summary>
/// Rifiuto previsto di un'operazione sull'anagrafica vie: stato HTTP e messaggio sicuro per l'utente.
/// </summary>
public sealed class RouteOperationException : Exception
{
    /// <summary>
    /// Crea il rifiuto con stato HTTP e messaggio in italiano privo di dettagli tecnici.
    /// </summary>
    public RouteOperationException(int statusCode, string? userMessage = null)
        : base(userMessage ?? $"HTTP {statusCode}")
    {
        StatusCode = statusCode;
        UserMessage = userMessage;
    }

    /// <summary>Stato HTTP da restituire.</summary>
    public int StatusCode { get; }

    /// <summary>Messaggio per l'utente; null usa il testo standard dello stato.</summary>
    public string? UserMessage { get; }

    /// <summary>Risorsa assente o identificativo non valido.</summary>
    public static RouteOperationException NotFound() => new(StatusCodes.Status404NotFound);

    /// <summary>Richiesta non valida con messaggio specifico.</summary>
    public static RouteOperationException BadRequest(string message) => new(StatusCodes.Status400BadRequest, message);

    /// <summary>Conflitto con lo stato corrente con messaggio specifico.</summary>
    public static RouteOperationException Conflict(string message) => new(StatusCodes.Status409Conflict, message);

    /// <summary>Contenuto oltre la dimensione consentita.</summary>
    public static RouteOperationException TooLarge() => new(StatusCodes.Status413PayloadTooLarge);
}
