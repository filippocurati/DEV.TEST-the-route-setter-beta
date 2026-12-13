using System.Globalization;
using HoldsSplitter.Core.Geometry;
using HoldsSplitter.Core.Zones;
using Xunit.Abstractions;

namespace HoldsSplitter.Core.Tests;

/// <summary>
/// Levigatura della sola zona lucida (ritocco senza nuova ricostruzione): sul lingotto sintetico con la fascia
/// "lucida" molto rumorosa la fascia diventa più liscia, il grip resta identico al bit, i triangoli non cambiano, la
/// base resta a Z = 0, la mesh resta chiusa, il risultato è deterministico e uguale alla versione TypeScript.
/// </summary>
public sealed class ZoneSmoothingTests(ITestOutputHelper output)
{
    [Fact]
    public void NoisyGlossyBandBecomesSmootherAndGripStaysIdentical()
    {
        var (mesh, labels) = ZoneTestMeshes.NoisyBandIngot();
        Assert.Contains(1, labels);
        var smoothed = ZoneSmoothing.Smooth(mesh, labels, 10);

        // Stessa topologia: stessi triangoli nello stesso ordine.
        Assert.Equal(mesh.Triangles, smoothed.Triangles);
        Assert.Equal(mesh.VertexCount, smoothed.VertexCount);

        // Vertici interni alla fascia (tutti i triangoli lucidi, fuori dalla base): più lisci.
        var gripVertices = new HashSet<int>();
        var glossyVertices = new HashSet<int>();
        for (var t = 0; t < mesh.TriangleCount; t++)
        {
            for (var k = 0; k < 3; k++)
            {
                (labels[t] == 1 ? glossyVertices : gripVertices).Add(mesh.Triangles[t * 3 + k]);
            }
        }

        var interior = glossyVertices.Except(gripVertices).ToList();
        Assert.NotEmpty(interior);
        var before = ZoneTestMeshes.Roughness(mesh, interior);
        var after = ZoneTestMeshes.Roughness(smoothed, interior);

        // Scarto dal piano vero (Z = 12 mm) sul ripiano della fascia, lontano dai bordi fissi.
        var plateau = interior.Where(v => v % 25 is >= 11 and <= 13 && v / 25 is >= 3 and <= 9).ToList();
        double PlaneRms(Ply.PlyMesh m) => Math.Sqrt(plateau.Average(v => Math.Pow(m.Positions[v * 3 + 2] - 12, 2)));
        var planeBefore = PlaneRms(mesh);
        var planeAfter = PlaneRms(smoothed);
        output.WriteLine(string.Create(CultureInfo.InvariantCulture,
            $"ruvidità della fascia: {before:0.000} mm → {after:0.000} mm ({interior.Count} vertici mobili); scarto dal piano sul ripiano: {planeBefore:0.000} mm → {planeAfter:0.000} mm"));
        Assert.True(after < before * 0.6, $"ruvidità {before} → {after}");
        Assert.True(planeAfter < planeBefore * 0.5, $"scarto dal piano {planeBefore} → {planeAfter}");

        // Grip (compreso il confine) e base identici al bit.
        foreach (var v in gripVertices)
        {
            for (var c = 0; c < 3; c++)
            {
                Assert.Equal(BitConverter.SingleToInt32Bits(mesh.Positions[v * 3 + c]), BitConverter.SingleToInt32Bits(smoothed.Positions[v * 3 + c]));
            }
        }

        // Nessun vertice sotto Z = 0, base a Z = 0, mesh chiusa e orientata, volume positivo.
        Assert.True(Enumerable.Range(0, smoothed.VertexCount).All(v => smoothed.Positions[v * 3 + 2] >= 0));
        Assert.Equal(0f, Enumerable.Range(0, smoothed.VertexCount).Min(v => smoothed.Positions[v * 3 + 2]));
        Assert.True(MeshChecks.IsClosedAndConsistent(smoothed.Triangles));
        Assert.True(MeshChecks.SignedVolume(smoothed.Positions, smoothed.Triangles) > 0);

        // Deterministico.
        Assert.Equal(smoothed.Positions, ZoneSmoothing.Smooth(mesh, labels, 10).Positions);

        // Più passate, più liscio.
        Assert.True(ZoneTestMeshes.Roughness(ZoneSmoothing.Smooth(mesh, labels, 30), interior) < after);
    }

    [Fact]
    public void ZeroPassesOrNoGlossyLeaveTheMeshUnchanged()
    {
        var (mesh, labels) = ZoneTestMeshes.NoisyBandIngot();
        Assert.Same(mesh, ZoneSmoothing.Smooth(mesh, labels, 0));
        Assert.Same(mesh, ZoneSmoothing.Smooth(mesh, new int[labels.Length], 20));
        Assert.Throws<ArgumentOutOfRangeException>(() => ZoneSmoothing.Smooth(mesh, labels, 101));
        Assert.Throws<ArgumentOutOfRangeException>(() => ZoneSmoothing.Smooth(mesh, labels, -1));
        Assert.Throws<ArgumentException>(() => ZoneSmoothing.Smooth(mesh, labels[1..], 5));

        // Tutta lucida: si muovono solo i vertici fuori dalla base, la base resta a Z = 0.
        var all = Enumerable.Repeat(1, labels.Length).ToArray();
        var smoothed = ZoneSmoothing.Smooth(mesh, all, 10);
        for (var v = 0; v < mesh.VertexCount; v++)
        {
            if (mesh.Positions[v * 3 + 2] == 0)
            {
                Assert.Equal(mesh.Positions.AsSpan(v * 3, 3).ToArray(), smoothed.Positions.AsSpan(v * 3, 3).ToArray());
            }
        }

        Assert.True(MeshChecks.IsClosedAndConsistent(smoothed.Triangles));
    }

    /// <summary>
    /// Valori di riferimento condivisi con <c>web/tests/zones.test.ts</c>: stessa mesh, stesse passate, stesso risultato
    /// (le operazioni in doppia precisione sono nello stesso ordine).
    /// </summary>
    [Fact]
    public void MatchesTheTypeScriptReferenceValues()
    {
        var (mesh, labels) = ZoneTestMeshes.NoisyBandIngot();
        var smoothed = ZoneSmoothing.Smooth(mesh, labels, 7);
        var sum = 0.0;
        foreach (var value in smoothed.Positions)
        {
            sum += value;
        }

        var probe = 6 * 25 + 12; // vertice (i = 12, j = 6), al centro della fascia
        output.WriteLine(string.Create(CultureInfo.InvariantCulture,
            $"somma {sum:R}; vertice {probe}: {smoothed.Positions[probe * 3]:R}, {smoothed.Positions[probe * 3 + 1]:R}, {smoothed.Positions[probe * 3 + 2]:R}"));
        Assert.Equal(ReferenceSum, sum, 6);
        Assert.Equal(ReferenceProbe[0], smoothed.Positions[probe * 3], 5);
        Assert.Equal(ReferenceProbe[1], smoothed.Positions[probe * 3 + 1], 5);
        Assert.Equal(ReferenceProbe[2], smoothed.Positions[probe * 3 + 2], 5);

        // Intensità forte (solo il passo λ).
        var strong = ZoneSmoothing.Smooth(mesh, labels, 7, strong: true);
        var strongSum = strong.Positions.Sum(value => (double)value);
        output.WriteLine(string.Create(CultureInfo.InvariantCulture, $"forte: somma {strongSum:R}; vertice {probe}: z {strong.Positions[probe * 3 + 2]:R}"));
        Assert.Equal(ReferenceStrongSum, strongSum, 6);
        Assert.Equal(ReferenceStrongProbeZ, strong.Positions[probe * 3 + 2], 5);
    }

    private const double ReferenceSum = 14380.218246459961;
    private static readonly float[] ReferenceProbe = [24f, 12f, 12.336573f];
    private const double ReferenceStrongSum = 14348.953530311584;
    private const float ReferenceStrongProbeZ = 12.019338f;

    [Fact]
    public void StrongSmoothingFlattensMoreAndKeepsTheRules()
    {
        var (mesh, labels) = ZoneTestMeshes.NoisyBandIngot();
        var normal = ZoneSmoothing.Smooth(mesh, labels, 10);
        var strong = ZoneSmoothing.Smooth(mesh, labels, 10, strong: true);
        var plateau = Enumerable.Range(0, mesh.VertexCount).Where(v => v % 25 is >= 11 and <= 13 && v / 25 is >= 3 and <= 9 && v < 25 * 13).ToList();
        double PlaneRms(Ply.PlyMesh m) => Math.Sqrt(plateau.Average(v => Math.Pow(m.Positions[v * 3 + 2] - 12, 2)));
        var interior = Enumerable.Range(0, 25 * 13).Where(v => v % 25 is >= 10 and <= 14 && v / 25 is >= 1 and <= 11).ToList();
        var (rough0, roughNormal, roughStrong) = (ZoneTestMeshes.Roughness(mesh, interior), ZoneTestMeshes.Roughness(normal, interior), ZoneTestMeshes.Roughness(strong, interior));
        output.WriteLine(string.Create(CultureInfo.InvariantCulture,
            $"ruvidità: {rough0:0.000} → normale {roughNormal:0.000}, forte {roughStrong:0.000} mm; scarto dal piano vero: {PlaneRms(mesh):0.000} → normale {PlaneRms(normal):0.000}, forte {PlaneRms(strong):0.000} mm"));

        // La forte toglie più ruvidità, ma su una fascia stretta che scavalca gli spigoli abbassa il ripiano (si sgonfia):
        // per questo è un'opzione da scegliere guardando l'anteprima, non il valore predefinito.
        Assert.True(roughStrong < roughNormal);
        Assert.True(PlaneRms(strong) > PlaneRms(normal));
        Assert.Equal(mesh.Triangles, strong.Triangles);
        for (var t = 0; t < labels.Length; t++)
        {
            if (labels[t] == 0)
            {
                for (var k = 0; k < 3; k++)
                {
                    var v = mesh.Triangles[t * 3 + k];
                    Assert.Equal(mesh.Positions.AsSpan(v * 3, 3).ToArray(), strong.Positions.AsSpan(v * 3, 3).ToArray());
                }
            }
        }

        Assert.True(Enumerable.Range(0, strong.VertexCount).All(v => strong.Positions[v * 3 + 2] >= 0));
        Assert.True(MeshChecks.IsClosedAndConsistent(strong.Triangles));
        Assert.True(MeshChecks.SignedVolume(strong.Positions, strong.Triangles) > 0);
    }

    [Fact]
    public void FinalMeshFollowsTheSavedDocument()
    {
        var (mesh, labels) = ZoneTestMeshes.NoisyBandIngot();
        Assert.Same(mesh, HoldZones.FinalMesh(mesh, new ZonesDocument { Labels = labels, TriangleCount = labels.Length }));
        var document = new ZonesDocument { Labels = labels, TriangleCount = labels.Length, GlossySmoothingIterations = 4 };
        Assert.Equal(ZoneSmoothing.Smooth(mesh, labels, 4).Positions, HoldZones.FinalMesh(mesh, document).Positions);
    }
}
