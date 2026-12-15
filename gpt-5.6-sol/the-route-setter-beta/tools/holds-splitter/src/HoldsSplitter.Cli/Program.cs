using System.Globalization;
using HoldsSplitter.Core;
using HoldsSplitter.Core.Glb;
using HoldsSplitter.Core.Holds;
using HoldsSplitter.Core.Panel;
using HoldsSplitter.Core.Reconstruction;
using HoldsSplitter.Core.Regions;
using HoldsSplitter.Core.Sessions;
using HoldsSplitter.Core.Synthetic;

namespace HoldsSplitter.Cli;

/// <summary>
/// Riga di comando di Holds Splitter (fase 1 del piano).
/// </summary>
public static class Program
{
    /// <summary>
    /// Testo di aiuto.
    /// </summary>
    public const string Usage = """
        Holds Splitter: divide un modello di fotogrammetria in prese singole.

        Uso:
          holds-splitter inspect <file.glb>
          holds-splitter analyze <file.glb> --name <nome> --panel-long <mm> --panel-short <mm>
                                 [--session <cartella>] [--expected-holds <n>] [--min-height <mm>] [--min-area <mm2>]
                                 [--opening <mm>] [--cell <mm>] [--no-auto-cell] [--margin <mm>] [--glossy]
                                 [--scale-from long|short]
          holds-splitter recompute <cartella> [--min-height <mm>] [--min-area <mm2>] [--opening <mm>]
                                 (ricalcola le regioni dal raster salvato, annullabile; con le prese lucide
                                 della sessione unisce le regioni separate da buchi senza dati)
          holds-splitter extract <cartella> [--only <id,id,...>] [--force]
          holds-splitter reconstruct <cartella> [--only <id,id,...>] [--parallel <n>] [--timeout-min <minuti>]
          holds-splitter export <cartella> --target <cartella> [--include-review]
          holds-splitter synthetic <file.glb> [--noisy-band]   (modello sintetico di prova, §10.1; --noisy-band
                                 aggiunge il lingotto con la fascia lucida rumorosa)

        <cartella> è la cartella della sessione. Senza --session, analyze crea la sessione in
        <radice delle sessioni>/<aaaaMMgg-HHmmss>-<nome>. Con --session usa (o crea) la cartella indicata.

        Impostazioni da variabili d'ambiente (percorsi relativi alla cartella dello strumento):
          HoldsSplitter__SessionsRoot, HoldsSplitter__PythonPath, HoldsSplitter__WorkerDirectory,
          HoldsSplitter__ToolRoot (oppure HOLDS_SPLITTER_ROOT), HoldsSplitter__ReconstructionTimeoutMinutes,
          HoldsSplitter__MaxParallelReconstructions.
        """;

    /// <summary>
    /// Punto di ingresso.
    /// </summary>
    /// <returns>0 se il comando riesce, 1 per errori, 2 per argomenti non validi.</returns>
    public static async Task<int> Main(string[] args)
    {
        Console.OutputEncoding = System.Text.Encoding.UTF8;
        if (args.Length == 0 || args[0] is "-h" or "--help" or "help")
        {
            Console.WriteLine(Usage);
            return 0;
        }

        using var cancellation = new CancellationTokenSource();
        Console.CancelKeyPress += (_, eventArgs) =>
        {
            eventArgs.Cancel = true;
            cancellation.Cancel();
            Console.Error.WriteLine("Annullamento richiesto…");
        };

        try
        {
            var line = new CommandLine(args);
            var options = ReadOptions();
            return line.Command switch
            {
                "inspect" => Inspect(line),
                "analyze" => Analyze(line, options, cancellation.Token),
                "recompute" => Recompute(line),
                "extract" => Extract(line, cancellation.Token),
                "reconstruct" => await ReconstructAsync(line, options, cancellation.Token).ConfigureAwait(false),
                "export" => Export(line, cancellation.Token),
                "synthetic" => Synthetic(line),
                _ => throw new ArgumentException($"Comando sconosciuto: '{line.Command}'. Usa --help."),
            };
        }
        catch (ArgumentException exception)
        {
            Console.Error.WriteLine($"Errore negli argomenti: {exception.Message}");
            return 2;
        }
        catch (OperationCanceledException)
        {
            Console.Error.WriteLine("Comando annullato.");
            return 1;
        }
        catch (Exception exception) when (exception is IOException or InvalidDataException or InvalidOperationException or GlbFormatException or UnauthorizedAccessException)
        {
            Console.Error.WriteLine($"Errore: {exception.Message}");
            return 1;
        }
    }

    /// <summary>Legge le impostazioni dalle variabili d'ambiente <c>HoldsSplitter__*</c>.</summary>
    public static HoldsSplitterOptions ReadOptions()
    {
        static string? Env(string key) => Environment.GetEnvironmentVariable($"HoldsSplitter__{key}");
        var options = new HoldsSplitterOptions();
        options.ToolRoot = Env(nameof(options.ToolRoot)) ?? options.ToolRoot;
        options.SessionsRoot = Env(nameof(options.SessionsRoot)) ?? options.SessionsRoot;
        options.PythonPath = Env(nameof(options.PythonPath)) ?? options.PythonPath;
        options.WorkerDirectory = Env(nameof(options.WorkerDirectory)) ?? options.WorkerDirectory;
        if (double.TryParse(Env(nameof(options.ReconstructionTimeoutMinutes)), NumberStyles.Float, CultureInfo.InvariantCulture, out var timeout))
        {
            options.ReconstructionTimeoutMinutes = timeout;
        }

        if (int.TryParse(Env(nameof(options.MaxParallelReconstructions)), NumberStyles.Integer, CultureInfo.InvariantCulture, out var parallel))
        {
            options.MaxParallelReconstructions = parallel;
        }

        return options;
    }

    private static string SinglePositional(CommandLine line, string what)
    {
        if (line.Positional.Count != 1)
        {
            throw new ArgumentException($"Il comando '{line.Command}' richiede un solo argomento: {what}.");
        }

        return line.Positional[0];
    }

    private static int Inspect(CommandLine line)
    {
        var path = SinglePositional(line, "<file.glb>");
        line.RejectUnknown();
        var progress = new ConsoleProgress();
        progress.Info($"Lettura dell'intestazione di {Path.GetFullPath(path)}");
        var info = GlbStreamReader.Inspect(path);
        Console.WriteLine($"  File:           {info.Path}");
        Console.WriteLine($"  Dimensione:     {info.FileSizeBytes / (1024.0 * 1024.0):0.0} MB (blocco binario {info.BinaryChunkBytes / (1024.0 * 1024.0):0.0} MB)");
        Console.WriteLine($"  Generatore:     {info.Generator ?? "non indicato"}");
        Console.WriteLine($"  Mesh/primitive: {info.MeshCount}/{info.PrimitiveCount}");
        Console.WriteLine($"  Vertici:        {info.VertexCount:N0}");
        Console.WriteLine($"  Triangoli:      {info.TriangleCount:N0}");
        Console.WriteLine($"  Attributi:      {string.Join(", ", info.Attributes)}");
        Console.WriteLine($"  Colore:         {(info.HasVertexColor ? info.ColorFormat : "assente (il colore delle prese andrà assegnato a mano)")}");
        Console.WriteLine($"  Indici:         {string.Join(", ", info.IndexTypes)}");
        Console.WriteLine($"  Texture:        {info.TextureKind}{(info.TextureDetails.Count > 0 ? " (" + string.Join("; ", info.TextureDetails) + ")" : string.Empty)}");
        Console.WriteLine($"  Trasformazione: {(info.HasNodeTransform ? "presente sui nodi (applicata in lettura)" : "nessuna")}");
        if (info.BoundsMin is not null && info.BoundsMax is not null)
        {
            Console.WriteLine(string.Create(CultureInfo.InvariantCulture,
                $"  Ingombro:       min ({info.BoundsMin[0]:0.###}, {info.BoundsMin[1]:0.###}, {info.BoundsMin[2]:0.###}) max ({info.BoundsMax[0]:0.###}, {info.BoundsMax[1]:0.###}, {info.BoundsMax[2]:0.###}) unità del file"));
        }
        else
        {
            Console.WriteLine("  Ingombro:       non disponibile negli accessor");
        }

        progress.Done("inspect");
        return 0;
    }

    private static int Analyze(CommandLine line, HoldsSplitterOptions options, CancellationToken cancellationToken)
    {
        var path = SinglePositional(line, "<file.glb>");
        var regionDefaults = new RegionParameters();
        var request = new AnalyzeRequest
        {
            SourcePath = Path.GetFullPath(path),
            Name = line.RequiredText("--name"),
            PanelLongMm = line.Number("--panel-long") ?? throw new ArgumentException("Opzione obbligatoria mancante: --panel-long."),
            PanelShortMm = line.Number("--panel-short") ?? throw new ArgumentException("Opzione obbligatoria mancante: --panel-short."),
            ExpectedHolds = line.Integer("--expected-holds"),
            HasGlossyHolds = line.Flag("--glossy"),
            SessionDirectory = line.Text("--session") is { } session ? Path.GetFullPath(session) : null,
            Regions = new RegionParameters
            {
                MinHeightMm = line.Number("--min-height") ?? regionDefaults.MinHeightMm,
                MinAreaMm2 = line.Number("--min-area") ?? regionDefaults.MinAreaMm2,
                OpeningMm = line.Number("--opening") ?? regionDefaults.OpeningMm,
            },
            MarginMm = line.Number("--margin") ?? 3,
        };
        var scaleFrom = line.Text("--scale-from") switch
        {
            null or "long" => ScaleSide.Long,
            "short" => ScaleSide.Short,
            var other => throw new ArgumentException($"Valore non valido per --scale-from: '{other}' (ammessi: long, short)."),
        };
        request = request with { ScaleFrom = scaleFrom };
        var cell = line.Number("--cell");
        var noAuto = line.Flag("--no-auto-cell");
        request = request with { CellMm = cell ?? 0.5, AutoCellSize = cell is null && !noAuto };
        line.RejectUnknown();

        var paths = ToolPaths.Resolve(options);
        var progress = new ConsoleProgress();
        progress.Info($"Analisi di {request.SourcePath}");
        var result = SessionPipeline.Analyze(request, paths.SessionsRoot, progress, cancellationToken);
        var panel = JsonFiles.Read<PanelDocument>(Path.Combine(result.AnalysisDirectory, "panel.json"));
        var regions = JsonFiles.Read<RegionsDocument>(Path.Combine(result.AnalysisDirectory, RegionWorkspace.RegionsFile));

        Console.WriteLine();
        Console.WriteLine($"Sessione: {result.Directory}");
        Console.WriteLine(string.Create(CultureInfo.InvariantCulture,
            $"Pannello: {panel.LongMm:0.0} × {panel.ShortMm:0.0} mm (misurati {panel.MeasuredLongUnits:0.###} × {panel.MeasuredShortUnits:0.###} unità), proporzione {panel.MeasuredAspect:0.000}:1 (dichiarata {panel.DeclaredAspect:0.000}:1)"));
        Console.WriteLine(string.Create(CultureInfo.InvariantCulture,
            $"Scala: {panel.MmPerUnit:0.####} mm per unità dal lato {(panel.ScaleSource == PanelDocument.ScaleSources.ShortSide ? "corto" : "lungo")}; rotazione nel piano {panel.RotationDeg:0.00}°; piano: {panel.PlaneInlierFraction * 100:0.0}% dei campioni entro la soglia"));
        Console.WriteLine(string.Create(CultureInfo.InvariantCulture,
            $"Scala alternativa: dal lato {(panel.ScaleSource == PanelDocument.ScaleSources.ShortSide ? "lungo" : "corto")} sarebbe {panel.AlternativeMmPerUnit:0.####} mm per unità ({panel.AlternativeScaleDifferencePercent:+0.0;-0.0;0.0}%); le misure delle prese cambierebbero nella stessa proporzione"));
        if (panel.OutsideData is { } outside)
        {
            var parts = outside.Sides.Where(side => side.Vertices > 0)
                .Select(side => string.Create(CultureInfo.InvariantCulture, $"{side.Side} {side.Vertices} vertici fino a {side.MaxDistanceMm:0.0} mm"))
                .ToList();
            Console.WriteLine(string.Create(CultureInfo.InvariantCulture,
                $"Dati di prese fuori dal rettangolo (altezza oltre {outside.MinHeightMm:0.#} mm): {(parts.Count == 0 ? "nessuno" : string.Join("; ", parts))}"));
        }
        Console.WriteLine(string.Create(CultureInfo.InvariantCulture,
            $"Raster: {panel.RasterWidth} × {panel.RasterHeight} celle da {panel.CellMm:0.###} mm; superficie: scarto quadratico medio {panel.SurfaceRmsMm:0.00} mm"));
        foreach (var warning in panel.Warnings)
        {
            Console.WriteLine($"AVVISO: {warning}");
        }

        PrintRegions(regions);
        Console.WriteLine($"Immagine delle regioni: {Path.Combine(result.AnalysisDirectory, RegionWorkspace.PreviewFile)}");
        progress.Done("analyze");
        return 0;
    }

    private static void PrintRegions(RegionsDocument regions)
    {
        Console.WriteLine($"Regioni trovate: {regions.Regions.Count}{(regions.ExpectedComparison is null ? string.Empty : " — " + regions.ExpectedComparison)}");
        Console.WriteLine("    id   x0–x1 mm        y0–y1 mm        area mm²   h max mm   senza dati   note");
        foreach (var region in regions.Regions)
        {
            var notes = new List<string>();
            if (region.TouchesBorder)
            {
                notes.Add("tocca il bordo");
            }

            if (region.AutoMerge is { } merge)
            {
                notes.Add(string.Create(CultureInfo.InvariantCulture,
                    $"unita automaticamente da {merge.Parts} parti (buco {merge.HoleAreaMm2:0} mm², contorno su regioni {merge.RegionBoundaryFraction:0.000}): da verificare"));
            }

            Console.WriteLine(string.Create(CultureInfo.InvariantCulture,
                $"  {region.Id,4}   {region.BoundsMm[0],6:0.0}–{region.BoundsMm[2],-6:0.0}   {region.BoundsMm[1],6:0.0}–{region.BoundsMm[3],-6:0.0}   {region.AreaMm2,8:0}   {region.MaxHeightMm,8:0.0}   {region.NoDataFraction * 100,8:0.0}%   {string.Join("; ", notes)}"));
        }
    }

    private static int Recompute(CommandLine line)
    {
        var directory = SinglePositional(line, "<cartella della sessione>");
        var progress = new ConsoleProgress();
        var session = OpenSession(directory, progress);
        var current = session.Document.Parameters.Regions;
        var parameters = new RegionParameters
        {
            MinHeightMm = line.Number("--min-height") ?? current.MinHeightMm,
            MinAreaMm2 = line.Number("--min-area") ?? current.MinAreaMm2,
            OpeningMm = line.Number("--opening") ?? current.OpeningMm,
        };
        line.RejectUnknown();
        if (!(parameters.MinHeightMm > 0) || !(parameters.MinAreaMm2 > 0) || !(parameters.OpeningMm >= 0) || parameters.OpeningMm > 50)
        {
            throw new ArgumentException("Parametri non validi: sporgenza e area minime positive, apertura tra 0 e 50 mm.");
        }

        var glossy = session.Document.User.HasGlossyHolds;
        progress.Info(glossy
            ? "Prese lucide attive: le regioni separate da buchi senza dati vengono unite"
            : "Prese lucide non attive: identificazione senza unione dei buchi");
        var workspace = RegionWorkspace.Load(session.AnalysisDirectory);
        var before = workspace.Document.Regions.Count;
        workspace.Recompute(parameters, glossy);
        session.Document.Parameters.Regions = parameters;
        session.Save();
        session.InvalidateAfter(Stages.Analysis);
        Console.WriteLine($"Operazione: {workspace.Document.LastOperation} (regioni prima {before}, ora {workspace.Document.Regions.Count}; annullabile dall'interfaccia)");
        PrintRegions(workspace.Document);
        foreach (var notice in workspace.AutoMergeNotices())
        {
            Console.WriteLine($"AVVISO: {notice}");
        }

        progress.Done("recompute");
        return 0;
    }

    private static int Extract(CommandLine line, CancellationToken cancellationToken)
    {
        var directory = SinglePositional(line, "<cartella della sessione>");
        var only = line.Ids("--only");
        var force = line.Flag("--force");
        line.RejectUnknown();
        var progress = new ConsoleProgress();
        var session = OpenSession(directory, progress);
        progress.Info($"Estrazione dal sorgente {session.Document.Source.Path}");
        var results = SessionPipeline.Extract(session, only, force, progress, cancellationToken);
        foreach (var result in results)
        {
            Console.WriteLine(result.Extracted
                ? $"  presa {result.RegionId,4}: estratta, {result.Vertices:N0} vertici, {result.Triangles:N0} triangoli"
                : $"  presa {result.RegionId,4}: già aggiornata, saltata");
        }

        Console.WriteLine($"Cartella delle prese: {session.HoldsDirectory}");
        progress.Done("extract");
        return 0;
    }

    private static async Task<int> ReconstructAsync(CommandLine line, HoldsSplitterOptions options, CancellationToken cancellationToken)
    {
        var directory = SinglePositional(line, "<cartella della sessione>");
        var only = line.Ids("--only");
        var parallel = line.Integer("--parallel") ?? options.MaxParallelReconstructions;
        var timeoutMinutes = line.Number("--timeout-min") ?? options.ReconstructionTimeoutMinutes;
        line.RejectUnknown();
        var paths = ToolPaths.Resolve(options);
        var progress = new ConsoleProgress();
        var session = OpenSession(directory, progress);
        progress.Info($"Worker: {paths.PythonPath} (cartella {paths.WorkerDirectory}); tempo massimo {timeoutMinutes:0.#} min per presa; {parallel} in parallelo");
        var (outcomes, skipped) = await SessionPipeline.ReconstructAsync(
            session, only, new PythonWorkerLauncher(paths), TimeSpan.FromMinutes(timeoutMinutes), parallel, progress, cancellationToken).ConfigureAwait(false);
        foreach (var item in skipped)
        {
            Console.WriteLine($"  saltata {item}");
        }

        foreach (var outcome in outcomes)
        {
            var metrics = outcome.Metrics;
            var details = metrics is null
                ? outcome.Run.Message ?? string.Empty
                : string.Create(CultureInfo.InvariantCulture,
                    $"{metrics.Triangles:N0} triangoli, superficie ricostruita {metrics.ReconstructedAreaRatio * 100:0.0}%, volume {metrics.VolumeMm3 / 1000:0.0} cm³");
            Console.WriteLine(string.Create(CultureInfo.InvariantCulture,
                $"  presa {outcome.RegionId,4}: {HoldReconstructor.DescribeStatus(outcome.Status)} (codice {outcome.Run.ExitCode}, {outcome.Run.DurationSeconds:0.0} s, picco worker {outcome.Run.PeakMemoryMb:0} MB) {details}"));
            var hold = JsonFiles.Read<HoldDocument>(Path.Combine(session.HoldsDirectory, outcome.RegionId.ToString(CultureInfo.InvariantCulture), HoldDocument.FileNames.Hold));
            foreach (var reason in hold.StatusReasons)
            {
                Console.WriteLine($"         {reason}");
            }

            foreach (var note in hold.StatusNotes)
            {
                Console.WriteLine($"         nota: {note}");
            }

            if (outcome.Status == HoldStatus.Failed && !string.IsNullOrWhiteSpace(outcome.Run.Message))
            {
                Console.WriteLine($"         {outcome.Run.Message.Replace(Environment.NewLine, Environment.NewLine + "         ")}");
            }
        }

        progress.Done("reconstruct");
        return 0;
    }

    private static int Export(CommandLine line, CancellationToken cancellationToken)
    {
        var directory = SinglePositional(line, "<cartella della sessione>");
        var target = line.RequiredText("--target");
        var includeReview = line.Flag("--include-review");
        line.RejectUnknown();
        var progress = new ConsoleProgress();
        var session = OpenSession(directory, progress);
        var result = SessionPipeline.Export(session, target, includeReview, progress, cancellationToken);
        foreach (var entry in result.Exported)
        {
            Console.WriteLine(string.Create(CultureInfo.InvariantCulture,
                $"  presa {entry.HoldId,4} -> {entry.Folder} ({entry.Triangles:N0} triangoli, {entry.SizeMeters[0] * 1000:0} × {entry.SizeMeters[1] * 1000:0} × {entry.SizeMeters[2] * 1000:0} mm){(entry.Warnings.Count > 0 ? "; " + string.Join("; ", entry.Warnings) : string.Empty)}"));
        }

        foreach (var item in result.Skipped)
        {
            Console.WriteLine($"  saltata {item}");
        }

        Console.WriteLine("Esportazione senza anteprime PREV_hold<n>.png: il backend dell'applicazione principale le tollera.");
        Console.WriteLine(Core.Export.HoldExporter.RestartMessage);
        progress.Done("export");
        return 0;
    }

    private static int Synthetic(CommandLine line)
    {
        var path = SinglePositional(line, "<file.glb>");
        var band = line.Flag("--noisy-band");
        line.RejectUnknown();
        var progress = new ConsoleProgress();
        var synthetic = SyntheticPanelGenerator.Generate(Path.GetFullPath(path), new SyntheticPanelOptions { IncludeNoisyBandHold = band });
        Console.WriteLine($"Modello sintetico scritto in {Path.GetFullPath(path)}: {synthetic.VertexCount:N0} vertici, {synthetic.TriangleCount:N0} triangoli.");
        Console.WriteLine(band
            ? "Pannello 600 × 300 mm; prese attese: 6 regioni (la coppia a contatto risulta fusa; in più il lingotto con la fascia lucida rumorosa). Per l'analisi usa --cell 1.2."
            : "Pannello 600 × 300 mm; prese attese: 5 regioni (la coppia a contatto risulta fusa). Per l'analisi usa --cell 1.2.");
        progress.Done("synthetic");
        return 0;
    }

    private static Session OpenSession(string directory, ConsoleProgress progress)
    {
        var session = SessionStore.Open(directory);
        progress.Info($"Sessione '{session.Document.Name}' in {session.Directory}");
        foreach (var warning in session.Warnings)
        {
            Console.WriteLine($"AVVISO: {warning}");
        }

        return session;
    }
}
