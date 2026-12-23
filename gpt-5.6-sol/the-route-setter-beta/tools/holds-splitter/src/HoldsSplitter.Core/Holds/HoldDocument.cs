namespace HoldsSplitter.Core.Holds;

/// <summary>
/// Stato di una presa.
/// </summary>
public enum HoldStatus
{
    /// <summary>Estratta, non ancora ricostruita.</summary>
    Extracted,

    /// <summary>Ricostruita e valida: viene esportata.</summary>
    Valid,

    /// <summary>Ricostruita ma da rivedere (verifica fallita, troppa superficie inventata, troppe celle senza dati).</summary>
    ToReview,

    /// <summary>Scartata dall'utente.</summary>
    Discarded,

    /// <summary>Ricostruzione fallita (errore o tempo scaduto).</summary>
    Failed,
}

/// <summary>
/// Correzione locale della ricostruzione (§6.8): zona da riempire o da levigare.
/// </summary>
public sealed class LocalCorrection
{
    /// <summary>Centro nel riferimento della presa, in mm.</summary>
    public double[] Center { get; set; } = new double[3];

    /// <summary>Raggio in mm.</summary>
    public double RadiusMm { get; set; }

    /// <summary><c>fill</c> oppure <c>smooth</c>.</summary>
    public string Mode { get; set; } = "fill";
}

/// <summary>
/// Passo facoltativo "zona lucida come superficie tesa" della ricostruzione (<c>glossyFill</c> di <c>params.json</c>,
/// <c>worker/holds_worker/glossyfill.py</c>): dove la scansione della parte lucida è scarsa e incoerente il worker la
/// sostituisce con una superficie tesa tra i bordi ben scansionati.
/// </summary>
public sealed class GlossyFillSettings
{
    /// <summary>Scelta dell'utente: segue la sessione ("prese lucide").</summary>
    public const string ModeAuto = "auto";

    /// <summary>Scelta dell'utente: acceso.</summary>
    public const string ModeOn = "on";

    /// <summary>Scelta dell'utente: spento.</summary>
    public const string ModeOff = "off";

    /// <summary>Modi validi.</summary>
    public static readonly IReadOnlyList<string> Modes = [ModeAuto, ModeOn, ModeOff];

    /// <summary>Trattamento delle isole di dati nella zona: <c>coherent</c> (predefinito), <c>discard</c>, <c>keep</c>.</summary>
    public static readonly IReadOnlyList<string> IslandModes = ["coherent", "discard", "keep"];

    /// <summary>
    /// Superficie della zona: <c>membrane</c> (predefinita, membrana di Laplace: piana o tesa, per fasce piane o rigate)
    /// o <c>biharmonic</c> (curvatura minima: prosegue la pendenza dei bordi, per zone curve o bombate).
    /// </summary>
    public static readonly IReadOnlyList<string> SurfaceModes = ["membrane", "biharmonic"];

    /// <summary>Soglia di copertura predefinita (0–1).</summary>
    public const double DefaultCoverageThreshold = 0.5;

    /// <summary>Finestra di copertura predefinita, mm.</summary>
    public const double DefaultCoverageWindowMm = 5.0;

    /// <summary>
    /// <c>auto</c> (predefinito: acceso se la sessione ha "prese lucide", spento altrimenti), <c>on</c> o <c>off</c>
    /// (scelta esplicita per questa presa, indipendente dalla sessione).
    /// </summary>
    public string Mode { get; set; } = ModeAuto;

    /// <summary>Isole di dati nella zona: <c>coherent</c>, <c>discard</c> o <c>keep</c>.</summary>
    public string Islands { get; set; } = "coherent";

    /// <summary>Soglia di copertura locale dei dati buoni sotto la quale una cella è inaffidabile (avanzata).</summary>
    public double CoverageThreshold { get; set; } = DefaultCoverageThreshold;

    /// <summary>Lato della finestra della copertura locale, mm (avanzata).</summary>
    public double CoverageWindowMm { get; set; } = DefaultCoverageWindowMm;

    /// <summary>Superficie della zona: <c>membrane</c> (piana o tesa) o <c>biharmonic</c> (curva o bombata).</summary>
    public string Surface { get; set; } = "membrane";

    /// <summary>Copia indipendente.</summary>
    public GlossyFillSettings Clone() => new()
    {
        Mode = Mode,
        Islands = Islands,
        CoverageThreshold = CoverageThreshold,
        CoverageWindowMm = CoverageWindowMm,
        Surface = Surface,
    };

    /// <summary>Nome italiano della superficie.</summary>
    public static string DescribeSurface(string surface) => surface == "biharmonic" ? "curva o bombata" : "piana o tesa";

    /// <summary>Vero se il passo è acceso, dato il modo e l'impostazione "prese lucide" della sessione.</summary>
    public static bool Resolve(string? mode, bool sessionGlossy) => mode switch
    {
        ModeOn => true,
        ModeOff => false,
        _ => sessionGlossy,
    };

    /// <summary>Nome italiano del trattamento delle isole.</summary>
    public static string DescribeIslands(string islands) => islands switch
    {
        "discard" => "scartate",
        "keep" => "tenute tutte",
        _ => "tenute se coerenti",
    };
}

/// <summary>
/// Forma dalla foto (riporto di tipo "forma"): parte della presa dichiarata faccia piana o superficie liscia curva
/// tracciando un contorno su una foto allineata; applicata dalla ricostruzione (<c>photoShapes</c> di
/// <c>params.json</c>, <c>worker/holds_worker/photoshape.py</c>).
/// </summary>
public sealed class PhotoShapeSetting
{
    /// <summary>Faccia piana.</summary>
    public const string ShapeFlat = "piana";

    /// <summary>Superficie liscia curva (tesa o bombata).</summary>
    public const string ShapeCurved = "curva";

    /// <summary>Forme valide.</summary>
    public static readonly IReadOnlyList<string> Shapes = [ShapeFlat, ShapeCurved];

    /// <summary>Margine predefinito dallo spigolo della faccia, mm.</summary>
    public const double DefaultEdgeMarginMm = 1.0;

    /// <summary>Margine massimo, mm.</summary>
    public const double MaxEdgeMarginMm = 10.0;

    /// <summary>Identificativo del riporto (<c>r&lt;n&gt;</c>, condiviso con i riporti di zona e colore della presa).</summary>
    public string Id { get; set; } = string.Empty;

    /// <summary>Foto su cui è stato tracciato il contorno.</summary>
    public string PhotoId { get; set; } = string.Empty;

    /// <summary>Contorno: poligono in pixel della foto a piena risoluzione.</summary>
    public List<double[]> ContourPx { get; set; } = [];

    /// <summary><c>piana</c> o <c>curva</c>.</summary>
    public string Shape { get; set; } = ShapeFlat;

    /// <summary>Margine dallo spigolo della faccia (la regione è erosa di tanto), mm.</summary>
    public double EdgeMarginMm { get; set; } = DefaultEdgeMarginMm;

    /// <summary>Camera della foto al momento del riporto (copia: la forma non cambia se la foto viene riallineata).</summary>
    public Photos.PhotoCamera Camera { get; set; } = new();

    /// <summary>Data e ora di creazione (UTC).</summary>
    public DateTimeOffset CreatedAt { get; set; }

    /// <summary>Copia indipendente.</summary>
    public PhotoShapeSetting Clone() => new()
    {
        Id = Id,
        PhotoId = PhotoId,
        ContourPx = ContourPx.Select(point => (double[])point.Clone()).ToList(),
        Shape = Shape,
        EdgeMarginMm = EdgeMarginMm,
        Camera = Camera.Clone(),
        CreatedAt = CreatedAt,
    };

    /// <summary>Vero se la forma produce la stessa ricostruzione (contorno, tipo, margine, camera).</summary>
    public bool SameAs(PhotoShapeSetting other) =>
        Id == other.Id && Shape == other.Shape && EdgeMarginMm == other.EdgeMarginMm && Camera.SameAs(other.Camera) &&
        ContourPx.Count == other.ContourPx.Count && ContourPx.Zip(other.ContourPx).All(pair => pair.First.SequenceEqual(pair.Second));

    /// <summary>Nome italiano della forma.</summary>
    public static string DescribeShape(string shape) => shape == ShapeCurved ? "superficie liscia curva" : "faccia piana";
}

/// <summary>
/// Parametri di ricostruzione di una presa (§6.8).
/// </summary>
public sealed class ReconstructionSettings
{
    /// <summary>Quota del taglio alla base, in mm.</summary>
    public double CutHeightMm { get; set; } = 1.5;

    /// <summary>Lato della griglia di riduzione della nuvola, in mm.</summary>
    public double VoxelMm { get; set; } = 0.4;

    /// <summary>Profondità di Poisson; <c>null</c> per automatica.</summary>
    public int? PoissonDepth { get; set; }

    /// <summary>Numero di triangoli obiettivo.</summary>
    public int TargetTriangles { get; set; } = 20_000;

    /// <summary>Numero massimo di triangoli.</summary>
    public int MaxTriangles { get; set; } = 30_000;

    /// <summary>Iterazioni di levigatura Taubin globale (0 = nessuna).</summary>
    public int SmoothingIterations { get; set; }

    /// <summary>Correzioni locali.</summary>
    public List<LocalCorrection> Corrections { get; set; } = [];

    /// <summary>
    /// Zona lucida come superficie tesa; <c>null</c> = valori predefiniti (modo <c>auto</c>). Nei parametri
    /// dell'ultima ricostruzione (<see cref="HoldDocument.ReconstructedWith"/>) è la scelta di allora.
    /// </summary>
    public GlossyFillSettings? GlossyFill { get; set; }

    /// <summary>
    /// Solo in <see cref="HoldDocument.ReconstructedWith"/>: vero se il passo della zona lucida era acceso nella
    /// ricostruzione (valore effettivo, con il modo <c>auto</c> già risolto). Assente nelle ricostruzioni fatte prima
    /// del passo, cioè spento.
    /// </summary>
    public bool? GlossyFillEnabled { get; set; }

    /// <summary>
    /// Forme dalla foto, nell'ordine (una forma successiva prevale dove si sovrappone); <c>null</c> o vuoto = nessuna.
    /// Applicate dopo il passo della zona lucida: dove si sovrappongono prevale la forma voluta dall'utente.
    /// </summary>
    public List<PhotoShapeSetting>? PhotoShapes { get; set; }

    /// <summary>
    /// Gomma: tratti (id <c>g&lt;n&gt;</c>, mm nel riferimento della presa) dentro i quali i dati della scansione vengono tolti
    /// prima della ricostruzione, restringendo anche l'impronta della base sul perimetro; <c>null</c> o vuoto = nessuno.
    /// È una messa a punto: vale con "Rigenera la presa".
    /// </summary>
    public List<BrushStroke>? EraserStrokes { get; set; }

    /// <summary>Tratti della gomma (elenco vuoto se non indicati).</summary>
    [System.Text.Json.Serialization.JsonIgnore]
    public IReadOnlyList<BrushStroke> EraserStrokesOrEmpty => EraserStrokes ?? [];

    /// <summary>Forme dalla foto (elenco vuoto se non indicate).</summary>
    [System.Text.Json.Serialization.JsonIgnore]
    public IReadOnlyList<PhotoShapeSetting> PhotoShapesOrEmpty => PhotoShapes ?? [];

    /// <summary>Parametri della zona lucida, predefiniti se non indicati.</summary>
    [System.Text.Json.Serialization.JsonIgnore]
    public GlossyFillSettings GlossyFillOrDefault => GlossyFill ?? new GlossyFillSettings();

    /// <summary>
    /// Vero se con questi parametri (quelli attuali di una presa) la prossima ricostruzione userebbe il passo della zona
    /// lucida: il modo risolto con l'impostazione "prese lucide" della sessione.
    /// </summary>
    public bool GlossyFillActive(bool sessionGlossy) => GlossyFillSettings.Resolve(GlossyFill?.Mode, sessionGlossy);

    /// <summary>
    /// Per i parametri di una ricostruzione già fatta: vero se il passo era acceso (<see cref="GlossyFillEnabled"/>;
    /// assente = ricostruzione precedente al passo, quindi spento).
    /// </summary>
    [System.Text.Json.Serialization.JsonIgnore]
    public bool GlossyFillUsed => GlossyFillEnabled ?? false;

    /// <summary>Copia indipendente dei parametri.</summary>
    public ReconstructionSettings Clone() => new()
    {
        CutHeightMm = CutHeightMm,
        VoxelMm = VoxelMm,
        PoissonDepth = PoissonDepth,
        TargetTriangles = TargetTriangles,
        MaxTriangles = MaxTriangles,
        SmoothingIterations = SmoothingIterations,
        Corrections = Corrections.Select(correction => new LocalCorrection
        {
            Center = (double[])correction.Center.Clone(),
            RadiusMm = correction.RadiusMm,
            Mode = correction.Mode,
        }).ToList(),
        GlossyFill = GlossyFill?.Clone(),
        GlossyFillEnabled = GlossyFillEnabled,
        PhotoShapes = PhotoShapes is { Count: > 0 } ? PhotoShapes.Select(shape => shape.Clone()).ToList() : null,
        EraserStrokes = EraserStrokes is { Count: > 0 } ? EraserStrokes.Select(stroke => stroke.Clone()).ToList() : null,
    };

    /// <summary>Vero se i tratti della gomma coincidono (stesso ordine, stessi id, raggi e punti).</summary>
    public bool SameEraserStrokes(ReconstructionSettings other) =>
        EraserStrokesOrEmpty.Count == other.EraserStrokesOrEmpty.Count &&
        EraserStrokesOrEmpty.Zip(other.EraserStrokesOrEmpty).All(pair => pair.First.SameAs(pair.Second));

    /// <summary>Vero se le forme dalla foto coincidono (stesso ordine, stessi contorni, tipi, margini e camere).</summary>
    public bool SamePhotoShapes(ReconstructionSettings other) =>
        PhotoShapesOrEmpty.Count == other.PhotoShapesOrEmpty.Count &&
        PhotoShapesOrEmpty.Zip(other.PhotoShapesOrEmpty).All(pair => pair.First.SameAs(pair.Second));

    /// <summary>
    /// Vero se i parametri coincidono con quelli indicati (stesse correzioni, nello stesso ordine, stessa scelta per la
    /// zona lucida così come scritta, senza risolvere il modo <c>auto</c>).
    /// </summary>
    public bool SameAs(ReconstructionSettings? other) =>
        other is not null &&
        CutHeightMm == other.CutHeightMm && VoxelMm == other.VoxelMm && PoissonDepth == other.PoissonDepth &&
        TargetTriangles == other.TargetTriangles && MaxTriangles == other.MaxTriangles &&
        SmoothingIterations == other.SmoothingIterations && Corrections.Count == other.Corrections.Count &&
        Corrections.Zip(other.Corrections).All(pair =>
            pair.First.Mode == pair.Second.Mode && pair.First.RadiusMm == pair.Second.RadiusMm &&
            pair.First.Center.SequenceEqual(pair.Second.Center)) &&
        SameGlossyFill(GlossyFillOrDefault, other.GlossyFillOrDefault) && SamePhotoShapes(other) && SameEraserStrokes(other);

    private static bool SameGlossyFill(GlossyFillSettings a, GlossyFillSettings b) =>
        a.Mode == b.Mode && a.Islands == b.Islands && a.CoverageThreshold == b.CoverageThreshold && a.CoverageWindowMm == b.CoverageWindowMm && a.Surface == b.Surface;

    /// <summary>
    /// Messe a punto non ancora applicate: differenze tra questi parametri (quelli attuali) e quelli dell'ultima
    /// ricostruzione <paramref name="run"/>, in italiano, una voce per parametro. Per la zona lucida conta il valore
    /// effettivo: con il modo <c>auto</c> cambiare "prese lucide" nella sessione può accendere o spegnere il passo;
    /// isole, soglia e finestra contano solo se il passo è acceso in entrambe. Elenco vuoto = nulla da applicare.
    /// </summary>
    public List<string> DifferencesFrom(ReconstructionSettings? run, bool sessionGlossy)
    {
        if (run is null)
        {
            return ["parametri dell'ultima ricostruzione non registrati"];
        }

        var result = new List<string>();
        var f = ItalianNumbers.Format;
        if (CutHeightMm != run.CutHeightMm)
        {
            result.Add(string.Format(f, "altezza del taglio: {0:0.0#} → {1:0.0#} mm", run.CutHeightMm, CutHeightMm));
        }

        if (SmoothingIterations != run.SmoothingIterations)
        {
            result.Add(string.Format(f, "levigatura: {0} → {1} iterazioni", run.SmoothingIterations, SmoothingIterations));
        }

        if (TargetTriangles != run.TargetTriangles)
        {
            result.Add(string.Format(f, "triangoli: {0:#,0} → {1:#,0}", run.TargetTriangles, TargetTriangles));
        }

        if (VoxelMm != run.VoxelMm || PoissonDepth != run.PoissonDepth || MaxTriangles != run.MaxTriangles)
        {
            result.Add("parametri interni della ricostruzione");
        }

        var sameCorrections = Corrections.Count == run.Corrections.Count && Corrections.Zip(run.Corrections).All(pair =>
            pair.First.Mode == pair.Second.Mode && pair.First.RadiusMm == pair.Second.RadiusMm &&
            pair.First.Center.SequenceEqual(pair.Second.Center));
        if (!sameCorrections)
        {
            result.Add(Corrections.Count == run.Corrections.Count
                ? string.Format(f, "correzioni locali cambiate ({0})", Corrections.Count)
                : string.Format(f, "correzioni locali: {0} → {1}", run.Corrections.Count, Corrections.Count));
        }

        var now = GlossyFillActive(sessionGlossy);
        var then = run.GlossyFillUsed;
        if (now != then)
        {
            var cause = (GlossyFill?.Mode ?? GlossyFillSettings.ModeAuto) == GlossyFillSettings.ModeAuto ? " (segue \"prese lucide\" della sessione)" : string.Empty;
            result.Add($"zona lucida come superficie tesa: {(then ? "accesa" : "spenta")} → {(now ? "accesa" : "spenta")}{cause}");
        }
        else if (now)
        {
            var current = GlossyFillOrDefault;
            var previous = run.GlossyFillOrDefault;
            if (current.Islands != previous.Islands)
            {
                result.Add($"isole della zona lucida: {GlossyFillSettings.DescribeIslands(previous.Islands)} → {GlossyFillSettings.DescribeIslands(current.Islands)}");
            }

            if (current.Surface != previous.Surface)
            {
                result.Add($"superficie della zona lucida: {GlossyFillSettings.DescribeSurface(previous.Surface)} → {GlossyFillSettings.DescribeSurface(current.Surface)}");
            }

            if (current.CoverageThreshold != previous.CoverageThreshold)
            {
                result.Add(string.Format(f, "soglia di copertura della zona lucida: {0:0.00} → {1:0.00}", previous.CoverageThreshold, current.CoverageThreshold));
            }

            if (current.CoverageWindowMm != previous.CoverageWindowMm)
            {
                result.Add(string.Format(f, "finestra di copertura della zona lucida: {0:0.#} → {1:0.#} mm", previous.CoverageWindowMm, current.CoverageWindowMm));
            }
        }

        if (!SamePhotoShapes(run))
        {
            result.Add(DescribePhotoShapeChanges(run.PhotoShapesOrEmpty, PhotoShapesOrEmpty));
        }

        if (!SameEraserStrokes(run))
        {
            result.Add(DescribeEraserChanges(run.EraserStrokesOrEmpty, EraserStrokesOrEmpty));
        }

        return result;
    }

    private static string DescribeEraserChanges(IReadOnlyList<BrushStroke> before, IReadOnlyList<BrushStroke> after)
    {
        var added = after.Where(stroke => before.All(other => other.Id != stroke.Id)).Select(stroke => stroke.Id).ToList();
        var removed = before.Where(stroke => after.All(other => other.Id != stroke.Id)).Select(stroke => stroke.Id).ToList();
        var parts = new List<string>();
        if (added.Count > 0)
        {
            parts.Add((added.Count == 1 ? "aggiunto " : "aggiunti ") + string.Join(", ", added));
        }

        if (removed.Count > 0)
        {
            parts.Add((removed.Count == 1 ? "tolto " : "tolti ") + string.Join(", ", removed));
        }

        if (parts.Count == 0)
        {
            parts.Add("tratti cambiati");
        }

        return $"gomma: {before.Count} → {after.Count} tratti ({string.Join("; ", parts)})";
    }

    private static string DescribePhotoShapeChanges(IReadOnlyList<PhotoShapeSetting> before, IReadOnlyList<PhotoShapeSetting> after)
    {
        var added = after.Where(shape => before.All(other => other.Id != shape.Id)).Select(shape => $"{shape.Id} {PhotoShapeSetting.DescribeShape(shape.Shape)}").ToList();
        var removed = before.Where(shape => after.All(other => other.Id != shape.Id)).Select(shape => shape.Id).ToList();
        var changed = after.Where(shape => before.Any(other => other.Id == shape.Id && !other.SameAs(shape))).Select(shape => shape.Id).ToList();
        var parts = new List<string>();
        if (added.Count > 0)
        {
            parts.Add("aggiunte " + string.Join(", ", added));
        }

        if (removed.Count > 0)
        {
            parts.Add("tolte " + string.Join(", ", removed));
        }

        if (changed.Count > 0)
        {
            parts.Add("cambiate " + string.Join(", ", changed));
        }

        if (parts.Count == 0)
        {
            parts.Add("ordine cambiato");
        }

        return $"forme dalla foto: {before.Count} → {after.Count} ({string.Join("; ", parts)})";
    }
}

/// <summary>
/// Esito dell'ultima ricostruzione.
/// </summary>
public sealed class ReconstructionRun
{
    /// <summary>Codice di uscita del worker (0, 2, altro; −1 se terminato per tempo scaduto).</summary>
    public int ExitCode { get; set; }

    /// <summary>Vero se il processo è stato terminato allo scadere del tempo massimo.</summary>
    public bool TimedOut { get; set; }

    /// <summary>Durata in secondi.</summary>
    public double DurationSeconds { get; set; }

    /// <summary>Memoria di picco del processo worker, in MB (misurata a intervalli).</summary>
    public double PeakMemoryMb { get; set; }

    /// <summary>Data e ora di fine (UTC).</summary>
    public DateTimeOffset FinishedAt { get; set; }

    /// <summary>Messaggio di errore o ultime righe dello standard error.</summary>
    public string? Message { get; set; }
}

/// <summary>
/// Contenuto di <c>holds/&lt;id&gt;/hold.json</c> (§6.7).
/// </summary>
public sealed class HoldDocument
{
    /// <summary>Versione dello schema.</summary>
    public int SchemaVersion { get; set; } = 1;

    /// <summary>Identificativo della regione da cui è stata estratta.</summary>
    public int RegionId { get; set; }

    /// <summary>Nome della presa.</summary>
    public string Name { get; set; } = string.Empty;

    /// <summary>Stato.</summary>
    public HoldStatus Status { get; set; } = HoldStatus.Extracted;

    /// <summary>Vero se lo stato è stato scelto dall'utente (la ricostruzione non lo cambia).</summary>
    public bool StatusSetByUser { get; set; }

    /// <summary>Motivi dello stato automatico, in italiano (aggiornati a ogni ricostruzione, anche se lo stato è scelto dall'utente).</summary>
    public List<string> StatusReasons { get; set; } = [];

    /// <summary>
    /// Note informative dell'ultima ricostruzione, che non cambiano lo stato automatico (ad esempio l'area resa superficie
    /// tesa dal passo della zona lucida, voluta e quindi esclusa dalla soglia della superficie ricostruita).
    /// </summary>
    public List<string> StatusNotes { get; set; } = [];

    /// <summary>Stato deciso dall'ultima ricostruzione, indipendente dalla scelta dell'utente; <c>null</c> se non ricostruita.</summary>
    public HoldStatus? AutoStatus { get; set; }

    /// <summary>Impronta della maschera usata per l'estrazione.</summary>
    public string MaskFingerprint { get; set; } = string.Empty;

    /// <summary>Origine della presa nel riferimento del pannello (mm, Z = 0).</summary>
    public double[] OriginPanelMm { get; set; } = new double[3];

    /// <summary>Contorno della regione: poligoni nel riferimento della presa (mm), esterni antiorari, buchi orari.</summary>
    public List<List<double[]>> Contour { get; set; } = [];

    /// <summary>Contorno della regione estesa del margine, usato per l'estrazione e per la base della ricostruzione.</summary>
    public List<List<double[]>> ExtractionContour { get; set; } = [];

    /// <summary>Ingombro della regione nel riferimento della presa: x0, y0, x1, y1 (mm).</summary>
    public double[] RegionBoundsMm { get; set; } = new double[4];

    /// <summary>Ingombro dei vertici estratti nel riferimento della presa: minimo x, y, z e massimo x, y, z (mm).</summary>
    public double[] RawBoundsMm { get; set; } = new double[6];

    /// <summary>Colore medio della regione, sRGB 0–255.</summary>
    public int[] MeanColorSrgb { get; set; } = new int[3];

    /// <summary>Quota di celle senza dati nella regione.</summary>
    public double NoDataFraction { get; set; }

    /// <summary>Vero se la regione tocca il bordo del raster.</summary>
    public bool TouchesBorder { get; set; }

    /// <summary>Margine usato in estrazione, in mm.</summary>
    public double MarginMm { get; set; }

    /// <summary>Vertici in <c>raw.ply</c>.</summary>
    public int VertexCount { get; set; }

    /// <summary>Triangoli in <c>raw.ply</c>.</summary>
    public int TriangleCount { get; set; }

    /// <summary>Data e ora dell'estrazione (UTC).</summary>
    public DateTimeOffset ExtractedAt { get; set; }

    /// <summary>Parametri di ricostruzione.</summary>
    public ReconstructionSettings Reconstruction { get; set; } = new();

    /// <summary>Numero del prossimo tratto della gomma (<c>g&lt;n&gt;</c>): gli id non si riusano, nemmeno dopo "Annulla le modifiche".</summary>
    public int EraserNextNumber { get; set; } = 1;

    /// <summary>
    /// Levigatura della presa, che si applica subito (senza ricostruzione) ad anteprima ed export; <c>null</c> = nessuna.
    /// </summary>
    public HoldShapeSmoothing? ShapeSmoothing { get; set; }

    /// <summary>
    /// Quota sotto la quale (compresa) i vertici di <c>recon.ply</c> sono base o gonna e restano fermi nella levigatura:
    /// l'altezza del taglio dell'ultima ricostruzione (quella attuale se non registrata).
    /// </summary>
    [System.Text.Json.Serialization.JsonIgnore]
    public double SmoothingFixedBelowZMm => ReconstructedWith?.CutHeightMm ?? Reconstruction.CutHeightMm;

    /// <summary>Esito dell'ultima ricostruzione, se eseguita.</summary>
    public ReconstructionRun? LastReconstruction { get; set; }

    /// <summary>Parametri usati dall'ultima ricostruzione: se differiscono da <see cref="Reconstruction"/> c'è un ritocco da applicare.</summary>
    public ReconstructionSettings? ReconstructedWith { get; set; }

    /// <summary>
    /// Ricostruzione a cui si riferisce <c>preview.png</c> (<see cref="ReconstructionRun.FinishedAt"/>); l'anteprima è
    /// aggiornata solo se coincide con quella dell'ultima ricostruzione.
    /// </summary>
    public DateTimeOffset? PreviewOfReconstruction { get; set; }

    /// <summary>
    /// Zone con cui è stata disegnata <c>preview.png</c> (<see cref="Zones.HoldZones.AppearanceKey"/>): vuota o assente
    /// per la finitura unica. Se le zone usate cambiano (salvataggio, rimozione, prese lucide attivate o disattivate),
    /// l'anteprima non è più aggiornata.
    /// </summary>
    public string? PreviewZonesKey { get; set; }

    /// <summary>Vero se c'è un'anteprima della ricostruzione attuale, disegnata a finitura unica.</summary>
    public bool HasCurrentPreview(string holdDirectory) => HasCurrentPreview(holdDirectory, string.Empty);

    /// <summary>Vero se c'è un'anteprima della ricostruzione attuale disegnata con le zone indicate dalla chiave.</summary>
    public bool HasCurrentPreview(string holdDirectory, string zonesKey) =>
        LastReconstruction is not null && PreviewOfReconstruction == LastReconstruction.FinishedAt &&
        (PreviewZonesKey ?? string.Empty) == zonesKey &&
        File.Exists(Path.Combine(holdDirectory, FileNames.Preview));

    /// <summary>Nomi dei file nella cartella della presa.</summary>
    public static class FileNames
    {
        /// <summary>Documento della presa.</summary>
        public const string Hold = "hold.json";

        /// <summary>Mesh estratta.</summary>
        public const string Raw = "raw.ply";

        /// <summary>Parametri per il worker.</summary>
        public const string Params = "params.json";

        /// <summary>Mesh ricostruita.</summary>
        public const string Recon = "recon.ply";

        /// <summary>Metriche della ricostruzione.</summary>
        public const string Metrics = "metrics.json";

        /// <summary>Modello per il visualizzatore, con i colori di scansione (generato da <c>recon.ply</c>).</summary>
        public const string View = "view.glb";

        /// <summary>Anteprima PNG 1280×720 con fondo trasparente, generata dal browser.</summary>
        public const string Preview = "preview.png";

        /// <summary>Zone grip e lucido (§6.9).</summary>
        public const string Zones = Core.Zones.HoldZones.FileName;
    }
}
