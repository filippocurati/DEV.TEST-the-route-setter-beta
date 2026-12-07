using System.Collections.Concurrent;
using System.Diagnostics;
using System.Globalization;
using System.Text;
using System.Text.Json;

namespace HoldsSplitter.Core.Reconstruction;

/// <summary>
/// Richiesta di ricostruzione di una presa (contratto del §6.8).
/// </summary>
/// <param name="InputPly">Percorso di <c>raw.ply</c>.</param>
/// <param name="ParamsJson">Percorso di <c>params.json</c>.</param>
/// <param name="OutputPly">Percorso di <c>recon.ply</c> da scrivere.</param>
/// <param name="MetricsJson">Percorso di <c>metrics.json</c> da scrivere.</param>
/// <param name="Timeout">Tempo massimo; allo scadere il processo viene terminato.</param>
public sealed record WorkerRequest(string InputPly, string ParamsJson, string OutputPly, string MetricsJson, TimeSpan Timeout);

/// <summary>
/// Esito di una ricostruzione.
/// </summary>
/// <param name="ExitCode">Codice di uscita: 0 verifiche superate, 2 verifica fallita, altro errore; −1 se terminato per tempo scaduto.</param>
/// <param name="TimedOut">Vero se il tempo massimo è scaduto.</param>
/// <param name="Duration">Durata.</param>
/// <param name="PeakMemoryMb">Memoria di picco del processo, in MB.</param>
/// <param name="ErrorTail">Ultime righe dello standard error.</param>
public sealed record WorkerResult(int ExitCode, bool TimedOut, TimeSpan Duration, double PeakMemoryMb, string ErrorTail);

/// <summary>
/// Esecutore della ricostruzione di una presa. L'implementazione reale lancia il worker Python;
/// i test possono sostituirla con un finto.
/// </summary>
public interface IReconstructionWorker
{
    /// <summary>Esegue la ricostruzione.</summary>
    Task<WorkerResult> RunAsync(WorkerRequest request, IProgress<PipelineProgress>? progress, CancellationToken cancellationToken);
}

/// <summary>
/// Lanciatore del worker Python: usa il Python di <c>.venv</c>, la cartella <c>worker/</c> come cartella di lavoro,
/// legge standard output e standard error come UTF-8 e termina il processo allo scadere del tempo massimo.
/// </summary>
public sealed class PythonWorkerLauncher(ToolPaths paths) : IReconstructionWorker
{
    /// <inheritdoc />
    public async Task<WorkerResult> RunAsync(WorkerRequest request, IProgress<PipelineProgress>? progress, CancellationToken cancellationToken)
    {
        if (!File.Exists(paths.PythonPath))
        {
            throw new FileNotFoundException(
                $"Interprete Python non trovato: {paths.PythonPath}. Crea l'ambiente virtuale con 'py -3.11 -m venv .venv' nella cartella dello strumento.",
                paths.PythonPath);
        }

        if (!Directory.Exists(Path.Combine(paths.WorkerDirectory, "holds_worker")))
        {
            throw new DirectoryNotFoundException($"Pacchetto holds_worker non trovato in {paths.WorkerDirectory}.");
        }

        var start = new ProcessStartInfo
        {
            FileName = paths.PythonPath,
            WorkingDirectory = paths.WorkerDirectory,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            UseShellExecute = false,
            CreateNoWindow = true,
            StandardOutputEncoding = new UTF8Encoding(false),
            StandardErrorEncoding = new UTF8Encoding(false),
        };
        foreach (var argument in new[]
                 {
                     "-m", "holds_worker", "reconstruct",
                     "--input", Path.GetFullPath(request.InputPly),
                     "--params", Path.GetFullPath(request.ParamsJson),
                     "--output", Path.GetFullPath(request.OutputPly),
                     "--metrics", Path.GetFullPath(request.MetricsJson),
                 })
        {
            start.ArgumentList.Add(argument);
        }

        start.Environment["PYTHONIOENCODING"] = "utf-8";
        start.Environment["PYTHONUTF8"] = "1";
        start.Environment["PYTHONDONTWRITEBYTECODE"] = "1";

        var errors = new ConcurrentQueue<string>();
        var stopwatch = Stopwatch.StartNew();
        using var process = new Process { StartInfo = start, EnableRaisingEvents = true };
        process.OutputDataReceived += (_, args) =>
        {
            if (string.IsNullOrWhiteSpace(args.Data))
            {
                return;
            }

            if (TryParseProgress(args.Data, out var fraction, out var message))
            {
                progress?.Report(new PipelineProgress("ricostruzione", fraction, message));
            }
        };
        process.ErrorDataReceived += (_, args) =>
        {
            if (args.Data is null)
            {
                return;
            }

            errors.Enqueue(args.Data);
            while (errors.Count > 40 && errors.TryDequeue(out string? _))
            {
            }
        };

        if (!process.Start())
        {
            throw new InvalidOperationException("Impossibile avviare il worker Python.");
        }

        process.BeginOutputReadLine();
        process.BeginErrorReadLine();

        double peakBytes = 0;
        var timedOut = false;
        using var timeout = new CancellationTokenSource(request.Timeout);
        using var linked = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken, timeout.Token);
        try
        {
            while (!process.HasExited)
            {
                try
                {
                    process.Refresh();
                    peakBytes = Math.Max(peakBytes, process.PeakWorkingSet64);
                }
                catch (InvalidOperationException)
                {
                    // Processo appena terminato.
                }

                await Task.WhenAny(process.WaitForExitAsync(linked.Token), Task.Delay(250, linked.Token)).ConfigureAwait(false);
                linked.Token.ThrowIfCancellationRequested();
            }

            await process.WaitForExitAsync(CancellationToken.None).ConfigureAwait(false);
        }
        catch (OperationCanceledException)
        {
            timedOut = timeout.IsCancellationRequested && !cancellationToken.IsCancellationRequested;
            try
            {
                process.Kill(entireProcessTree: true);
            }
            catch (InvalidOperationException)
            {
                // Già terminato.
            }

            await process.WaitForExitAsync(CancellationToken.None).ConfigureAwait(false);
            if (!timedOut)
            {
                throw;
            }
        }

        stopwatch.Stop();
        var tail = string.Join(Environment.NewLine, errors.TakeLast(20));
        var exitCode = timedOut ? -1 : process.ExitCode;
        if (timedOut)
        {
            tail = string.Format(CultureInfo.InvariantCulture, "Tempo massimo di {0:0.#} minuti scaduto: processo terminato.{1}{2}",
                request.Timeout.TotalMinutes, Environment.NewLine, tail);
        }

        return new WorkerResult(exitCode, timedOut, stopwatch.Elapsed, peakBytes / (1024 * 1024), tail.Trim());
    }

    /// <summary>
    /// Interpreta una riga di avanzamento del worker: <c>{"progress": 0.5, "message": "..."}</c>.
    /// </summary>
    public static bool TryParseProgress(string line, out double fraction, out string message)
    {
        fraction = 0;
        message = string.Empty;
        if (!line.TrimStart().StartsWith('{'))
        {
            return false;
        }

        try
        {
            using var json = JsonDocument.Parse(line);
            if (!json.RootElement.TryGetProperty("progress", out var progress))
            {
                return false;
            }

            fraction = progress.GetDouble();
            message = json.RootElement.TryGetProperty("message", out var text) ? text.GetString() ?? string.Empty : string.Empty;
            return true;
        }
        catch (JsonException)
        {
            return false;
        }
    }
}
