using HoldsSplitter.Core.Regions;

namespace HoldsSplitter.Core.Tests;

/// <summary>
/// Operazioni manuali sulle regioni (§6.6, §10.2): unisci, dividi, elimina, aggiungi, ricalcola, annulla.
/// </summary>
public sealed class RegionEditTests(AnalyzedSyntheticFixture fixture) : IClassFixture<AnalyzedSyntheticFixture>, IDisposable
{
    private readonly TempDirectory _directory = new();

    /// <inheritdoc />
    public void Dispose() => _directory.Dispose();

    private RegionWorkspace CopyWorkspace()
    {
        var target = Path.Combine(_directory.Path, "analysis");
        Directory.CreateDirectory(target);
        foreach (var file in Directory.GetFiles(fixture.Session.AnalysisDirectory))
        {
            File.Copy(file, Path.Combine(target, Path.GetFileName(file)));
        }

        return RegionWorkspace.Load(target);
    }

    private static RegionInfo Largest(RegionWorkspace workspace) => workspace.Document.Regions.MaxBy(region => region.AreaMm2)!;

    [Fact]
    public void MergeCreatesNewIdAndSavesImmediately()
    {
        var workspace = CopyWorkspace();
        var ids = workspace.Document.Regions.Take(2).Select(region => region.Id).ToArray();
        var cells = workspace.Document.Regions.Take(2).Sum(region => region.Cells);
        var nextId = workspace.Document.NextId;

        var merged = workspace.Merge(ids);
        Assert.Equal(nextId, merged);
        Assert.Equal(cells, workspace.Document.Regions.Single(region => region.Id == merged).Cells);
        Assert.DoesNotContain(workspace.Document.Regions, region => ids.Contains(region.Id));

        var reloaded = RegionWorkspace.Load(workspace.AnalysisDirectory);
        Assert.Contains(reloaded.Document.Regions, region => region.Id == merged);
        Assert.Equal(workspace.Labels.Labels, reloaded.Labels.Labels);
    }

    [Fact]
    public void SplitAlongPolylineCreatesComponentsWithNewIds()
    {
        var workspace = CopyWorkspace();
        var region = Largest(workspace);
        var midX = (region.BoundsMm[0] + region.BoundsMm[2]) / 2;
        var line = new[] { new PointMm(midX, region.BoundsMm[1] - 5), new PointMm(midX, region.BoundsMm[3] + 5) };

        var parts = workspace.Split(region.Id, line);
        Assert.Equal(2, parts.Count);
        Assert.All(parts, id => Assert.True(id > region.Id));
        Assert.DoesNotContain(workspace.Document.Regions, r => r.Id == region.Id);
        var newRegions = workspace.Document.Regions.Where(r => parts.Contains(r.Id)).ToList();
        Assert.True(newRegions.Sum(r => r.Cells) < region.Cells, "le celle entro 1 mm dalla spezzata tornano sfondo");
        Assert.All(newRegions, r => Assert.True(r.BoundsMm[2] <= midX + 1e-9 || r.BoundsMm[0] >= midX - 1e-9));
    }

    [Fact]
    public void DeleteReturnsCellsToBackground()
    {
        var workspace = CopyWorkspace();
        var region = workspace.Document.Regions[0];
        workspace.Delete(region.Id);
        Assert.DoesNotContain(workspace.Labels.Labels, label => label == region.Id);
        Assert.Equal(fixture.Workspace.Document.Regions.Count - 1, workspace.Document.Regions.Count);
    }

    [Fact]
    public void AddPolygonCreatesOrExtendsRegion()
    {
        var workspace = CopyWorkspace();
        var square = new[] { new PointMm(20, 20), new PointMm(50, 20), new PointMm(50, 50), new PointMm(20, 50) };
        var created = workspace.Add(square);
        var info = workspace.Document.Regions.Single(region => region.Id == created);
        Assert.InRange(info.AreaMm2, 30 * 30 * 0.9, 30 * 30 * 1.1);

        // Estensione: la regione indicata cambia forma e quindi identificativo.
        var target = Largest(workspace);
        var x1 = target.BoundsMm[2];
        var y0 = target.BoundsMm[1];
        var y1 = target.BoundsMm[3];
        var extension = new[] { new PointMm(x1 - 2, y0), new PointMm(x1 + 6, y0), new PointMm(x1 + 6, y1), new PointMm(x1 - 2, y1) };
        var extended = workspace.Add(extension, target.Id);
        Assert.NotEqual(target.Id, extended);
        var extendedInfo = workspace.Document.Regions.Single(region => region.Id == extended);
        Assert.True(extendedInfo.Cells > target.Cells);
        Assert.NotEqual(target.Fingerprint, extendedInfo.Fingerprint);
        Assert.DoesNotContain(workspace.Document.Regions, region => region.Id == target.Id);
    }

    [Fact]
    public void UndoRestoresPreviousLabelsWithoutReusingIds()
    {
        var workspace = CopyWorkspace();
        var before = (ushort[])workspace.Labels.Labels.Clone();
        var beforeRegions = workspace.Document.Regions.Select(region => (region.Id, region.Fingerprint)).ToList();
        var merged = workspace.Merge(workspace.Document.Regions.Take(2).Select(region => region.Id).ToArray());
        Assert.True(workspace.Undo());
        Assert.Equal(before, workspace.Labels.Labels);
        Assert.Equal(beforeRegions, workspace.Document.Regions.Select(region => (region.Id, region.Fingerprint)).ToList());
        Assert.True(workspace.Document.NextId > merged, "gli identificativi non vengono riutilizzati dopo l'annullamento");

        var again = workspace.Merge(workspace.Document.Regions.Take(2).Select(region => region.Id).ToArray());
        Assert.True(again > merged);
        Assert.True(workspace.Undo());
        Assert.False(workspace.Undo(), "dopo due annullamenti non resta nulla da annullare");
    }

    [Fact]
    public void UndoDescribesTheUndoneOperation()
    {
        var workspace = CopyWorkspace();
        var ids = workspace.Document.Regions.Select(region => region.Id).ToArray();
        workspace.Delete(ids[0]);
        var deleteOperation = workspace.Document.LastOperation;
        workspace.Delete(ids[1]);
        var secondOperation = workspace.Document.LastOperation;
        Assert.True(workspace.Undo());
        Assert.Equal($"annullamento di: {secondOperation}", workspace.Document.LastOperation);
        Assert.True(workspace.Undo());
        Assert.Equal($"annullamento di: {deleteOperation}", workspace.Document.LastOperation);
    }

    [Fact]
    public void HistoryKeepsTenVersions()
    {
        var workspace = CopyWorkspace();
        for (var k = 0; k < 12; k++)
        {
            workspace.Add([new PointMm(10 + k * 12, 10), new PointMm(18 + k * 12, 10), new PointMm(18 + k * 12, 18), new PointMm(10 + k * 12, 18)]);
        }

        Assert.Equal(RegionWorkspace.HistoryLength, workspace.UndoDepth);
        Assert.Equal(RegionWorkspace.HistoryLength, RegionWorkspace.Load(workspace.AnalysisDirectory).UndoDepth);
        var history = Directory.GetFiles(Path.Combine(workspace.AnalysisDirectory, RegionWorkspace.HistoryDirectory), "*.bin");
        Assert.Equal(RegionWorkspace.HistoryLength, history.Length);
        var undone = 0;
        while (workspace.Undo())
        {
            undone++;
        }

        Assert.Equal(RegionWorkspace.HistoryLength, undone);
        Assert.Equal(0, workspace.UndoDepth);
    }

    /// <summary>
    /// Causa del test instabile della fase 1: un file appena scritto tenuto aperto da un altro processo
    /// (antivirus, indicizzazione, l'API che lo serve) non deve far fallire le operazioni né alterare la storia.
    /// </summary>
    [Fact]
    public async Task LockedFilesDoNotBreakOperationsOrHistory()
    {
        var workspace = CopyWorkspace();
        PointMm[] Square(int k) => [new(10 + k * 12, 10), new(18 + k * 12, 10), new(18 + k * 12, 18), new(10 + k * 12, 18)];
        workspace.Add(Square(0));
        var historyDirectory = Path.Combine(workspace.AnalysisDirectory, RegionWorkspace.HistoryDirectory);
        var oldest = Directory.GetFiles(historyDirectory, "*.bin").Single();

        // Versione più vecchia bloccata senza condivisione dell'eliminazione: quando esce dalla storia non si può cancellare.
        using (new FileStream(oldest, FileMode.Open, FileAccess.Read, FileShare.Read))
        {
            for (var k = 1; k < 12; k++)
            {
                workspace.Add(Square(k));
            }

            Assert.True(File.Exists(oldest), "il file bloccato resta su disco");
            Assert.Equal(RegionWorkspace.HistoryLength, workspace.UndoDepth);
        }

        // labels.bin bloccato per un attimo durante il salvataggio: la sostituzione viene ripetuta.
        var labelsPath = Path.Combine(workspace.AnalysisDirectory, RegionWorkspace.LabelsFile);
        var reader = new FileStream(labelsPath, FileMode.Open, FileAccess.Read, FileShare.Read);
        var release = Task.Delay(150).ContinueWith(_ => reader.Dispose());
        workspace.Add(Square(12));
        await release;
        Assert.Equal(workspace.Labels.Labels, RegionWorkspace.Load(workspace.AnalysisDirectory).Labels.Labels);

        var undone = 0;
        while (workspace.Undo())
        {
            undone++;
        }

        Assert.Equal(RegionWorkspace.HistoryLength, undone);
        workspace.Delete(workspace.Document.Regions[0].Id);
        Assert.False(File.Exists(oldest), "il file rimasto orfano viene eliminato alla prima occasione");
    }

    [Fact]
    public void FailedOperationLeavesStateAndHistoryUnchanged()
    {
        var workspace = CopyWorkspace();
        var before = (ushort[])workspace.Labels.Labels.Clone();
        var region = Largest(workspace);
        var inside = new[]
        {
            new PointMm(region.BoundsMm[0] + 1, region.BoundsMm[1] + 1), new PointMm(region.BoundsMm[0] + 2, region.BoundsMm[1] + 1),
            new PointMm(region.BoundsMm[0] + 2, region.BoundsMm[1] + 1.5),
        };
        var nextId = workspace.Document.NextId;
        Assert.ThrowsAny<Exception>(() => workspace.Add(inside));
        Assert.Equal(before, workspace.Labels.Labels);
        Assert.Equal(nextId, workspace.Document.NextId);
        Assert.Equal(0, workspace.UndoDepth);
    }

    [Fact]
    public void NewDetectionClearsHistory()
    {
        var workspace = CopyWorkspace();
        workspace.Delete(workspace.Document.Regions[0].Id);
        Assert.Equal(1, workspace.UndoDepth);
        var detected = RegionWorkspace.Detect(workspace.AnalysisDirectory, workspace.Raster, new RegionParameters(), 5);
        Assert.Equal(0, detected.UndoDepth);
        Assert.False(detected.Undo());
        Assert.True(detected.Document.Regions.Min(region => region.Id) >= workspace.Document.NextId, "gli identificativi proseguono");
    }

    [Fact]
    public void FingerprintChangesWithMask()
    {
        var workspace = CopyWorkspace();
        var region = Largest(workspace);
        Assert.Equal(region.Fingerprint, workspace.Labels.Fingerprint(region.Id));
        var labels = workspace.Labels.Clone();
        var index = Array.IndexOf(labels.Labels, (ushort)region.Id);
        labels.Labels[index] = 0;
        Assert.NotEqual(region.Fingerprint, labels.Fingerprint(region.Id));
    }

    [Fact]
    public void RecomputeUsesNewParametersAndNewIds()
    {
        var workspace = CopyWorkspace();
        var maxId = workspace.Document.Regions.Max(region => region.Id);
        workspace.Recompute(new RegionParameters { MinHeightMm = 15, OpeningMm = 1, MinAreaMm2 = 300 });
        Assert.All(workspace.Document.Regions, region => Assert.True(region.Id > maxId));
        Assert.True(workspace.Document.Regions.Count < fixture.Workspace.Document.Regions.Count, "con 15 mm la cupola bassa sparisce");
        Assert.Equal(15, workspace.Document.Parameters.MinHeightMm);
    }

    [Fact]
    public void RejectsUnknownRegions()
    {
        var workspace = CopyWorkspace();
        Assert.Throws<ArgumentException>(() => workspace.Delete(9999));
        Assert.Throws<ArgumentException>(() => workspace.Merge([workspace.Document.Regions[0].Id]));
    }
}
