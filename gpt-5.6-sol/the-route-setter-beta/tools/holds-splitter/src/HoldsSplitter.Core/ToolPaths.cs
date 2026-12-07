namespace HoldsSplitter.Core;

/// <summary>
/// Percorsi assoluti dello strumento, risolti in modo indipendente dalla cartella di lavoro corrente:
/// i percorsi relativi delle impostazioni sono riferiti alla cartella dello strumento.
/// </summary>
public sealed class ToolPaths
{
    /// <summary>Variabile d'ambiente che può indicare la cartella dello strumento.</summary>
    public const string RootEnvironmentVariable = "HOLDS_SPLITTER_ROOT";

    private ToolPaths(string root, string sessionsRoot, string pythonPath, string workerDirectory)
    {
        Root = root;
        SessionsRoot = sessionsRoot;
        PythonPath = pythonPath;
        WorkerDirectory = workerDirectory;
    }

    /// <summary>Cartella dello strumento.</summary>
    public string Root { get; }

    /// <summary>Radice delle sessioni, assoluta.</summary>
    public string SessionsRoot { get; }

    /// <summary>Interprete Python, assoluto.</summary>
    public string PythonPath { get; }

    /// <summary>Cartella di lavoro del worker, assoluta.</summary>
    public string WorkerDirectory { get; }

    /// <summary>
    /// Risolve i percorsi. Ordine per la cartella dello strumento: <see cref="HoldsSplitterOptions.ToolRoot"/>,
    /// variabile <c>HOLDS_SPLITTER_ROOT</c>, ricerca risalendo da <paramref name="startDirectory"/> (predefinita:
    /// cartella dell'eseguibile), poi dalla cartella di lavoro corrente.
    /// </summary>
    public static ToolPaths Resolve(HoldsSplitterOptions options, string? startDirectory = null)
    {
        var root = options.ToolRoot;
        if (string.IsNullOrWhiteSpace(root))
        {
            root = Environment.GetEnvironmentVariable(RootEnvironmentVariable);
        }

        if (string.IsNullOrWhiteSpace(root))
        {
            root = FindRoot(startDirectory ?? AppContext.BaseDirectory) ?? FindRoot(Directory.GetCurrentDirectory());
        }

        if (string.IsNullOrWhiteSpace(root))
        {
            throw new DirectoryNotFoundException(
                "Cartella dello strumento non trovata: imposta HoldsSplitter:ToolRoot o la variabile HOLDS_SPLITTER_ROOT.");
        }

        root = Path.GetFullPath(root);
        string Absolute(string path) => Path.GetFullPath(Path.IsPathRooted(path) ? path : Path.Combine(root, path));
        return new ToolPaths(root, Absolute(options.SessionsRoot), Absolute(options.PythonPath), Absolute(options.WorkerDirectory));
    }

    /// <summary>
    /// Cerca risalendo la cartella che contiene <c>HoldsSplitter.sln</c> e <c>worker/holds_worker</c>.
    /// </summary>
    public static string? FindRoot(string start)
    {
        var directory = new DirectoryInfo(Path.GetFullPath(start));
        while (directory is not null)
        {
            if (File.Exists(Path.Combine(directory.FullName, "HoldsSplitter.sln")) &&
                Directory.Exists(Path.Combine(directory.FullName, "worker", "holds_worker")))
            {
                return directory.FullName;
            }

            directory = directory.Parent;
        }

        return null;
    }
}
