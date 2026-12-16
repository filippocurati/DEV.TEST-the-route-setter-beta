using Microsoft.AspNetCore.Mvc;
using Microsoft.Net.Http.Headers;
using TheRouteSetter.Api.Models;

namespace TheRouteSetter.Api.Controllers;

/// <summary>
/// Costruisce in modo uniforme le risposte file di parete e prese.
/// </summary>
internal static class AssetFileResponses
{
    /// <summary>
    /// Converte un asset in una risposta file con range, nome inline e rivalidazione obbligatoria della cache.
    /// </summary>
    public static IActionResult ToFileResult(this ControllerBase controller, AssetFile? asset)
    {
        if (asset is null)
        {
            return controller.NotFound();
        }

        var fileName = Path.GetFileName(asset.Path);
        var disposition = new ContentDispositionHeaderValue("inline")
        {
            FileName = fileName,
            FileNameStar = fileName
        };
        controller.Response.Headers.ContentDisposition = disposition.ToString();

        // no-cache: il browser rivalida sempre, cosi un GLB sostituito non resta abbinato a un collider nuovo.
        // L'ETag include data e dimensione perche una copia puo conservare una data di modifica piu vecchia.
        controller.Response.Headers.CacheControl = "no-cache";
        var file = new FileInfo(asset.Path);
        var entityTag = new EntityTagHeaderValue($"\"{file.LastWriteTimeUtc.Ticks:x}-{file.Length:x}\"");
        return controller.PhysicalFile(asset.Path, asset.ContentType, file.LastWriteTimeUtc, entityTag, enableRangeProcessing: true);
    }

    /// <summary>
    /// Converte un'immagine dell'anagrafica vie in una risposta con rivalidazione obbligatoria della cache.
    /// Gli URL nei JSON portano gia il parametro v per il cache busting.
    /// </summary>
    public static IActionResult ToImageResult(this ControllerBase controller, StoredImage image)
    {
        controller.Response.Headers.CacheControl = "no-cache";
        var entityTag = new EntityTagHeaderValue($"\"{image.LastModified.UtcTicks:x}-{image.Content.Length:x}\"");
        return controller.File(image.Content, image.ContentType, image.LastModified, entityTag);
    }
}
