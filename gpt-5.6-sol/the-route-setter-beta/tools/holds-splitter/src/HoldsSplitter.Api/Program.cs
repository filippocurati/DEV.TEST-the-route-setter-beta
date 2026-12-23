using System.Reflection;
using HoldsSplitter.Api;
using HoldsSplitter.Api.Endpoints;
using HoldsSplitter.Api.Jobs;
using HoldsSplitter.Api.Sessions;
using HoldsSplitter.Core;
using HoldsSplitter.Core.Reconstruction;
using HoldsSplitter.Core.Sessions;
using Microsoft.AspNetCore.Http.Json;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Options;

var builder = WebApplication.CreateBuilder(args);

builder.Services.Configure<HoldsSplitterOptions>(builder.Configuration.GetSection(HoldsSplitterOptions.SectionName));
builder.Services.AddSingleton(services => ToolPaths.Resolve(services.GetRequiredService<IOptions<HoldsSplitterOptions>>().Value));
builder.Services.AddSingleton<JobManager>();

// Ricostruzione con il worker Python (§6.8); i test dell'API lo sostituiscono con un finto.
builder.Services.AddSingleton<IReconstructionWorker>(services => new PythonWorkerLauncher(services.GetRequiredService<ToolPaths>()));

// Foto del pannello e riporti dalla foto (worker Python con OpenCV); i test dell'API lo sostituiscono con un finto.
builder.Services.AddSingleton<HoldsSplitter.Core.Photos.IPhotoWorker>(services => new HoldsSplitter.Core.Photos.PythonPhotoWorker(services.GetRequiredService<ToolPaths>()));
builder.Services.AddSingleton<SessionService>();
builder.Services.Configure<JsonOptions>(options =>
{
    // Stesse convenzioni dei file di sessione: camelCase, enumerazioni come testo.
    options.SerializerOptions.PropertyNamingPolicy = JsonFiles.Options.PropertyNamingPolicy;
    options.SerializerOptions.NumberHandling = JsonFiles.Options.NumberHandling;
    foreach (var converter in JsonFiles.Options.Converters)
    {
        options.SerializerOptions.Converters.Add(converter);
    }
});

var app = builder.Build();

// All'avvio nessun lavoro può essere davvero in corso: gli stadi rimasti "in corso" diventano "interrotti" (§7).
var paths = app.Services.GetRequiredService<ToolPaths>();
var recovered = SessionStore.RecoverInterrupted(paths.SessionsRoot);
if (recovered.Count > 0)
{
    app.Logger.LogWarning("Lavori interrotti segnati nelle sessioni: {Sessions}", string.Join(", ", recovered));
}

app.Logger.LogInformation("Radice delle sessioni: {Root}", paths.SessionsRoot);

// Errori dell'API come JSON con messaggio in italiano.
app.Use(async (context, next) =>
{
    try
    {
        await next(context).ConfigureAwait(false);
    }
    catch (ApiException exception) when (!context.Response.HasStarted)
    {
        context.Response.StatusCode = exception.StatusCode;
        await context.Response.WriteAsJsonAsync(new ApiError(exception.Message)).ConfigureAwait(false);
    }
    catch (BadHttpRequestException exception) when (!context.Response.HasStarted)
    {
        context.Response.StatusCode = StatusCodes.Status400BadRequest;
        await context.Response.WriteAsJsonAsync(new ApiError($"Richiesta non valida: {exception.Message}")).ConfigureAwait(false);
    }
    catch (Exception exception) when (!context.Response.HasStarted && context.Request.Path.StartsWithSegments("/api"))
    {
        app.Logger.LogError(exception, "Errore non gestito su {Path}", context.Request.Path);
        context.Response.StatusCode = StatusCodes.Status500InternalServerError;
        await context.Response.WriteAsJsonAsync(new ApiError($"Errore interno: {exception.Message}")).ConfigureAwait(false);
    }
});

// Interfaccia compilata (web/dist), servita dalla stessa applicazione se presente.
var webDist = Path.GetFullPath(Path.Combine(
    app.Environment.ContentRootPath,
    app.Configuration["HoldsSplitter:WebDistPath"] ?? "../../web/dist"));
if (Directory.Exists(webDist))
{
    var fileProvider = new PhysicalFileProvider(webDist);
    app.UseDefaultFiles(new DefaultFilesOptions { FileProvider = fileProvider });
    app.UseStaticFiles(new StaticFileOptions { FileProvider = fileProvider });
}

app.MapGet("/api/health", () => Results.Ok(new HealthResponse(
    "ok",
    typeof(HoldsSplitterOptions).Assembly.GetCustomAttribute<AssemblyInformationalVersionAttribute>()?.InformationalVersion ?? "sconosciuta")));
FileSystemEndpoints.Map(app);
SessionEndpoints.Map(app);
AnalysisEndpoints.Map(app);
JobEndpoints.Map(app);
HoldEndpoints.Map(app);
ZoneEndpoints.Map(app);
PhotoEndpoints.Map(app);
SmoothingEndpoints.Map(app);

// Percorsi /api sconosciuti: 404 in JSON, non la pagina dell'interfaccia.
app.Map("/api/{**rest}", () => Results.Json(new ApiError("Risorsa non trovata."), statusCode: StatusCodes.Status404NotFound));

app.Run();

/// <summary>
/// Risposta del controllo di stato del servizio.
/// </summary>
/// <param name="Status">Stato del servizio.</param>
/// <param name="Version">Versione del nucleo.</param>
public sealed record HealthResponse(string Status, string Version);

/// <summary>
/// Classe di avvio, resa pubblica per i test di integrazione con <c>WebApplicationFactory</c>.
/// </summary>
public partial class Program;
