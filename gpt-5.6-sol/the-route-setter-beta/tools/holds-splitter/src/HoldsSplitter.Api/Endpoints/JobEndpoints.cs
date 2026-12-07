using HoldsSplitter.Api.Jobs;

namespace HoldsSplitter.Api.Endpoints;

/// <summary>
/// Stato e annullamento del lavoro unico (§9.2). Il client interroga lo stato circa una volta al secondo.
/// </summary>
public static class JobEndpoints
{
    /// <summary>Registra gli endpoint.</summary>
    public static void Map(WebApplication app)
    {
        app.MapGet("/api/jobs/current", (JobManager jobs) => Results.Ok(new JobResponse(jobs.Current)));
        app.MapPost("/api/jobs/current/cancel", (JobManager jobs) => jobs.Cancel(out var job)
            ? Results.Ok(new JobResponse(job))
            : Results.Json(new ApiError("Nessun lavoro in corso da annullare."), statusCode: StatusCodes.Status409Conflict));
    }
}
