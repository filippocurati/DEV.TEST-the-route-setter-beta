using HoldsSplitter.Api.Sessions;
using HoldsSplitter.Core.Glb;

namespace HoldsSplitter.Api.Endpoints;

/// <summary>
/// Navigazione del file system locale e ispezione di un GLB (§3, §9.2): il file non viene caricato dal browser,
/// il server elenca solo unità, cartelle e file <c>.glb</c> e non legge altro che l'intestazione dei GLB.
/// </summary>
public static class FileSystemEndpoints
{
    /// <summary>Registra gli endpoint.</summary>
    public static void Map(WebApplication app)
    {
        app.MapGet("/api/fs", (string? path) => Results.Ok(List(path)));
        app.MapPost("/api/inspect", (InspectRequest request) =>
        {
            var path = NormalizeLocalPath(request.Path);
            if (!string.Equals(Path.GetExtension(path), ".glb", StringComparison.OrdinalIgnoreCase))
            {
                throw new ApiException(StatusCodes.Status400BadRequest, "Il file deve avere estensione .glb.");
            }

            if (!File.Exists(path))
            {
                throw new ApiException(StatusCodes.Status404NotFound, $"File non trovato: {path}");
            }

            try
            {
                return Results.Ok(new InspectResponse(GlbStreamReader.Inspect(path)));
            }
            catch (Exception exception) when (exception is GlbFormatException or InvalidDataException or NotSupportedException or EndOfStreamException)
            {
                throw new ApiException(StatusCodes.Status422UnprocessableEntity, exception.Message);
            }
        });
    }

    /// <summary>
    /// Normalizza un percorso ricevuto dal client: deve essere assoluto e locale (niente percorsi di rete o di dispositivo,
    /// niente percorsi relativi alla cartella di lavoro del server).
    /// </summary>
    public static string NormalizeLocalPath(string? path)
    {
        if (string.IsNullOrWhiteSpace(path))
        {
            throw new ApiException(StatusCodes.Status400BadRequest, "Percorso mancante.");
        }

        var trimmed = path.Trim().Trim('"');
        if (trimmed.StartsWith(@"\\", StringComparison.Ordinal) || trimmed.StartsWith("//", StringComparison.Ordinal) ||
            !Path.IsPathFullyQualified(trimmed) || trimmed.IndexOfAny(Path.GetInvalidPathChars()) >= 0)
        {
            throw new ApiException(StatusCodes.Status400BadRequest, "Indica un percorso assoluto su un disco locale, ad esempio C:\\cartella\\modello.glb.");
        }

        return Path.GetFullPath(trimmed);
    }

    /// <summary>Elenca le unità (percorso vuoto) oppure sottocartelle e file <c>.glb</c> di una cartella.</summary>
    public static FileSystemListing List(string? path)
    {
        if (string.IsNullOrWhiteSpace(path))
        {
            var drives = DriveInfo.GetDrives()
                .Where(drive => drive.IsReady && drive.DriveType is DriveType.Fixed or DriveType.Removable)
                .Select(drive => new FileSystemEntry(drive.Name, drive.RootDirectory.FullName, "drive", null))
                .ToList();
            var home = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
            if (Directory.Exists(home))
            {
                drives.Add(new FileSystemEntry($"Cartella utente ({home})", home, "directory", null));
            }

            return new FileSystemListing(null, null, drives);
        }

        var directory = NormalizeLocalPath(path);
        if (!Directory.Exists(directory))
        {
            throw new ApiException(StatusCodes.Status404NotFound, $"Cartella non trovata: {directory}");
        }

        var info = new DirectoryInfo(directory);
        var entries = new List<FileSystemEntry>();
        try
        {
            foreach (var child in info.EnumerateDirectories().OrderBy(child => child.Name, StringComparer.OrdinalIgnoreCase))
            {
                if ((child.Attributes & (FileAttributes.Hidden | FileAttributes.System)) == 0)
                {
                    entries.Add(new FileSystemEntry(child.Name, child.FullName, "directory", null));
                }
            }

            foreach (var file in info.EnumerateFiles("*.glb").OrderBy(file => file.Name, StringComparer.OrdinalIgnoreCase))
            {
                if (string.Equals(file.Extension, ".glb", StringComparison.OrdinalIgnoreCase) && (file.Attributes & FileAttributes.Hidden) == 0)
                {
                    entries.Add(new FileSystemEntry(file.Name, file.FullName, "file", file.Length));
                }
            }
        }
        catch (UnauthorizedAccessException)
        {
            throw new ApiException(StatusCodes.Status403Forbidden, $"Accesso negato alla cartella {directory}.");
        }

        return new FileSystemListing(info.FullName, info.Parent?.FullName, entries);
    }
}
