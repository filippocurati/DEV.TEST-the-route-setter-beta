using HoldsSplitter.Core.Holds;
using HoldsSplitter.Core.Ply;
using HoldsSplitter.Core.Zones;

namespace HoldsSplitter.Core.Smoothing;

/// <summary>Quando vale una levigatura.</summary>
public static class SmoothingApplies
{
    /// <summary>Si applica subito ad anteprima ed export (forma ricalcolata, <c>recon.ply</c> non cambia).</summary>
    public const string Immediately = "subito";

    /// <summary>Messa a punto della ricostruzione: vale con "Rigenera la presa".</summary>
    public const string Rebuild = "rigenera";
}

/// <summary>Levigatura generale della ricostruzione (Taubin di PyMeshLab, passo 9 del worker).</summary>
public sealed class ReconstructionSmoothingInfo
{
    /// <summary>Iterazioni salvate (0–50).</summary>
    public int Iterations { get; init; }

    /// <summary>Iterazioni dell'ultima ricostruzione; <c>null</c> se non ricostruita.</summary>
    public int? AppliedIterations { get; init; }

    /// <summary>Massimo.</summary>
    public int MaxIterations { get; init; } = HoldCatalog.Limits.MaxSmoothingIterations;

    /// <summary><c>rigenera</c>.</summary>
    public string Applies { get; init; } = SmoothingApplies.Rebuild;

    /// <summary>Vero se il valore salvato è diverso da quello dell'ultima ricostruzione.</summary>
    public bool Pending { get; init; }
}

/// <summary>Correzioni locali "liscia qui" (Taubin su una sfera, passo 9 del worker).</summary>
public sealed class LocalSmoothInfo
{
    /// <summary>Correzioni "liscia qui" salvate, nell'ordine (centro in mm nel riferimento della presa, raggio).</summary>
    public List<LocalCorrection> Corrections { get; init; } = [];

    /// <summary>Correzioni "liscia qui" dell'ultima ricostruzione.</summary>
    public List<LocalCorrection> Applied { get; init; } = [];

    /// <summary>Raggio minimo, mm.</summary>
    public double MinRadiusMm { get; init; } = HoldCatalog.Limits.MinRadiusMm;

    /// <summary>Raggio massimo, mm.</summary>
    public double MaxRadiusMm { get; init; } = HoldCatalog.Limits.MaxRadiusMm;

    /// <summary>Correzioni locali al più, "riempi" e "liscia" insieme.</summary>
    public int MaxCorrections { get; init; } = HoldCatalog.Limits.MaxCorrections;

    /// <summary>Correzioni "riempi qui" (non toccate da questo quadro, contano nel massimo).</summary>
    public int FillCorrections { get; init; }

    /// <summary><c>rigenera</c>.</summary>
    public string Applies { get; init; } = SmoothingApplies.Rebuild;

    /// <summary>Vero se diverse dall'ultima ricostruzione.</summary>
    public bool Pending { get; init; }
}

/// <summary>Levigatura della presa (si applica subito).</summary>
public sealed class HoldSmoothingInfo
{
    /// <summary>Livello 0–100 (0 = spenta).</summary>
    public int Level { get; init; }

    /// <summary>Scala dei difetti tolti, mm (0 se spenta).</summary>
    public double ScaleMm { get; init; }

    /// <summary>Sensibilità degli spigoli 0–100.</summary>
    public int EdgeSensitivity { get; init; }

    /// <summary>Angolo equivalente della sensibilità, gradi (informativo).</summary>
    public double EdgeAngleDeg { get; init; }

    /// <summary>Tratti dell'area (<c>leviga</c>, <c>proteggi</c>).</summary>
    public List<BrushStroke> Strokes { get; init; } = [];

    /// <summary>Chiave della forma levigata (vuota se spenta).</summary>
    public string Key { get; init; } = string.Empty;

    /// <summary>Quota sotto la quale (compresa) base e gonna restano ferme, mm.</summary>
    public double FixedBelowZMm { get; init; }

    /// <summary>Misure sulla ricostruzione attuale (solo con livello oltre 0, presa ricostruita e misure richieste).</summary>
    public HoldSmoothingMetrics? Metrics { get; init; }

    /// <summary><c>subito</c>.</summary>
    public string Applies { get; init; } = SmoothingApplies.Immediately;

    /// <summary>Avvertenza.</summary>
    public string Notice { get; init; } = HoldSmoothing.Notice;
}

/// <summary>Levigatura della zona lucida (<c>zones.json</c>, si applica subito).</summary>
public sealed class GlossySmoothingInfo
{
    /// <summary>Vero se si può impostare: "prese lucide" attivo e zone valide per la ricostruzione attuale.</summary>
    public bool Available { get; init; }

    /// <summary>Perché non si può impostare, se non disponibile.</summary>
    public string? Reason { get; init; }

    /// <summary>Passate salvate (0–100).</summary>
    public int Iterations { get; init; }

    /// <summary><c>normale</c> o <c>forte</c>.</summary>
    public string Strength { get; init; } = ZoneSmoothing.Strengths.Normal;

    /// <summary>Massimo delle passate.</summary>
    public int MaxIterations { get; init; } = ZoneSmoothing.MaxIterations;

    /// <summary><c>subito</c>.</summary>
    public string Applies { get; init; } = SmoothingApplies.Immediately;
}

/// <summary>Quadro unico delle levigature di una presa (lettura).</summary>
public sealed class SmoothingOverview
{
    /// <summary>Impronta di <c>recon.ply</c> attuale (<c>null</c> se non ricostruita).</summary>
    public string? ReconFingerprint { get; init; }

    /// <summary>
    /// Ordine di applicazione: <c>ricostruzione</c> e <c>lisciaQui</c> dentro il worker (prima "liscia qui", poi la
    /// levigatura generale), poi sulla mesh salvata <c>presa</c> e infine <c>zonaLucida</c>.
    /// </summary>
    public IReadOnlyList<string> Order { get; init; } = ["lisciaQui", "ricostruzione", "presa", "zonaLucida"];

    /// <summary>Levigatura generale della ricostruzione.</summary>
    public ReconstructionSmoothingInfo Reconstruction { get; init; } = new();

    /// <summary>Correzioni "liscia qui".</summary>
    public LocalSmoothInfo LocalSmooth { get; init; } = new();

    /// <summary>Levigatura della presa.</summary>
    public HoldSmoothingInfo Hold { get; init; } = new();

    /// <summary>Levigatura della zona lucida.</summary>
    public GlossySmoothingInfo Glossy { get; init; } = new();
}

/// <summary>Correzione "liscia qui" inviata al quadro.</summary>
public sealed class LocalSmoothInput
{
    /// <summary>Centro, mm nel riferimento della presa.</summary>
    public double[]? Center { get; set; }

    /// <summary>Raggio, mm.</summary>
    public double RadiusMm { get; set; }
}

/// <summary>Modifica del quadro delle levigature: campi nulli = invariati.</summary>
public sealed class SmoothingPatch
{
    /// <summary>Levigatura generale della ricostruzione.</summary>
    public ReconstructionSmoothingPatch? Reconstruction { get; set; }

    /// <summary>Elenco completo delle correzioni "liscia qui" (sostituisce le precedenti; le "riempi qui" restano).</summary>
    public List<LocalSmoothInput?>? LocalSmooth { get; set; }

    /// <summary>Levigatura della presa.</summary>
    public HoldSmoothingPatch? Hold { get; set; }

    /// <summary>Levigatura della zona lucida.</summary>
    public GlossySmoothingPatch? Glossy { get; set; }
}

/// <summary>Modifica della levigatura generale della ricostruzione.</summary>
public sealed class ReconstructionSmoothingPatch
{
    /// <summary>Iterazioni 0–50.</summary>
    public int? Iterations { get; set; }
}

/// <summary>Modifica della levigatura della presa.</summary>
public sealed class HoldSmoothingPatch
{
    /// <summary>Livello 0–100.</summary>
    public int? Level { get; set; }

    /// <summary>Sensibilità degli spigoli 0–100.</summary>
    public int? EdgeSensitivity { get; set; }

    /// <summary>Tratti dell'area: <c>{ clear?, remove?: [id], add?: [{ kind, radiusMm, points }] }</c>.</summary>
    public BrushStrokesPatch? Strokes { get; set; }
}

/// <summary>Modifica della levigatura della zona lucida.</summary>
public sealed class GlossySmoothingPatch
{
    /// <summary>Passate 0–100.</summary>
    public int? Iterations { get; set; }

    /// <summary><c>normale</c> o <c>forte</c>.</summary>
    public string? Strength { get; set; }
}

/// <summary>
/// Quadro unico delle levigature di una presa e forma finale (§ levigatura): legge e scrive da un punto solo la levigatura
/// generale della ricostruzione e le correzioni "liscia qui" (<c>hold.json</c>, messe a punto: "richiede Rigenera la
/// presa"), la levigatura della presa (<c>hold.json</c>, <c>shapeSmoothing</c>: "si applica subito") e quella della zona
/// lucida (<c>zones.json</c>: "si applica subito"). Le impostazioni già salvate restano valide: sono gli stessi campi.
/// <para>
/// Ordine: nel worker "liscia qui" e poi la levigatura generale (com'era); sulla mesh salvata prima la levigatura della
/// presa e poi quella della zona lucida. La levigatura della presa corregge la forma di tutta la presa e tiene fermi
/// spigoli e base; la zona lucida, che tiene fermo il grip e il confine, rifinisce poi la sola parte lucida partendo dalla
/// forma già regolare. Nell'ordine inverso la levigatura della presa muoverebbe di nuovo il grip che la zona lucida tiene
/// identico al bit e scomporrebbe la finitura appena data.
/// </para>
/// </summary>
public static class SmoothingPanel
{
    /// <summary>
    /// Forma con la levigatura della presa (se accesa) applicata a <c>recon.ply</c>; <paramref name="mesh"/> stessa
    /// altrimenti. La levigatura della zona lucida si applica dopo (<see cref="HoldZones.FinalMesh"/>).
    /// </summary>
    public static PlyMesh ApplyHoldSmoothing(PlyMesh mesh, HoldDocument hold) =>
        hold.ShapeSmoothing is { Active: true } smoothing
            ? HoldSmoothing.SmoothMesh(mesh, hold.SmoothingFixedBelowZMm, new HoldSmoothingOptions(smoothing.Level, smoothing.EdgeSensitivity, smoothing.Strokes))
            : mesh;

    /// <summary>
    /// Parte della chiave dell'aspetto data dalla levigatura della presa: <c>|leviga:&lt;chiave&gt;</c> se accesa,
    /// altrimenti vuota (le anteprime delle prese che non la usano restano valide).
    /// </summary>
    public static string AppearanceSuffix(string holdDirectory)
    {
        var hold = JsonFiles.ReadIfExists<HoldDocument>(Path.Combine(holdDirectory, HoldDocument.FileNames.Hold));
        var key = hold?.ShapeSmoothing?.Key(hold.SmoothingFixedBelowZMm) ?? string.Empty;
        return key.Length > 0 ? $"|leviga:{key}" : string.Empty;
    }

    /// <summary>Quadro unico delle levigature; con <paramref name="withMetrics"/> calcola le misure della levigatura della presa.</summary>
    public static SmoothingOverview Read(string holdDirectory, bool glossyEnabled, bool withMetrics = true)
    {
        var hold = JsonFiles.Read<HoldDocument>(Path.Combine(holdDirectory, HoldDocument.FileNames.Hold));
        var reconPath = Path.Combine(holdDirectory, HoldDocument.FileNames.Recon);
        var hasRecon = File.Exists(reconPath);
        var settings = hold.Reconstruction;
        var run = hold.LastReconstruction is not null ? hold.ReconstructedWith : null;
        var smooth = settings.Corrections.Where(correction => correction.Mode == "smooth").ToList();
        var smoothThen = run?.Corrections.Where(correction => correction.Mode == "smooth").ToList() ?? [];
        var shape = hold.ShapeSmoothing ?? new HoldShapeSmoothing();
        HoldSmoothingMetrics? metrics = null;
        if (withMetrics && shape.Active && hasRecon)
        {
            metrics = HoldSmoothing.Smooth(PlyReader.Read(reconPath), hold.SmoothingFixedBelowZMm,
                new HoldSmoothingOptions(shape.Level, shape.EdgeSensitivity, shape.Strokes)).Metrics;
        }

        var zones = HoldZones.Read(holdDirectory);
        string? reason = !glossyEnabled ? "\"Prese lucide\" non è attivo nella sessione."
            : !hasRecon ? "La presa non è ricostruita."
            : zones.State != ZonesState.Valid ? "Servono zone grip e lucido salvate per la ricostruzione attuale."
            : null;
        return new SmoothingOverview
        {
            ReconFingerprint = zones.ReconFingerprint,
            Reconstruction = new ReconstructionSmoothingInfo
            {
                Iterations = settings.SmoothingIterations,
                AppliedIterations = run?.SmoothingIterations,
                Pending = run is not null && run.SmoothingIterations != settings.SmoothingIterations,
            },
            LocalSmooth = new LocalSmoothInfo
            {
                Corrections = smooth,
                Applied = smoothThen,
                FillCorrections = settings.Corrections.Count - smooth.Count,
                Pending = run is not null && !SameCorrections(smooth, smoothThen),
            },
            Hold = new HoldSmoothingInfo
            {
                Level = shape.Level,
                ScaleMm = HoldSmoothing.ScaleMm(shape.Level),
                EdgeSensitivity = shape.EdgeSensitivity,
                EdgeAngleDeg = HoldSmoothing.EdgeAngleDeg(shape.EdgeSensitivity),
                Strokes = shape.Strokes,
                Key = shape.Key(hold.SmoothingFixedBelowZMm),
                FixedBelowZMm = hold.SmoothingFixedBelowZMm,
                Metrics = metrics,
            },
            Glossy = new GlossySmoothingInfo
            {
                Available = reason is null,
                Reason = reason,
                Iterations = zones.Document?.GlossySmoothingIterations ?? 0,
                Strength = zones.Document?.GlossySmoothingStrength ?? ZoneSmoothing.Strengths.Normal,
            },
        };
    }

    /// <summary>
    /// Applica una modifica del quadro. Tutti i valori sono controllati prima di scrivere: <see cref="ArgumentException"/>
    /// (valore non valido, 422) o <see cref="InvalidOperationException"/> (zona lucida non disponibile, 409) lasciano
    /// tutto com'era. Restituisce vero se è cambiata la forma che si applica subito (levigatura della presa o della zona
    /// lucida), cioè se l'anteprima va rigenerata.
    /// </summary>
    public static bool Apply(string holdDirectory, SmoothingPatch patch, bool glossyEnabled)
    {
        var holdPath = Path.Combine(holdDirectory, HoldDocument.FileNames.Hold);
        var hold = JsonFiles.Read<HoldDocument>(holdPath);
        var settings = hold.Reconstruction;
        var holdChanged = false;
        var immediateChanged = false;

        if (patch.Reconstruction?.Iterations is { } iterations)
        {
            if (iterations < 0 || iterations > HoldCatalog.Limits.MaxSmoothingIterations)
            {
                throw new ArgumentException($"Levigatura della ricostruzione: le iterazioni devono essere tra 0 e {HoldCatalog.Limits.MaxSmoothingIterations}.");
            }

            holdChanged |= settings.SmoothingIterations != iterations;
            settings.SmoothingIterations = iterations;
        }

        if (patch.LocalSmooth is { } localSmooth)
        {
            var requested = HoldCatalog.ValidateCorrections(localSmooth.Select(item => item is null
                ? null
                : new LocalCorrection { Mode = "smooth", Center = item.Center ?? [], RadiusMm = item.RadiusMm }).ToList());
            var current = settings.Corrections.Where(correction => correction.Mode == "smooth").ToList();
            if (!SameCorrections(current, requested))
            {
                var combined = settings.Corrections.Where(correction => correction.Mode != "smooth").Concat(requested).ToList();
                settings.Corrections = HoldCatalog.ValidateCorrections(combined);
                holdChanged = true;
            }
        }

        if (patch.Hold is { } holdPatch)
        {
            var shape = hold.ShapeSmoothing?.Clone() ?? new HoldShapeSmoothing();
            var before = shape.Key(hold.SmoothingFixedBelowZMm);
            if (holdPatch.Level is { } level)
            {
                if (level < 0 || level > HoldSmoothing.MaxLevel)
                {
                    throw new ArgumentException($"Levigatura della presa: il livello deve essere tra 0 e {HoldSmoothing.MaxLevel}.");
                }

                shape.Level = level;
            }

            if (holdPatch.EdgeSensitivity is { } sensitivity)
            {
                if (sensitivity < 0 || sensitivity > 100)
                {
                    throw new ArgumentException("Levigatura della presa: la sensibilità degli spigoli deve essere tra 0 e 100.");
                }

                shape.EdgeSensitivity = sensitivity;
            }

            if (holdPatch.Strokes is { } strokesPatch)
            {
                var next = shape.NextStrokeNumber;
                shape.Strokes = BrushStrokes.ApplyPatch(shape.Strokes, strokesPatch, BrushStrokes.SmoothingMaskLimits, "m", true, ref next, "Area della levigatura");
                shape.NextStrokeNumber = next;
            }

            shape.UpdatedAt = DateTimeOffset.UtcNow;
            immediateChanged |= shape.Key(hold.SmoothingFixedBelowZMm) != before;
            hold.ShapeSmoothing = shape;
            holdChanged = true;
        }

        // Zona lucida: controllata prima di scrivere hold.json, così un 409 non lascia metà delle modifiche.
        ZonesDocument? glossyDocument = null;
        int glossyIterations = 0;
        string glossyStrength = ZoneSmoothing.Strengths.Normal;
        if (patch.Glossy is { } glossyPatch)
        {
            var zones = HoldZones.Read(holdDirectory);
            if (!glossyEnabled)
            {
                throw new InvalidOperationException("Levigatura della zona lucida: \"prese lucide\" non è attivo nella sessione.");
            }

            if (zones.State != ZonesState.Valid)
            {
                throw new InvalidOperationException("Levigatura della zona lucida: servono zone grip e lucido salvate per la ricostruzione attuale.");
            }

            glossyDocument = zones.Document!;
            glossyIterations = glossyPatch.Iterations ?? glossyDocument.GlossySmoothingIterations;
            glossyStrength = glossyPatch.Strength ?? glossyDocument.GlossySmoothingStrength;
            if (glossyIterations is < 0 or > ZoneSmoothing.MaxIterations)
            {
                throw new ArgumentException($"Levigatura della zona lucida: indica un numero intero di passate tra 0 e {ZoneSmoothing.MaxIterations}.");
            }

            if (!ZoneSmoothing.Strengths.IsValid(glossyStrength))
            {
                throw new ArgumentException("Intensità della levigatura: 'normale' o 'forte'.");
            }
        }

        if (holdChanged)
        {
            JsonFiles.WriteAtomic(holdPath, hold);
        }

        if (glossyDocument is not null &&
            (glossyIterations != glossyDocument.GlossySmoothingIterations || glossyStrength != glossyDocument.GlossySmoothingStrength))
        {
            HoldZones.Save(holdDirectory, glossyDocument.ReconFingerprint, glossyDocument.Labels, glossyDocument.Source, glossyIterations, glossyStrength);
            immediateChanged = true;
        }

        return immediateChanged;
    }

    private static bool SameCorrections(IReadOnlyList<LocalCorrection> a, IReadOnlyList<LocalCorrection> b) =>
        a.Count == b.Count && a.Zip(b).All(pair =>
            pair.First.Mode == pair.Second.Mode && pair.First.RadiusMm == pair.Second.RadiusMm && pair.First.Center.SequenceEqual(pair.Second.Center));
}
