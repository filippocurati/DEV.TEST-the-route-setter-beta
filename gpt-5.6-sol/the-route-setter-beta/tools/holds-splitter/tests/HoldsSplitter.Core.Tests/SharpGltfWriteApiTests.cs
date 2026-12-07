using System.Numerics;
using System.Runtime.InteropServices;
using System.Text.Json;
using SharpGLTF.Schema2;

namespace HoldsSplitter.Core.Tests;

/// <summary>
/// Verifica di fase 0 sull'API di scrittura di SharpGLTF.Core 1.0.0 (§1.3 e §6.10 del piano).
/// Usa solo il pacchetto Core, senza Toolkit: buffer view e accessor vanno creati a mano.
/// </summary>
public sealed class SharpGltfWriteApiTests : IDisposable
{
    private readonly string _directory = Path.Combine(Path.GetTempPath(), "holds-splitter-tests", Guid.NewGuid().ToString("N"));

    /// <summary>
    /// Crea la cartella temporanea del test.
    /// </summary>
    public SharpGltfWriteApiTests() => Directory.CreateDirectory(_directory);

    /// <inheritdoc />
    public void Dispose()
    {
        if (Directory.Exists(_directory))
        {
            Directory.Delete(_directory, recursive: true);
        }
    }

    /// <summary>
    /// Scrive un GLB con una mesh a due primitive e due materiali, lo salva e lo rilegge
    /// controllando attributi, indici e parametri dei materiali.
    /// </summary>
    [Fact]
    public void WritesAndReadsBackGlbWithTwoPrimitivesAndTwoMaterials()
    {
        var path = Path.Combine(_directory, "two-materials.glb");
        var gripColor = new Vector4(0.8f, 0.1f, 0.1f, 1f);
        var glossyColor = new Vector4(0.2f, 0.3f, 0.7f, 1f) * new Vector4(0.85f, 0.85f, 0.85f, 1f);

        var model = ModelRoot.CreateModel();
        var grip = CreateMaterial(model, "grip", gripColor, roughness: 0.9f);
        var glossy = CreateMaterial(model, "lucido", glossyColor, roughness: 0.25f);

        var mesh = model.CreateMesh("hold");
        AddTetrahedronPrimitive(model, mesh, grip, offset: Vector3.Zero);
        AddTetrahedronPrimitive(model, mesh, glossy, offset: new Vector3(0.05f, 0f, 0f));
        model.UseScene("scene").CreateNode("hold").Mesh = mesh;

        model.SaveGLB(path);

        var reloaded = ModelRoot.Load(path);
        var reloadedMesh = Assert.Single(reloaded.LogicalMeshes);
        Assert.Equal(2, reloadedMesh.Primitives.Count);
        Assert.Equal(2, reloaded.LogicalMaterials.Count);
        Assert.Equal(Matrix4x4.Identity, Assert.Single(reloaded.LogicalNodes).LocalMatrix);

        foreach (var primitive in reloadedMesh.Primitives)
        {
            Assert.Equal(PrimitiveType.TRIANGLES, primitive.DrawPrimitiveType);
            Assert.Equal(4, primitive.GetVertexAccessor("POSITION")!.AsVector3Array().Count);
            Assert.Equal(4, primitive.GetVertexAccessor("NORMAL")!.AsVector3Array().Count);
            Assert.All(primitive.GetVertexAccessor("COLOR_0")!.AsColorArray(1f), color => Assert.Equal(Vector4.One, color));
            Assert.Equal(4, primitive.GetTriangleIndices().Count());
            Assert.Equal(new uint[] { 0, 2, 1, 0, 1, 3, 0, 3, 2, 1, 2, 3 }, primitive.GetIndices().ToArray());
        }

        AssertMaterial(reloadedMesh.Primitives[0].Material, "grip", gripColor, 0.9f);
        AssertMaterial(reloadedMesh.Primitives[1].Material, "lucido", glossyColor, 0.25f);

        var minimum = reloadedMesh.Primitives[0].GetVertexAccessor("POSITION")!.Bounds.Min;
        Assert.Equal(new double[] { 0, 0, 0 }, minimum);

        // Controllo indipendente sul blocco JSON del file scritto: nomi dei campi glTF effettivi.
        var bytes = File.ReadAllBytes(path);
        Assert.Equal(0x46546C67u, BitConverter.ToUInt32(bytes, 0)); // "glTF"
        var jsonLength = BitConverter.ToInt32(bytes, 12);
        using var json = JsonDocument.Parse(bytes.AsMemory(20, jsonLength));
        var attributes = json.RootElement.GetProperty("meshes")[0].GetProperty("primitives")[0].GetProperty("attributes");
        Assert.True(attributes.TryGetProperty("POSITION", out _));
        Assert.True(attributes.TryGetProperty("NORMAL", out _));
        Assert.True(attributes.TryGetProperty("COLOR_0", out _));
        var positionAccessor = json.RootElement.GetProperty("accessors")[attributes.GetProperty("POSITION").GetInt32()];
        Assert.True(positionAccessor.TryGetProperty("min", out _), "POSITION deve avere min/max");
        Assert.False(json.RootElement.GetProperty("nodes")[0].TryGetProperty("matrix", out _));
        var pbr = json.RootElement.GetProperty("materials")[1].GetProperty("pbrMetallicRoughness");
        Assert.Equal(0f, pbr.GetProperty("metallicFactor").GetSingle());
        Assert.Equal(0.25f, pbr.GetProperty("roughnessFactor").GetSingle());
        Assert.Equal(4, pbr.GetProperty("baseColorFactor").GetArrayLength());
    }

    /// <summary>
    /// Crea un materiale PBR metallic-roughness con colore di base lineare e metallicità nulla.
    /// </summary>
    private static Material CreateMaterial(ModelRoot model, string name, Vector4 baseColor, float roughness)
    {
        var material = model.CreateMaterial(name);
        material.InitializePBRMetallicRoughness();
        material.DoubleSided = false;

        var baseColorChannel = material.FindChannel("BaseColor")!.Value;
        baseColorChannel.Color = baseColor;

        var metallicRoughness = material.FindChannel("MetallicRoughness")!.Value;
        metallicRoughness.SetFactor("MetallicFactor", 0f);
        metallicRoughness.SetFactor("RoughnessFactor", roughness);
        return material;
    }

    /// <summary>
    /// Aggiunge alla mesh una primitiva a tetraedro chiuso con POSITION, NORMAL, COLOR_0 bianco e indici uint32.
    /// </summary>
    private static void AddTetrahedronPrimitive(ModelRoot model, Mesh mesh, Material material, Vector3 offset)
    {
        var positions = new[]
        {
            new Vector3(0f, 0f, 0f) + offset,
            new Vector3(0.02f, 0f, 0f) + offset,
            new Vector3(0f, 0.02f, 0f) + offset,
            new Vector3(0f, 0f, 0.02f) + offset,
        };
        var center = positions.Aggregate(Vector3.Zero, (sum, p) => sum + p) / positions.Length;
        var normals = positions.Select(p => Vector3.Normalize(p - center)).ToArray();
        var colors = Enumerable.Repeat(Vector4.One, positions.Length).ToArray();
        var indices = new uint[] { 0, 2, 1, 0, 1, 3, 0, 3, 2, 1, 2, 3 };

        var primitive = mesh.CreatePrimitive();
        primitive.DrawPrimitiveType = PrimitiveType.TRIANGLES;
        primitive.SetVertexAccessor("POSITION", CreateVertexAccessor(model, positions, DimensionType.VEC3));
        primitive.SetVertexAccessor("NORMAL", CreateVertexAccessor(model, normals, DimensionType.VEC3));
        primitive.SetVertexAccessor("COLOR_0", CreateVertexAccessor(model, colors, DimensionType.VEC4));

        var indexView = model.UseBufferView(MemoryMarshal.AsBytes(indices.AsSpan()).ToArray(), 0, null, 0, BufferMode.ELEMENT_ARRAY_BUFFER);
        var indexAccessor = model.CreateAccessor("indices");
        indexAccessor.SetIndexData(indexView, 0, indices.Length, IndexEncodingType.UNSIGNED_INT);
        primitive.SetIndexAccessor(indexAccessor);
        primitive.Material = material;
    }

    /// <summary>
    /// Crea un accessor float32 non normalizzato su un buffer view dedicato; per VEC3 calcola min e max.
    /// </summary>
    private static Accessor CreateVertexAccessor<T>(ModelRoot model, T[] values, DimensionType dimensions)
        where T : unmanaged
    {
        var bytes = MemoryMarshal.AsBytes(values.AsSpan()).ToArray();
        var view = model.UseBufferView(bytes, 0, null, 0, BufferMode.ARRAY_BUFFER);
        var accessor = model.CreateAccessor();
        accessor.SetVertexData(view, 0, values.Length, dimensions, EncodingType.FLOAT, false);
        return accessor;
    }

    /// <summary>
    /// Controlla nome, colore di base, metallicità e rugosità di un materiale riletto.
    /// </summary>
    private static void AssertMaterial(Material? material, string name, Vector4 baseColor, float roughness)
    {
        Assert.NotNull(material);
        Assert.Equal(name, material!.Name);
        Assert.Equal(baseColor, material.FindChannel("BaseColor")!.Value.Color);
        var metallicRoughness = material.FindChannel("MetallicRoughness")!.Value;
        Assert.Equal(0f, metallicRoughness.GetFactor("MetallicFactor"));
        Assert.Equal(roughness, metallicRoughness.GetFactor("RoughnessFactor"));
    }
}
