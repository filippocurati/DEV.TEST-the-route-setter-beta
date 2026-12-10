using System.Runtime.InteropServices;
using System.Text.Json.Nodes;
using HoldsSplitter.Core.Geometry;
using HoldsSplitter.Core.Glb;

namespace HoldsSplitter.Core.Synthetic;

/// <summary>
/// Opzioni del modello sintetico (§10.1 del piano).
/// </summary>
public sealed record SyntheticPanelOptions
{
    /// <summary>Lato lungo del pannello in millimetri.</summary>
    public double PanelLongMm { get; init; } = 600;

    /// <summary>Lato corto del pannello in millimetri.</summary>
    public double PanelShortMm { get; init; } = 300;

    /// <summary>Unità del file per millimetro (unità arbitrarie: 1/30 vuol dire 1 unità = 30 mm).</summary>
    public double UnitsPerMm { get; init; } = 1.0 / 30.0;

    /// <summary>Rotazione nel piano del pannello, in gradi.</summary>
    public double InPlaneRotationDeg { get; init; } = 12;

    /// <summary>Inclinazione attorno all'asse X del file, in gradi.</summary>
    public double TiltXDeg { get; init; } = 4;

    /// <summary>Inclinazione attorno all'asse Y del file, in gradi.</summary>
    public double TiltYDeg { get; init; } = -3;

    /// <summary>Traslazione in unità del file.</summary>
    public Vec3d Translation { get; init; } = new(5, -3, 2);

    /// <summary>Incurvatura del pannello: scarto massimo dal piano, in millimetri.</summary>
    public double CurvatureMm { get; init; } = 3;

    /// <summary>Ampiezza del rumore uniforme sulle quote, in millimetri.</summary>
    public double NoiseMm { get; init; } = 0.3;

    /// <summary>Seme del rumore.</summary>
    public int Seed { get; init; } = 42;

    /// <summary>Se falso, il file non contiene <c>COLOR_0</c>.</summary>
    public bool IncludeColor { get; init; } = true;

    /// <summary>Se vero, indici uint16 (la mesh viene divisa in più primitive).</summary>
    public bool UseUInt16Indices { get; init; }

    /// <summary>Numero massimo di vertici per primitiva con indici uint16 (al più 65.535).</summary>
    public int MaxVerticesPerUInt16Primitive { get; init; } = 40_000;

    /// <summary>Se vero, rotazione e traslazione stanno nella matrice del nodo invece che nei vertici.</summary>
    public bool UseNodeTransform { get; init; }

    /// <summary>Se vero, la cupola ha una zona di triangoli mancanti in cima.</summary>
    public bool IncludeMissingZone { get; init; } = true;

    /// <summary>Passo della griglia fine (vicino alle prese e ai bordi), in millimetri.</summary>
    public double FineStepMm { get; init; } = 1.0;

    /// <summary>Passo della griglia rada, in millimetri.</summary>
    public double CoarseStepMm { get; init; } = 4.0;

    /// <summary>
    /// Se indicato, la scansione è tagliata oltre questa X (mm): manca una fascia lungo un lato corto,
    /// quindi il lato lungo misurato risulta più corto del vero.
    /// </summary>
    public double? CropMaxXMm { get; init; }

    /// <summary>
    /// Se maggiore di zero, aggiunge una presa (prisma 30×35 mm alto 18 mm) che sporge di tanti millimetri
    /// oltre il bordo destro del pannello (X = lato lungo); la parte sporgente non ha pannello sotto.
    /// </summary>
    public double ProtrudingHoldMm { get; init; }

    /// <summary>
    /// Se maggiore di zero, la fascia 0 ≤ X &lt; valore (mm) a un'estremità del lato lungo è campionata molto più rada:
    /// colonne della griglia a passo <see cref="SparseStripStepMm"/>, senza la griglia fitta del bordo.
    /// </summary>
    public double SparseLeftStripMm { get; init; }

    /// <summary>Passo delle colonne della griglia nella fascia rada, in millimetri.</summary>
    public double SparseStripStepMm { get; init; } = 40;

    /// <summary>
    /// Aggiunge un "lingotto" (prisma 50×76 mm alto 18 mm, in X 340–390 e Y 105–181, tra la forma a L e la coppia) giallo con una fascia
    /// centrale blu scuro (Y 128–158) che imita una parte lucida: superficie con forte rumore (±<see cref="NoisyBandNoiseMm"/>)
    /// e, sul ripiano, un buco senza dati di scansione (X 352–378, Y 134–152). Serve a provare le zone e la levigatura
    /// della zona lucida. Spento per impostazione predefinita: il modello di base non cambia.
    /// </summary>
    public bool IncludeNoisyBandHold { get; init; }

    /// <summary>Ampiezza del rumore di quota della fascia del lingotto, in millimetri.</summary>
    public double NoisyBandNoiseMm { get; init; } = 1.5;
}

/// <summary>
/// Presa del modello sintetico con la sua geometria nota, nel riferimento del pannello sintetico (millimetri).
/// </summary>
public sealed class SyntheticHold
{
    internal SyntheticHold(string name, Func<double, double, double> height, Func<double, (double X0, double Y0, double X1, double Y1)> boundsAtHeight, float[] color)
    {
        Name = name;
        Height = height;
        BoundsAtHeight = boundsAtHeight;
        Color = color;
    }

    /// <summary>Nome descrittivo.</summary>
    public string Name { get; }

    /// <summary>Altezza sopra la superficie del pannello nel punto (x, y); 0 fuori dalla presa.</summary>
    public Func<double, double, double> Height { get; }

    /// <summary>Ingombro in pianta della parte più alta della quota indicata.</summary>
    public Func<double, (double X0, double Y0, double X1, double Y1)> BoundsAtHeight { get; }

    /// <summary>Colore lineare principale.</summary>
    public float[] Color { get; }
}

/// <summary>
/// Esito della generazione: file scritto e verità di riferimento per i test.
/// </summary>
public sealed class SyntheticPanel
{
    /// <summary>Opzioni usate.</summary>
    public required SyntheticPanelOptions Options { get; init; }

    /// <summary>Trasformazione dal riferimento del pannello sintetico (mm, Z = altezza sul piano medio) al file.</summary>
    public required Affine3d PanelMmToFile { get; init; }

    /// <summary>Normale vera del pannello nel riferimento del file, verso il lato delle prese.</summary>
    public required Vec3d NormalFile { get; init; }

    /// <summary>Asse X vero del pannello (lato lungo) nel riferimento del file.</summary>
    public required Vec3d AxisXFile { get; init; }

    /// <summary>Prese, nell'ordine: semisfera, parallelepipedo smussato a due colori, L, coppia a contatto, cupola con zona mancante.</summary>
    public required IReadOnlyList<SyntheticHold> Holds { get; init; }

    /// <summary>Numero di regioni atteso con i parametri predefiniti (la coppia a contatto è una sola regione).</summary>
    public int ExpectedRegions => Holds.Count;

    /// <summary>Numero di vertici scritti.</summary>
    public required int VertexCount { get; init; }

    /// <summary>Numero di triangoli scritti.</summary>
    public required int TriangleCount { get; init; }

    /// <summary>Superficie del pannello sintetico (curvatura) nel punto, in millimetri.</summary>
    public required Func<double, double, double> Surface { get; init; }

    /// <summary>Converte un punto dal riferimento del file al riferimento del pannello sintetico (mm).</summary>
    public Vec3d FileToPanelMm(Vec3d file)
    {
        var m = PanelMmToFile;
        var d = new Vec3d(file.X - m.T0, file.Y - m.T1, file.Z - m.T2);
        // La parte lineare è rotazione per scala uniforme: l'inversa è la trasposta divisa per la scala al quadrato.
        var scale2 = m.M00 * m.M00 + m.M10 * m.M10 + m.M20 * m.M20;
        return new Vec3d(
            (m.M00 * d.X + m.M10 * d.Y + m.M20 * d.Z) / scale2,
            (m.M01 * d.X + m.M11 * d.Y + m.M21 * d.Z) / scale2,
            (m.M02 * d.X + m.M12 * d.Y + m.M22 * d.Z) / scale2);
    }
}

/// <summary>
/// Generatore di modelli sintetici con le stesse caratteristiche dei file reali (§10.1): una primitiva,
/// <c>POSITION</c> e <c>COLOR_0</c> float32, indici uint32, nessuna normale, unità arbitrarie e rotazione qualsiasi.
/// La mesh è una superficie ad altezza su una griglia rettilinea: fitta vicino alle prese e ai bordi, rada altrove,
/// così il modello resta sotto i 150.000 triangoli.
/// </summary>
public static class SyntheticPanelGenerator
{
    private static readonly float[] PanelColor = [0.30f, 0.30f, 0.30f];
    private static readonly float[] FeatureColor = [0.20f, 0.20f, 0.20f];
    private static readonly float[] BoxTopColor = [0.70f, 0.05f, 0.05f];
    private static readonly float[] BoxSideColor = [0.12f, 0.02f, 0.02f];
    private static readonly float[] IngotColor = [0.80f, 0.65f, 0.05f];
    private static readonly float[] IngotBandColor = [0.03f, 0.05f, 0.30f];

    /// <summary>Vero se la Y è nella fascia centrale del lingotto.</summary>
    private static bool IsIngotBand(double y) => y >= 128 && y <= 158;

    /// <summary>
    /// Genera il modello e lo scrive in <paramref name="path"/>.
    /// </summary>
    /// <param name="path">File GLB di destinazione.</param>
    /// <param name="options">Opzioni; <c>null</c> per i valori predefiniti.</param>
    /// <param name="mutateJson">Modifica facoltativa del JSON prima della scrittura (per i casi non supportati).</param>
    public static SyntheticPanel Generate(string path, SyntheticPanelOptions? options = null, Action<JsonObject>? mutateJson = null)
    {
        options ??= new SyntheticPanelOptions();
        var holds = CreateHolds();
        var features = CreateFeatures();
        var longMm = options.PanelLongMm;
        var shortMm = options.PanelShortMm;
        var protrusion = Math.Max(0, options.ProtrudingHoldMm);
        SyntheticHold? protruding = null;
        if (protrusion > 0)
        {
            var x0 = longMm - 30;
            var x1 = longMm + protrusion;
            protruding = new SyntheticHold(
                "presa sporgente",
                (x, y) =>
                {
                    var d = Inside(x, y, x0, 40, x1, 75);
                    return d < 0 ? 0 : Math.Min(WallSlope * d, 18);
                },
                h => (x0 + h / WallSlope, 40 + h / WallSlope, x1 - h / WallSlope, 75 - h / WallSlope),
                [0.60f, 0.10f, 0.60f]);
            holds.Add(protruding);
        }

        SyntheticHold? ingot = null;
        if (options.IncludeNoisyBandHold)
        {
            ingot = new SyntheticHold(
                "lingotto con fascia lucida",
                (x, y) =>
                {
                    var d = Inside(x, y, 340, 105, 390, 181);
                    return d < 0 ? 0 : Math.Min(WallSlope * d, 18);
                },
                h => (340 + h / WallSlope, 105 + h / WallSlope, 390 - h / WallSlope, 181 - h / WallSlope),
                IngotColor);
            holds.Add(ingot);
        }

        var bandRandom = new Random(options.Seed + 1);

        double Surface(double x, double y)
        {
            var u = (x - longMm / 2) / (longMm / 2);
            var v = (y - shortMm / 2) / (shortMm / 2);
            return options.CurvatureMm * (0.5 * u * u + 0.35 * v * v + 0.15 * u * v);
        }

        // Linee della griglia: fitte attorno a prese e dettagli, ai bordi, e sugli spigoli esatti.
        var fineX = new List<(double, double)> { (longMm - 8, longMm) };
        if (options.SparseLeftStripMm <= 0)
        {
            fineX.Add((0, 8));
        }

        var fineY = new List<(double, double)> { (0, 8), (shortMm - 8, shortMm), (100, 186) };

        foreach (var hold in holds)
        {
            var b = hold.BoundsAtHeight(0);
            fineX.Add((b.X0 - 4, b.X1 + 4));
        }

        var edgesX = new List<double> { 165, 215, 270, 290, 330, 400, 435, 470, 175, 205 };
        var edgesY = new List<double> { 132, 168, 130, 150, 180, 135, 165, 170, 107.6, 108.4 };
        if (options.CropMaxXMm is { } crop)
        {
            fineX.Add((crop - 8, crop));
            edgesX.Add(crop);
        }

        if (protrusion > 0)
        {
            // La griglia continua oltre il bordo destro, ma lì vengono tenuti solo i vertici della presa sporgente.
            edgesX.Add(longMm);
            edgesX.Add(longMm + protrusion);
        }

        var xs = BuildLines(longMm + protrusion, fineX, edgesX, options.FineStepMm, options.CoarseStepMm,
            options.SparseLeftStripMm, options.SparseStripStepMm);
        var ys = BuildLines(shortMm, fineY, edgesY, options.FineStepMm, options.CoarseStepMm);

        var random = new Random(options.Seed);
        var nx = xs.Length;
        var ny = ys.Length;
        var positionsMm = new double[nx * ny * 3];
        var colors = new float[nx * ny * 3];
        var keep = new bool[nx * ny];
        var dome = holds[4];
        for (var j = 0; j < ny; j++)
        {
            for (var i = 0; i < nx; i++)
            {
                var x = xs[i];
                var y = ys[j];
                var k = j * nx + i;
                double height = 0;
                var color = PanelColor;
                for (var h = 0; h < holds.Count; h++)
                {
                    var value = holds[h].Height(x, y);
                    if (value > height)
                    {
                        height = value;
                        color = holds[h].Color;
                        if (h == 1)
                        {
                            color = IsBoxTop(x, y) ? BoxTopColor : BoxSideColor;
                        }
                        else if (h == 3)
                        {
                            color = x < 435 ? [0.10f, 0.60f, 0.10f] : [0.80f, 0.30f, 0.02f];
                        }
                        else if (ReferenceEquals(holds[h], ingot) && IsIngotBand(y))
                        {
                            color = IngotBandColor;
                        }
                    }
                }

                // Fascia "lucida" del lingotto: quota molto rumorosa (la fotogrammetria sbaglia sulle superfici lucide).
                if (ingot is not null && IsIngotBand(y) && ingot.Height(x, y) > 0)
                {
                    height += (bandRandom.NextDouble() * 2 - 1) * options.NoisyBandNoiseMm;
                }

                foreach (var feature in features)
                {
                    var value = feature(x, y);
                    if (value > height)
                    {
                        height = value;
                        color = FeatureColor;
                    }
                }

                var noise = (random.NextDouble() * 2 - 1) * options.NoiseMm;
                positionsMm[k * 3] = x;
                positionsMm[k * 3 + 1] = y;
                positionsMm[k * 3 + 2] = Surface(x, y) + height + noise;
                colors[k * 3] = color[0];
                colors[k * 3 + 1] = color[1];
                colors[k * 3 + 2] = color[2];
                keep[k] = !(options.IncludeMissingZone && Math.Sqrt((x - 540) * (x - 540) + (y - 150) * (y - 150)) < 7);
                if (ingot is not null && x > 352 && x < 378 && y > 134 && y < 152)
                {
                    // Buco senza dati sul ripiano della fascia, come una parte lucida non ricostruita dalla fotogrammetria.
                    keep[k] = false;
                }

                if (options.CropMaxXMm is { } cropX && x > cropX + 1e-9)
                {
                    keep[k] = false;
                }

                if (x > longMm + 1e-9 && (protruding is null || protruding.Height(x, y) <= 0))
                {
                    keep[k] = false;
                }
            }
        }

        var triangles = new List<int>((nx - 1) * (ny - 1) * 6);
        for (var j = 0; j < ny - 1; j++)
        {
            for (var i = 0; i < nx - 1; i++)
            {
                var a = j * nx + i;
                var b = a + 1;
                var c = a + nx + 1;
                var d = a + nx;
                // Verso antiorario visto da +Z: normali verso il lato delle prese.
                if (keep[a] && keep[b] && keep[c])
                {
                    triangles.AddRange([a, b, c]);
                }

                if (keep[a] && keep[c] && keep[d])
                {
                    triangles.AddRange([a, c, d]);
                }
            }
        }

        // Trasformazione dal pannello sintetico al file.
        var rotation = RotationZ(options.InPlaneRotationDeg);
        rotation = Affine3d.Compose(rotation, RotationX(options.TiltXDeg));
        rotation = Affine3d.Compose(rotation, RotationY(options.TiltYDeg));
        var u = options.UnitsPerMm;
        var linear = rotation with
        {
            M00 = rotation.M00 * u, M01 = rotation.M01 * u, M02 = rotation.M02 * u,
            M10 = rotation.M10 * u, M11 = rotation.M11 * u, M12 = rotation.M12 * u,
            M20 = rotation.M20 * u, M21 = rotation.M21 * u, M22 = rotation.M22 * u,
        };
        var toFile = linear with { T0 = options.Translation.X, T1 = options.Translation.Y, T2 = options.Translation.Z };
        var vertexTransform = options.UseNodeTransform ? Affine3d.Identity with { M00 = u, M11 = u, M22 = u } : toFile;
        var nodeTransform = options.UseNodeTransform ? rotation with { T0 = options.Translation.X, T1 = options.Translation.Y, T2 = options.Translation.Z } : Affine3d.Identity;

        // Suddivisione in primitive: una sola, oppure più primitive sotto i 65.536 vertici per gli indici uint16.
        var maxVertices = options.UseUInt16Indices ? Math.Clamp(options.MaxVerticesPerUInt16Primitive, 3, 65_535) : int.MaxValue;
        var primitives = new List<(List<int> Vertices, List<int> Indices)>();
        var map = new Dictionary<int, int>();
        (List<int> Vertices, List<int> Indices) current = ([], []);
        for (var t = 0; t < triangles.Count; t += 3)
        {
            if (current.Vertices.Count + 3 > maxVertices)
            {
                primitives.Add(current);
                current = ([], []);
                map.Clear();
            }

            for (var c = 0; c < 3; c++)
            {
                var global = triangles[t + c];
                if (!map.TryGetValue(global, out var local))
                {
                    local = current.Vertices.Count;
                    map[global] = local;
                    current.Vertices.Add(global);
                }

                current.Indices.Add(local);
            }
        }

        primitives.Add(current);

        var binary = new MemoryStream();
        var bufferViews = new JsonArray();
        var accessors = new JsonArray();
        var jsonPrimitives = new JsonArray();
        var totalVertices = 0;
        foreach (var (vertices, indices) in primitives)
        {
            var positions = new float[vertices.Count * 3];
            var vertexColors = new float[vertices.Count * 3];
            var min = new[] { float.PositiveInfinity, float.PositiveInfinity, float.PositiveInfinity };
            var max = new[] { float.NegativeInfinity, float.NegativeInfinity, float.NegativeInfinity };
            for (var v = 0; v < vertices.Count; v++)
            {
                var g = vertices[v];
                var p = vertexTransform.Apply(new Vec3d(positionsMm[g * 3], positionsMm[g * 3 + 1], positionsMm[g * 3 + 2]));
                positions[v * 3] = (float)p.X;
                positions[v * 3 + 1] = (float)p.Y;
                positions[v * 3 + 2] = (float)p.Z;
                for (var c = 0; c < 3; c++)
                {
                    min[c] = Math.Min(min[c], positions[v * 3 + c]);
                    max[c] = Math.Max(max[c], positions[v * 3 + c]);
                    vertexColors[v * 3 + c] = colors[g * 3 + c];
                }
            }

            totalVertices += vertices.Count;
            var attributes = new JsonObject
            {
                ["POSITION"] = AddAccessor(binary, bufferViews, accessors, MemoryMarshal.AsBytes(positions.AsSpan()), vertices.Count, 5126, "VEC3", 34962, min, max),
            };
            if (options.IncludeColor)
            {
                attributes["COLOR_0"] = AddAccessor(binary, bufferViews, accessors, MemoryMarshal.AsBytes(vertexColors.AsSpan()), vertices.Count, 5126, "VEC3", 34962, null, null);
            }

            int indexAccessor;
            if (options.UseUInt16Indices)
            {
                var shortIndices = indices.Select(index => (ushort)index).ToArray();
                indexAccessor = AddAccessor(binary, bufferViews, accessors, MemoryMarshal.AsBytes(shortIndices.AsSpan()), indices.Count, 5123, "SCALAR", 34963, null, null);
            }
            else
            {
                var intIndices = indices.Select(index => (uint)index).ToArray();
                indexAccessor = AddAccessor(binary, bufferViews, accessors, MemoryMarshal.AsBytes(intIndices.AsSpan()), indices.Count, 5125, "SCALAR", 34963, null, null);
            }

            jsonPrimitives.Add(new JsonObject { ["attributes"] = attributes, ["indices"] = indexAccessor, ["mode"] = 4 });
        }

        var node = new JsonObject { ["mesh"] = 0, ["name"] = "panel" };
        if (!nodeTransform.IsIdentity)
        {
            var t = nodeTransform;
            node["matrix"] = new JsonArray(t.M00, t.M10, t.M20, 0, t.M01, t.M11, t.M21, 0, t.M02, t.M12, t.M22, 0, t.T0, t.T1, t.T2, 1);
        }

        var json = new JsonObject
        {
            ["asset"] = new JsonObject { ["version"] = "2.0", ["generator"] = "HoldsSplitter synthetic" },
            ["scene"] = 0,
            ["scenes"] = new JsonArray(new JsonObject { ["nodes"] = new JsonArray(0) }),
            ["nodes"] = new JsonArray(node),
            ["meshes"] = new JsonArray(new JsonObject { ["primitives"] = jsonPrimitives }),
            ["buffers"] = new JsonArray(new JsonObject { ["byteLength"] = binary.Length }),
            ["bufferViews"] = bufferViews,
            ["accessors"] = accessors,
        };
        mutateJson?.Invoke(json);
        SimpleGlbWriter.Write(path, json, binary.ToArray());

        var normal = new Vec3d(toFile.M02, toFile.M12, toFile.M22).Normalized();
        var axisX = new Vec3d(toFile.M00, toFile.M10, toFile.M20).Normalized();
        return new SyntheticPanel
        {
            Options = options,
            PanelMmToFile = toFile,
            NormalFile = normal,
            AxisXFile = axisX,
            Holds = holds,
            VertexCount = totalVertices,
            TriangleCount = triangles.Count / 3,
            Surface = Surface,
        };
    }

    /// <summary>Vero se il punto è sul ripiano superiore del parallelepipedo (zona del primo colore).</summary>
    private static bool IsBoxTop(double x, double y) => Inside(x, y, 165, 132, 215, 168) >= 22 / WallSlope;

    /// <summary>Pendenza delle pareti dei solidi a pianta rettangolare (altezza per millimetro in pianta).</summary>
    public const double WallSlope = 3;

    /// <summary>Distanza dal bordo verso l'interno di un rettangolo (negativa fuori).</summary>
    private static double Inside(double x, double y, double x0, double y0, double x1, double y1) =>
        Math.Min(Math.Min(x - x0, x1 - x), Math.Min(y - y0, y1 - y));

    private static List<SyntheticHold> CreateHolds()
    {
        // Pareti ripide ma non verticali, così la griglia ha vertici a quote intermedie come una scansione reale.
        static double Prism(double d, double height) => d < 0 ? 0 : Math.Min(height, WallSlope * d);

        static (double, double, double, double) Inset((double X0, double Y0, double X1, double Y1) r, double h) =>
            (r.X0 + h / WallSlope, r.Y0 + h / WallSlope, r.X1 - h / WallSlope, r.Y1 - h / WallSlope);

        return
        [
            new SyntheticHold(
                "semisfera",
                (x, y) =>
                {
                    var d2 = (x - 90) * (x - 90) + (y - 150) * (y - 150);
                    return d2 < 625 ? Math.Sqrt(625 - d2) : 0;
                },
                h =>
                {
                    var r = Math.Sqrt(Math.Max(0, 625 - h * h));
                    return (90 - r, 150 - r, 90 + r, 150 + r);
                },
                [0.80f, 0.60f, 0.05f]),
            new SyntheticHold(
                "parallelepipedo smussato a due colori",
                (x, y) =>
                {
                    var d = Inside(x, y, 165, 132, 215, 168);
                    return d < 0 ? 0 : Math.Min(WallSlope * d, 22);
                },
                h => Inset((165, 132, 215, 168), h),
                BoxTopColor),
            new SyntheticHold(
                "forma a L",
                (x, y) => Prism(Math.Max(Inside(x, y, 270, 130, 330, 150), Inside(x, y, 270, 130, 290, 180)), 20),
                h => Inset((270, 130, 330, 180), h),
                [0.05f, 0.15f, 0.70f]),
            new SyntheticHold(
                "coppia a contatto",
                (x, y) => Prism(Math.Max(Inside(x, y, 400, 135, 470, 165), Inside(x, y, 435, 130, 470, 170)), x < 435 ? 16 : 24),
                h => h < 16 ? Inset((400, 130, 470, 170), h) : Inset((435, 130, 470, 170), h),
                [0.10f, 0.60f, 0.10f]),
            new SyntheticHold(
                "cupola con zona mancante",
                (x, y) =>
                {
                    var d2 = (x - 540) * (x - 540) + (y - 150) * (y - 150);
                    var value = d2 < 676 ? Math.Sqrt(676 - d2) - 12 : 0;
                    return Math.Max(0, value);
                },
                h =>
                {
                    var r = Math.Sqrt(Math.Max(0, 676 - (h + 12) * (h + 12)));
                    return (540 - r, 150 - r, 540 + r, 150 + r);
                },
                [0.05f, 0.50f, 0.60f]),
        ];
    }

    /// <summary>
    /// Dettagli da scartare: teste di vite basse, una punta di area piccola, una nervatura sottile.
    /// </summary>
    private static List<Func<double, double, double>> CreateFeatures()
    {
        static Func<double, double, double> Disk(double cx, double cy, double r, double h) =>
            (x, y) => (x - cx) * (x - cx) + (y - cy) * (y - cy) <= r * r ? h : 0;

        return
        [
            Disk(30, 30, 5, 2.5),
            Disk(570, 30, 5, 2.5),
            Disk(30, 270, 5, 2.5),
            Disk(570, 270, 5, 2.5),
            Disk(300, 60, 5, 2.5),
            Disk(112, 110, 4, 8),
            (x, y) => x >= 175 && x <= 205 && y >= 107.6 && y <= 108.4 ? 6 : 0,
        ];
    }

    private static double[] BuildLines(
        double length, List<(double Start, double End)> fine, List<double> edges, double fineStep, double coarseStep,
        double sparseUntil = 0, double sparseStep = 0)
    {
        var intervals = fine
            .Select(range => (Start: Math.Max(0, range.Start), End: Math.Min(length, range.End)))
            .Where(range => range.End > range.Start)
            .OrderBy(range => range.Start)
            .ToList();
        var merged = new List<(double Start, double End)>();
        foreach (var range in intervals)
        {
            if (merged.Count > 0 && range.Start <= merged[^1].End)
            {
                merged[^1] = (merged[^1].Start, Math.Max(merged[^1].End, range.End));
            }
            else
            {
                merged.Add(range);
            }
        }

        var lines = new List<double>();
        var position = 0.0;
        void AddSegment(double start, double end, double step)
        {
            var count = Math.Max(1, (int)Math.Ceiling((end - start) / step - 1e-9));
            for (var k = 0; k < count; k++)
            {
                lines.Add(start + (end - start) * k / count);
            }
        }

        foreach (var range in merged)
        {
            if (range.Start > position)
            {
                AddSegment(position, range.Start, position < sparseUntil ? sparseStep : coarseStep);
            }

            AddSegment(range.Start, range.End, fineStep);
            position = range.End;
        }

        if (position < length)
        {
            AddSegment(position, length, position < sparseUntil ? sparseStep : coarseStep);
        }

        lines.Add(length);

        // Spigoli esatti: sostituiscono le linee troppo vicine.
        foreach (var edge in edges.Where(edge => edge > 0 && edge < length))
        {
            lines.RemoveAll(line => Math.Abs(line - edge) < 0.3);
            lines.Add(edge);
        }

        lines.Sort();
        return lines.ToArray();
    }

    private static int AddAccessor(
        MemoryStream binary,
        JsonArray bufferViews,
        JsonArray accessors,
        ReadOnlySpan<byte> data,
        int count,
        int componentType,
        string type,
        int target,
        float[]? min,
        float[]? max)
    {
        while (binary.Length % 4 != 0)
        {
            binary.WriteByte(0);
        }

        var offset = binary.Length;
        binary.Write(data);
        bufferViews.Add(new JsonObject { ["buffer"] = 0, ["byteOffset"] = offset, ["byteLength"] = data.Length, ["target"] = target });
        var accessor = new JsonObject
        {
            ["bufferView"] = bufferViews.Count - 1,
            ["componentType"] = componentType,
            ["count"] = count,
            ["type"] = type,
        };
        if (min is not null && max is not null)
        {
            accessor["min"] = new JsonArray(min.Select(value => (JsonNode)value).ToArray());
            accessor["max"] = new JsonArray(max.Select(value => (JsonNode)value).ToArray());
        }

        accessors.Add(accessor);
        return accessors.Count - 1;
    }

    private static Affine3d RotationZ(double degrees)
    {
        var a = degrees * Math.PI / 180;
        return Affine3d.Identity with { M00 = Math.Cos(a), M01 = -Math.Sin(a), M10 = Math.Sin(a), M11 = Math.Cos(a) };
    }

    private static Affine3d RotationX(double degrees)
    {
        var a = degrees * Math.PI / 180;
        return Affine3d.Identity with { M11 = Math.Cos(a), M12 = -Math.Sin(a), M21 = Math.Sin(a), M22 = Math.Cos(a) };
    }

    private static Affine3d RotationY(double degrees)
    {
        var a = degrees * Math.PI / 180;
        return Affine3d.Identity with { M00 = Math.Cos(a), M02 = Math.Sin(a), M20 = -Math.Sin(a), M22 = Math.Cos(a) };
    }
}
