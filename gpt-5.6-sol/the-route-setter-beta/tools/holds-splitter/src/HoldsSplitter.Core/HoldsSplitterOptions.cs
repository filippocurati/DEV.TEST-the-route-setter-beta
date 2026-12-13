namespace HoldsSplitter.Core;

/// <summary>
/// Impostazioni dello strumento, lette dalla sezione <c>HoldsSplitter</c> della configurazione.
/// I percorsi relativi sono riferiti alla cartella dello strumento (<c>tools/holds-splitter</c>), vedi <see cref="ToolPaths"/>.
/// </summary>
public sealed class HoldsSplitterOptions
{
    /// <summary>
    /// Nome della sezione di configurazione.
    /// </summary>
    public const string SectionName = "HoldsSplitter";

    /// <summary>
    /// Cartella dello strumento. Se vuota viene cercata risalendo dalla cartella dell'eseguibile
    /// fino a quella che contiene <c>HoldsSplitter.sln</c> e <c>worker/holds_worker</c>.
    /// </summary>
    public string? ToolRoot { get; set; }

    /// <summary>
    /// Radice delle cartelle di sessione (§7 del piano).
    /// </summary>
    public string SessionsRoot { get; set; } = "sessions";

    /// <summary>
    /// Interprete Python dell'ambiente virtuale dello strumento, usato per lanciare il worker (§8 del piano).
    /// </summary>
    public string PythonPath { get; set; } = ".venv/Scripts/python.exe";

    /// <summary>
    /// Cartella del pacchetto Python <c>holds_worker</c>, usata come cartella di lavoro del worker.
    /// </summary>
    public string WorkerDirectory { get; set; } = "worker";

    /// <summary>
    /// Tempo massimo di ricostruzione di una presa, in minuti (§6.8).
    /// </summary>
    public double ReconstructionTimeoutMinutes { get; set; } = 10;

    /// <summary>
    /// Numero di ricostruzioni in parallelo (§14).
    /// </summary>
    public int MaxParallelReconstructions { get; set; } = 2;
}
