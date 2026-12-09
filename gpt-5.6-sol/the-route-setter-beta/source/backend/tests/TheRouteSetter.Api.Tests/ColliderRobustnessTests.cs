using System.Net.Http.Json;
using System.Numerics;
using System.Security.Cryptography;
using System.Text.Json;
using Microsoft.Extensions.DependencyInjection;
using SharpGLTF.Schema2;
using TheRouteSetter.Api.Models;
using TheRouteSetter.Api.Services.ConvexHull;
using TheRouteSetter.Api.Tests.Support;
using Xunit;

namespace TheRouteSetter.Api.Tests;

/// <summary>
/// Verifica la generazione collider con GLB eterogenei: scene multiple, file non validi, mesh enormi o degeneri.
/// </summary>
public sealed class ColliderRobustnessTests : IDisposable
{
    private readonly string directory = Path.Combine(Path.GetTempPath(), $"collider-robustness-{Guid.NewGuid():N}");
    private readonly SharpGltfVertexReader reader = new();
    private readonly MiConvexHullBuilder builder = new();

    /// <summary>Crea la cartella temporanea dei modelli sintetici.</summary>
    public ColliderRobustnessTests() => Directory.CreateDirectory(directory);

    /// <summary>
    /// Verifica che nodi orfani o di un'altra scena, non renderizzati da three.js, non entrino nell'hull.
    /// </summary>
    [Fact]
    public void Reader_UsesOnlyDefaultSceneNodesInWorldSpace()
    {
        var far = SyntheticGlb.Tetrahedron.Select(vertex => vertex * 1000).ToArray();
        var path = WriteModel(SyntheticGlb.Create([
            new SyntheticGlbNode(SyntheticGlb.Tetrahedron, new Vector3(10, 0, 0)),
            new SyntheticGlbNode(far, Scene: 1),
            new SyntheticGlbNode(far, Scene: null)
        ]));

        var vertices = reader.ReadVertices(path);

        Assert.Equal(SyntheticGlb.Tetrahedron.Select(vertex => vertex + new Vector3(10, 0, 0)).ToHashSet(), vertices.ToHashSet());
    }

    /// <summary>
    /// Verifica che un GLB caricabile dal browser ma rifiutato dalla validazione Strict venga letto.
    /// </summary>
    [Fact]
    public void Reader_AcceptsModelRejectedByStrictValidation()
    {
        var path = WriteModel(SyntheticGlb.Create([new SyntheticGlbNode(SyntheticGlb.Tetrahedron)], inconsistentBounds: true));

        Assert.ThrowsAny<Exception>(() => ModelRoot.Load(path));
        Assert.Equal(SyntheticGlb.Tetrahedron.ToHashSet(), reader.ReadVertices(path).ToHashSet());
    }

    /// <summary>
    /// Verifica che ogni modello inutilizzabile produca un errore di dominio con motivo dell'insieme chiuso.
    /// </summary>
    [Theory]
    [InlineData("corrupt", ColliderFailureReasons.UnreadableModel)]
    [InlineData("truncated", ColliderFailureReasons.UnreadableModel)]
    [InlineData("draco", ColliderFailureReasons.UnsupportedCompression)]
    [InlineData("meshopt", ColliderFailureReasons.UnsupportedCompression)]
    [InlineData("triangle", ColliderFailureReasons.DegenerateGeometry)]
    [InlineData("other-scene-only", ColliderFailureReasons.DegenerateGeometry)]
    public void Reader_ReportsUnusableModelsWithSafeReason(string kind, string expectedReason)
    {
        var valid = SyntheticGlb.Create([new SyntheticGlbNode(SyntheticGlb.Tetrahedron)]);
        var path = WriteModel(kind switch
        {
            "corrupt" => "NOT-A-GLB"u8.ToArray(),
            "truncated" => valid[..(valid.Length - 20)],
            "draco" => SyntheticGlb.Create([new SyntheticGlbNode(SyntheticGlb.Tetrahedron)], extensions: ["KHR_draco_mesh_compression"]),
            "meshopt" => SyntheticGlb.Create([new SyntheticGlbNode(SyntheticGlb.Tetrahedron)], extensions: ["EXT_meshopt_compression"]),
            "triangle" => SyntheticGlb.Create([new SyntheticGlbNode(SyntheticGlb.Tetrahedron[..3])]),
            _ => SyntheticGlb.Create([new SyntheticGlbNode(SyntheticGlb.Tetrahedron, Scene: 1)])
        });

        var exception = Assert.Throws<ColliderGenerationException>(() => reader.ReadVertices(path));

        Assert.Equal(expectedReason, exception.Reason);
    }

    /// <summary>
    /// Verifica che un hull entro la soglia resti esatto: ogni punto della sfera e un vertice.
    /// </summary>
    [Fact]
    public void Builder_KeepsExactHullBelowVertexLimit()
    {
        var geometry = builder.Build(Sphere(1500));

        Assert.Equal(1500, geometry.Vertices.Length / 3);
    }

    /// <summary>
    /// Verifica che un hull da fotogrammetria venga ridotto in modo deterministico a un'approssimazione interna chiusa.
    /// </summary>
    [Fact]
    public void Builder_ReducesOversizedHullDeterministically()
    {
        var points = Sphere(20000);

        var geometry = builder.Build(points);
        var vertices = ToVectors(geometry.Vertices);

        Assert.InRange(vertices.Length, 1000, MiConvexHullBuilder.MaxHullVertices);
        Assert.Subset(points.ToHashSet(), vertices.ToHashSet());
        Assert.Equal(geometry.Indices.Length / 3, 2 * vertices.Length - 4); // Formula di Eulero: superficie triangolata chiusa.
        Assert.All(geometry.Indices, index => Assert.InRange(index, 0, vertices.Length - 1));
        foreach (var axis in new Func<Vector3, float>[] { vertex => vertex.X, vertex => vertex.Y, vertex => vertex.Z })
        {
            Assert.Equal(points.Min(axis), vertices.Min(axis));
            Assert.Equal(points.Max(axis), vertices.Max(axis));
        }

        var repeated = builder.Build(points);
        Assert.Equal(geometry.Vertices, repeated.Vertices);
        Assert.Equal(geometry.Indices, repeated.Indices);
    }

    /// <summary>
    /// Verifica che mesh piatte o quasi piatte siano rifiutate con un errore esplicito invece di un hull senza volume.
    /// </summary>
    [Theory]
    [InlineData(0f, false)]
    [InlineData(1e-7f, false)]
    [InlineData(0f, true)]
    [InlineData(1e-7f, true)]
    public void Builder_RejectsFlatGeometry(float thickness, bool rotated)
    {
        var rotation = rotated ? Matrix4x4.CreateFromYawPitchRoll(0.6f, 0.4f, 0.2f) : Matrix4x4.Identity;
        var points = Enumerable.Range(0, 25)
            .Select(index => new Vector3(index % 5 * 0.01f, index / 5 * 0.01f, index % 2 * thickness))
            .Select(point => Vector3.Transform(point, rotation))
            .ToArray();

        var exception = Assert.Throws<ColliderGenerationException>(() => builder.Build(points));

        Assert.Equal(ColliderFailureReasons.DegenerateGeometry, exception.Reason);
    }

    /// <summary>
    /// Verifica che un collider con hash corretto ma scritto da un generatore precedente venga rigenerato.
    /// </summary>
    [Theory]
    [InlineData("")]
    [InlineData("\"generatorVersion\":1,")]
    public async Task Processor_RegeneratesColliderFromOlderGenerator(string versionProperty)
    {
        var path = WriteModel(SyntheticGlb.Create([new SyntheticGlbNode(SyntheticGlb.Tetrahedron)]));
        var hash = $"sha256:{Convert.ToHexString(SHA256.HashData(File.ReadAllBytes(path))).ToLowerInvariant()}";
        var colliderPath = Path.Combine(directory, "collider.json");
        await File.WriteAllTextAsync(colliderPath,
            $"{{\"sourceHash\":\"{hash}\",{versionProperty}\"vertices\":[0,0,0,9,0,0,0,9,0,0,0,9],\"indices\":[0,2,1,0,1,3,0,3,2,1,2,3]}}");
        var processor = new FileSystemColliderProcessor(reader, builder);

        Assert.Equal(ColliderProcessingResult.Generated, await processor.ProcessAsync("Hold1", path, CancellationToken.None));
        var text = await File.ReadAllTextAsync(colliderPath);
        var document = JsonSerializer.Deserialize<ColliderDocument>(text)!;
        Assert.Equal(FileSystemColliderProcessor.GeneratorVersion, document.GeneratorVersion);
        Assert.Equal(hash, document.SourceHash);
        Assert.Equal(1, document.Vertices.Max());
        Assert.DoesNotContain('\n', text);
        Assert.Equal(ColliderProcessingResult.Reused, await processor.ProcessAsync("Hold1", path, CancellationToken.None));
    }

    /// <summary>
    /// Verifica che l'impossibilita di sostituire il collider diventi un motivo esplicito.
    /// </summary>
    [Fact]
    public async Task Processor_ReportsColliderWriteFailure()
    {
        var path = WriteModel(SyntheticGlb.Create([new SyntheticGlbNode(SyntheticGlb.Tetrahedron)]));
        Directory.CreateDirectory(Path.Combine(directory, "collider.json")); // Una cartella omonima rende il file non sostituibile.
        var processor = new FileSystemColliderProcessor(reader, builder);

        var exception = await Assert.ThrowsAsync<ColliderGenerationException>(
            () => processor.ProcessAsync("Hold1", path, CancellationToken.None));

        Assert.Equal(ColliderFailureReasons.WriteDenied, exception.Reason);
        Assert.Empty(Directory.GetFiles(directory, "*.tmp"));
    }

    /// <summary>
    /// Verifica con worker e processore reali che il motivo del fallimento raggiunga manifest e readiness senza dettagli interni.
    /// </summary>
    [Fact]
    public async Task Api_ExposesSafeFailureReasonFromRealPipeline()
    {
        using var data = new AssetTestData(); // Hold1 contiene byte che non sono un GLB.
        File.WriteAllBytes(Path.Combine(data.RootPath, "holds", "Hold2", "hold2.glb"),
            SyntheticGlb.Create([new SyntheticGlbNode(SyntheticGlb.Tetrahedron)]));
        Directory.CreateDirectory(Path.Combine(data.RootPath, "holds", "Hold5"));
        File.WriteAllBytes(Path.Combine(data.RootPath, "holds", "Hold5", "hold5.glb"),
            SyntheticGlb.Create([new SyntheticGlbNode(SyntheticGlb.Tetrahedron)], extensions: ["KHR_draco_mesh_compression"]));
        await using var factory = new RealPipelineFactory(data.RootPath);
        using var client = factory.CreateClient();
        var jobs = factory.Services.GetRequiredService<IColliderJobStore>();
        for (var attempt = 0; attempt < 500 && jobs.GetStatus("Hold5", false) == ColliderProcessingStatus.Pending; attempt++)
        {
            await Task.Delay(10);
        }

        var body = await client.GetStringAsync("/api/holds/status");
        var statuses = JsonSerializer.Deserialize<HoldStatus[]>(body, new JsonSerializerOptions(JsonSerializerDefaults.Web))!;
        var manifest = await client.GetFromJsonAsync<HoldManifest[]>("/api/holds");

        Assert.Equal(
            [
                ("Hold1", ColliderAvailability.Failed, ColliderFailureReasons.UnreadableModel),
                ("Hold2", ColliderAvailability.Ready, null),
                ("Hold5", ColliderAvailability.Failed, ColliderFailureReasons.UnsupportedCompression)
            ],
            statuses.Select(status => (status.Id, status.ColliderStatus, status.ColliderFailureReason)));
        Assert.Equal(statuses.Select(status => status.ColliderFailureReason), manifest!.Select(hold => hold.ColliderFailureReason));
        Assert.DoesNotContain(data.RootPath, body);
        Assert.DoesNotContain("Exception", body);
    }

    /// <summary>Elimina i modelli temporanei.</summary>
    public void Dispose() => Directory.Delete(directory, recursive: true);

    private string WriteModel(byte[] content)
    {
        var path = Path.Combine(directory, "hold.glb");
        File.WriteAllBytes(path, content);
        return path;
    }

    /// <summary>Distribuisce punti sulla sfera unitaria in modo deterministico: tutti sono vertici dell'hull.</summary>
    private static Vector3[] Sphere(int count) => Enumerable.Range(0, count)
        .Select(index =>
        {
            var z = 1 - (2 * index + 1) / (double)count;
            var radius = Math.Sqrt(1 - z * z);
            var angle = index * 2.2;
            return new Vector3((float)(radius * Math.Cos(angle)), (float)(radius * Math.Sin(angle)), (float)z);
        })
        .ToArray();

    private static Vector3[] ToVectors(double[] coordinates) => Enumerable.Range(0, coordinates.Length / 3)
        .Select(index => new Vector3((float)coordinates[index * 3], (float)coordinates[index * 3 + 1], (float)coordinates[index * 3 + 2]))
        .ToArray();

    /// <summary>Ospita l'API con worker, lettore GLB e processore di produzione sugli asset temporanei.</summary>
    private sealed class RealPipelineFactory(string root) : IsolatedApiFactory(root);
}
