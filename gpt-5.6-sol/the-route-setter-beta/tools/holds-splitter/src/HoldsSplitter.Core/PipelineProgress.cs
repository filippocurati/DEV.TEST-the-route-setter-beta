namespace HoldsSplitter.Core;

/// <summary>
/// Aggiornamento di avanzamento di uno stadio della pipeline.
/// </summary>
/// <param name="Stage">Nome breve dello stadio (ad esempio "pannello", "raster").</param>
/// <param name="Fraction">Frazione completata dello stadio, tra 0 e 1.</param>
/// <param name="Message">Messaggio in italiano.</param>
public sealed record PipelineProgress(string Stage, double Fraction, string Message);

/// <summary>
/// Utilità per segnalare l'avanzamento senza controllare ogni volta il destinatario nullo.
/// </summary>
public static class ProgressExtensions
{
    /// <summary>Segnala un avanzamento, se c'è un destinatario.</summary>
    public static void Report(this IProgress<PipelineProgress>? progress, string stage, double fraction, string message) =>
        progress?.Report(new PipelineProgress(stage, Math.Clamp(fraction, 0, 1), message));
}
