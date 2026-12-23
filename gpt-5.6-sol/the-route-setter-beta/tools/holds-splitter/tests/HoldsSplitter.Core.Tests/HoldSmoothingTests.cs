using System.Globalization;
using System.Runtime.CompilerServices;
using System.Text.Json;
using HoldsSplitter.Core.Geometry;
using HoldsSplitter.Core.Holds;
using HoldsSplitter.Core.Ply;
using HoldsSplitter.Core.Smoothing;
using Xunit.Abstractions;

namespace HoldsSplitter.Core.Tests;

/// <summary>Mesh sintetiche per la levigatura della presa (mm, base a Z = 0, chiuse e orientate verso l'esterno).</summary>
public static class SmoothingTestMeshes
{
    /// <summary>
    /// Scatola chiusa [0, sx]×[0, sy]×[0, sz] suddivisa con passo <paramref name="step"/> (vertici condivisi), con un rumore
    /// uniforme deterministico ±<paramref name="noiseMm"/> su ogni coordinata dei vertici sopra la base (la base resta a
    /// Z = 0). Gli spigoli del cubo sono gli spigoli veri da conservare.
    /// </summary>
    public static PlyMesh NoisyBox(double sx, double sy, double sz, double step, double noiseMm, int seed = 11)
    {
        var nx = (int)Math.Round(sx / step);
        var ny = (int)Math.Round(sy / step);
        var nz = (int)Math.Round(sz / step);
        var ids = new Dictionary<(int, int, int), int>();
        var lattice = new List<(int I, int J, int K)>();
        var triangles = new List<int>();
        int Id(int i, int j, int k)
        {
            if (!ids.TryGetValue((i, j, k), out var id))
            {
                id = lattice.Count;
                ids[(i, j, k)] = id;
                lattice.Add((i, j, k));
            }

            return id;
        }

        // Ogni faccia: origine e due assi (u × v = normale esterna).
        void Face((int, int, int) origin, (int, int, int) u, int nu, (int, int, int) v, int nv)
        {
            (int, int, int) At(int a, int b) =>
                (origin.Item1 + a * u.Item1 + b * v.Item1, origin.Item2 + a * u.Item2 + b * v.Item2, origin.Item3 + a * u.Item3 + b * v.Item3);
            for (var a = 0; a < nu; a++)
            {
                for (var b = 0; b < nv; b++)
                {
                    var p00 = At(a, b);
                    var p10 = At(a + 1, b);
                    var p11 = At(a + 1, b + 1);
                    var p01 = At(a, b + 1);
                    var i00 = Id(p00.Item1, p00.Item2, p00.Item3);
                    var i10 = Id(p10.Item1, p10.Item2, p10.Item3);
                    var i11 = Id(p11.Item1, p11.Item2, p11.Item3);
                    var i01 = Id(p01.Item1, p01.Item2, p01.Item3);
                    triangles.AddRange([i00, i10, i11, i00, i11, i01]);
                }
            }
        }

        Face((0, 0, nz), (1, 0, 0), nx, (0, 1, 0), ny);
        Face((0, 0, 0), (0, 1, 0), ny, (1, 0, 0), nx);
        Face((nx, 0, 0), (0, 1, 0), ny, (0, 0, 1), nz);
        Face((0, 0, 0), (0, 0, 1), nz, (0, 1, 0), ny);
        Face((0, ny, 0), (0, 0, 1), nz, (1, 0, 0), nx);
        Face((0, 0, 0), (1, 0, 0), nx, (0, 0, 1), nz);

        var random = new Random(seed);
        var positions = new float[lattice.Count * 3];
        for (var v = 0; v < lattice.Count; v++)
        {
            var (i, j, k) = lattice[v];
            double x = i * sx / nx, y = j * sy / ny, z = k * sz / nz;
            if (k > 0)
            {
                x += (random.NextDouble() * 2 - 1) * noiseMm;
                y += (random.NextDouble() * 2 - 1) * noiseMm;
                z += (random.NextDouble() * 2 - 1) * noiseMm;
            }

            positions[v * 3] = (float)x;
            positions[v * 3 + 1] = (float)y;
            positions[v * 3 + 2] = (float)z;
        }

        return new PlyMesh { Positions = positions, Triangles = triangles.ToArray() };
    }

    /// <summary>
    /// Cupola (semisfera di raggio <paramref name="radius"/> appoggiata su Z = 0, base piatta) con increspature concentriche
    /// di lunghezza d'onda <paramref name="rippleMm"/> e ampiezza <paramref name="rippleAmplitudeMm"/> lungo il raggio,
    /// più un rumore ±<paramref name="noiseMm"/>. L'anello dell'equatore e la base restano esatti.
    /// </summary>
    public static PlyMesh RippledDome(double radius, int rings, int segments, double rippleMm, double rippleAmplitudeMm, double noiseMm, int seed = 5)
    {
        var mesh = ZoneTestMeshes.Dome(radius, rings, segments, (_, _) => new System.Numerics.Vector3(0.5f));
        var random = new Random(seed);
        var positions = (float[])mesh.Positions.Clone();
        for (var v = 0; v < mesh.VertexCount; v++)
        {
            double x = positions[v * 3], y = positions[v * 3 + 1], z = positions[v * 3 + 2];
            var length = Math.Sqrt(x * x + y * y + z * z);
            if (z <= 0 || length < radius * 0.5)
            {
                continue;
            }

            var theta = Math.Acos(Math.Clamp(z / length, -1, 1));
            var arc = radius * theta;
            // Rumore ridotto vicino al polo, dove gli anelli sono fitti e i triangoli sottili (una ricostruzione vera ha
            // triangoli regolari: lì il rumore sarebbe più grande dei lati).
            var noise = (random.NextDouble() * 2 - 1) * noiseMm * Math.Min(1, Math.Sin(theta) * 4);
            var offset = rippleAmplitudeMm * Math.Sin(2 * Math.PI * arc / rippleMm) + noise;
            var scale = (radius + offset) / length;
            positions[v * 3] = (float)(x * scale);
            positions[v * 3 + 1] = (float)(y * scale);
            positions[v * 3 + 2] = (float)(z * scale);
        }

        return new PlyMesh { Positions = positions, Triangles = mesh.Triangles };
    }

    /// <summary>Scarto rms dalla sfera vera (raggio <paramref name="radius"/>) dei vertici con Z sopra la soglia, mm.</summary>
    public static double SphereRms(IReadOnlyList<float> positions, double radius, double minZ)
    {
        double sum = 0;
        var n = 0;
        for (var v = 0; v < positions.Count / 3; v++)
        {
            double x = positions[v * 3], y = positions[v * 3 + 1], z = positions[v * 3 + 2];
            if (z <= minZ)
            {
                continue;
            }

            var d = Math.Sqrt(x * x + y * y + z * z) - radius;
            sum += d * d;
            n++;
        }

        return Math.Sqrt(sum / n);
    }
}

/// <summary>
/// Levigatura della presa: conserva il volume, tiene ferme base e gonna, non arrotonda gli spigoli (cubo e prisma
/// rumorosi), toglie le increspature di una cupola, non cambia la topologia, rispetta l'area e coincide al bit con la
/// versione TypeScript (dati condivisi in <c>tests/shared/hold-smoothing-parity.json</c>).
/// </summary>
public sealed class HoldSmoothingTests(ITestOutputHelper output)
{
    private const double FixedBelow = 1.0;

    [Fact]
    public void LevelZeroIsOffAndScaleFollowsTheAnchors()
    {
        var mesh = SmoothingTestMeshes.NoisyBox(20, 16, 10, 2, 0.1);
        var result = HoldSmoothing.Smooth(mesh, FixedBelow, new HoldSmoothingOptions(0));
        Assert.Null(result.Positions);
        Assert.Same(mesh, HoldSmoothing.SmoothMesh(mesh, FixedBelow, new HoldSmoothingOptions(0)));
        Assert.Equal(0, HoldSmoothing.ScaleMm(0));
        Assert.Equal(1.5, HoldSmoothing.ScaleMm(1));
        Assert.Equal(4.0, HoldSmoothing.ScaleMm(25));
        Assert.Equal(8.0, HoldSmoothing.ScaleMm(50));
        Assert.Equal(12.8, HoldSmoothing.ScaleMm(62), 10); // 8 + 10·12/25
        Assert.Equal(18.0, HoldSmoothing.ScaleMm(75));
        Assert.Equal(40.0, HoldSmoothing.ScaleMm(100));
        Assert.Throws<ArgumentOutOfRangeException>(() => HoldSmoothing.Smooth(mesh, FixedBelow, new HoldSmoothingOptions(101)));
        Assert.Throws<ArgumentOutOfRangeException>(() => HoldSmoothing.Smooth(mesh, FixedBelow, new HoldSmoothingOptions(10, -1)));
    }

    [Theory]
    [InlineData(30.0, 30.0, 20.0, "cubo")]
    [InlineData(48.0, 14.0, 12.0, "prisma")]
    public void NoisyBoxKeepsItsEdgesVolumeAndBase(double sx, double sy, double sz, string name)
    {
        var mesh = SmoothingTestMeshes.NoisyBox(sx, sy, sz, 1.0, 0.12);
        var context = HoldSmoothing.Prepare(mesh.Positions, mesh.Triangles, FixedBelow);
        var edges = HoldSmoothing.ProtectedEdgeVertices(context, HoldSmoothing.DefaultEdgeSensitivity);
        foreach (var level in new[] { 25, 50, 100 })
        {
            var result = HoldSmoothing.Apply(context, new HoldSmoothingOptions(level));
            Assert.NotNull(result.Positions);
            var smoothed = result.Positions!;
            var m = result.Metrics;

            // Vertici sugli spigoli veri del solido (due coordinate su un limite, sopra la base): fermi al bit.
            var onEdge = 0;
            var edgeKept = 0;
            for (var v = 0; v < mesh.VertexCount; v++)
            {
                if (!IsOnBoxEdge(mesh, v, sx, sy, sz))
                {
                    continue;
                }

                onEdge++;
                if (Same(mesh.Positions, smoothed, v))
                {
                    edgeKept++;
                }
            }

            // Base ferma al bit.
            for (var v = 0; v < mesh.VertexCount; v++)
            {
                if (mesh.Positions[v * 3 + 2] <= FixedBelow)
                {
                    Assert.True(Same(mesh.Positions, smoothed, v), $"vertice di base {v} spostato");
                }
            }

            var roughBefore = FaceRoughness(mesh.Positions, mesh, sx, sy, sz);
            var roughAfter = FaceRoughness(smoothed, mesh, sx, sy, sz);
            output.WriteLine(string.Create(CultureInfo.InvariantCulture,
                $"{name} L{level}: spigoli fermi {edgeKept}/{onEdge}, vertici fermi come spigolo {m.EdgeVertices}, liberi {m.FreeVertices}; scarto dalle facce {roughBefore:0.0000} → {roughAfter:0.0000} mm; volume {m.VolumeBeforeMm3:0.0} → filtro {m.VolumeFilteredMm3:0.0} → {m.VolumeAfterMm3:0.0} ({m.VolumeChangePercent:0.0000}%); spostamento rms {m.RmsDisplacementMm:0.000} max {m.MaxDisplacementMm:0.000} mm; iterazioni {m.SolverIterations}"));

            Assert.True(edgeKept >= onEdge * 0.97, $"{name} L{level}: spigoli fermi {edgeKept}/{onEdge}");
            Assert.True(Math.Abs(m.VolumeChangePercent) < 0.05, $"volume {m.VolumeChangePercent}%");
            Assert.True(roughAfter < roughBefore * 0.75, $"facce {roughBefore} → {roughAfter}");
            Assert.True(m.MaxDisplacementMm < 1.0, $"spostamento massimo {m.MaxDisplacementMm}");
        }

        // Il rumore delle facce non è scambiato per spigolo: oltre il raggio della misura larga (6 mm) dagli spigoli veri
        // quasi nessun vertice è fermo. Entro quel raggio la fascia protetta è voluta (±2–3 mm per uno spigolo a 90°).
        var flagged = 0;
        var faceInterior = 0;
        for (var v = 0; v < mesh.VertexCount; v++)
        {
            if (mesh.Positions[v * 3 + 2] > HoldSmoothing.WideRadiusMm && DistanceToBoxEdge(mesh, v, sx, sy, sz) > HoldSmoothing.WideRadiusMm + 0.5)
            {
                faceInterior++;
                if (edges[v])
                {
                    flagged++;
                }
            }
        }

        output.WriteLine($"{name}: vertici delle facce scambiati per spigolo {flagged}/{faceInterior}");
        Assert.True(faceInterior > 20);
        Assert.True(flagged <= faceInterior * 0.02, $"{flagged}/{faceInterior}");
    }

    [Fact]
    public void RippledDomeBecomesRoundKeepsVolumeBaseAndTopology()
    {
        const double radius = 25;
        // Increspature di 5 mm alte ±0,2 mm (pendenza ±14°): una superficie liscia ondulata, non uno spigolo.
        var mesh = SmoothingTestMeshes.RippledDome(radius, 40, 128, 5.0, 0.2, 0.05);
        var before = SmoothingTestMeshes.SphereRms(mesh.Positions, radius, 5);
        foreach (var level in new[] { 25, 50, 75 })
        {
            var smoothed = HoldSmoothing.SmoothMesh(mesh, FixedBelow, new HoldSmoothingOptions(level));
            var result = HoldSmoothing.Smooth(mesh, FixedBelow, new HoldSmoothingOptions(level));
            var after = SmoothingTestMeshes.SphereRms(smoothed.Positions, radius, 5);
            output.WriteLine(string.Create(CultureInfo.InvariantCulture,
                $"cupola L{level} (scala {HoldSmoothing.ScaleMm(level):0.0} mm): scarto dalla sfera {before:0.0000} → {after:0.0000} mm; volume {result.Metrics.VolumeChangePercent:0.0000}%; spigoli {result.Metrics.EdgeVertices}; rms {result.Metrics.RmsDisplacementMm:0.000} max {result.Metrics.MaxDisplacementMm:0.000}"));
            Assert.Same(mesh.Triangles, smoothed.Triangles);
            Assert.True(MeshChecks.IsClosedAndConsistent(smoothed.Triangles));
            Assert.True(Math.Abs(result.Metrics.VolumeChangePercent) < 0.05);
            // A livello 75 (onde fino a 18 mm su una cupola di 25 mm di raggio) il filtro comincia a toccare la forma vicino
            // alla base ferma: lo scarto dalla sfera risale un po' ma resta sotto quello iniziale.
            Assert.True(after < before * (level == 25 ? 0.9 : level == 50 ? 0.35 : 0.8), $"L{level}: {before} → {after}");
            Assert.True(result.Metrics.EdgeVertices < mesh.VertexCount * 0.02, $"spigoli su una cupola liscia: {result.Metrics.EdgeVertices}");
            for (var v = 0; v < mesh.VertexCount; v++)
            {
                if (mesh.Positions[v * 3 + 2] <= FixedBelow)
                {
                    Assert.True(Same(mesh.Positions, smoothed.Positions, v));
                }

                Assert.True(smoothed.Positions[v * 3 + 2] >= 0);
            }
        }

        // Increspature di 5 mm: a livello 50 (scala 8 mm) devono essere quasi sparite.
        var l50 = SmoothingTestMeshes.SphereRms(HoldSmoothing.SmoothMesh(mesh, FixedBelow, new HoldSmoothingOptions(50)).Positions, radius, 5);
        Assert.True(l50 < before * 0.35, $"{before} → {l50}");

        // Livello basso (1,5 mm): toglie la grana ma lascia le increspature di 5 mm.
        var l1 = SmoothingTestMeshes.SphereRms(HoldSmoothing.SmoothMesh(mesh, FixedBelow, new HoldSmoothingOptions(1)).Positions, radius, 5);
        Assert.True(l1 > before * 0.6, $"livello 1: {before} → {l1}");
    }

    [Fact]
    public void StrokesLimitWhereTheFilterMoves()
    {
        const double radius = 25;
        var mesh = SmoothingTestMeshes.RippledDome(radius, 30, 96, 5.0, 0.2, 0.05);
        var onlyHere = new List<BrushStroke> { new() { Id = "m1", Kind = BrushStroke.KindSmooth, RadiusMm = 8, Points = [[0, 0, 25]] } };
        var result = HoldSmoothing.Smooth(mesh, FixedBelow, new HoldSmoothingOptions(50, Strokes: onlyHere));
        Assert.NotNull(result.Positions);
        var protect = new List<BrushStroke> { new() { Id = "m2", Kind = BrushStroke.KindProtect, RadiusMm = 8, Points = [[0, 0, 25]] } };
        var protectedResult = HoldSmoothing.Smooth(mesh, FixedBelow, new HoldSmoothingOptions(50, Strokes: protect));
        Assert.NotNull(protectedResult.Positions);
        for (var v = 0; v < mesh.VertexCount; v++)
        {
            double x = mesh.Positions[v * 3], y = mesh.Positions[v * 3 + 1], z = mesh.Positions[v * 3 + 2];
            var inside = BrushStrokes.Contains(onlyHere[0], x, y, z);
            if (!inside)
            {
                Assert.True(Same(mesh.Positions, result.Positions!, v), $"fuori dall'area: vertice {v} spostato");
            }
            else
            {
                Assert.True(Same(mesh.Positions, protectedResult.Positions!, v), $"area protetta: vertice {v} spostato");
            }
        }

        Assert.True(result.Metrics.MaskedVertices > 0 && protectedResult.Metrics.MaskedVertices > 0);
        Assert.True(Math.Abs(result.Metrics.VolumeChangePercent) < 0.05);
    }

    [Fact]
    public void ResultIsDeterministicAndKeyChangesOnlyWithTheSettings()
    {
        var mesh = SmoothingTestMeshes.NoisyBox(20, 16, 10, 1, 0.1);
        var a = HoldSmoothing.Smooth(mesh, FixedBelow, new HoldSmoothingOptions(60, 40)).Positions!;
        var b = HoldSmoothing.Smooth(mesh, FixedBelow, new HoldSmoothingOptions(60, 40)).Positions!;
        Assert.Equal(a, b);

        var off = new HoldShapeSmoothing();
        Assert.Equal(string.Empty, off.Key(1));
        Assert.False(off.Active);
        var on = new HoldShapeSmoothing { Level = 40 };
        var key = on.Key(1);
        Assert.NotEmpty(key);
        Assert.Equal(key, on.Clone().Key(1));
        Assert.NotEqual(key, on.Key(2));
        Assert.NotEqual(key, new HoldShapeSmoothing { Level = 41 }.Key(1));
        Assert.NotEqual(key, new HoldShapeSmoothing { Level = 40, EdgeSensitivity = 30 }.Key(1));
    }

    // ---- Parità con TypeScript ----

    private static string ParityPath([CallerFilePath] string source = "") =>
        Path.GetFullPath(Path.Combine(Path.GetDirectoryName(source)!, "..", "shared", "hold-smoothing-parity.json"));

    /// <summary>Casi della parità: stessa mesh d'ingresso, opzioni diverse.</summary>
    private static IEnumerable<(string Name, PlyMesh Mesh, double FixedBelow, HoldSmoothingOptions Options)> ParityCases()
    {
        var box = SmoothingTestMeshes.NoisyBox(24, 18, 12, 1.5, 0.12, seed: 3);
        var dome = SmoothingTestMeshes.RippledDome(20, 20, 64, 5.0, 0.3, 0.06, seed: 9);
        yield return ("scatola-L35", box, 1.0, new HoldSmoothingOptions(35));
        yield return ("scatola-L100-s90", box, 1.0, new HoldSmoothingOptions(100, 90));
        yield return ("cupola-L60-area", dome, 1.0, new HoldSmoothingOptions(60, 20,
        [
            new BrushStroke { Id = "m1", Kind = BrushStroke.KindSmooth, RadiusMm = 9, Points = [[-5, 0, 18], [6, 2, 17.5]] },
            new BrushStroke { Id = "m2", Kind = BrushStroke.KindProtect, RadiusMm = 3, Points = [[0, 0, 20]] },
        ]));
        yield return ("cupola-L0", dome, 1.0, new HoldSmoothingOptions(0));
    }

    /// <summary>
    /// Confronta il risultato con i dati condivisi (posizioni al bit, misure). Con la variabile d'ambiente
    /// <c>HOLDS_SPLITTER_WRITE_PARITY=1</c> riscrive invece il file (da fare solo se l'algoritmo cambia, insieme a TypeScript).
    /// </summary>
    [Fact]
    public void MatchesTheSharedParityData()
    {
        var path = ParityPath();
        var cases = new List<Dictionary<string, object?>>();
        foreach (var (name, mesh, fixedBelow, options) in ParityCases())
        {
            var context = HoldSmoothing.Prepare(mesh.Positions, mesh.Triangles, fixedBelow);
            var result = HoldSmoothing.Apply(context, options);
            var edges = HoldSmoothing.EdgeVertices(context, options.EdgeSensitivity);
            cases.Add(new Dictionary<string, object?>
            {
                ["name"] = name,
                ["fixedBelowZMm"] = fixedBelow,
                ["level"] = options.Level,
                ["edgeSensitivity"] = options.EdgeSensitivity,
                ["strokes"] = options.Strokes,
                ["positionsF32"] = Convert.ToBase64String(FloatBytes(mesh.Positions)),
                ["trianglesU32"] = Convert.ToBase64String(IntBytes(mesh.Triangles)),
                ["edgeVertices"] = edges.Count(value => value),
                // Regola della gomma sugli stessi tratti (vertice o baricentro dentro): indici dei triangoli tolti.
                ["trianglesInStrokes"] = options.Strokes is { Count: > 0 } strokes
                    ? BrushStrokes.TrianglesInside(mesh.Positions, mesh.Triangles, strokes).Select((inside, index) => inside ? index : -1).Where(index => index >= 0).ToArray()
                    : null,
                ["expectedF32"] = result.Positions is null ? null : Convert.ToBase64String(FloatBytes(result.Positions)),
                ["metrics"] = result.Metrics,
            });
        }

        if (Environment.GetEnvironmentVariable("HOLDS_SPLITTER_WRITE_PARITY") == "1")
        {
            Directory.CreateDirectory(Path.GetDirectoryName(path)!);
            File.WriteAllText(path, JsonSerializer.Serialize(new Dictionary<string, object>
            {
                ["description"] = "Dati condivisi della levigatura della presa: C# (HoldSmoothingTests) e TypeScript (web/tests/holdSmoothing.test.ts) devono dare le stesse posizioni al bit. Rigenerare con HOLDS_SPLITTER_WRITE_PARITY=1 solo se l'algoritmo cambia in entrambi.",
                ["cases"] = cases,
            }, JsonFiles.Options) + "\n");
            output.WriteLine($"scritto {path}");
            return;
        }

        Assert.True(File.Exists(path), $"manca {path}");
        using var document = JsonDocument.Parse(File.ReadAllText(path));
        var stored = document.RootElement.GetProperty("cases").EnumerateArray().ToList();
        Assert.Equal(cases.Count, stored.Count);
        for (var k = 0; k < cases.Count; k++)
        {
            var expected = stored[k];
            Assert.Equal((string)cases[k]["name"]!, expected.GetProperty("name").GetString());
            Assert.Equal((string)cases[k]["positionsF32"]!, expected.GetProperty("positionsF32").GetString());
            Assert.Equal((int)cases[k]["edgeVertices"]!, expected.GetProperty("edgeVertices").GetInt32());
            if (cases[k]["trianglesInStrokes"] is int[] removed)
            {
                Assert.NotEmpty(removed);
                Assert.Equal(removed, expected.GetProperty("trianglesInStrokes").EnumerateArray().Select(item => item.GetInt32()).ToArray());
            }
            var storedPositions = expected.GetProperty("expectedF32");
            if (cases[k]["expectedF32"] is string actual)
            {
                Assert.Equal(storedPositions.GetString(), actual);
            }
            else
            {
                Assert.Equal(JsonValueKind.Null, storedPositions.ValueKind);
            }

            var metrics = (HoldSmoothingMetrics)cases[k]["metrics"]!;
            Assert.Equal(expected.GetProperty("metrics").GetProperty("solverIterations").GetInt32(), metrics.SolverIterations);
            Assert.Equal(expected.GetProperty("metrics").GetProperty("volumeAfterMm3").GetDouble(), metrics.VolumeAfterMm3);
        }
    }

    private static byte[] FloatBytes(float[] values)
    {
        var bytes = new byte[values.Length * 4];
        Buffer.BlockCopy(values, 0, bytes, 0, bytes.Length);
        return bytes;
    }

    private static byte[] IntBytes(int[] values)
    {
        var bytes = new byte[values.Length * 4];
        Buffer.BlockCopy(values, 0, bytes, 0, bytes.Length);
        return bytes;
    }

    private static bool Same(IReadOnlyList<float> a, IReadOnlyList<float> b, int v) =>
        BitConverter.SingleToInt32Bits(a[v * 3]) == BitConverter.SingleToInt32Bits(b[v * 3]) &&
        BitConverter.SingleToInt32Bits(a[v * 3 + 1]) == BitConverter.SingleToInt32Bits(b[v * 3 + 1]) &&
        BitConverter.SingleToInt32Bits(a[v * 3 + 2]) == BitConverter.SingleToInt32Bits(b[v * 3 + 2]);

    /// <summary>Distanza (sulla griglia senza rumore) dal più vicino spigolo del solido sopra la base.</summary>
    private static double DistanceToBoxEdge(PlyMesh mesh, int v, double sx, double sy, double sz)
    {
        double x = Math.Round(mesh.Positions[v * 3]), y = Math.Round(mesh.Positions[v * 3 + 1]), z = Math.Round(mesh.Positions[v * 3 + 2]);
        var dx = Math.Min(Math.Abs(x), Math.Abs(sx - x));
        var dy = Math.Min(Math.Abs(y), Math.Abs(sy - y));
        var dz = Math.Abs(sz - z);
        // Su una faccia una coordinata è al limite: la distanza dallo spigolo è la minore delle altre due.
        var d = new[] { dx, dy, dz }.OrderBy(value => value).ToArray();
        return d[1];
    }

    private static bool IsOnBoxEdge(PlyMesh mesh, int v, double sx, double sy, double sz) =>
        mesh.Positions[v * 3 + 2] > FixedBelow + 0.5 && DistanceToBoxEdge(mesh, v, sx, sy, sz) < 0.5;

    /// <summary>Scarto rms dei vertici interni alle facce (a più di 3,5 mm dagli spigoli) dal piano vero della faccia.</summary>
    private static double FaceRoughness(IReadOnlyList<float> positions, PlyMesh reference, double sx, double sy, double sz)
    {
        double sum = 0;
        var n = 0;
        for (var v = 0; v < reference.VertexCount; v++)
        {
            if (reference.Positions[v * 3 + 2] <= FixedBelow || DistanceToBoxEdge(reference, v, sx, sy, sz) <= 3.5)
            {
                continue;
            }

            double x0 = Math.Round(reference.Positions[v * 3]), y0 = Math.Round(reference.Positions[v * 3 + 1]), z0 = Math.Round(reference.Positions[v * 3 + 2]);
            double x = positions[v * 3], y = positions[v * 3 + 1], z = positions[v * 3 + 2];
            double d = Math.Abs(z0 - sz) < 0.5 ? z - sz
                : Math.Abs(x0) < 0.5 ? x : Math.Abs(x0 - sx) < 0.5 ? x - sx
                : Math.Abs(y0) < 0.5 ? y : y - sy;
            sum += d * d;
            n++;
        }

        return Math.Sqrt(sum / n);
    }
}
