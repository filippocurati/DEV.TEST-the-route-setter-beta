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
/// Esito di "aggiungi" con un poligono.
/// </summary>
/// <param name="Id">Identificativo della regione risultante.</param>
/// <param name="Incorporated">Regioni contenute (quasi) per intero nel poligono e incorporate.</param>
/// <param name="PartiallyCovered">Regioni toccate solo in parte dal poligono, rimaste separate.</param>
/// <param name="Notices">Avvisi per l'utente (una riga per ogni regione rimasta separata).</param>
public sealed record RegionAddResult(int Id, IReadOnlyList<int> Incorporated, IReadOnlyList<int> PartiallyCovered, IReadOnlyList<string> Notices);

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

    /// <summary>Unioni automatiche dell'identificazione appena eseguita, da segnare nelle regioni al prossimo ricalcolo.</summary>
    private IReadOnlyList<HoleMerge> _pendingMerges = [];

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
    /// <c>regions.json</c>, gli identificativi proseguono dal suo <c>nextId</c>. La storia per l'annullamento
    /// viene svuotata: le versioni precedenti appartengono a un'analisi diversa, forse con un altro raster.
    /// </summary>
    /// <param name="analysisDirectory">Cartella <c>analysis</c> della sessione.</param>
    /// <param name="raster">Raster di analisi.</param>
    /// <param name="parameters">Parametri dell'identificazione.</param>
    /// <param name="expectedHolds">Prese attese, se indicate.</param>
    /// <param name="mergeGlossyHoles">Vero con le prese lucide: unisce le regioni separate da buchi senza dati.</param>
    public static RegionWorkspace Detect(string analysisDirectory, AnalysisRaster raster, RegionParameters parameters, int? expectedHolds, bool mergeGlossyHoles = false)
    {
        var previous = JsonFiles.ReadIfExists<RegionsDocument>(Path.Combine(analysisDirectory, RegionsFile));
        var nextId = previous?.NextId ?? 1;
        var labels = RegionDetector.Detect(raster, parameters, ref nextId, mergeGlossyHoles, out var merges);
        var document = new RegionsDocument
        {
            NextId = nextId,
            Revision = (previous?.Revision ?? 0) + 1,
            LastOperation = DetectionDescription("identificazione automatica", merges),
            Parameters = parameters,
            MergeGlossyHoles = mergeGlossyHoles,
            ExpectedHolds = expectedHolds,
        };
        var workspace = new RegionWorkspace(analysisDirectory, raster, labels, document);
        workspace._pendingMerges = merges;
        workspace.Refresh();
        workspace.ClearHistory();
        workspace.Save(writePreview: true);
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
        return Mutate(() =>
        {
            var newId = AllocateId();
            for (var cell = 0; cell < Labels.Labels.Length; cell++)
            {
                if (set.Contains(Labels.Labels[cell]))
                {
                    Labels.Labels[cell] = (ushort)newId;
                }
            }

            return (newId, $"unione di {string.Join(", ", set.Order())} in {newId}");
        });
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
        return Mutate<IReadOnlyList<int>>(() =>
        {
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
            return (result, $"divisione di {id} in {string.Join(", ", result)}");
        });
    }

    /// <summary>Elimina una regione: le sue celle tornano sfondo.</summary>
    public void Delete(int id)
    {
        RequireExisting([id]);
        Mutate(() =>
        {
            for (var cell = 0; cell < Labels.Labels.Length; cell++)
            {
                if (Labels.Labels[cell] == id)
                {
                    Labels.Labels[cell] = 0;
                }
            }

            return (0, $"eliminazione di {id}");
        });
    }

    /// <summary>
    /// Quota minima delle celle di una regione che deve cadere nel poligono di "aggiungi" perché la regione
    /// venga incorporata nella nuova.
    /// </summary>
    public const double AddIncorporateFraction = 0.9;

    /// <summary>
    /// Aggiunge le celle di sfondo interne a un poligono: diventano una nuova regione oppure estendono
    /// la regione indicata, che riceve un identificativo nuovo perché cambia forma.
    /// </summary>
    /// <returns>Identificativo della regione risultante.</returns>
    public int Add(IReadOnlyList<PointMm> polygon, int? targetId = null) => AddPolygon(polygon, targetId).Id;

    /// <summary>
    /// Come <see cref="Add"/>, e in più incorpora nella regione risultante le regioni che stanno (quasi) per intero
    /// nel poligono (almeno <see cref="AddIncorporateFraction"/> delle celle). Le regioni toccate solo in parte
    /// restano separate e vengono elencate negli avvisi dell'esito.
    /// </summary>
    public RegionAddResult AddPolygon(IReadOnlyList<PointMm> polygon, int? targetId = null)
    {
        if (polygon.Count < 3)
        {
            throw new ArgumentException("Il poligono deve avere almeno tre vertici.");
        }

        if (targetId is not null)
        {
            RequireExisting([targetId.Value]);
        }

        return Mutate(() =>
        {
            var w = Labels.Width;
            var h = Labels.Height;
            var cellMm = Labels.CellMm;

            // Celle interne al poligono, cercate solo nel suo ingombro.
            var i0 = Math.Clamp((int)Math.Floor(polygon.Min(point => point.X) / cellMm), 0, w - 1);
            var i1 = Math.Clamp((int)Math.Ceiling(polygon.Max(point => point.X) / cellMm), 0, w - 1);
            var j0 = Math.Clamp((int)Math.Floor(polygon.Min(point => point.Y) / cellMm), 0, h - 1);
            var j1 = Math.Clamp((int)Math.Ceiling(polygon.Max(point => point.Y) / cellMm), 0, h - 1);
            var inside = new List<int>();
            var insideByRegion = new Dictionary<int, int>();
            for (var j = j0; j <= j1; j++)
            {
                for (var i = i0; i <= i1; i++)
                {
                    if (!PointInPolygon((i + 0.5) * cellMm, (j + 0.5) * cellMm, polygon))
                    {
                        continue;
                    }

                    var cell = j * w + i;
                    inside.Add(cell);
                    int label = Labels.Labels[cell];
                    if (label != 0 && label != targetId)
                    {
                        insideByRegion[label] = insideByRegion.GetValueOrDefault(label) + 1;
                    }
                }
            }

            var regionCells = Document.Regions.ToDictionary(region => region.Id, region => region.Cells);
            var incorporated = new List<int>();
            var partial = new List<(int Id, double Fraction)>();
            foreach (var (id, count) in insideByRegion.OrderBy(pair => pair.Key))
            {
                var fraction = (double)count / regionCells[id];
                if (fraction >= AddIncorporateFraction)
                {
                    incorporated.Add(id);
                }
                else
                {
                    partial.Add((id, fraction));
                }
            }

            var added = inside.Count(cell => Labels.Labels[cell] == 0);
            if (added == 0 && incorporated.Count == 0)
            {
                throw new InvalidOperationException("Il poligono non contiene celle di sfondo né regioni intere.");
            }

            var newId = AllocateId();
            foreach (var cell in inside)
            {
                if (Labels.Labels[cell] == 0)
                {
                    Labels.Labels[cell] = (ushort)newId;
                }
            }

            var absorbed = incorporated.ToHashSet();
            if (targetId is not null)
            {
                absorbed.Add(targetId.Value);
            }

            if (absorbed.Count > 0)
            {
                for (var cell = 0; cell < Labels.Labels.Length; cell++)
                {
                    if (absorbed.Contains(Labels.Labels[cell]))
                    {
                        Labels.Labels[cell] = (ushort)newId;
                    }
                }
            }

            var notices = partial
                .Select(item => string.Format(
                    ItalianNumbers.Format,
                    "La regione {0} resta separata: solo il {1:0}% delle sue celle è dentro il poligono (per incorporarla ne serve almeno il {2:0}%).",
                    item.Id, Math.Floor(item.Fraction * 100), AddIncorporateFraction * 100))
                .ToList();
            var description = targetId is null ? $"aggiunta della regione {newId}" : $"estensione di {targetId} in {newId}";
            if (incorporated.Count > 0)
            {
                description += $" con {(incorporated.Count == 1 ? "la regione" : "le regioni")} {string.Join(", ", incorporated)} incorporat{(incorporated.Count == 1 ? "a" : "e")}";
            }

            return (new RegionAddResult(newId, incorporated, partial.Select(item => item.Id).ToList(), notices), description);
        });
    }

    /// <summary>
    /// Riesegue l'identificazione automatica con nuovi parametri. Annulla le modifiche manuali (che restano annullabili).
    /// </summary>
    /// <param name="parameters">Parametri dell'identificazione.</param>
    /// <param name="mergeGlossyHoles">Vero con le prese lucide: unisce le regioni separate da buchi senza dati.</param>
    /// <returns>Unioni automatiche eseguite.</returns>
    public IReadOnlyList<HoleMerge> Recompute(RegionParameters parameters, bool mergeGlossyHoles = false)
    {
        return Mutate(() =>
        {
            var nextId = Document.NextId;
            Labels = RegionDetector.Detect(Raster, parameters, ref nextId, mergeGlossyHoles, out var merges);
            Document.NextId = nextId;
            Document.Parameters = parameters;
            Document.MergeGlossyHoles = mergeGlossyHoles;
            _pendingMerges = merges;
            return (merges, DetectionDescription("nuova identificazione automatica", merges));
        });
    }

    /// <summary>Avvisi delle regioni unite automaticamente e non ancora cambiate.</summary>
    public IReadOnlyList<string> AutoMergeNotices() =>
        Document.Regions.Where(region => region.AutoMerge is not null).Select(region => region.AutoMerge!.Describe(region.Id)).ToList();

    private static string DetectionDescription(string text, IReadOnlyList<HoleMerge> merges) => merges.Count == 0
        ? text
        : $"{text} (unite attraverso buchi senza dati: {string.Join(", ", merges.Select(merge => $"regione {merge.Label} da {merge.Parts} parti"))})";

    /// <summary>Numero di operazioni che si possono annullare (al più <see cref="HistoryLength"/>).</summary>
    public int UndoDepth => ReadUndoInfo(AnalysisDirectory).Depth;

    /// <summary>
    /// Numero di operazioni annullabili e descrizione dell'ultima, letti dall'indice della storia senza caricare il raster.
    /// </summary>
    public static (int Depth, string? Operation) ReadUndoInfo(string analysisDirectory)
    {
        var index = HistoryIndex.Load(Path.Combine(analysisDirectory, HistoryDirectory));
        var last = index.Entries.LastOrDefault();
        return (index.Entries.Count, last is null || last.Operation.Length == 0 ? null : last.Operation);
    }

    /// <summary>
    /// Aggiorna in <c>regions.json</c> il numero di prese atteso e il confronto con le regioni trovate, senza caricare
    /// il raster e senza creare una versione nella storia. Non fa nulla se l'analisi non c'è ancora.
    /// </summary>
    public static void UpdateExpectedHolds(string analysisDirectory, int? expectedHolds)
    {
        var path = Path.Combine(analysisDirectory, RegionsFile);
        var document = JsonFiles.ReadIfExists<RegionsDocument>(path);
        if (document is null)
        {
            return;
        }

        document.ExpectedHolds = expectedHolds;
        document.ExpectedComparison = RegionDetector.CompareExpected(document.Regions.Count, expectedHolds);
        JsonFiles.WriteAtomic(path, document);
    }

    /// <summary>Annulla l'ultima operazione. Restituisce falso se non c'è nulla da annullare.</summary>
    public bool Undo()
    {
        var index = HistoryIndex.Load(HistoryPath);
        var latest = index.Entries.LastOrDefault();
        if (latest is null)
        {
            return false;
        }

        var stem = Path.Combine(HistoryPath, latest.Stem);
        var labels = LabelMap.Load(stem + ".bin", Labels.Width, Labels.Height, Labels.CellMm);
        var document = JsonFiles.Read<RegionsDocument>(stem + ".json");
        document.NextId = Math.Max(document.NextId, Document.NextId); // gli identificativi non vengono mai riutilizzati
        document.Revision = Document.Revision + 1;
        // L'operazione disfatta è quella registrata nella voce (non l'ultima etichetta, che dopo un annullamento si anniderebbe).
        var undone = string.IsNullOrEmpty(latest.Operation) ? Document.LastOperation : latest.Operation;
        document.LastOperation = $"annullamento di: {undone}";
        document.ExpectedHolds = Document.ExpectedHolds;
        Labels = labels;
        Document = document;
        Refresh();
        Save();

        // L'indice è la fonte di verità della storia: i file vengono rimossi solo dopo averlo aggiornato,
        // e un file che non si riesce a eliminare subito non altera il numero di versioni.
        index.Entries.RemoveAt(index.Entries.Count - 1);
        index.Save(HistoryPath);
        SafeFile.TryDelete(stem + ".bin");
        SafeFile.TryDelete(stem + ".json");
        return true;
    }

    /// <summary>
    /// Salva etichette e regioni. L'immagine delle regioni numerate (<c>labels-preview.png</c>) viene scritta solo se
    /// richiesto (dopo l'identificazione automatica); dopo una modifica manuale quella vecchia viene eliminata e
    /// rigenerata da <see cref="EnsurePreview"/> quando serve: sui raster reali la sua scrittura costa più dell'operazione.
    /// </summary>
    public void Save(bool writePreview = false)
    {
        Directory.CreateDirectory(AnalysisDirectory);
        var labelsPath = Path.Combine(AnalysisDirectory, LabelsFile);
        var temporary = $"{labelsPath}.{Guid.NewGuid():N}.tmp";
        try
        {
            Labels.Save(temporary);
            SafeFile.Replace(temporary, labelsPath);
        }
        finally
        {
            SafeFile.TryDelete(temporary);
        }

        JsonFiles.WriteAtomic(Path.Combine(AnalysisDirectory, RegionsFile), Document);
        var preview = Path.Combine(AnalysisDirectory, PreviewFile);
        if (writePreview)
        {
            RasterImages.WriteLabelsPreview(preview, Raster, Labels, Document.Regions);
        }
        else
        {
            SafeFile.TryDelete(preview);
        }
    }

    /// <summary>
    /// Percorso di <c>labels-preview.png</c>, scritto se manca o è più vecchio delle etichette.
    /// </summary>
    public string EnsurePreview()
    {
        var preview = Path.Combine(AnalysisDirectory, PreviewFile);
        var labels = Path.Combine(AnalysisDirectory, LabelsFile);
        if (!File.Exists(preview) || File.GetLastWriteTimeUtc(preview) < File.GetLastWriteTimeUtc(labels))
        {
            RasterImages.WriteLabelsPreview(preview, Raster, Labels, Document.Regions);
        }

        return preview;
    }

    private string HistoryPath => Path.Combine(AnalysisDirectory, HistoryDirectory);

    /// <summary>
    /// Svuota la storia: dopo una nuova analisi le versioni precedenti si riferiscono a un altro raster.
    /// </summary>
    private void ClearHistory()
    {
        var index = HistoryIndex.Load(HistoryPath);
        var stale = index.Entries.Select(entry => entry.Stem).ToList();
        index.Entries.Clear();
        index.Save(HistoryPath);
        foreach (var stem in stale)
        {
            SafeFile.TryDelete(Path.Combine(HistoryPath, stem + ".bin"));
            SafeFile.TryDelete(Path.Combine(HistoryPath, stem + ".json"));
        }

        index.DeleteOrphans(HistoryPath);
    }

    /// <summary>
    /// Applica un'operazione: se riesce, la versione precedente entra nella storia e il nuovo stato viene salvato;
    /// se fallisce, etichette e documento tornano come prima e la storia non cambia.
    /// </summary>
    private T Mutate<T>(Func<(T Result, string Operation)> operation)
    {
        var labelsBefore = Labels.Clone();
        var documentBefore = CloneDocument(Document);
        try
        {
            var (result, description) = operation();
            Document.Revision++;
            Document.LastOperation = description;
            Refresh();
            PushHistory(labelsBefore, documentBefore, description);
            Save();
            return result;
        }
        catch
        {
            Labels = labelsBefore;
            Document = documentBefore;
            _pendingMerges = [];
            throw;
        }
    }

    private static RegionsDocument CloneDocument(RegionsDocument document) =>
        System.Text.Json.JsonSerializer.Deserialize<RegionsDocument>(
            System.Text.Json.JsonSerializer.SerializeToUtf8Bytes(document, JsonFiles.Options), JsonFiles.Options)!;

    /// <summary>
    /// Ricalcola le statistiche. Il segno di unione automatica resta alle regioni che conservano l'identificativo
    /// (cioè la forma) e si aggiunge a quelle appena unite da un'identificazione (<see cref="_pendingMerges"/>).
    /// </summary>
    private void Refresh()
    {
        var kept = Document.Regions.Where(region => region.AutoMerge is not null).ToDictionary(region => region.Id, region => region.AutoMerge!);
        var cellArea = Labels.CellMm * Labels.CellMm;
        foreach (var merge in _pendingMerges)
        {
            kept[merge.Label] = new AutoMergeInfo
            {
                Parts = merge.Parts,
                HoleAreaMm2 = Math.Round(merge.HoleCells * cellArea, 1),
                RegionBoundaryFraction = merge.RegionBoundaryFraction,
            };
        }

        _pendingMerges = [];
        Document.Regions = RegionDetector.ComputeStatistics(Raster, Labels);
        foreach (var region in Document.Regions)
        {
            region.AutoMerge = kept.GetValueOrDefault(region.Id);
        }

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

    private void PushHistory(LabelMap labels, RegionsDocument document, string operation)
    {
        var history = HistoryPath;
        Directory.CreateDirectory(history);
        var index = HistoryIndex.Load(history);

        // Nome sempre nuovo (contatore dell'indice), mai riutilizzato: un file rimasto bloccato non viene sovrascritto.
        var stem = index.NextSequence.ToString("D6", System.Globalization.CultureInfo.InvariantCulture);
        index.NextSequence++;
        var path = Path.Combine(history, stem);
        labels.Save(path + ".bin");
        JsonFiles.WriteAtomic(path + ".json", document);
        index.Entries.Add(new HistoryEntry { Stem = stem, Operation = operation });
        var removed = index.Entries.Take(Math.Max(0, index.Entries.Count - HistoryLength)).ToList();
        index.Entries.RemoveRange(0, removed.Count);
        index.Save(history);
        foreach (var old in removed)
        {
            SafeFile.TryDelete(Path.Combine(history, old.Stem + ".bin"));
            SafeFile.TryDelete(Path.Combine(history, old.Stem + ".json"));
        }

        index.DeleteOrphans(history);
    }

    /// <summary>Voce della storia delle etichette.</summary>
    private sealed class HistoryEntry
    {
        /// <summary>Nome dei file della versione, senza estensione.</summary>
        public string Stem { get; set; } = string.Empty;

        /// <summary>Operazione che ha prodotto la versione successiva (quella che l'annullamento disfa).</summary>
        public string Operation { get; set; } = string.Empty;
    }

    /// <summary>
    /// Indice della storia (<c>labels.history/index.json</c>): elenca in ordine le versioni conservate.
    /// È la fonte di verità per l'annullamento, indipendente dall'elenco dei file nella cartella.
    /// </summary>
    private sealed class HistoryIndex
    {
        private const string FileName = "index.json";

        /// <summary>Contatore per i nomi dei file.</summary>
        public int NextSequence { get; set; } = 1;

        /// <summary>Versioni conservate, dalla più vecchia.</summary>
        public List<HistoryEntry> Entries { get; set; } = [];

        public static HistoryIndex Load(string history)
        {
            var path = Path.Combine(history, FileName);
            if (File.Exists(path))
            {
                return JsonFiles.Read<HistoryIndex>(path);
            }

            // Sessioni della fase 1, senza indice: le versioni sono i file presenti, in ordine di nome.
            var index = new HistoryIndex();
            if (Directory.Exists(history))
            {
                var stems = Directory.GetFiles(history, "*.bin")
                    .Where(file => Path.GetExtension(file) == ".bin")
                    .Select(Path.GetFileNameWithoutExtension)
                    .Where(stem => File.Exists(Path.Combine(history, stem + ".json")))
                    .Order(StringComparer.Ordinal)
                    .ToList();
                index.Entries = stems.TakeLast(HistoryLength).Select(stem => new HistoryEntry { Stem = stem! }).ToList();
                index.NextSequence = stems
                    .Select(stem => int.TryParse(stem, System.Globalization.NumberStyles.None, System.Globalization.CultureInfo.InvariantCulture, out var n) ? n : 0)
                    .DefaultIfEmpty(0).Max() + 1;
            }

            return index;
        }

        public void Save(string history)
        {
            Directory.CreateDirectory(history);
            JsonFiles.WriteAtomic(Path.Combine(history, FileName), this);
        }

        /// <summary>Elimina, se possibile, i file di versioni non più presenti nell'indice (rimasti bloccati in passato).</summary>
        public void DeleteOrphans(string history)
        {
            if (!Directory.Exists(history))
            {
                return;
            }

            var kept = Entries.Select(entry => entry.Stem).ToHashSet(StringComparer.Ordinal);
            foreach (var file in Directory.GetFiles(history))
            {
                var extension = Path.GetExtension(file);
                if ((extension == ".bin" || extension == ".json") && Path.GetFileName(file) != FileName &&
                    !kept.Contains(Path.GetFileNameWithoutExtension(file)))
                {
                    SafeFile.TryDelete(file);
                }
            }
        }
    }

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
