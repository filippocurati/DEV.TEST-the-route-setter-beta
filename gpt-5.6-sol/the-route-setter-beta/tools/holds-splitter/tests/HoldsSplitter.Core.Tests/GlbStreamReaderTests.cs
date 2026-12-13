using System.Runtime.InteropServices;
using System.Text.Json.Nodes;
using HoldsSplitter.Core.Glb;
using HoldsSplitter.Core.Synthetic;

namespace HoldsSplitter.Core.Tests;

/// <summary>
/// Lettore GLB a flusso (§6.1, §10.2): conteggi, ingombro, lettura a blocchi, varianti di formato, casi rifiutati.
/// </summary>
public sealed class GlbStreamReaderTests : IDisposable
{
    private readonly TempDirectory _directory = new();

    /// <inheritdoc />
    public void Dispose() => _directory.Dispose();

    [Fact]
    public void ReportsCountsBoundsAndAttributes()
    {
        var path = _directory.File("base.glb");
        var synthetic = SyntheticPanelGenerator.Generate(path);
        Assert.True(synthetic.TriangleCount < 150_000, "il modello sintetico deve restare sotto i 150.000 triangoli");

        var info = GlbStreamReader.Inspect(path);
        Assert.Equal(synthetic.VertexCount, info.VertexCount);
        Assert.Equal(synthetic.TriangleCount, info.TriangleCount);
        Assert.Equal(1, info.PrimitiveCount);
        Assert.True(info.HasVertexColor);
        Assert.Equal("FLOAT VEC3", info.ColorFormat);
        Assert.Equal(["UNSIGNED_INT"], info.IndexTypes);
        Assert.Equal("nessuna", info.TextureKind);
        Assert.Contains("POSITION", info.Attributes);

        // L'ingombro dagli accessor coincide con quello calcolato dai vertici.
        using var reader = new GlbStreamReader(path);
        var min = new[] { float.MaxValue, float.MaxValue, float.MaxValue };
        var max = new[] { float.MinValue, float.MinValue, float.MinValue };
        foreach (var block in reader.ReadVertices(includeColors: false))
        {
            for (var k = 0; k < block.Count * 3; k++)
            {
                min[k % 3] = Math.Min(min[k % 3], block.Positions[k]);
                max[k % 3] = Math.Max(max[k % 3], block.Positions[k]);
            }
        }

        for (var c = 0; c < 3; c++)
        {
            Assert.Equal(min[c], info.BoundsMin![c], 4);
            Assert.Equal(max[c], info.BoundsMax![c], 4);
        }
    }

    [Fact]
    public void BlockReadingMatchesSingleBlock()
    {
        var path = _directory.File("blocks.glb");
        SyntheticPanelGenerator.Generate(path);
        using var reader = new GlbStreamReader(path);

        var (positions, colors) = ReadAll(reader, blockSize: 1 << 24);
        var (smallPositions, smallColors) = ReadAll(reader, blockSize: 1000);
        Assert.Equal(positions, smallPositions);
        Assert.Equal(colors, smallColors);

        var indices = reader.ReadTriangles(1 << 24).SelectMany(block => block.Indices.Take(block.Count * 3).ToArray()).ToArray();
        var smallIndices = new List<int>();
        long expectedFirst = 0;
        foreach (var block in reader.ReadTriangles(777))
        {
            Assert.Equal(expectedFirst, block.FirstTriangle);
            expectedFirst += block.Count;
            smallIndices.AddRange(block.Indices.Take(block.Count * 3));
        }

        Assert.Equal(indices, smallIndices);
        Assert.Equal(reader.TriangleCount * 3, indices.Length);
    }

    [Fact]
    public void ReadsUInt16IndicesAcrossSeveralPrimitives()
    {
        var reference = _directory.File("reference.glb");
        var variant = _directory.File("uint16.glb");
        var a = SyntheticPanelGenerator.Generate(reference);
        var b = SyntheticPanelGenerator.Generate(variant, new SyntheticPanelOptions { UseUInt16Indices = true });
        using var reader = new GlbStreamReader(variant);
        Assert.True(reader.Info.PrimitiveCount >= 2);
        Assert.Equal(["UNSIGNED_SHORT"], reader.Info.IndexTypes);
        Assert.Equal(a.TriangleCount, reader.TriangleCount);
        Assert.Equal(b.VertexCount, reader.VertexCount);

        // Ogni triangolo, letto con indici globali, ha la stessa geometria del modello con indici uint32.
        var (positions, _) = ReadAll(reader, 1 << 24);
        using var referenceReader = new GlbStreamReader(reference);
        var (referencePositions, _) = ReadAll(referenceReader, 1 << 24);
        var triangles = TriangleCentroids(reader, positions);
        var referenceTriangles = TriangleCentroids(referenceReader, referencePositions);
        Assert.Equal(referenceTriangles.Count, triangles.Count);
        for (var t = 0; t < triangles.Count; t += 997)
        {
            Assert.Equal(referenceTriangles[t].X, triangles[t].X, 4);
            Assert.Equal(referenceTriangles[t].Y, triangles[t].Y, 4);
            Assert.Equal(referenceTriangles[t].Z, triangles[t].Z, 4);
        }
    }

    [Fact]
    public void AppliesNodeTransform()
    {
        var reference = _directory.File("reference.glb");
        var variant = _directory.File("node.glb");
        SyntheticPanelGenerator.Generate(reference);
        SyntheticPanelGenerator.Generate(variant, new SyntheticPanelOptions { UseNodeTransform = true });
        using var a = new GlbStreamReader(reference);
        using var b = new GlbStreamReader(variant);
        Assert.False(a.Info.HasNodeTransform);
        Assert.True(b.Info.HasNodeTransform);
        var (pa, _) = ReadAll(a, 1 << 24);
        var (pb, _) = ReadAll(b, 1 << 24);
        Assert.Equal(pa.Length, pb.Length);
        for (var k = 0; k < pa.Length; k += 101)
        {
            // Il prodotto con la matrice del nodo è calcolato in float: tolleranza assoluta di 1e-3 unità.
            Assert.True(Math.Abs(pa[k] - pb[k]) < 1e-3, $"componente {k}: {pa[k]} contro {pb[k]}");
        }

        for (var c = 0; c < 3; c++)
        {
            // Con la rotazione nel nodo l'ingombro dagli accessor è conservativo: deve contenere quello vero.
            Assert.True(b.Info.BoundsMin![c] <= a.Info.BoundsMin![c] + 1e-3);
            Assert.True(b.Info.BoundsMax![c] >= a.Info.BoundsMax![c] - 1e-3);
        }
    }

    [Fact]
    public void ProceedsWithoutColor()
    {
        var path = _directory.File("nocolor.glb");
        SyntheticPanelGenerator.Generate(path, new SyntheticPanelOptions { IncludeColor = false });
        using var reader = new GlbStreamReader(path);
        Assert.False(reader.HasVertexColor);
        Assert.Null(reader.Info.ColorFormat);
        Assert.All(reader.ReadVertices(includeColors: true), block => Assert.Null(block.Colors));
    }

    [Theory]
    [InlineData(5121, 4)]
    [InlineData(5123, 3)]
    [InlineData(5126, 4)]
    public void ReadsInterleavedStrideAndColorFormats(int colorComponentType, int colorComponents)
    {
        // Tre vertici interlacciati: posizione float32 VEC3, poi colore nel formato indicato, stride comune.
        var colorSize = colorComponentType switch { 5121 => 1, 5123 => 2, _ => 4 } * colorComponents;
        var stride = 12 + ((colorSize + 3) & ~3);
        var data = new byte[stride * 3];
        float[][] positions = [[1, 2, 3], [4, 5, 6], [7, 8, 9]];
        float[][] colors = [[1, 0, 0], [0, 1, 0], [0.5f, 0.5f, 0.5f]];
        for (var v = 0; v < 3; v++)
        {
            MemoryMarshal.AsBytes(positions[v].AsSpan()).CopyTo(data.AsSpan(v * stride));
            for (var c = 0; c < colorComponents; c++)
            {
                var value = c < 3 ? colors[v][c] : 1f;
                var offset = v * stride + 12;
                switch (colorComponentType)
                {
                    case 5121:
                        data[offset + c] = (byte)Math.Round(value * 255);
                        break;
                    case 5123:
                        BitConverter.TryWriteBytes(data.AsSpan(offset + c * 2), (ushort)Math.Round(value * 65535));
                        break;
                    default:
                        BitConverter.TryWriteBytes(data.AsSpan(offset + c * 4), value);
                        break;
                }
            }
        }

        var indices = MemoryMarshal.AsBytes(new uint[] { 0, 1, 2 }.AsSpan()).ToArray();
        var binary = data.Concat(indices).ToArray();
        var json = new JsonObject
        {
            ["asset"] = new JsonObject { ["version"] = "2.0" },
            ["scenes"] = new JsonArray(new JsonObject { ["nodes"] = new JsonArray(0) }),
            ["nodes"] = new JsonArray(new JsonObject { ["mesh"] = 0 }),
            ["meshes"] = new JsonArray(new JsonObject
            {
                ["primitives"] = new JsonArray(new JsonObject
                {
                    ["attributes"] = new JsonObject { ["POSITION"] = 0, ["COLOR_0"] = 1 },
                    ["indices"] = 2,
                }),
            }),
            ["bufferViews"] = new JsonArray(
                new JsonObject { ["buffer"] = 0, ["byteOffset"] = 0, ["byteLength"] = data.Length, ["byteStride"] = stride },
                new JsonObject { ["buffer"] = 0, ["byteOffset"] = data.Length, ["byteLength"] = indices.Length }),
            ["accessors"] = new JsonArray(
                new JsonObject { ["bufferView"] = 0, ["componentType"] = 5126, ["count"] = 3, ["type"] = "VEC3" },
                new JsonObject
                {
                    ["bufferView"] = 0, ["byteOffset"] = 12, ["componentType"] = colorComponentType, ["count"] = 3,
                    ["type"] = colorComponents == 3 ? "VEC3" : "VEC4", ["normalized"] = colorComponentType != 5126,
                },
                new JsonObject { ["bufferView"] = 1, ["componentType"] = 5125, ["count"] = 3, ["type"] = "SCALAR" }),
            ["buffers"] = new JsonArray(new JsonObject { ["byteLength"] = binary.Length }),
        };
        var path = _directory.File("interleaved.glb");
        SimpleGlbWriter.Write(path, json, binary);

        using var reader = new GlbStreamReader(path);
        var first = reader.ReadVertices(includeColors: true, blockSize: 2).First();
        Assert.Equal(2, first.Count);
        Assert.Equal([1f, 2f, 3f, 4f, 5f, 6f], first.Positions.Take(6));
        Assert.Equal(1f, first.Colors![0], 3);
        Assert.Equal(0f, first.Colors[1], 3);
        Assert.Equal(1f, first.Colors[4], 3);
        var all = ReadAll(reader, 10);
        Assert.Equal(0.5f, all.Colors[6], 2);
        Assert.Equal([0, 1, 2], reader.ReadTriangles().First().Indices.Take(3));
    }

    [Fact]
    public void RejectsNonGlbFile()
    {
        var path = _directory.File("text.glb");
        File.WriteAllText(path, "questo non è un GLB, ma un file di testo abbastanza lungo");
        var error = Assert.Throws<GlbFormatException>(() => new GlbStreamReader(path));
        Assert.Contains("non è un GLB", error.Message);
    }

    [Theory]
    [InlineData("mode", "non è a triangoli")]
    [InlineData("external", "buffer esterno")]
    [InlineData("draco", "Compressione")]
    [InlineData("meshopt", "Compressione")]
    [InlineData("position", "float32")]
    public void RejectsUnsupportedCases(string variant, string expectedMessage)
    {
        var path = _directory.File($"{variant}.glb");
        SyntheticPanelGenerator.Generate(path, mutateJson: json =>
        {
            var primitive = json["meshes"]![0]!["primitives"]![0]!.AsObject();
            switch (variant)
            {
                case "mode":
                    primitive["mode"] = 1;
                    break;
                case "external":
                    json["buffers"]!.AsArray().Add(new JsonObject { ["byteLength"] = 4, ["uri"] = "dati.bin" });
                    break;
                case "draco":
                    json["extensionsRequired"] = new JsonArray("KHR_draco_mesh_compression");
                    break;
                case "meshopt":
                    json["extensionsUsed"] = new JsonArray("EXT_meshopt_compression");
                    break;
                case "position":
                    var accessor = json["accessors"]![primitive["attributes"]!["POSITION"]!.GetValue<int>()]!.AsObject();
                    accessor["componentType"] = 5123;
                    accessor["normalized"] = true;
                    break;
            }
        });
        var error = Assert.Throws<GlbFormatException>(() => new GlbStreamReader(path));
        Assert.Contains(expectedMessage, error.Message);
    }

    private static (float[] Positions, float[] Colors) ReadAll(GlbStreamReader reader, int blockSize)
    {
        var positions = new List<float>();
        var colors = new List<float>();
        foreach (var block in reader.ReadVertices(includeColors: true, blockSize))
        {
            positions.AddRange(block.Positions.Take(block.Count * 3));
            if (block.Colors is not null)
            {
                colors.AddRange(block.Colors.Take(block.Count * 3));
            }
        }

        return (positions.ToArray(), colors.ToArray());
    }

    private static List<(double X, double Y, double Z)> TriangleCentroids(GlbStreamReader reader, float[] positions)
    {
        var result = new List<(double, double, double)>();
        foreach (var block in reader.ReadTriangles())
        {
            for (var t = 0; t < block.Count; t++)
            {
                double x = 0, y = 0, z = 0;
                for (var c = 0; c < 3; c++)
                {
                    var v = block.Indices[t * 3 + c];
                    x += positions[v * 3];
                    y += positions[v * 3 + 1];
                    z += positions[v * 3 + 2];
                }

                result.Add((x / 3, y / 3, z / 3));
            }
        }

        return result.OrderBy(c => c.Item1).ThenBy(c => c.Item2).ThenBy(c => c.Item3).ToList();
    }
}
