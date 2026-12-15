using System.Text.Json.Serialization;

namespace HoldsSplitter.Core.Regions;

/// <summary>
/// Parametri dell'identificazione delle regioni (§6.5).
/// </summary>
public sealed record RegionParameters
{
    /// <summary>Sporgenza minima sopra il pannello, in mm.</summary>
    public double MinHeightMm { get; init; } = 4;

    /// <summary>Raggio dell'apertura morfologica, in mm.</summary>
    public double OpeningMm { get; init; } = 1;

    /// <summary>Area minima di una regione, in mm².</summary>
    public double MinAreaMm2 { get; init; } = 300;
}

/// <summary>
/// Dati di una regione in <c>regions.json</c>.
/// </summary>
public sealed class RegionInfo
{
    /// <summary>Identificativo, mai riutilizzato.</summary>
    public int Id { get; set; }

    /// <summary>Impronta della maschera.</summary>
    public string Fingerprint { get; set; } = string.Empty;

    /// <summary>Numero di celle.</summary>
    public int Cells { get; set; }

    /// <summary>Area in mm².</summary>
    public double AreaMm2 { get; set; }

    /// <summary>Ingombro in celle: i0, j0, i1, j1 (estremi compresi).</summary>
    public int[] BoundsCells { get; set; } = new int[4];

    /// <summary>Ingombro in mm nel riferimento del pannello: x0, y0, x1, y1 (bordi delle celle).</summary>
    public double[] BoundsMm { get; set; } = new double[4];

    /// <summary>Altezza massima sopra il pannello, in mm.</summary>
    public double MaxHeightMm { get; set; }

    /// <summary>Colore medio sRGB 0–255 (media calcolata in lineare).</summary>
    public int[] MeanColorSrgb { get; set; } = new int[3];

    /// <summary>Quota di celle senza dati.</summary>
    public double NoDataFraction { get; set; }

    /// <summary>Vero se la regione tocca il bordo del raster (presa forse tagliata).</summary>
    public bool TouchesBorder { get; set; }

    /// <summary>Cella interna dove scrivere il numero nell'anteprima.</summary>
    [JsonIgnore]
    public (int I, int J) LabelCell => (LabelCellIj[0], LabelCellIj[1]);

    /// <summary>Cella interna dove scrivere il numero (i, j).</summary>
    public int[] LabelCellIj { get; set; } = new int[2];

    /// <summary>
    /// Presente se la regione è nata dall'unione automatica di più regioni attraverso un buco senza dati
    /// (sessioni con prese lucide): da verificare. Resta finché la regione non cambia forma.
    /// </summary>
    public AutoMergeInfo? AutoMerge { get; set; }
}

/// <summary>
/// Dati di un'unione automatica attraverso un buco senza dati (<see cref="GlossyHoleMerger"/>).
/// </summary>
public sealed class AutoMergeInfo
{
    /// <summary>Numero di regioni unite.</summary>
    public int Parts { get; set; }

    /// <summary>Area dei buchi assorbiti, mm².</summary>
    public double HoleAreaMm2 { get; set; }

    /// <summary>Quota del contorno dei buchi che confina con regioni.</summary>
    public double RegionBoundaryFraction { get; set; }

    /// <summary>Testo dell'avviso per la regione indicata.</summary>
    public string Describe(int id) => string.Format(
        ItalianNumbers.Format,
        "Regione {0} unita automaticamente da {1} parti attraverso un buco senza dati di {2:#,0} mm² (presa lucida): da verificare; se non è una sola presa, dividila.",
        id, Parts, HoleAreaMm2);
}

/// <summary>
/// Contenuto di <c>analysis/regions.json</c>.
/// </summary>
public sealed class RegionsDocument
{
    /// <summary>Versione dello schema.</summary>
    public int SchemaVersion { get; set; } = 1;

    /// <summary>Prossimo identificativo libero: cresce sempre.</summary>
    public int NextId { get; set; } = 1;

    /// <summary>Numero di revisione delle etichette (cresce a ogni modifica).</summary>
    public int Revision { get; set; }

    /// <summary>Ultima operazione applicata.</summary>
    public string LastOperation { get; set; } = string.Empty;

    /// <summary>Parametri dell'ultima identificazione automatica.</summary>
    public RegionParameters Parameters { get; set; } = new();

    /// <summary>
    /// Vero se l'ultima identificazione automatica ha unito le regioni separate da buchi senza dati
    /// (attivo con le prese lucide della sessione).
    /// </summary>
    public bool MergeGlossyHoles { get; set; }

    /// <summary>Numero di prese atteso, se indicato.</summary>
    public int? ExpectedHolds { get; set; }

    /// <summary>Confronto tra regioni trovate e attese, se il numero atteso è indicato.</summary>
    public string? ExpectedComparison { get; set; }

    /// <summary>Regioni, ordinate per identificativo.</summary>
    public List<RegionInfo> Regions { get; set; } = [];
}
