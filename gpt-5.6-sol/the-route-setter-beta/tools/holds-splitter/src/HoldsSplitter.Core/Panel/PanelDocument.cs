using HoldsSplitter.Core.Geometry;

namespace HoldsSplitter.Core.Panel;

/// <summary>
/// Contenuto di <c>analysis/panel.json</c> (§6.2): piano, assi, trasformazione, superficie, lati, scala, colore, avvisi.
/// </summary>
public sealed class PanelDocument
{
    /// <summary>Versione dello schema del file.</summary>
    public int SchemaVersion { get; set; } = 1;

    /// <summary>Normale del piano nel riferimento del file (verso le prese).</summary>
    public double[] PlaneNormal { get; set; } = [];

    /// <summary>Termine noto del piano: <c>normale · p = planeOffset</c>, in unità del file.</summary>
    public double PlaneOffset { get; set; }

    /// <summary>Origine del riferimento del pannello nel file.</summary>
    public double[] OriginFile { get; set; } = [];

    /// <summary>Asse X (lato lungo) nel file.</summary>
    public double[] AxisX { get; set; } = [];

    /// <summary>Asse Y (lato corto) nel file.</summary>
    public double[] AxisY { get; set; } = [];

    /// <summary>Asse Z (normale) nel file.</summary>
    public double[] AxisZ { get; set; } = [];

    /// <summary>Matrice 4×4 per righe dal riferimento del file al pannello in mm, superficie esclusa.</summary>
    public double[][] FileToPanel { get; set; } = [];

    /// <summary>Determinante della parte lineare (positivo: terna destrorsa).</summary>
    public double Determinant { get; set; }

    /// <summary>Coefficienti a…f della superficie <c>z = a + b·x + c·y + d·x² + e·x·y + f·y²</c> in mm.</summary>
    public double[] Surface { get; set; } = new double[6];

    /// <summary>Scarto quadratico medio delle celle del pannello rispetto alla superficie, in mm.</summary>
    public double SurfaceRmsMm { get; set; }

    /// <summary>Numero di celle usate nell'ultima passata della superficie.</summary>
    public int SurfaceCells { get; set; }

    /// <summary>Lato lungo misurato, in unità del file.</summary>
    public double MeasuredLongUnits { get; set; }

    /// <summary>Lato corto misurato, in unità del file.</summary>
    public double MeasuredShortUnits { get; set; }

    /// <summary>Lato lungo dichiarato dall'utente, in mm.</summary>
    public double DeclaredLongMm { get; set; }

    /// <summary>Lato corto dichiarato dall'utente, in mm.</summary>
    public double DeclaredShortMm { get; set; }

    /// <summary>Lato lungo del rettangolo in mm (dopo la scala).</summary>
    public double LongMm { get; set; }

    /// <summary>Lato corto del rettangolo in mm (dopo la scala): è quello misurato, non quello dichiarato.</summary>
    public double ShortMm { get; set; }

    /// <summary>Scala: millimetri per unità del file.</summary>
    public double MmPerUnit { get; set; }

    /// <summary>Origine della scala: <c>latoLungoDichiarato</c>, <c>latoCortoDichiarato</c> oppure <c>misuraUtente</c>.</summary>
    public string ScaleSource { get; set; } = ScaleSources.LongSide;

    /// <summary>Scala che risulterebbe dall'altro lato del pannello, in mm per unità.</summary>
    public double AlternativeMmPerUnit { get; set; }

    /// <summary>Origine della scala alternativa.</summary>
    public string AlternativeScaleSource { get; set; } = ScaleSources.ShortSide;

    /// <summary>Differenza percentuale della scala alternativa rispetto a quella usata.</summary>
    public double AlternativeScaleDifferencePercent { get; set; }

    /// <summary>Dati delle prese oltre i bordi del rettangolo, misurati durante la passata del raster.</summary>
    public OutsideDataReport? OutsideData { get; set; }

    /// <summary>Proporzione misurata (lungo / corto).</summary>
    public double MeasuredAspect { get; set; }

    /// <summary>Proporzione dichiarata (lungo / corto).</summary>
    public double DeclaredAspect { get; set; }

    /// <summary>Rotazione del rettangolo nel piano rispetto alla base di partenza, in gradi.</summary>
    public double RotationDeg { get; set; }

    /// <summary>Origine del rettangolo: <c>automatico</c> oppure <c>angoliUtente</c> (correzione dei quattro angoli, §6.2).</summary>
    public string RectangleSource { get; set; } = "automatico";

    /// <summary>Lato della cella richiesto, in mm.</summary>
    public double CellMmRequested { get; set; }

    /// <summary>Lato della cella usato, in mm (può essere aumentato se i vertici sono radi).</summary>
    public double CellMm { get; set; }

    /// <summary>Larghezza del raster in celle.</summary>
    public int RasterWidth { get; set; }

    /// <summary>Altezza del raster in celle.</summary>
    public int RasterHeight { get; set; }

    /// <summary>Colore mediano delle celle del pannello, sRGB 0–255.</summary>
    public int[] PanelColorSrgb { get; set; } = [128, 128, 128];

    /// <summary>Numero di campioni usati per il piano.</summary>
    public int Samples { get; set; }

    /// <summary>Passo di campionamento (un vertice ogni k).</summary>
    public int SampleStep { get; set; }

    /// <summary>Quota di campioni entro la soglia del piano.</summary>
    public double PlaneInlierFraction { get; set; }

    /// <summary>Soglia del piano, in unità del file.</summary>
    public double PlaneThresholdUnits { get; set; }

    /// <summary>Distanza media stimata tra i vertici sul pannello, in mm.</summary>
    public double MeanVertexSpacingMm { get; set; }

    /// <summary>Avvisi in italiano (proporzione, densità, colore assente…).</summary>
    public List<string> Warnings { get; set; } = [];

    /// <summary>Ricostruisce il riferimento del pannello dai dati salvati.</summary>
    public PanelFrame ToFrame() => new(
        Vec3d.FromArray(OriginFile),
        Vec3d.FromArray(AxisX),
        Vec3d.FromArray(AxisY),
        Vec3d.FromArray(AxisZ),
        MmPerUnit,
        (double[])Surface.Clone());

    /// <summary>Valori di <see cref="ScaleSource"/>.</summary>
    public static class ScaleSources
    {
        /// <summary>Lato lungo dichiarato diviso lato lungo misurato.</summary>
        public const string LongSide = "latoLungoDichiarato";

        /// <summary>Lato corto dichiarato diviso lato corto misurato.</summary>
        public const string ShortSide = "latoCortoDichiarato";

        /// <summary>Distanza indicata dall'utente tra due punti (§6.3).</summary>
        public const string UserMeasure = "misuraUtente";
    }
}

/// <summary>
/// Vertici con altezza sopra la soglia delle regioni che cadono fuori dal rettangolo del pannello, per lato.
/// </summary>
public sealed class OutsideDataReport
{
    /// <summary>Soglia di altezza usata, in mm (quella delle regioni).</summary>
    public double MinHeightMm { get; set; }

    /// <summary>Distanza dal bordo oltre la quale un vertice conta per l'avviso, in mm.</summary>
    public double WarningDistanceMm { get; set; }

    /// <summary>
    /// Area minima, in mm², coperta dai vertici oltre <see cref="WarningDistanceMm"/> (numero di vertici per area media
    /// per vertice) perché scatti l'avviso. 25 mm² corrispondono a circa 500 vertici con la densità dei modelli reali.
    /// </summary>
    public double WarningAreaMm2 { get; set; }

    /// <summary>Numero minimo di vertici oltre <see cref="WarningDistanceMm"/> perché scatti l'avviso.</summary>
    public long WarningMinVertices { get; set; }

    /// <summary>Area media per vertice stimata sul pannello, in mm².</summary>
    public double MeanAreaPerVertexMm2 { get; set; }

    /// <summary>
    /// Fascia esaminata attorno al rettangolo, in mm: i vertici più lontani sono considerati sfondo della scansione e ignorati.
    /// </summary>
    public double SearchBandMm { get; set; }

    /// <summary>Lati nell'ordine: sinistro (X = 0), destro (X = lato lungo), inferiore (Y = 0), superiore (Y = lato corto).</summary>
    public List<OutsideSide> Sides { get; set; } = [];

    /// <summary>Vero se i vertici esaminati hanno superato il limite di memoria: i conteggi sono allora per difetto.</summary>
    public bool Truncated { get; set; }
}

/// <summary>
/// Dati fuori da un lato del rettangolo.
/// </summary>
public sealed class OutsideSide
{
    /// <summary>Nome del lato: <c>sinistro</c>, <c>destro</c>, <c>inferiore</c>, <c>superiore</c>.</summary>
    public string Side { get; set; } = string.Empty;

    /// <summary>Vertici sopra la soglia di altezza fuori da questo lato.</summary>
    public long Vertices { get; set; }

    /// <summary>Di questi, quelli oltre la distanza dell'avviso.</summary>
    public long VerticesBeyondWarningDistance { get; set; }

    /// <summary>Area stimata coperta dai vertici oltre la distanza dell'avviso, in mm².</summary>
    public double AreaBeyondWarningDistanceMm2 { get; set; }

    /// <summary>Sporgenza massima oltre il lato, in mm.</summary>
    public double MaxDistanceMm { get; set; }

    /// <summary>Vero se per questo lato è stato aggiunto l'avviso.</summary>
    public bool Warned { get; set; }
}
