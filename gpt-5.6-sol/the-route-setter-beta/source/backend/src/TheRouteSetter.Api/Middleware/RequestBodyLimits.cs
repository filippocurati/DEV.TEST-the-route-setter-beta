using TheRouteSetter.Api.Services.Routes;

namespace TheRouteSetter.Api.Middleware;

/// <summary>
/// Limiti del corpo controllati sul Content-Length prima del model binding.
/// </summary>
public static class RequestBodyLimits
{
    /// <summary>Limite di POST /api/logs.</summary>
    public const int LogsBytes = 32768;

    /// <summary>
    /// Restituisce il limite dell'endpoint richiesto, o null se vale quello predefinito del server.
    /// </summary>
    public static long? For(HttpRequest request)
    {
        if (HttpMethods.IsPost(request.Method) && request.Path.Equals("/api/logs", StringComparison.OrdinalIgnoreCase))
        {
            return LogsBytes;
        }

        if (!HttpMethods.IsPut(request.Method) || request.Path.Value is not { } path)
        {
            return null;
        }

        var segments = path.Split('/', StringSplitOptions.RemoveEmptyEntries);
        if (segments is [var prefix, var zones, _, var photo]
            && prefix.Equals("api", StringComparison.OrdinalIgnoreCase)
            && zones.Equals("zones", StringComparison.OrdinalIgnoreCase)
            && photo.Equals("photo", StringComparison.OrdinalIgnoreCase))
        {
            return FileSystemRouteStore.MaxPhotoBytes;
        }

        if (segments is [var api, var routes, _, var revisions, _, var preview]
            && api.Equals("api", StringComparison.OrdinalIgnoreCase)
            && routes.Equals("routes", StringComparison.OrdinalIgnoreCase)
            && revisions.Equals("revisions", StringComparison.OrdinalIgnoreCase)
            && preview.Equals("preview", StringComparison.OrdinalIgnoreCase))
        {
            return FileSystemRouteStore.MaxPreviewBytes;
        }

        return null;
    }
}
