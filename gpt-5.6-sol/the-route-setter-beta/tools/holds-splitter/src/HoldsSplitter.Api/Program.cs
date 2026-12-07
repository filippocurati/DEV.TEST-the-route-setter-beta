using System.Reflection;
using HoldsSplitter.Core;
using Microsoft.Extensions.FileProviders;

var builder = WebApplication.CreateBuilder(args);

builder.Services.Configure<HoldsSplitterOptions>(builder.Configuration.GetSection(HoldsSplitterOptions.SectionName));

var app = builder.Build();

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
