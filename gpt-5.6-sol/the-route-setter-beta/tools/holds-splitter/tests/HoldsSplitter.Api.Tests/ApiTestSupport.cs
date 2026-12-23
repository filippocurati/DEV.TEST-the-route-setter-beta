using System.Net.Http.Json;
using System.Text.Json.Nodes;
using HoldsSplitter.Core.Reconstruction;
using HoldsSplitter.Core.Synthetic;
using HoldsSplitter.Core.Tests;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;

namespace HoldsSplitter.Api.Tests;

/// <summary>
/// Applicazione di prova con una radice delle sessioni temporanea e un modello sintetico (§10.1) generato all'avvio.
/// </summary>
public class ApiFactory : WebApplicationFactory<Program>
{
    /// <summary>Crea la cartella temporanea e il modello sintetico.</summary>
    public ApiFactory()
    {
        Directory = Path.Combine(Path.GetTempPath(), "holds-splitter-tests", "api-" + Guid.NewGuid().ToString("N"));
        System.IO.Directory.CreateDirectory(Directory);
        SessionsRoot = Path.Combine(Directory, "sessions");
        System.IO.Directory.CreateDirectory(SessionsRoot);
        ModelPath = Path.Combine(Directory, "modelli", "sintetico.glb");
        System.IO.Directory.CreateDirectory(Path.GetDirectoryName(ModelPath)!);
        SyntheticPanelGenerator.Generate(ModelPath);
    }

    /// <summary>Cartella temporanea della prova.</summary>
    public string Directory { get; }

    /// <summary>Radice delle sessioni usata dall'API.</summary>
    public string SessionsRoot { get; }

    /// <summary>Modello sintetico.</summary>
    public string ModelPath { get; }

    /// <summary>Finto worker di ricostruzione al posto di Python (§10.2).</summary>
    public FakeWorker Worker { get; } = new();

    /// <summary>Finto worker delle foto al posto di Python.</summary>
    public FakePhotoWorker PhotoWorker { get; } = new();

    /// <inheritdoc />
    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseSetting("HoldsSplitter:SessionsRoot", SessionsRoot);
        builder.UseSetting("HoldsSplitter:WebDistPath", Path.Combine(Directory, "nessuna-interfaccia"));
        builder.ConfigureTestServices(services =>
        {
            services.AddSingleton<IReconstructionWorker>(Worker);
            services.AddSingleton<HoldsSplitter.Core.Photos.IPhotoWorker>(PhotoWorker);
        });
    }

    /// <inheritdoc />
    protected override void Dispose(bool disposing)
    {
        base.Dispose(disposing);
        try
        {
            System.IO.Directory.Delete(Directory, recursive: true);
        }
        catch (IOException)
        {
            // Un file ancora aperto non deve far fallire i test.
        }
    }
}

/// <summary>
/// Richieste ricorrenti dei test dell'API.
/// </summary>
public static class ApiCalls
{
    /// <summary>Corpo di creazione di una sessione sul modello sintetico (cella di 1,2 mm, come richiede il sintetico).</summary>
    public static object CreateBody(string modelPath, string name = "Sintetico API", bool analyze = true) => new
    {
        name,
        sourcePath = modelPath,
        panelLongMm = 600,
        panelShortMm = 300,
        hasGlossyHolds = false,
        expectedHolds = 5,
        cellMm = 1.2,
        analyze,
    };

    /// <summary>Legge il corpo JSON di una risposta.</summary>
    public static async Task<JsonNode> Json(this HttpResponseMessage response) =>
        JsonNode.Parse(await response.Content.ReadAsStringAsync()) ?? throw new InvalidDataException("Risposta vuota.");

    /// <summary>Attende la fine del lavoro corrente interrogando l'API, come fa il browser.</summary>
    public static async Task<JsonNode> WaitForJob(HttpClient client, TimeSpan? timeout = null)
    {
        var deadline = DateTime.UtcNow + (timeout ?? TimeSpan.FromSeconds(90));
        while (true)
        {
            var job = (await (await client.GetAsync("/api/jobs/current")).Json())["job"];
            if (job is not null && (string?)job["state"] != "running")
            {
                return job;
            }

            if (DateTime.UtcNow > deadline)
            {
                throw new TimeoutException("Il lavoro non è terminato in tempo.");
            }

            await Task.Delay(100);
        }
    }

    /// <summary>Crea una sessione, la analizza e restituisce l'identificativo.</summary>
    public static async Task<string> CreateAnalyzedSession(HttpClient client, string modelPath, string name = "Sintetico API")
    {
        var response = await client.PostAsJsonAsync("/api/sessions", CreateBody(modelPath, name));
        Assert.Equal(System.Net.HttpStatusCode.Created, response.StatusCode);
        var body = await response.Json();
        var id = (string)body["session"]!["session"]!["id"]!;
        Assert.NotNull(body["job"]);
        var job = await WaitForJob(client);
        Assert.Equal("completed", (string?)job["state"]);
        return id;
    }
}
