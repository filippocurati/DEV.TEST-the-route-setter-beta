using System.Text.Json;
using System.Text.Json.Serialization;

namespace HoldsSplitter.Core;

/// <summary>
/// Lettura e scrittura dei file JSON della sessione, con nomi in camelCase e scrittura atomica.
/// </summary>
public static class JsonFiles
{
    /// <summary>Opzioni di serializzazione comuni a tutti i file dello strumento.</summary>
    public static JsonSerializerOptions Options { get; } = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        WriteIndented = true,
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
        NumberHandling = JsonNumberHandling.AllowNamedFloatingPointLiterals,
        Converters = { new JsonStringEnumConverter(JsonNamingPolicy.CamelCase) },
    };

    /// <summary>
    /// Scrive un oggetto in JSON in modo atomico: file temporaneo nella stessa cartella e sostituzione.
    /// </summary>
    public static void WriteAtomic<T>(string path, T value)
    {
        var directory = Path.GetDirectoryName(Path.GetFullPath(path))!;
        Directory.CreateDirectory(directory);
        var temporary = Path.Combine(directory, $".{Path.GetFileName(path)}.{Guid.NewGuid():N}.tmp");
        try
        {
            using (var stream = new FileStream(temporary, FileMode.CreateNew, FileAccess.Write, FileShare.None))
            {
                JsonSerializer.Serialize(stream, value, Options);
                stream.Flush(flushToDisk: true);
            }

            File.Move(temporary, path, overwrite: true);
        }
        finally
        {
            if (File.Exists(temporary))
            {
                File.Delete(temporary);
            }
        }
    }

    /// <summary>
    /// Legge un file JSON. Solleva <see cref="InvalidDataException"/> se il contenuto non è valido.
    /// </summary>
    public static T Read<T>(string path)
    {
        using var stream = File.OpenRead(path);
        try
        {
            return JsonSerializer.Deserialize<T>(stream, Options)
                ?? throw new InvalidDataException($"Il file {path} è vuoto.");
        }
        catch (JsonException exception)
        {
            throw new InvalidDataException($"Il file {path} non è un JSON valido: {exception.Message}", exception);
        }
    }

    /// <summary>Legge un file JSON se esiste, altrimenti restituisce <c>default</c>.</summary>
    public static T? ReadIfExists<T>(string path) where T : class =>
        File.Exists(path) ? Read<T>(path) : null;
}
