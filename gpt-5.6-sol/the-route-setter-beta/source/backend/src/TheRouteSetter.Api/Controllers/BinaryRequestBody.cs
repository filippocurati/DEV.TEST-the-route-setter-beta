using Microsoft.OpenApi.Models;
using Swashbuckle.AspNetCore.SwaggerGen;
using TheRouteSetter.Api.Services.Routes;

namespace TheRouteSetter.Api.Controllers;

/// <summary>
/// Marca un'azione che riceve un'immagine come corpo binario grezzo, letto senza input formatter.
/// </summary>
[AttributeUsage(AttributeTargets.Method)]
public sealed class BinaryRequestBodyAttribute : Attribute
{
    /// <summary>Indica i tipi MIME documentati, solo a titolo descrittivo: il tipo e verificato dai magic byte.</summary>
    public BinaryRequestBodyAttribute(params string[] contentTypes)
    {
        ContentTypes = contentTypes;
    }

    /// <summary>Tipi MIME documentati.</summary>
    public IReadOnlyList<string> ContentTypes { get; }
}

/// <summary>
/// Documenta in OpenAPI il corpo binario delle azioni marcate con <see cref="BinaryRequestBodyAttribute"/>.
/// </summary>
public sealed class BinaryRequestBodyOperationFilter : IOperationFilter
{
    /// <summary>Aggiunge un request body binario obbligatorio.</summary>
    public void Apply(OpenApiOperation operation, OperationFilterContext context)
    {
        var attribute = context.MethodInfo.GetCustomAttributes(typeof(BinaryRequestBodyAttribute), false)
            .OfType<BinaryRequestBodyAttribute>().FirstOrDefault();
        if (attribute is null)
        {
            return;
        }

        operation.RequestBody = new OpenApiRequestBody { Required = true };
        foreach (var contentType in attribute.ContentTypes)
        {
            operation.RequestBody.Content[contentType] = new OpenApiMediaType
            {
                Schema = new OpenApiSchema { Type = "string", Format = "binary" }
            };
        }
    }
}

/// <summary>
/// Lettura limitata del corpo binario delle immagini.
/// </summary>
internal static class BinaryBodyReader
{
    /// <summary>
    /// Legge il corpo fino al limite; oltre restituisce 413, vuoto 400.
    /// </summary>
    public static async Task<byte[]> ReadLimitedAsync(this HttpRequest request, int maxBytes, CancellationToken cancellationToken)
    {
        if (request.ContentLength > maxBytes)
        {
            throw RouteOperationException.TooLarge();
        }

        using var buffer = new MemoryStream();
        var chunk = new byte[81920];
        int read;
        while ((read = await request.Body.ReadAsync(chunk, cancellationToken)) > 0)
        {
            if (buffer.Length + read > maxBytes)
            {
                throw RouteOperationException.TooLarge();
            }

            buffer.Write(chunk, 0, read);
        }

        if (buffer.Length == 0)
        {
            throw RouteOperationException.BadRequest("Nessuna immagine ricevuta.");
        }

        return buffer.ToArray();
    }
}
