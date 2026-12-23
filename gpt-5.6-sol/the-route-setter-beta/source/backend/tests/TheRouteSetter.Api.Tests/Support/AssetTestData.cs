using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Hosting;
using System.Buffers.Binary;
using System.Numerics;
using System.Text.Json;
using TheRouteSetter.Api.Services.ConvexHull;

namespace TheRouteSetter.Api.Tests.Support;

/// <summary>
/// Crea una gerarchia asset temporanea e deterministica per i test.
/// </summary>
public sealed class AssetTestData : IDisposable
{
    /// <summary>
    /// Inizializza parete, prese valide e cartelle da ignorare.
    /// </summary>
    public AssetTestData()
    {
        RootPath = Path.Combine(Path.GetTempPath(), $"route-setter-{Guid.NewGuid():N}");
        Directory.CreateDirectory(Path.Combine(RootPath, "main-wall"));
        Directory.CreateDirectory(Path.Combine(RootPath, "holds", "Hold1"));
        Directory.CreateDirectory(Path.Combine(RootPath, "holds", "Hold2"));
        Directory.CreateDirectory(Path.Combine(RootPath, "holds", "Hold3"));
        Directory.CreateDirectory(Path.Combine(RootPath, "holds", "hold4"));

        File.WriteAllBytes(Path.Combine(RootPath, "main-wall", "wall.glb"), "WALL-BYTES"u8.ToArray());
        File.WriteAllBytes(Path.Combine(RootPath, "holds", "Hold1", "hold1.glb"), "MODEL-ONE"u8.ToArray());
        File.WriteAllBytes(Path.Combine(RootPath, "holds", "Hold1", "PREV_hold1.png"), "PREVIEW"u8.ToArray());
        File.WriteAllText(Path.Combine(RootPath, "holds", "Hold1", "collider.json"), "{\"vertices\":[]}");
        File.WriteAllText(Path.Combine(RootPath, "holds", "Hold1", "material.bin"), "OPTIONAL");
        File.WriteAllBytes(Path.Combine(RootPath, "holds", "Hold2", "hold2.glb"), "MODEL-TWO"u8.ToArray());
        File.WriteAllText(Path.Combine(RootPath, "holds", "Hold3", "readme.txt"), "No model");
        File.WriteAllBytes(Path.Combine(RootPath, "holds", "hold4", "hold4.glb"), "INVALID-NAME"u8.ToArray());
    }

    /// <summary>
    /// Percorso assoluto della gerarchia temporanea.
    /// </summary>
    public string RootPath { get; }

    /// <summary>
    /// Elimina tutti i file temporanei creati dal test.
    /// </summary>
    public void Dispose()
    {
        for (var attempt = 0; attempt < 20 && Directory.Exists(RootPath); attempt++)
        {
            try
            {
                Directory.Delete(RootPath, recursive: true);
            }
            catch (IOException) when (attempt < 19)
            {
                Thread.Sleep(50);
            }
        }
    }
}

/// <summary>
/// Ospita l'API puntandola alla gerarchia asset temporanea.
/// </summary>
public sealed class AssetApiFactory : IsolatedApiFactory
{
    private readonly string rootPath;

    /// <summary>
    /// Inizializza la factory con la radice asset del test.
    /// </summary>
    public AssetApiFactory(string rootPath) : base(rootPath)
    {
        this.rootPath = rootPath;
    }

    /// <summary>
    /// Sostituisce la configurazione asset prima dell'avvio dell'host.
    /// </summary>
    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        base.ConfigureWebHost(builder);
        builder.ConfigureAppConfiguration((_, configuration) =>
        {
            configuration.AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["AssetStorage:RootPath"] = rootPath,
                ["AssetStorage:MainWallDirectory"] = "main-wall",
                ["AssetStorage:HoldsDirectory"] = "holds",
                ["Logging:FilePath"] = Path.Combine(rootPath, "test-logs", "log-.json")
            });
        });

        builder.ConfigureServices(services =>
        {
            services.RemoveAll<IHostedService>();
            services.RemoveAll<IColliderJobStore>();
            services.RemoveAll<IColliderProcessor>();
            services.AddSingleton<IColliderJobStore, TestColliderJobStore>();
            services.AddSingleton<IColliderProcessor, NoOpColliderProcessor>();
        });
    }
}

/// <summary>
/// Mantiene lo stato collider dei test senza dipendere dal contenuto dei file temporanei.
/// </summary>
public sealed class TestColliderJobStore : IColliderJobStore
{
    private readonly ColliderJobStore inner = new();

    /// <inheritdoc />
    public ColliderProcessingStatus GetStatus(string holdId, bool colliderFileExists)
    {
        return inner.GetStatus(holdId, colliderFileExists);
    }

    /// <inheritdoc />
    public void SetStatus(string holdId, ColliderProcessingStatus status)
    {
        inner.SetStatus(holdId, status);
    }

    /// <inheritdoc />
    public string? GetFailureReason(string holdId) => inner.GetFailureReason(holdId);

    /// <inheritdoc />
    public void SetFailed(string holdId, string reason) => inner.SetFailed(holdId, reason);

    /// <inheritdoc />
    public void SetPending(string holdId, string modelPath)
    {
        inner.SetStatus(holdId, ColliderProcessingStatus.Pending);
    }

    /// <inheritdoc />
    public void CompleteInitialDiscovery() => inner.CompleteInitialDiscovery();

    /// <inheritdoc />
    public bool TryDequeue(out ColliderJob? job)
    {
        job = null;
        return false;
    }

    /// <inheritdoc />
    public Task WaitForJobAsync(CancellationToken cancellationToken) => Task.Delay(Timeout.Infinite, cancellationToken);

    /// <inheritdoc />
    public bool IsCurrent(ColliderJob job) => inner.IsCurrent(job);

    /// <inheritdoc />
    public bool TryComplete(ColliderJob job, ColliderProcessingStatus status, string? failureReason = null) =>
        inner.TryComplete(job, status, failureReason);

    /// <inheritdoc />
    public void Remove(string holdId) => inner.Remove(holdId);
}

/// <summary>
/// Evita la generazione reale dei collider nei test API dedicati alla fase di discovery.
/// </summary>
public sealed class NoOpColliderProcessor : IColliderProcessor
{
    /// <inheritdoc />
    public Task<ColliderProcessingResult> ProcessAsync(string holdId, string modelPath, CancellationToken cancellationToken)
    {
        return Task.FromResult(ColliderProcessingResult.Reused);
    }
}

/// <summary>
/// Nodo mesh di un GLB sintetico: Scene 0 e la scena di default, null lascia il nodo orfano.
/// </summary>
public sealed record SyntheticGlbNode(Vector3[] Positions, Vector3 Translation = default, int? Scene = 0);

/// <summary>
/// Scrive GLB minimi a mano, cosi i test controllano anche strutture che gli exporter validi non producono.
/// </summary>
public static class SyntheticGlb
{
    /// <summary>Tetraedro unitario con un vertice nell'origine.</summary>
    public static Vector3[] Tetrahedron => [Vector3.Zero, Vector3.UnitX, Vector3.UnitY, Vector3.UnitZ];

    /// <summary>
    /// Compone un GLB con due scene (0 di default), un nodo mesh per elemento ed eventuali estensioni dichiarate.
    /// </summary>
    public static byte[] Create(
        IReadOnlyList<SyntheticGlbNode> nodes,
        bool inconsistentBounds = false,
        string[]? extensions = null)
    {
        var binary = nodes.SelectMany(node => node.Positions)
            .SelectMany(position => new[] { position.X, position.Y, position.Z })
            .SelectMany(BitConverter.GetBytes).ToArray();
        var offsets = nodes.Select((_, index) => nodes.Take(index).Sum(node => node.Positions.Length) * 12).ToArray();
        var root = new Dictionary<string, object>
        {
            ["asset"] = new { version = "2.0" },
            ["scene"] = 0,
            // glTF vieta gli array vuoti: una scena senza nodi omette la proprieta.
            ["scenes"] = new[] { 0, 1 }
                .Select(scene => nodes.Select((node, index) => (node, index)).Where(item => item.node.Scene == scene).Select(item => item.index).ToArray())
                .Select(sceneNodes => sceneNodes.Length == 0 ? new Dictionary<string, int[]>() : new Dictionary<string, int[]> { ["nodes"] = sceneNodes }),
            ["nodes"] = nodes.Select((node, index) => new
            {
                mesh = index,
                translation = new[] { node.Translation.X, node.Translation.Y, node.Translation.Z }
            }),
            ["meshes"] = nodes.Select((_, index) => new { primitives = new[] { new { attributes = new { POSITION = index } } } }),
            ["accessors"] = nodes.Select((node, index) => new
            {
                bufferView = index,
                componentType = 5126,
                count = node.Positions.Length,
                type = "VEC3",
                // Limiti volutamente falsi quando richiesto: i browser li ignorano, la validazione Strict no.
                min = inconsistentBounds ? [5f, 5f, 5f] : Bound(node.Positions, MathF.Min),
                max = inconsistentBounds ? [6f, 6f, 6f] : Bound(node.Positions, MathF.Max)
            }),
            ["bufferViews"] = nodes.Select((node, index) => new { buffer = 0, byteOffset = offsets[index], byteLength = node.Positions.Length * 12 }),
            ["buffers"] = new[] { new { byteLength = binary.Length } }
        };
        if (extensions is not null)
        {
            root["extensionsUsed"] = extensions;
            root["extensionsRequired"] = extensions;
        }

        var json = JsonSerializer.SerializeToUtf8Bytes(root);
        var jsonChunk = Pad(json, (byte)' ');
        var binaryChunk = Pad(binary, 0);
        using var stream = new MemoryStream();
        WriteUInt32(stream, 0x46546C67, 2, (uint)(12 + 8 + jsonChunk.Length + 8 + binaryChunk.Length));
        WriteUInt32(stream, (uint)jsonChunk.Length, 0x4E4F534A);
        stream.Write(jsonChunk);
        WriteUInt32(stream, (uint)binaryChunk.Length, 0x004E4942);
        stream.Write(binaryChunk);
        return stream.ToArray();
    }

    private static float[] Bound(Vector3[] positions, Func<float, float, float> pick) =>
    [
        positions.Select(position => position.X).Aggregate(pick),
        positions.Select(position => position.Y).Aggregate(pick),
        positions.Select(position => position.Z).Aggregate(pick)
    ];

    private static byte[] Pad(byte[] content, byte filler) =>
        [.. content, .. Enumerable.Repeat(filler, (4 - content.Length % 4) % 4)];

    private static void WriteUInt32(Stream stream, params uint[] values)
    {
        Span<byte> buffer = stackalloc byte[4];
        foreach (var value in values)
        {
            BinaryPrimitives.WriteUInt32LittleEndian(buffer, value);
            stream.Write(buffer);
        }
    }
}

/// <summary>
/// Fornisce il content root minimo richiesto dal servizio file system nei test unitari.
/// </summary>
public sealed class TestWebHostEnvironment : IWebHostEnvironment
{
    /// <inheritdoc />
    public string ApplicationName { get; set; } = "TheRouteSetter.Api.Tests";

    /// <inheritdoc />
    public IFileProvider WebRootFileProvider { get; set; } = new NullFileProvider();

    /// <inheritdoc />
    public string WebRootPath { get; set; } = string.Empty;

    /// <inheritdoc />
    public string EnvironmentName { get; set; } = "Test";

    /// <inheritdoc />
    public string ContentRootPath { get; set; } = string.Empty;

    /// <inheritdoc />
    public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
}
