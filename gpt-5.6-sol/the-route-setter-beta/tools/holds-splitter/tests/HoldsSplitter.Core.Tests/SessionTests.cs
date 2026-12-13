using HoldsSplitter.Core.Sessions;

namespace HoldsSplitter.Core.Tests;

/// <summary>
/// Sessioni su disco (§7, §10.2): salvataggio e rilettura, lavoro interrotto, invalidazione, sorgente cambiato.
/// </summary>
public sealed class SessionTests : IDisposable
{
    private readonly TempDirectory _directory = new();

    public void Dispose() => _directory.Dispose();

    private Session CreateSession(string name = "Pannello Rosso", string? source = null)
    {
        source ??= _directory.File("sorgente.glb");
        if (!File.Exists(source))
        {
            File.WriteAllBytes(source, new byte[100]);
        }

        return SessionStore.Create(
            _directory.File("sessions"),
            name,
            SessionStore.DescribeSource(source, 10, 20, true),
            new SessionUserData { PanelLongMm = 1200, PanelShortMm = 560, ExpectedHolds = 7 },
            new SessionAnalysisParameters { CellMm = 0.75 });
    }

    [Fact]
    public void SavesAndReloads()
    {
        var session = CreateSession();
        Assert.StartsWith(_directory.File("sessions"), session.Directory);
        Assert.Matches(@"^\d{8}-\d{6}-pannello-rosso$", Path.GetFileName(session.Directory));
        foreach (var child in new[] { "analysis", "holds", "logs" })
        {
            Assert.True(Directory.Exists(Path.Combine(session.Directory, child)));
        }

        session.MarkCompleted(Stages.Analysis, "fatto", TimeSpan.FromSeconds(3.25));
        var reopened = SessionStore.Open(session.Directory);
        Assert.Empty(reopened.Warnings);
        Assert.Equal("Pannello Rosso", reopened.Document.Name);
        Assert.Equal(1200, reopened.Document.User.PanelLongMm);
        Assert.Equal(560, reopened.Document.User.PanelShortMm);
        Assert.Equal(7, reopened.Document.User.ExpectedHolds);
        Assert.Equal(0.75, reopened.Document.Parameters.CellMm);
        Assert.Equal(StageState.Completed, reopened.GetStage(Stages.Analysis).State);
        Assert.Equal(3.25, reopened.GetStage(Stages.Analysis).DurationSeconds);
        Assert.Equal("fatto", reopened.GetStage(Stages.Analysis).Message);
        Assert.Equal(StageState.NotRun, reopened.GetStage(Stages.Export).State);

        var listed = SessionStore.List(_directory.File("sessions"));
        Assert.Single(listed);
        Assert.Equal(reopened.Document.Id, listed[0].Id);
        Assert.Throws<InvalidOperationException>(() => SessionStore.Create(_directory.File("sessions"), "x",
            new SessionSource(), new SessionUserData(), new SessionAnalysisParameters(), session.Directory));
    }

    [Fact]
    public void RunningStageBecomesInterrupted()
    {
        var session = CreateSession();
        session.MarkCompleted(Stages.Analysis, null, TimeSpan.Zero);
        session.MarkRunning(Stages.Extraction);
        var reopened = SessionStore.Open(session.Directory);
        Assert.Equal(StageState.Interrupted, reopened.GetStage(Stages.Extraction).State);
        Assert.Contains(reopened.Warnings, warning => warning.Contains("interrotto"));
        Assert.Equal(StageState.Interrupted, SessionStore.Open(session.Directory).GetStage(Stages.Extraction).State);
    }

    [Fact]
    public void CompletingAStageInvalidatesLaterOnes()
    {
        var session = CreateSession();
        foreach (var stage in new[] { Stages.Analysis, Stages.Extraction, Stages.Reconstruction })
        {
            session.MarkCompleted(stage, null, TimeSpan.Zero);
        }

        session.MarkCompleted(Stages.Analysis, null, TimeSpan.Zero);
        var reopened = SessionStore.Open(session.Directory);
        Assert.Equal(StageState.Completed, reopened.GetStage(Stages.Analysis).State);
        Assert.Equal(StageState.Stale, reopened.GetStage(Stages.Extraction).State);
        Assert.Equal(StageState.Stale, reopened.GetStage(Stages.Reconstruction).State);
        Assert.Equal(StageState.NotRun, reopened.GetStage(Stages.Export).State);

        reopened.MarkCompleted(Stages.Extraction, null, TimeSpan.Zero);
        Assert.Equal(StageState.Stale, reopened.GetStage(Stages.Reconstruction).State);
        reopened.MarkFailed(Stages.Reconstruction, "errore", TimeSpan.Zero);
        Assert.Equal(StageState.Failed, SessionStore.Open(session.Directory).GetStage(Stages.Reconstruction).State);
    }

    [Fact]
    public void WarnsWhenSourceChangesOrDisappears()
    {
        var source = _directory.File("modello.glb");
        File.WriteAllBytes(source, new byte[100]);
        var session = CreateSession(source: source);
        Assert.Empty(SessionStore.Open(session.Directory).Warnings);

        File.WriteAllBytes(source, new byte[120]);
        Assert.Contains(SessionStore.Open(session.Directory).Warnings, warning => warning.Contains("cambiato"));

        File.WriteAllBytes(source, new byte[100]);
        File.SetLastWriteTimeUtc(source, DateTime.UtcNow.AddDays(-3));
        Assert.Contains(SessionStore.Open(session.Directory).Warnings, warning => warning.Contains("data di modifica"));

        File.Delete(source);
        Assert.Contains(SessionStore.Open(session.Directory).Warnings, warning => warning.Contains("non esiste più"));
    }

    [Fact]
    public void OpenFailsWithoutSessionFile()
    {
        Assert.Throws<FileNotFoundException>(() => SessionStore.Open(_directory.Path));
    }

    [Theory]
    [InlineData("Pannello Rosso", "pannello-rosso")]
    [InlineData("  Città — Già 2!  ", "citta-gia-2")]
    [InlineData("ŠŽ_abc..DEF", "sz-abc-def")]
    public void NormalizesNames(string name, string expected)
    {
        Assert.Equal(expected, SessionStore.NormalizeName(name));
    }

    [Fact]
    public void DeleteOnlyRemovesSessionsUnderRoot()
    {
        var session = CreateSession();
        var outside = _directory.File("fuori");
        Directory.CreateDirectory(outside);
        File.WriteAllText(Path.Combine(outside, SessionStore.FileName), "{}");
        Assert.Throws<InvalidOperationException>(() => SessionStore.Delete(_directory.File("sessions"), outside));
        Assert.Throws<InvalidOperationException>(() => SessionStore.Delete(_directory.File("sessions"), _directory.File("sessions")));
        Assert.True(Directory.Exists(outside));

        var source = session.Document.Source.Path;
        SessionStore.Delete(_directory.File("sessions"), session.Directory);
        Assert.False(Directory.Exists(session.Directory));
        Assert.True(File.Exists(source));
    }

    [Fact]
    public void PipelineRequiresAnalysisBeforeExtraction()
    {
        var session = CreateSession();
        Assert.Throws<InvalidOperationException>(() => SessionPipeline.Extract(session, null));
    }
}
