using System.Globalization;
using System.Text;

namespace HoldsSplitter.Core.Sessions;

/// <summary>
/// Sessione aperta: cartella e documento.
/// </summary>
public sealed class Session
{
    internal Session(string directory, SessionDocument document, IReadOnlyList<string> warnings)
    {
        Directory = directory;
        Document = document;
        Warnings = warnings;
    }

    /// <summary>Cartella della sessione.</summary>
    public string Directory { get; }

    /// <summary>Documento.</summary>
    public SessionDocument Document { get; }

    /// <summary>Avvisi all'apertura (sorgente cambiato o mancante, lavori interrotti).</summary>
    public IReadOnlyList<string> Warnings { get; }

    /// <summary>Cartella <c>analysis</c>.</summary>
    public string AnalysisDirectory => Path.Combine(Directory, "analysis");

    /// <summary>Cartella <c>holds</c>.</summary>
    public string HoldsDirectory => Path.Combine(Directory, "holds");

    /// <summary>Cartella <c>logs</c>.</summary>
    public string LogsDirectory => Path.Combine(Directory, "logs");

    /// <summary>Percorso di <c>session.json</c>.</summary>
    public string DocumentPath => Path.Combine(Directory, SessionStore.FileName);

    /// <summary>Salva <c>session.json</c> in modo atomico, aggiornando la data di modifica.</summary>
    public void Save()
    {
        Document.UpdatedAt = DateTimeOffset.UtcNow;
        JsonFiles.WriteAtomic(DocumentPath, Document);
    }

    /// <summary>Segna uno stadio come in corso e salva.</summary>
    public void MarkRunning(string stage) => SetStage(stage, StageState.Running, null, null);

    /// <summary>
    /// Segna uno stadio come completato, segna "da rieseguire" gli stadi successivi già completati, e salva.
    /// </summary>
    public void MarkCompleted(string stage, string? message, TimeSpan duration)
    {
        SetStage(stage, StageState.Completed, message, duration, save: false);
        InvalidateAfter(stage, save: false);
        Save();
    }

    /// <summary>Segna uno stadio come fallito e salva.</summary>
    public void MarkFailed(string stage, string message, TimeSpan duration) => SetStage(stage, StageState.Failed, message, duration);

    /// <summary>Segna uno stadio come interrotto (ad esempio annullato dall'utente) e salva: può essere rilanciato.</summary>
    public void MarkInterrupted(string stage, string message, TimeSpan duration) => SetStage(stage, StageState.Interrupted, message, duration);

    /// <summary>Segna uno stadio come "da rieseguire" (i suoi dati di ingresso sono cambiati) e gli stadi successivi completati come tali.</summary>
    public void MarkStale(string stage, string message)
    {
        var status = GetStage(stage);
        if (status.State is StageState.Completed)
        {
            status.State = StageState.Stale;
            status.Message = message;
            status.UpdatedAt = DateTimeOffset.UtcNow;
        }

        InvalidateAfter(stage);
    }

    /// <summary>
    /// Segna "da rieseguire" gli stadi successivi a <paramref name="stage"/> che erano completati, senza cancellare i loro file.
    /// </summary>
    public void InvalidateAfter(string stage, bool save = true)
    {
        var index = Stages.Ordered.ToList().IndexOf(stage);
        if (index < 0)
        {
            throw new ArgumentException($"Stadio sconosciuto: {stage}", nameof(stage));
        }

        foreach (var later in Stages.Ordered.Skip(index + 1))
        {
            var status = GetStage(later);
            if (status.State == StageState.Completed)
            {
                status.State = StageState.Stale;
                status.UpdatedAt = DateTimeOffset.UtcNow;
            }
        }

        if (save)
        {
            Save();
        }
    }

    /// <summary>Stato di uno stadio (creato se mancante).</summary>
    public StageStatus GetStage(string stage)
    {
        if (!Document.Stages.TryGetValue(stage, out var status))
        {
            status = new StageStatus();
            Document.Stages[stage] = status;
        }

        return status;
    }

    private void SetStage(string stage, StageState state, string? message, TimeSpan? duration, bool save = true)
    {
        var status = GetStage(stage);
        status.State = state;
        status.Message = message;
        status.UpdatedAt = DateTimeOffset.UtcNow;
        if (duration is not null)
        {
            status.DurationSeconds = Math.Round(duration.Value.TotalSeconds, 2);
        }

        if (save)
        {
            Save();
        }
    }
}

/// <summary>
/// Creazione e apertura delle sessioni su disco (§7).
/// </summary>
public static class SessionStore
{
    /// <summary>Nome del file di stato.</summary>
    public const string FileName = "session.json";

    /// <summary>
    /// Crea una sessione. Se <paramref name="directory"/> è nullo, la cartella è
    /// <c>&lt;radice&gt;/&lt;aaaaMMgg-HHmmss&gt;-&lt;nome-normalizzato&gt;</c>.
    /// </summary>
    public static Session Create(string sessionsRoot, string name, SessionSource source, SessionUserData user, SessionAnalysisParameters parameters, string? directory = null)
    {
        var now = DateTimeOffset.Now;
        directory ??= Path.Combine(sessionsRoot, $"{now:yyyyMMdd-HHmmss}-{NormalizeName(name)}");
        directory = Path.GetFullPath(directory);
        if (File.Exists(Path.Combine(directory, FileName)))
        {
            throw new InvalidOperationException($"Esiste già una sessione in {directory}.");
        }

        Directory.CreateDirectory(directory);
        foreach (var child in new[] { "analysis", "holds", "logs" })
        {
            Directory.CreateDirectory(Path.Combine(directory, child));
        }

        var document = new SessionDocument
        {
            Id = Path.GetFileName(directory),
            Name = name,
            CreatedAt = now.ToUniversalTime(),
            UpdatedAt = now.ToUniversalTime(),
            Source = source,
            User = user,
            Parameters = parameters,
        };
        var session = new Session(directory, document, []);
        session.Save();
        return session;
    }

    /// <summary>
    /// Segna come interrotti gli stadi rimasti "in corso" in tutte le sessioni sotto la radice: da chiamare all'avvio
    /// del server, quando nessun lavoro può essere davvero in corso (§7).
    /// </summary>
    /// <returns>Identificativi delle sessioni con almeno uno stadio interrotto.</returns>
    public static IReadOnlyList<string> RecoverInterrupted(string sessionsRoot)
    {
        var recovered = new List<string>();
        if (!Directory.Exists(sessionsRoot))
        {
            return recovered;
        }

        foreach (var directory in Directory.GetDirectories(sessionsRoot))
        {
            if (!File.Exists(Path.Combine(directory, FileName)))
            {
                continue;
            }

            try
            {
                var session = Open(directory);
                if (session.Warnings.Any(warning => warning.Contains("interrotto", StringComparison.Ordinal)))
                {
                    recovered.Add(session.Document.Id);
                }
            }
            catch (InvalidDataException)
            {
                // Sessione danneggiata: ignorata, come nell'elenco.
            }
        }

        return recovered;
    }

    /// <summary>
    /// Apre una sessione: segna come interrotti gli stadi rimasti "in corso" e confronta il sorgente con il file attuale.
    /// </summary>
    /// <param name="directory">Cartella della sessione.</param>
    /// <param name="markInterrupted">
    /// Se falso, gli stadi "in corso" restano tali e il file non viene riscritto: serve a leggere lo stato di una
    /// sessione mentre un lavoro la sta elaborando nello stesso processo.
    /// </param>
    public static Session Open(string directory, bool markInterrupted = true)
    {
        directory = Path.GetFullPath(directory);
        var path = Path.Combine(directory, FileName);
        if (!File.Exists(path))
        {
            throw new FileNotFoundException($"Nessuna sessione in {directory} (manca {FileName}).", path);
        }

        var document = JsonFiles.Read<SessionDocument>(path);
        var warnings = new List<string>();
        var changed = false;
        foreach (var stage in Stages.Ordered)
        {
            if (!document.Stages.TryGetValue(stage, out var status))
            {
                document.Stages[stage] = new StageStatus();
                continue;
            }

            if (status.State == StageState.Running && markInterrupted)
            {
                status.State = StageState.Interrupted;
                status.Message = "Lavoro interrotto: può essere rilanciato.";
                status.UpdatedAt = DateTimeOffset.UtcNow;
                warnings.Add($"Lo stadio '{stage}' era in corso ed è stato segnato come interrotto.");
                changed = true;
            }
        }

        warnings.AddRange(CheckSource(document.Source));
        var session = new Session(directory, document, warnings);
        if (changed)
        {
            session.Save();
        }

        return session;
    }

    /// <summary>
    /// Elenca le sessioni sotto la radice, dalla più recente.
    /// </summary>
    public static IReadOnlyList<SessionDocument> List(string sessionsRoot)
    {
        if (!Directory.Exists(sessionsRoot))
        {
            return [];
        }

        var result = new List<SessionDocument>();
        foreach (var directory in Directory.GetDirectories(sessionsRoot))
        {
            var path = Path.Combine(directory, FileName);
            if (!File.Exists(path))
            {
                continue;
            }

            try
            {
                result.Add(JsonFiles.Read<SessionDocument>(path));
            }
            catch (InvalidDataException)
            {
                // Sessione danneggiata: ignorata nell'elenco.
            }
        }

        return result.OrderByDescending(document => document.UpdatedAt).ToList();
    }

    /// <summary>
    /// Elimina una sessione: cancella solo la sua cartella, che deve stare sotto la radice; mai il file sorgente.
    /// </summary>
    public static void Delete(string sessionsRoot, string sessionDirectory)
    {
        var root = Path.GetFullPath(sessionsRoot).TrimEnd(Path.DirectorySeparatorChar) + Path.DirectorySeparatorChar;
        var target = Path.GetFullPath(sessionDirectory);
        if (!target.StartsWith(root, StringComparison.OrdinalIgnoreCase) || !File.Exists(Path.Combine(target, FileName)))
        {
            throw new InvalidOperationException("La cartella indicata non è una sessione sotto la radice delle sessioni.");
        }

        Directory.Delete(target, recursive: true);
    }

    /// <summary>Descrive il file sorgente attuale.</summary>
    public static SessionSource DescribeSource(string path, long vertices, long triangles, bool hasColor)
    {
        var info = new FileInfo(Path.GetFullPath(path));
        return new SessionSource
        {
            Path = info.FullName,
            SizeBytes = info.Length,
            LastWriteTimeUtc = info.LastWriteTimeUtc,
            VertexCount = vertices,
            TriangleCount = triangles,
            HasVertexColor = hasColor,
        };
    }

    /// <summary>
    /// Confronta il sorgente registrato con il file attuale: avvisa se non esiste più o se dimensione o data sono cambiate.
    /// </summary>
    public static IReadOnlyList<string> CheckSource(SessionSource source)
    {
        if (string.IsNullOrEmpty(source.Path))
        {
            return [];
        }

        var info = new FileInfo(source.Path);
        if (!info.Exists)
        {
            return [$"Il file sorgente non esiste più: {source.Path}"];
        }

        var warnings = new List<string>();
        if (info.Length != source.SizeBytes)
        {
            warnings.Add($"Il file sorgente è cambiato: dimensione {info.Length} byte invece di {source.SizeBytes}.");
        }

        if (Math.Abs((info.LastWriteTimeUtc - source.LastWriteTimeUtc.UtcDateTime).TotalSeconds) > 2)
        {
            warnings.Add(string.Format(CultureInfo.InvariantCulture,
                "Il file sorgente è cambiato: data di modifica {0:yyyy-MM-dd HH:mm:ss} invece di {1:yyyy-MM-dd HH:mm:ss} (UTC).",
                info.LastWriteTimeUtc, source.LastWriteTimeUtc.UtcDateTime));
        }

        return warnings;
    }

    /// <summary>
    /// Normalizza un nome per la cartella: minuscole, lettere e cifre ASCII, trattini.
    /// </summary>
    public static string NormalizeName(string name)
    {
        // Con InvariantGlobalization la normalizzazione Unicode non scompone le lettere accentate:
        // si usa una tabella esplicita per le lettere latine più comuni.
        var builder = new StringBuilder();
        foreach (var c in name)
        {
            var lower = char.ToLowerInvariant(c);
            if (AccentedLetters.TryGetValue(lower, out var plain))
            {
                lower = plain;
            }

            if (lower is >= 'a' and <= 'z' or >= '0' and <= '9')
            {
                builder.Append(lower);
            }
            else if (builder.Length > 0 && builder[^1] != '-')
            {
                builder.Append('-');
            }
        }

        var result = builder.ToString().Trim('-');
        if (result.Length > 40)
        {
            result = result[..40].Trim('-');
        }

        return result.Length == 0 ? "sessione" : result;
    }

    private static readonly Dictionary<char, char> AccentedLetters = BuildAccentTable();

    private static Dictionary<char, char> BuildAccentTable()
    {
        var groups = new (char Plain, string Accented)[]
        {
            ('a', "àáâãäåāăą"), ('c', "çćĉċč"), ('d', "ďđ"), ('e', "èéêëēĕėęě"), ('g', "ĝğġģ"), ('h', "ĥħ"),
            ('i', "ìíîïĩīĭįı"), ('j', "ĵ"), ('k', "ķ"), ('l', "ĺļľŀł"), ('n', "ñńņňŉ"), ('o', "òóôõöøōŏő"),
            ('r', "ŕŗř"), ('s', "śŝşš"), ('t', "ţťŧ"), ('u', "ùúûüũūŭůűų"), ('w', "ŵ"), ('y', "ýÿŷ"), ('z', "źżž"),
        };
        var table = new Dictionary<char, char>();
        foreach (var (plain, accented) in groups)
        {
            foreach (var c in accented)
            {
                table[c] = plain;
            }
        }

        return table;
    }
}
