using HoldsSplitter.Core.Imaging;
using HoldsSplitter.Core.Panel;
using HoldsSplitter.Core.Raster;

namespace HoldsSplitter.Core.Regions;

/// <summary>
/// Punto 2D nel riferimento del pannello, in millimetri.
/// </summary>
/// <param name="X">Coordinata X.</param>
/// <param name="Y">Coordinata Y.</param>
public readonly record struct PointMm(double X, double Y);

/// <summary>
/// Etichette e regioni di una sessione con le operazioni di modifica manuale (§6.6).
/// Ogni operazione salva subito su disco; le ultime dieci versioni restano per l'annullamento.
/// </summary>
public sealed class RegionWorkspace
{
    /// <summary>Numero di versioni conservate per l'annullamento.</summary>
    public const int HistoryLength = 10;

    /// <summary>Nome del file delle etichette.</summary>
    public const string LabelsFile = "labels.bin";

    /// <summary>Nome del file delle regioni.</summary>
    public const string RegionsFile = "regions.json";

    /// <summary>Nome della cartella delle versioni precedenti.</summary>
    public const string HistoryDirectory = "labels.history";

    /// <summary>Nome dell'immagine di anteprima delle regioni.</summary>
    public const string PreviewFile = "labels-preview.png";

    private RegionWorkspace(string analysisDirectory, AnalysisRaster raster, LabelMap labels, RegionsDocument document)
    {
        AnalysisDirectory = analysisDirectory;
        Raster = raster;
        Labels = labels;
        Document = document;
    }

    /// <summary>Cartella <c>analysis</c> della sessione.</summary>
    public string AnalysisDirectory { get; }

    /// <summary>Raster di analisi.</summary>
    public AnalysisRaster Raster { get; }

    /// <summary>Etichette correnti.</summary>
    public LabelMap Labels { get; private set; }

    /// <summary>Documento delle regioni corrente.</summary>
    public RegionsDocument Document { get; private set; }

    /// <summary>
    /// Esegue l'identificazione automatica e salva etichette, regioni e anteprima. Se esiste già un
    /// <c>regions.json</c>, gli identificativi proseguono dal suo <c>nextId</c>.
    /// </summary>
    public static RegionWorkspace Detect(string analysisDirectory, AnalysisRaster raster, RegionParameters parameters, int? expectedHolds)
    {
        var previous = JsonFiles.ReadIfExists<RegionsDocument>(Path.Combine(analysisDirectory, RegionsFile));
        var nextId = previous?.NextId ?? 1;
        var labels = RegionDetector.Detect(raster, parameters, ref nextId);
        var document = new RegionsDocument
        {
            NextId = nextId,
            Revision = (previous?.Revision ?? 0) + 1,
            LastOperation = "identificazione automatica",
            Parameters = parameters,
            ExpectedHolds = expectedHolds,
        };
        var workspace = new RegionWorkspace(analysisDirectory, raster, labels, document);
        workspace.Refresh();
        workspace.Save();
        return workspace;
    }

    /// <summary>
    /// Apre etichette e regioni salvate in una cartella di analisi.
    /// </summary>
    public static RegionWorkspace Load(string analysisDirectory)
    {
        var panel = JsonFiles.Read<PanelDocument>(Path.Combine(analysisDirectory, "panel.json"));
        var raster = AnalysisRaster.Load(analysisDirectory, panel.RasterWidth, panel.RasterHeight, panel.CellMm);
        var labels = LabelMap.Load(Path.Combine(analysisDirectory, LabelsFile), panel.RasterWidth, panel.RasterHeight, panel.CellMm);
        var document = JsonFiles.Read<RegionsDocument>(Path.Combine(analysisDirectory, RegionsFile));
        return new RegionWorkspace(analysisDirectory, raster, labels, document);
    }

    /// <summary>Unisce più regioni in una nuova regione.</summary>
    /// <returns>Identificativo della nuova regione.</returns>
    public int Merge(IReadOnlyCollection<int> ids)
    {
        var set = ids.ToHashSet();
        if (set.Count < 2)
        {
            throw new ArgumentException("Per unire servono almeno due regioni.");
        }

        RequireExisting(set);
        PushHistory();
        var newId = AllocateId();
        for (var cell = 0; cell < Labels.Labels.Length; cell++)
        {
            if (set.Contains(Labels.Labels[cell]))
            {
                Labels.Labels[cell] = (ushort)newId;
            }
        }

        Commit($"unione di {string.Join(", ", set.Order())} in {newId}");
        return newId;
    }

    /// <summary>
    /// Divide una regione lungo una spezzata: le celle entro <paramref name="widthMm"/> dalla spezzata tornano sfondo,
    /// poi la regione viene rietichettata nelle sue componenti, ciascuna con un identificativo nuovo.
    /// </summary>
    /// <returns>Identificativi delle regioni risultanti.</returns>
    public IReadOnlyList<int> Split(int id, IReadOnlyList<PointMm> polyline, double widthMm = 1)
    {
        if (polyline.Count < 2)
        {
            throw new ArgumentException("La spezzata deve avere almeno due punti.");
        }

        RequireExisting([id]);
        PushHistory();
        var w = Labels.Width;
        var h = Labels.Height;
        var cellMm = Labels.CellMm;
        var mask = new bool[w * h];
        for (var cell = 0; cell < mask.Length; cell++)
        {
            if (Labels.Labels[cell] != id)
            {
                continue;
            }

            var x = (cell % w + 0.5) * cellMm;
            var y = (cell / w + 0.5) * cellMm;
            if (DistanceToPolyline(x, y, polyline) <= widthMm)
            {
                Labels.Labels[cell] = 0;
            }
            else
            {
                mask[cell] = true;
            }
        }

        var components = RegionDetector.ConnectedComponents(mask, w, h, out var count);
        var newIds = new int[count + 1];
        for (var component = 1; component <= count; component++)
        {
            newIds[component] = AllocateId();
        }

        for (var cell = 0; cell < components.Length; cell++)
        {
            if (components[cell] != 0)
            {
                Labels.Labels[cell] = (ushort)newIds[components[cell]];
            }
        }

        var result = newIds.Skip(1).ToArray();
        Commit($"divisione di {id} in {string.Join(", ", result)}");
        return result;
    }

    /// <summary>Elimina una regione: le sue celle tornano sfondo.</summary>
    public void Delete(int id)
    {
        RequireExisting([id]);
        PushHistory();
        for (var cell = 0; cell < Labels.Labels.Length; cell++)
        {
            if (Labels.Labels[cell] == id)
            {
                Labels.Labels[cell] = 0;
            }
        }

        Commit($"eliminazione di {id}");
    }

    /// <summary>
    /// Aggiunge le celle di sfondo interne a un poligono: diventano una nuova regione oppure estendono
    /// la regione indicata, che riceve un identificativo nuovo perché cambia forma.
    /// </summary>
    /// <returns>Identificativo della regione risultante.</returns>
    public int Add(IReadOnlyList<PointMm> polygon, int? targetId = null)
    {
        if (polygon.Count < 3)
        {
            throw new ArgumentException("Il poligono deve avere almeno tre vertici.");
        }

        if (targetId is not null)
        {
            RequireExisting([targetId.Value]);
        }

        PushHistory();
        var newId = AllocateId();
        var w = Labels.Width;
        var cellMm = Labels.CellMm;
        var added = 0;
        for (var cell = 0; cell < Labels.Labels.Length; cell++)
        {
            var label = Labels.Labels[cell];
            if (targetId is not null && label == targetId)
            {
                Labels.Labels[cell] = (ushort)newId;
                continue;
            }

            if (label != 0)
            {
                continue;
            }

            var x = (cell % w + 0.5) * cellMm;
            var y = (cell / w + 0.5) * cellMm;
            if (PointInPolygon(x, y, polygon))
            {
                Labels.Labels[cell] = (ushort)newId;
                added++;
            }
        }

        if (added == 0 && targetId is null)
        {
            throw new InvalidOperationException("Il poligono non contiene celle di sfondo.");
        }

        Commit(targetId is null ? $"aggiunta della regione {newId}" : $"estensione di {targetId} in {newId}");
        return newId;
    }

    /// <summary>
    /// Riesegue l'identificazione automatica con nuovi parametri. Annulla le modifiche manuali.
    /// </summary>
    public void Recompute(RegionParameters parameters)
    {
        PushHistory();
        var nextId = Document.NextId;
        Labels = RegionDetector.Detect(Raster, parameters, ref nextId);
        Document.NextId = nextId;
        Document.Parameters = parameters;
        Commit("nuova identificazione automatica");
    }

    /// <summary>Annulla l'ultima operazione. Restituisce falso se non c'è nulla da annullare.</summary>
    public bool Undo()
    {
        var history = Path.Combine(AnalysisDirectory, HistoryDirectory);
        var latest = ListHistory(history).LastOrDefault();
        if (latest is null)
        {
            return false;
        }

        var labels = LabelMap.Load(latest + ".bin", Labels.Width, Labels.Height, Labels.CellMm);
        var document = JsonFiles.Read<RegionsDocument>(latest + ".json");
        document.NextId = Math.Max(document.NextId, Document.NextId); // gli identificativi non vengono mai riutilizzati
        document.Revision = Document.Revision + 1;
        document.LastOperation = $"annullamento di: {Document.LastOperation}";
        Labels = labels;
        Document = document;
        File.Delete(latest + ".bin");
        File.Delete(latest + ".json");
        Save();
        return true;
    }

    /// <summary>Salva etichette, regioni e anteprima.</summary>
    public void Save()
    {
        Directory.CreateDirectory(AnalysisDirectory);
        var labelsPath = Path.Combine(AnalysisDirectory, LabelsFile);
        var temporary = labelsPath + ".tmp";
        Labels.Save(temporary);
        File.Move(temporary, labelsPath, overwrite: true);
        JsonFiles.WriteAtomic(Path.Combine(AnalysisDirectory, RegionsFile), Document);
        RasterImages.WriteLabelsPreview(Path.Combine(AnalysisDirectory, PreviewFile), Raster, Labels, Document.Regions);
    }

    private void Commit(string operation)
    {
        Document.Revision++;
        Document.LastOperation = operation;
        Refresh();
        Save();
    }

    private void Refresh()
    {
        Document.Regions = RegionDetector.ComputeStatistics(Raster, Labels);
        Document.ExpectedComparison = RegionDetector.CompareExpected(Document.Regions.Count, Document.ExpectedHolds);
    }

    private int AllocateId()
    {
        if (Document.NextId > ushort.MaxValue)
        {
            throw new InvalidOperationException("Identificativi delle regioni esauriti (massimo 65535).");
        }

        return Document.NextId++;
    }

    private void RequireExisting(IEnumerable<int> ids)
    {
        var existing = Document.Regions.Select(region => region.Id).ToHashSet();
        var missing = ids.Where(id => !existing.Contains(id)).ToArray();
        if (missing.Length > 0)
        {
            throw new ArgumentException($"Regioni inesistenti: {string.Join(", ", missing)}.");
        }
    }

    private void PushHistory()
    {
        var history = Path.Combine(AnalysisDirectory, HistoryDirectory);
        Directory.CreateDirectory(history);
        var stem = Path.Combine(history, Document.Revision.ToString("D6", System.Globalization.CultureInfo.InvariantCulture));
        Labels.Save(stem + ".bin");
        JsonFiles.WriteAtomic(stem + ".json", Document);
        var entries = ListHistory(history);
        foreach (var old in entries.Take(Math.Max(0, entries.Count - HistoryLength)))
        {
            File.Delete(old + ".bin");
            File.Delete(old + ".json");
        }
    }

    private static List<string> ListHistory(string history) =>
        Directory.Exists(history)
            ? Directory.GetFiles(history, "*.bin")
                .Select(path => Path.Combine(history, Path.GetFileNameWithoutExtension(path)))
                .Where(stem => File.Exists(stem + ".json"))
                .Order(StringComparer.Ordinal)
                .ToList()
            : [];

    /// <summary>Distanza di un punto da una spezzata, in mm.</summary>
    public static double DistanceToPolyline(double x, double y, IReadOnlyList<PointMm> polyline)
    {
        var best = double.MaxValue;
        for (var k = 0; k + 1 < polyline.Count; k++)
        {
            var a = polyline[k];
            var b = polyline[k + 1];
            var dx = b.X - a.X;
            var dy = b.Y - a.Y;
            var length2 = dx * dx + dy * dy;
            var t = length2 > 0 ? Math.Clamp(((x - a.X) * dx + (y - a.Y) * dy) / length2, 0, 1) : 0;
            var px = a.X + t * dx - x;
            var py = a.Y + t * dy - y;
            best = Math.Min(best, Math.Sqrt(px * px + py * py));
        }

        return best;
    }

    /// <summary>Vero se il punto è interno al poligono (regola pari-dispari).</summary>
    public static bool PointInPolygon(double x, double y, IReadOnlyList<PointMm> polygon)
    {
        var inside = false;
        for (int k = 0, previous = polygon.Count - 1; k < polygon.Count; previous = k++)
        {
            var a = polygon[k];
            var b = polygon[previous];
            if ((a.Y > y) != (b.Y > y) && x < (b.X - a.X) * (y - a.Y) / (b.Y - a.Y) + a.X)
            {
                inside = !inside;
            }
        }

        return inside;
    }
}
