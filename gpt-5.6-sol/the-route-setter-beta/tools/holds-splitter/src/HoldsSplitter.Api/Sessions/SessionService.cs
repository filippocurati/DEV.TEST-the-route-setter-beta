using HoldsSplitter.Api.Jobs;
using HoldsSplitter.Core;
using HoldsSplitter.Core.Regions;
using HoldsSplitter.Core.Sessions;

namespace HoldsSplitter.Api.Sessions;

/// <summary>
/// Errore dell'API con codice HTTP e messaggio in italiano per l'utente.
/// </summary>
public sealed class ApiException(int statusCode, string message) : Exception(message)
{
    /// <summary>Codice HTTP della risposta.</summary>
    public int StatusCode { get; } = statusCode;
}

/// <summary>
/// Accesso alle sessioni sotto la radice: risoluzione sicura degli identificativi, lucchetto delle modifiche,
/// regioni tenute in memoria tra un'operazione e l'altra.
/// </summary>
public sealed class SessionService
{
    private readonly JobManager _jobs;
    private readonly Dictionary<string, RegionWorkspace> _workspaces = new(StringComparer.OrdinalIgnoreCase);

    /// <summary>Crea il servizio.</summary>
    public SessionService(ToolPaths paths, JobManager jobs)
    {
        Paths = paths;
        _jobs = jobs;
        SessionsRoot = Path.GetFullPath(paths.SessionsRoot).TrimEnd(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar);
    }

    /// <summary>Percorsi dello strumento.</summary>
    public ToolPaths Paths { get; }

    /// <summary>Radice delle sessioni, assoluta e senza separatore finale.</summary>
    public string SessionsRoot { get; }

    /// <summary>
    /// Lucchetto di tutte le modifiche alle sessioni fatte dall'API fuori dai lavori (regioni, impostazioni,
    /// avvio dei lavori): lo strumento ha un solo utente, un solo lucchetto basta.
    /// </summary>
    public object Gate { get; } = new();

    /// <summary>
    /// Cartella di una sessione dato l'identificativo, che deve essere il nome di una cartella diretta della radice
    /// contenente <c>session.json</c>. Solleva 404 altrimenti: nessun percorso arbitrario passa da qui.
    /// </summary>
    public string ResolveDirectory(string id)
    {
        if (string.IsNullOrWhiteSpace(id) || id is "." or ".." || id.Length > 200 ||
            id.IndexOfAny(Path.GetInvalidFileNameChars()) >= 0 || id.Contains('/') || id.Contains('\\') || id.Contains(':'))
        {
            throw new ApiException(StatusCodes.Status404NotFound, "Sessione non trovata.");
        }

        var directory = Path.GetFullPath(Path.Combine(SessionsRoot, id));
        var parent = Path.GetDirectoryName(directory);
        if (!string.Equals(parent, SessionsRoot, StringComparison.OrdinalIgnoreCase) ||
            !File.Exists(Path.Combine(directory, SessionStore.FileName)))
        {
            throw new ApiException(StatusCodes.Status404NotFound, "Sessione non trovata.");
        }

        return directory;
    }

    /// <summary>Apre una sessione in sola lettura: gli stadi "in corso" restano tali (un lavoro può star lavorando).</summary>
    public Session OpenForRead(string id) => SessionStore.Open(ResolveDirectory(id), markInterrupted: false);

    /// <summary>Solleva 409 se un lavoro sta elaborando la sessione.</summary>
    public void EnsureNotBusy(string id)
    {
        if (_jobs.IsRunningOn(id))
        {
            throw new ApiException(StatusCodes.Status409Conflict, "Un lavoro sta elaborando questa sessione: attendi la fine o annullalo.");
        }
    }

    /// <summary>
    /// Regioni della sessione, dalla memoria se aggiornate rispetto a <c>regions.json</c>. Da chiamare con <see cref="Gate"/>.
    /// </summary>
    public RegionWorkspace Workspace(Session session)
    {
        var stage = session.GetStage(Stages.Analysis).State;
        if (stage is not (StageState.Completed or StageState.Stale))
        {
            throw new ApiException(StatusCodes.Status409Conflict, "L'analisi della sessione non è completata: eseguila prima di modificare le regioni.");
        }

        var regionsPath = Path.Combine(session.AnalysisDirectory, RegionWorkspace.RegionsFile);
        var onDisk = JsonFiles.ReadIfExists<RegionsDocument>(regionsPath)
            ?? throw new ApiException(StatusCodes.Status409Conflict, "Mancano le regioni della sessione: riesegui l'analisi.");
        if (_workspaces.TryGetValue(session.Document.Id, out var cached) && cached.Document.Revision == onDisk.Revision)
        {
            return cached;
        }

        var workspace = RegionWorkspace.Load(session.AnalysisDirectory);
        _workspaces[session.Document.Id] = workspace;
        return workspace;
    }

    /// <summary>Dimentica le regioni in memoria di una sessione (nuova analisi, impostazioni cambiate, eliminazione).</summary>
    public void Forget(string id)
    {
        lock (Gate)
        {
            _workspaces.Remove(id);
        }
    }
}
