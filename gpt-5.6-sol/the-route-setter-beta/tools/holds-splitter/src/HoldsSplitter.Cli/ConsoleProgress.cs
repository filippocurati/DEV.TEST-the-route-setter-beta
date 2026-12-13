using System.Diagnostics;
using System.Globalization;
using HoldsSplitter.Core;

namespace HoldsSplitter.Cli;

/// <summary>
/// Stampa l'avanzamento con il tempo trascorso, limitando il numero di righe.
/// </summary>
public sealed class ConsoleProgress : IProgress<PipelineProgress>
{
    private readonly Stopwatch _stopwatch = Stopwatch.StartNew();
    private readonly object _gate = new();
    private string _lastStage = string.Empty;
    private double _lastFraction = -1;
    private TimeSpan _lastPrint = TimeSpan.Zero;
    private string _lastMessage = string.Empty;

    /// <summary>Tempo trascorso dall'inizio del comando.</summary>
    public TimeSpan Elapsed => _stopwatch.Elapsed;

    /// <inheritdoc />
    public void Report(PipelineProgress value)
    {
        lock (_gate)
        {
            var now = _stopwatch.Elapsed;
            var stageChanged = value.Stage != _lastStage;
            var advanced = value.Fraction - _lastFraction >= 0.05 || value.Fraction >= 1 && _lastFraction < 1;
            var messageChanged = value.Message != _lastMessage && (now - _lastPrint).TotalSeconds >= 2;
            if (!stageChanged && !advanced && !messageChanged)
            {
                return;
            }

            _lastStage = value.Stage;
            _lastFraction = value.Fraction;
            _lastPrint = now;
            _lastMessage = value.Message;
            Console.WriteLine(string.Format(CultureInfo.InvariantCulture, "[{0,7:0.0} s] {1,-13} {2,4:0}%  {3}",
                now.TotalSeconds, value.Stage, value.Fraction * 100, value.Message));
        }
    }

    /// <summary>Stampa una riga con il tempo trascorso.</summary>
    public void Info(string message)
    {
        lock (_gate)
        {
            Console.WriteLine(string.Format(CultureInfo.InvariantCulture, "[{0,7:0.0} s] {1}", _stopwatch.Elapsed.TotalSeconds, message));
        }
    }

    /// <summary>Stampa il riepilogo finale con tempo e memoria di picco del processo.</summary>
    public void Done(string command)
    {
        using var process = Process.GetCurrentProcess();
        process.Refresh();
        Console.WriteLine(string.Format(CultureInfo.InvariantCulture,
            "{0}: completato in {1:0.0} s; memoria di picco del processo {2:0} MB.",
            command, _stopwatch.Elapsed.TotalSeconds, process.PeakWorkingSet64 / (1024.0 * 1024.0)));
    }
}
