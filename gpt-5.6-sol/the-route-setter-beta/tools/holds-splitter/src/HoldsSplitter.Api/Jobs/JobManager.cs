using HoldsSplitter.Core;

namespace HoldsSplitter.Api.Jobs;

/// <summary>Stato di un lavoro.</summary>
public enum JobState
{
    /// <summary>In esecuzione.</summary>
    Running,

    /// <summary>Terminato correttamente.</summary>
    Completed,

    /// <summary>Terminato con un errore.</summary>
    Failed,

    /// <summary>Annullato dall'utente.</summary>
    Canceled,
}

/// <summary>
/// Fotografia dello stato di un lavoro, restituita dall'API.
/// </summary>
/// <param name="Id">Identificativo del lavoro.</param>
/// <param name="Kind">Tipo: <c>analysis</c>, <c>extraction</c> (estrazione e ricostruzione), <c>reconstruction</c>, <c>export</c>.</param>
/// <param name="SessionId">Sessione su cui lavora, se c'è.</param>
/// <param name="Description">Descrizione per l'utente.</param>
/// <param name="State">Stato.</param>
/// <param name="Fraction">Frazione complessiva completata, tra 0 e 1.</param>
/// <param name="Stage">Stadio corrente.</param>
/// <param name="Message">Ultimo messaggio di avanzamento.</param>
/// <param name="Error">Messaggio d'errore, se il lavoro è fallito.</param>
/// <param name="CancelRequested">Vero se è stato chiesto l'annullamento.</param>
/// <param name="StartedAt">Inizio.</param>
/// <param name="FinishedAt">Fine, se terminato.</param>
/// <param name="Result">Esito del lavoro per l'interfaccia (ad esempio le cartelle create dall'export), se previsto.</param>
public sealed record JobInfo(
    string Id,
    string Kind,
    string? SessionId,
    string Description,
    JobState State,
    double Fraction,
    string Stage,
    string Message,
    string? Error,
    bool CancelRequested,
    DateTimeOffset StartedAt,
    DateTimeOffset? FinishedAt,
    object? Result = null);

/// <summary>
/// Contesto passato al codice di un lavoro: avanzamento e annullamento.
/// </summary>
public sealed class JobContext
{
    private readonly Action<object?> _setResult;

    internal JobContext(IProgress<PipelineProgress> progress, CancellationToken cancellationToken, Action<object?> setResult)
    {
        Progress = progress;
        CancellationToken = cancellationToken;
        _setResult = setResult;
    }

    /// <summary>Registra l'esito del lavoro, restituito con lo stato (<see cref="JobInfo.Result"/>).</summary>
    public void SetResult(object? result) => _setResult(result);

    /// <summary>Destinatario dell'avanzamento: gli stadi vengono pesati secondo i pesi indicati all'avvio.</summary>
    public IProgress<PipelineProgress> Progress { get; }

    /// <summary>Annullamento richiesto dall'utente.</summary>
    public CancellationToken CancellationToken { get; }
}

/// <summary>
/// Gestore del lavoro unico (§2, §9.2): al più un lavoro alla volta, con avanzamento e annullamento.
/// Le fasi successive (estrazione, ricostruzione, export) avviano i loro lavori con lo stesso metodo
/// <see cref="TryStart"/>, indicando i pesi dei propri stadi.
/// </summary>
public sealed class JobManager
{
    private readonly object _gate = new();
    private readonly ILogger<JobManager> _logger;
    private Job? _job;
    private int _sequence;

    /// <summary>Crea il gestore.</summary>
    public JobManager(ILogger<JobManager> logger) => _logger = logger;

    /// <summary>Lavoro in corso, oppure l'ultimo terminato; <c>null</c> se non ne è mai stato avviato uno.</summary>
    public JobInfo? Current
    {
        get
        {
            lock (_gate)
            {
                return _job?.Snapshot();
            }
        }
    }

    /// <summary>Vero se c'è un lavoro in esecuzione.</summary>
    public bool IsRunning
    {
        get
        {
            lock (_gate)
            {
                return _job is { State: JobState.Running };
            }
        }
    }

    /// <summary>Vero se c'è un lavoro in esecuzione sulla sessione indicata.</summary>
    public bool IsRunningOn(string sessionId)
    {
        lock (_gate)
        {
            return _job is { State: JobState.Running } job && string.Equals(job.SessionId, sessionId, StringComparison.OrdinalIgnoreCase);
        }
    }

    /// <summary>
    /// Avvia un lavoro se non ce n'è un altro in esecuzione.
    /// </summary>
    /// <param name="kind">Tipo del lavoro.</param>
    /// <param name="sessionId">Sessione interessata, se c'è.</param>
    /// <param name="description">Descrizione per l'utente.</param>
    /// <param name="stageWeights">
    /// Pesi degli stadi segnalati dal nucleo (<see cref="PipelineProgress.Stage"/>): intervallo [inizio, fine] della
    /// frazione complessiva. Uno stadio non elencato lascia invariata la frazione complessiva.
    /// </param>
    /// <param name="work">Codice del lavoro, eseguito su un thread del pool.</param>
    /// <param name="started">Il lavoro avviato.</param>
    /// <returns>Falso se un altro lavoro è in esecuzione (l'API risponde 409).</returns>
    public bool TryStart(
        string kind,
        string? sessionId,
        string description,
        IReadOnlyDictionary<string, (double Start, double End)> stageWeights,
        Func<JobContext, Task> work,
        out JobInfo started)
    {
        Job job;
        lock (_gate)
        {
            if (_job is { State: JobState.Running } running)
            {
                started = running.Snapshot();
                return false;
            }

            _sequence++;
            job = new Job($"{DateTimeOffset.UtcNow:yyyyMMddHHmmss}-{_sequence}", kind, sessionId, description, stageWeights, _gate);
            _job = job;
            started = job.Snapshot();
        }

        _logger.LogInformation("Lavoro {Id} avviato: {Description}", job.Id, description);
        job.Task = Task.Run(async () =>
        {
            try
            {
                await work(new JobContext(job, job.Cancellation.Token, job.SetResult)).ConfigureAwait(false);
                job.Finish(JobState.Completed, null);
            }
            catch (OperationCanceledException) when (job.Cancellation.IsCancellationRequested)
            {
                job.Finish(JobState.Canceled, null);
            }
            catch (Exception exception)
            {
                _logger.LogWarning(exception, "Lavoro {Id} fallito", job.Id);
                job.Finish(JobState.Failed, exception.Message);
            }
            finally
            {
                job.Cancellation.Dispose();
            }

            _logger.LogInformation("Lavoro {Id} terminato: {State}", job.Id, job.Snapshot().State);
        });
        return true;
    }

    /// <summary>Chiede l'annullamento del lavoro in corso. Falso se non ce n'è uno.</summary>
    public bool Cancel(out JobInfo? job)
    {
        lock (_gate)
        {
            if (_job is not { State: JobState.Running } running)
            {
                job = _job?.Snapshot();
                return false;
            }

            running.RequestCancel();
            job = running.Snapshot();
            return true;
        }
    }

    /// <summary>Attende la fine del lavoro in corso (per i test e per l'arresto ordinato).</summary>
    public Task WaitAsync()
    {
        lock (_gate)
        {
            return _job?.Task ?? Task.CompletedTask;
        }
    }

    /// <summary>Lavoro con stato modificabile; tutti gli accessi passano dal lucchetto del gestore.</summary>
    private sealed class Job : IProgress<PipelineProgress>
    {
        private readonly IReadOnlyDictionary<string, (double Start, double End)> _weights;
        private readonly object _gate;
        private readonly DateTimeOffset _startedAt = DateTimeOffset.UtcNow;
        private double _fraction;
        private string _stage = "avvio";
        private string _message = "Avvio del lavoro";
        private string? _error;
        private bool _cancelRequested;
        private DateTimeOffset? _finishedAt;
        private object? _result;

        public Job(string id, string kind, string? sessionId, string description, IReadOnlyDictionary<string, (double Start, double End)> weights, object gate)
        {
            Id = id;
            Kind = kind;
            SessionId = sessionId;
            Description = description;
            _weights = weights;
            _gate = gate;
        }

        public string Id { get; }

        public string Kind { get; }

        public string? SessionId { get; }

        public string Description { get; }

        public JobState State { get; private set; } = JobState.Running;

        public CancellationTokenSource Cancellation { get; } = new();

        public Task Task { get; set; } = Task.CompletedTask;

        public void Report(PipelineProgress value)
        {
            lock (_gate)
            {
                if (State != JobState.Running)
                {
                    return;
                }

                _stage = value.Stage;
                _message = value.Message;
                if (_weights.TryGetValue(value.Stage, out var range))
                {
                    // L'avanzamento complessivo non torna mai indietro.
                    _fraction = Math.Max(_fraction, range.Start + (range.End - range.Start) * Math.Clamp(value.Fraction, 0, 1));
                }
            }
        }

        public void SetResult(object? result)
        {
            lock (_gate)
            {
                _result = result;
            }
        }

        public void RequestCancel()
        {
            _cancelRequested = true;
            _message = "Annullamento in corso…";
            Cancellation.Cancel();
        }

        public void Finish(JobState state, string? error)
        {
            lock (_gate)
            {
                State = state;
                _error = error;
                _finishedAt = DateTimeOffset.UtcNow;
                switch (state)
                {
                    case JobState.Completed:
                        _fraction = 1;
                        _message = "Completato";
                        break;
                    case JobState.Canceled:
                        _message = "Annullato dall'utente: si può rilanciare";
                        break;
                    case JobState.Failed:
                        _message = "Non riuscito";
                        break;
                }
            }
        }

        public JobInfo Snapshot() => new(
            Id, Kind, SessionId, Description, State, _fraction, _stage, _message, _error, _cancelRequested, _startedAt, _finishedAt, _result);
    }
}
