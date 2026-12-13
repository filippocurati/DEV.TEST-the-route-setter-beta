namespace HoldsSplitter.Core;

/// <summary>
/// Sostituzione ed eliminazione di file tolleranti ai blocchi temporanei.
/// </summary>
/// <remarks>
/// Su Windows un file appena scritto può restare aperto per qualche istante da un altro processo (antivirus,
/// indicizzazione) o da un lettore dello strumento stesso (l'API che lo sta servendo al browser). In quel momento
/// la sostituzione con <see cref="File.Move(string, string, bool)"/> fallisce con
/// <see cref="UnauthorizedAccessException"/> o <see cref="IOException"/>. È la causa del test instabile
/// <c>RegionEditTests.HistoryKeepsTenVersions</c>: dodici salvataggi ravvicinati di <c>labels.bin</c>.
/// Qui la sostituzione viene ripetuta per un breve intervallo prima di arrendersi.
/// </remarks>
public static class SafeFile
{
    /// <summary>Numero massimo di tentativi.</summary>
    public const int MaxAttempts = 12;

    /// <summary>
    /// Sposta <paramref name="source"/> su <paramref name="destination"/> sostituendolo, ripetendo il tentativo
    /// se la destinazione è temporaneamente bloccata (al più circa 2 secondi in tutto).
    /// </summary>
    public static void Replace(string source, string destination)
    {
        for (var attempt = 1; ; attempt++)
        {
            try
            {
                File.Move(source, destination, overwrite: true);
                return;
            }
            catch (Exception exception) when (attempt < MaxAttempts && IsTransient(exception) && File.Exists(source))
            {
                Thread.Sleep(Math.Min(10 * attempt * attempt, 400));
            }
        }
    }

    /// <summary>
    /// Elimina un file se possibile. Un file bloccato resta dov'è: restituisce falso invece di sollevare un'eccezione.
    /// </summary>
    public static bool TryDelete(string path)
    {
        try
        {
            if (File.Exists(path))
            {
                File.Delete(path);
            }

            return true;
        }
        catch (Exception exception) when (IsTransient(exception))
        {
            return false;
        }
    }

    /// <summary>
    /// Legge tutto il file condividendolo in lettura, scrittura ed eliminazione, così che il lettore non
    /// impedisca una sostituzione concorrente.
    /// </summary>
    public static byte[] ReadAllBytesShared(string path)
    {
        using var stream = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete);
        var buffer = new byte[stream.Length];
        stream.ReadExactly(buffer);
        return buffer;
    }

    private static bool IsTransient(Exception exception) =>
        exception is UnauthorizedAccessException || (exception is IOException && exception is not FileNotFoundException and not DirectoryNotFoundException);
}
