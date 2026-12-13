using System.Net;
using System.Net.Http.Json;
using HoldsSplitter.Core;
using HoldsSplitter.Core.Sessions;

namespace HoldsSplitter.Api.Tests;

/// <summary>
/// Ripresa dopo un'interruzione (§7): all'avvio del server un lavoro rimasto "in corso" diventa "interrotto"
/// e può essere rilanciato.
/// </summary>
public sealed class RecoveryTests : IDisposable
{
    private readonly ApiFactory _factory = new();

    /// <inheritdoc />
    public void Dispose() => _factory.Dispose();

    [Fact]
    public async Task RunningStageBecomesInterruptedAtStartupAndCanBeRerun()
    {
        // Sessione lasciata "in corso" da un server fermato durante l'analisi.
        var session = SessionPipeline.Create(new AnalyzeRequest
        {
            SourcePath = _factory.ModelPath,
            Name = "Interrotta",
            PanelLongMm = 600,
            PanelShortMm = 300,
            CellMm = 1.2,
            AutoCellSize = false,
        }, _factory.SessionsRoot);
        session.MarkRunning(Stages.Analysis);

        using var client = _factory.CreateClient();
        var detail = await (await client.GetAsync($"/api/sessions/{session.Document.Id}")).Json();
        Assert.Equal("interrupted", (string?)detail["session"]!["stages"]!["analysis"]!["state"]);
        Assert.False((bool)detail["busy"]!);
        Assert.Equal("interrupted", (string?)JsonFiles.Read<SessionDocument>(session.DocumentPath).Stages[Stages.Analysis].State.ToString().ToLowerInvariant());

        Assert.Equal(HttpStatusCode.Accepted, (await client.PostAsJsonAsync($"/api/sessions/{session.Document.Id}/analyze", new { })).StatusCode);
        Assert.Equal("completed", (string?)(await ApiCalls.WaitForJob(client))["state"]);
        var rerun = await (await client.GetAsync($"/api/sessions/{session.Document.Id}")).Json();
        Assert.Equal("completed", (string?)rerun["session"]!["stages"]!["analysis"]!["state"]);
        Assert.NotNull(rerun["analysis"]);
    }
}
