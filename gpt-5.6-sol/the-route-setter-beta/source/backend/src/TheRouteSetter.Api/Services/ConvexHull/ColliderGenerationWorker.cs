using TheRouteSetter.Api.Services.Assets;
using TheRouteSetter.Api.Services.HoldSets;

namespace TheRouteSetter.Api.Services.ConvexHull;

/// <summary>
/// Verifica e genera i collider dopo l'avvio, senza ritardare la disponibilita HTTP,
/// e resta in attesa dei lavori accodati a runtime (prese caricate nei set).
/// </summary>
public sealed class ColliderGenerationWorker : BackgroundService
{
    private readonly IAssetCatalogService assets;
    private readonly IColliderJobStore jobs;
    private readonly IColliderProcessor processor;
    private readonly ILogger<ColliderGenerationWorker> logger;
    private readonly IHoldSetService? holdSets;

    /// <summary>
    /// Inizializza il worker con discovery, coda e processore collider; i set di prese sono facoltativi.
    /// </summary>
    public ColliderGenerationWorker(
        IAssetCatalogService assets,
        IColliderJobStore jobs,
        IColliderProcessor processor,
        ILogger<ColliderGenerationWorker> logger,
        IHoldSetService? holdSets = null)
    {
        this.assets = assets;
        this.jobs = jobs;
        this.processor = processor;
        this.logger = logger;
        this.holdSets = holdSets;
    }

    /// <summary>
    /// Esegue la scansione leggera iniziale di catalogo legacy e set, quindi avvia il calcolo senza attenderne il completamento.
    /// </summary>
    public override Task StartAsync(CancellationToken cancellationToken)
    {
        foreach (var model in assets.GetHoldModels().Concat(holdSets?.GetHoldModels() ?? []))
        {
            jobs.SetPending(model.Id, model.ModelPath);
        }

        jobs.CompleteInitialDiscovery();
        return base.StartAsync(cancellationToken);
    }

    /// <summary>
    /// Cede immediatamente il controllo all'host, elabora in sequenza il backlog e poi attende i nuovi lavori fino all'arresto.
    /// </summary>
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        await Task.Yield();

        try
        {
            while (!stoppingToken.IsCancellationRequested)
            {
                while (!stoppingToken.IsCancellationRequested && jobs.TryDequeue(out var job))
                {
                    await ProcessAsync(job!, stoppingToken);
                }

                await jobs.WaitForJobAsync(stoppingToken);
            }
        }
        catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
        {
            // Arresto ordinato dell'host.
        }
    }

    /// <summary>
    /// Elabora un lavoro ancora corrente; gli esiti di lavori obsoleti (presa eliminata o ricaricata) vengono scartati.
    /// </summary>
    private async Task ProcessAsync(ColliderJob job, CancellationToken stoppingToken)
    {
        if (!jobs.IsCurrent(job))
        {
            return;
        }

        try
        {
            await processor.ProcessAsync(job.HoldId, job.ModelPath, stoppingToken);
            jobs.TryComplete(job, ColliderProcessingStatus.Ready);
        }
        catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
        {
            throw;
        }
        catch (Exception exception)
        {
            var reason = exception is ColliderGenerationException known ? known.Reason : ColliderFailureReasons.Internal;
            if (jobs.TryComplete(job, ColliderProcessingStatus.Failed, reason))
            {
                logger.LogError(exception, "Generazione collider non riuscita per {HoldId}, errore {ErrorId}",
                    job.HoldId, Guid.NewGuid().ToString("N"));
            }
        }
    }
}
