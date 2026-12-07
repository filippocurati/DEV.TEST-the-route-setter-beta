using System.Buffers.Binary;
using System.Runtime.InteropServices;
using System.Text.Json;
using HoldsSplitter.Core.Geometry;
using Microsoft.Win32.SafeHandles;

namespace HoldsSplitter.Core.Glb;

/// <summary>
/// Errore di formato o caso non supportato nella lettura di un GLB.
/// </summary>
public sealed class GlbFormatException(string message) : Exception(message);

/// <summary>
/// Blocco di vertici letto dal GLB. Gli array sono riutilizzati tra un blocco e il successivo:
/// vanno copiati se servono dopo l'iterazione.
/// </summary>
public sealed class VertexBlock
{
    /// <summary>Indice globale del primo vertice del blocco.</summary>
    public long Start { get; internal set; }

    /// <summary>Numero di vertici validi nel blocco.</summary>
    public int Count { get; internal set; }

    /// <summary>Posizioni x, y, z nel riferimento del file (trasformazione dei nodi già applicata).</summary>
    public float[] Positions { get; internal set; } = [];

    /// <summary>Colori r, g, b lineari tra 0 e 1, oppure <c>null</c> se non richiesti o assenti.</summary>
    public float[]? Colors { get; internal set; }
}

/// <summary>
/// Blocco di triangoli letto dal GLB. L'array è riutilizzato tra un blocco e il successivo.
/// </summary>
public sealed class TriangleBlock
{
    /// <summary>Indice globale del primo triangolo del blocco.</summary>
    public long FirstTriangle { get; internal set; }

    /// <summary>Numero di triangoli validi nel blocco.</summary>
    public int Count { get; internal set; }

    /// <summary>Indici globali dei vertici, tre per triangolo, nel verso del sorgente.</summary>
    public int[] Indices { get; internal set; } = [];
}

/// <summary>
/// Lettore a flusso di file GLB molto grandi (§6.1 del piano): legge il JSON con <see cref="JsonDocument"/>
/// e accede al blocco binario con scostamenti a 64 bit, a blocchi, senza caricare il file in memoria.
/// Più mesh e più primitive vengono concatenate in un unico elenco di vertici e triangoli.
/// </summary>
public sealed class GlbStreamReader : IDisposable
{
    private const uint MagicGltf = 0x46546C67;
    private const uint ChunkJson = 0x4E4F534A;
    private const uint ChunkBin = 0x004E4942;

    private const int ComponentByte = 5120;
    private const int ComponentUnsignedByte = 5121;
    private const int ComponentShort = 5122;
    private const int ComponentUnsignedShort = 5123;
    private const int ComponentUnsignedInt = 5125;
    private const int ComponentFloat = 5126;

    private readonly SafeFileHandle _handle;
    private readonly List<PrimitiveSource> _primitives = [];

    /// <summary>
    /// Apre il file e ne analizza intestazione e JSON. Solleva <see cref="GlbFormatException"/> per i casi non supportati.
    /// </summary>
    public GlbStreamReader(string path)
    {
        var fullPath = System.IO.Path.GetFullPath(path);
        if (!File.Exists(fullPath))
        {
            throw new FileNotFoundException($"File non trovato: {fullPath}", fullPath);
        }

        _handle = File.OpenHandle(fullPath, FileMode.Open, FileAccess.Read, FileShare.Read, FileOptions.SequentialScan);
        try
        {
            Info = Parse(fullPath);
        }
        catch
        {
            _handle.Dispose();
            throw;
        }
    }

    /// <summary>Riepilogo del modello.</summary>
    public GlbModelInfo Info { get; }

    /// <summary>Numero totale di vertici.</summary>
    public long VertexCount => Info.VertexCount;

    /// <summary>Numero totale di triangoli.</summary>
    public long TriangleCount => Info.TriangleCount;

    /// <summary>Vero se tutte le primitive hanno il colore per vertice.</summary>
    public bool HasVertexColor => Info.HasVertexColor;

    /// <summary>
    /// Legge solo l'intestazione e il JSON di un file e ne restituisce il riepilogo.
    /// </summary>
    public static GlbModelInfo Inspect(string path)
    {
        using var reader = new GlbStreamReader(path);
        return reader.Info;
    }

    /// <summary>
    /// Itera sui vertici a blocchi. Il blocco restituito è riutilizzato a ogni passo.
    /// </summary>
    /// <param name="includeColors">Se vero legge anche <c>COLOR_0</c>, quando presente.</param>
    /// <param name="blockSize">Numero massimo di vertici per blocco.</param>
    public IEnumerable<VertexBlock> ReadVertices(bool includeColors, int blockSize = 1 << 20)
    {
        if (blockSize <= 0)
        {
            throw new ArgumentOutOfRangeException(nameof(blockSize));
        }

        var block = new VertexBlock
        {
            Positions = new float[blockSize * 3],
            Colors = includeColors && HasVertexColor ? new float[blockSize * 3] : null,
        };
        byte[] scratch = [];
        foreach (var primitive in _primitives)
        {
            for (long offset = 0; offset < primitive.VertexCount; offset += blockSize)
            {
                var count = (int)Math.Min(blockSize, primitive.VertexCount - offset);
                scratch = ReadElements(primitive.Position, offset, count, scratch);
                DecodePositions(primitive, scratch, count, block.Positions);
                if (block.Colors is not null)
                {
                    scratch = ReadElements(primitive.Color!, offset, count, scratch);
                    DecodeColors(primitive.Color!, scratch, count, block.Colors);
                }

                block.Start = primitive.VertexBase + offset;
                block.Count = count;
                yield return block;
            }
        }
    }

    /// <summary>
    /// Itera sui triangoli a blocchi, con indici globali. Il blocco restituito è riutilizzato a ogni passo.
    /// </summary>
    /// <param name="blockTriangles">Numero massimo di triangoli per blocco.</param>
    public IEnumerable<TriangleBlock> ReadTriangles(int blockTriangles = 1 << 20)
    {
        if (blockTriangles <= 0)
        {
            throw new ArgumentOutOfRangeException(nameof(blockTriangles));
        }

        var block = new TriangleBlock { Indices = new int[blockTriangles * 3] };
        byte[] scratch = [];
        long triangleBase = 0;
        foreach (var primitive in _primitives)
        {
            var indexCount = primitive.Index?.Count ?? primitive.VertexCount;
            var triangles = indexCount / 3;
            for (long first = 0; first < triangles; first += blockTriangles)
            {
                var count = (int)Math.Min(blockTriangles, triangles - first);
                var values = count * 3;
                if (primitive.Index is null)
                {
                    for (var k = 0; k < values; k++)
                    {
                        block.Indices[k] = checked((int)(primitive.VertexBase + first * 3 + k));
                    }
                }
                else
                {
                    scratch = ReadElements(primitive.Index, first * 3, values, scratch);
                    DecodeIndices(primitive, scratch, values, block.Indices);
                }

                block.FirstTriangle = triangleBase + first;
                block.Count = count;
                yield return block;
            }

            triangleBase += triangles;
        }
    }

    /// <inheritdoc />
    public void Dispose() => _handle.Dispose();

    private GlbModelInfo Parse(string fullPath)
    {
        var fileLength = RandomAccess.GetLength(_handle);
        if (fileLength < 20)
        {
            throw new GlbFormatException("Il file è troppo corto per essere un GLB.");
        }

        Span<byte> header = stackalloc byte[20];
        ReadExactly(0, header);
        if (BinaryPrimitives.ReadUInt32LittleEndian(header) != MagicGltf)
        {
            throw new GlbFormatException("Il file non è un GLB (intestazione 'glTF' assente).");
        }

        var version = BinaryPrimitives.ReadUInt32LittleEndian(header[4..]);
        if (version != 2)
        {
            throw new GlbFormatException($"Versione GLB {version} non supportata: è richiesto glTF 2.0.");
        }

        long jsonLength = BinaryPrimitives.ReadUInt32LittleEndian(header[12..]);
        if (BinaryPrimitives.ReadUInt32LittleEndian(header[16..]) != ChunkJson)
        {
            throw new GlbFormatException("Il primo blocco del GLB non è JSON.");
        }

        if (20 + jsonLength > fileLength)
        {
            throw new GlbFormatException("Il blocco JSON supera la lunghezza del file.");
        }

        var jsonBytes = new byte[jsonLength];
        ReadExactly(20, jsonBytes);

        long binOffset = -1;
        long binLength = 0;
        var chunkStart = 20 + jsonLength;
        chunkStart = (chunkStart + 3) & ~3L;
        if (chunkStart + 8 <= fileLength)
        {
            Span<byte> chunkHeader = stackalloc byte[8];
            ReadExactly(chunkStart, chunkHeader);
            if (BinaryPrimitives.ReadUInt32LittleEndian(chunkHeader[4..]) == ChunkBin)
            {
                binLength = BinaryPrimitives.ReadUInt32LittleEndian(chunkHeader);
                binOffset = chunkStart + 8;
                if (binOffset + binLength > fileLength)
                {
                    throw new GlbFormatException("Il blocco binario supera la lunghezza del file.");
                }
            }
        }

        using var json = JsonDocument.Parse(jsonBytes);
        var root = json.RootElement;
        RejectUnsupportedExtensions(root);

        var buffers = GetArray(root, "buffers");
        for (var b = 0; b < buffers.Count; b++)
        {
            if (buffers[b].TryGetProperty("uri", out _))
            {
                throw new GlbFormatException("Il GLB usa un buffer esterno al file: non supportato.");
            }
        }

        var bufferViews = GetArray(root, "bufferViews");
        var accessors = GetArray(root, "accessors");
        var meshes = GetArray(root, "meshes");
        var nodes = GetArray(root, "nodes");

        var instances = CollectMeshInstances(root, nodes);
        if (instances.Count == 0 && meshes.Count > 0)
        {
            // Nessun nodo: le mesh vengono lette senza trasformazione.
            for (var m = 0; m < meshes.Count; m++)
            {
                instances.Add((m, Affine3d.Identity));
            }
        }

        if (instances.Count == 0)
        {
            throw new GlbFormatException("Il GLB non contiene mesh.");
        }

        var hasTransform = instances.Any(instance => !instance.Transform.IsIdentity);
        long vertexBase = 0;
        long triangleCount = 0;
        var meshSet = new HashSet<int>();
        var attributes = new List<string>();
        var indexTypes = new SortedSet<string>(StringComparer.Ordinal);
        string? colorFormat = null;
        var allHaveColor = true;
        double[]? boundsMin = [double.PositiveInfinity, double.PositiveInfinity, double.PositiveInfinity];
        double[]? boundsMax = [double.NegativeInfinity, double.NegativeInfinity, double.NegativeInfinity];

        foreach (var (meshIndex, transform) in instances)
        {
            if (meshIndex < 0 || meshIndex >= meshes.Count)
            {
                throw new GlbFormatException($"Il nodo fa riferimento alla mesh {meshIndex}, inesistente.");
            }

            meshSet.Add(meshIndex);
            var primitives = GetArray(meshes[meshIndex], "primitives");
            for (var p = 0; p < primitives.Count; p++)
            {
                var primitive = primitives[p];
                var mode = primitive.TryGetProperty("mode", out var modeElement) ? modeElement.GetInt32() : 4;
                if (mode != 4)
                {
                    throw new GlbFormatException($"La primitiva {p} della mesh {meshIndex} non è a triangoli (mode {mode}): non supportata.");
                }

                if (primitive.TryGetProperty("extensions", out var primitiveExtensions))
                {
                    foreach (var extension in primitiveExtensions.EnumerateObject())
                    {
                        if (extension.Name.Contains("draco", StringComparison.OrdinalIgnoreCase) ||
                            extension.Name.Contains("meshopt", StringComparison.OrdinalIgnoreCase))
                        {
                            throw new GlbFormatException($"Compressione {extension.Name} non supportata.");
                        }
                    }
                }

                var attributesElement = primitive.GetProperty("attributes");
                if (attributes.Count == 0)
                {
                    attributes.AddRange(attributesElement.EnumerateObject().Select(attribute => attribute.Name));
                }

                if (!attributesElement.TryGetProperty("POSITION", out var positionIndex))
                {
                    throw new GlbFormatException($"La primitiva {p} della mesh {meshIndex} non ha POSITION.");
                }

                var position = ResolveAccessor(accessors, bufferViews, positionIndex.GetInt32(), binOffset, binLength, "POSITION");
                if (position.ComponentType != ComponentFloat || position.Components != 3)
                {
                    throw new GlbFormatException("POSITION deve essere float32 VEC3: altri formati non sono supportati.");
                }

                AccessorSource? color = null;
                if (attributesElement.TryGetProperty("COLOR_0", out var colorIndex))
                {
                    color = ResolveAccessor(accessors, bufferViews, colorIndex.GetInt32(), binOffset, binLength, "COLOR_0");
                    if (color.Components is not (3 or 4) ||
                        color.ComponentType is not (ComponentFloat or ComponentUnsignedByte or ComponentUnsignedShort) ||
                        (color.ComponentType != ComponentFloat && !color.Normalized))
                    {
                        throw new GlbFormatException("COLOR_0 deve essere float32, oppure uint8/uint16 normalizzati, VEC3 o VEC4.");
                    }

                    if (color.Count != position.Count)
                    {
                        throw new GlbFormatException("COLOR_0 e POSITION hanno un numero di elementi diverso.");
                    }

                    colorFormat ??= $"{ComponentName(color.ComponentType)} VEC{color.Components}";
                }
                else
                {
                    allHaveColor = false;
                }

                AccessorSource? index = null;
                long indexCount = position.Count;
                if (primitive.TryGetProperty("indices", out var indicesElement))
                {
                    index = ResolveAccessor(accessors, bufferViews, indicesElement.GetInt32(), binOffset, binLength, "indici");
                    if (index.Components != 1 ||
                        index.ComponentType is not (ComponentUnsignedByte or ComponentUnsignedShort or ComponentUnsignedInt))
                    {
                        throw new GlbFormatException("Gli indici devono essere interi senza segno scalari.");
                    }

                    indexTypes.Add(ComponentName(index.ComponentType));
                    indexCount = index.Count;
                }
                else
                {
                    indexTypes.Add("nessuno (non indicizzata)");
                }

                if (indexCount % 3 != 0)
                {
                    throw new GlbFormatException("Il numero di indici di una primitiva non è multiplo di tre.");
                }

                _primitives.Add(new PrimitiveSource(vertexBase, position.Count, transform, position, color, index));
                vertexBase += position.Count;
                triangleCount += indexCount / 3;

                if (boundsMin is not null && position.Min is not null && position.Max is not null)
                {
                    for (var corner = 0; corner < 8; corner++)
                    {
                        var p3 = new Vec3d(
                            (corner & 1) == 0 ? position.Min[0] : position.Max[0],
                            (corner & 2) == 0 ? position.Min[1] : position.Max[1],
                            (corner & 4) == 0 ? position.Min[2] : position.Max[2]);
                        var q = transform.Apply(p3);
                        boundsMin[0] = Math.Min(boundsMin[0], q.X);
                        boundsMin[1] = Math.Min(boundsMin[1], q.Y);
                        boundsMin[2] = Math.Min(boundsMin[2], q.Z);
                        boundsMax![0] = Math.Max(boundsMax[0], q.X);
                        boundsMax[1] = Math.Max(boundsMax[1], q.Y);
                        boundsMax[2] = Math.Max(boundsMax[2], q.Z);
                    }
                }
                else
                {
                    boundsMin = null;
                    boundsMax = null;
                }
            }
        }

        if (vertexBase > int.MaxValue)
        {
            throw new GlbFormatException("Il modello supera 2.147.483.647 vertici: non supportato.");
        }

        var (textureKind, textureDetails) = DescribeTextures(root, bufferViews);
        string? generator = null;
        if (root.TryGetProperty("asset", out var asset) && asset.TryGetProperty("generator", out var generatorElement))
        {
            generator = generatorElement.GetString();
        }

        return new GlbModelInfo
        {
            Path = fullPath,
            FileSizeBytes = fileLength,
            BinaryChunkBytes = binLength,
            Generator = generator,
            VertexCount = vertexBase,
            TriangleCount = triangleCount,
            MeshCount = meshSet.Count,
            PrimitiveCount = _primitives.Count,
            BoundsMin = boundsMin,
            BoundsMax = boundsMax,
            Attributes = attributes,
            HasVertexColor = allHaveColor,
            ColorFormat = allHaveColor ? colorFormat : null,
            IndexTypes = indexTypes.ToArray(),
            TextureKind = textureKind,
            TextureDetails = textureDetails,
            HasNodeTransform = hasTransform,
        };
    }

    private static void RejectUnsupportedExtensions(JsonElement root)
    {
        foreach (var name in new[] { "extensionsRequired", "extensionsUsed" })
        {
            if (!root.TryGetProperty(name, out var list))
            {
                continue;
            }

            foreach (var extension in list.EnumerateArray())
            {
                var value = extension.GetString() ?? string.Empty;
                if (value.Contains("draco", StringComparison.OrdinalIgnoreCase) ||
                    value.Contains("meshopt", StringComparison.OrdinalIgnoreCase))
                {
                    throw new GlbFormatException($"Compressione {value} non supportata.");
                }
            }
        }
    }

    private static List<(int MeshIndex, Affine3d Transform)> CollectMeshInstances(JsonElement root, IReadOnlyList<JsonElement> nodes)
    {
        var result = new List<(int, Affine3d)>();
        if (nodes.Count == 0)
        {
            return result;
        }

        IEnumerable<int> rootNodes;
        var scenes = GetArray(root, "scenes");
        if (scenes.Count > 0)
        {
            var sceneIndex = root.TryGetProperty("scene", out var sceneElement) ? sceneElement.GetInt32() : 0;
            var scene = scenes[Math.Clamp(sceneIndex, 0, scenes.Count - 1)];
            rootNodes = scene.TryGetProperty("nodes", out var sceneNodes)
                ? sceneNodes.EnumerateArray().Select(node => node.GetInt32()).ToArray()
                : [];
        }
        else
        {
            var children = new HashSet<int>();
            foreach (var node in nodes)
            {
                if (node.TryGetProperty("children", out var nodeChildren))
                {
                    foreach (var child in nodeChildren.EnumerateArray())
                    {
                        children.Add(child.GetInt32());
                    }
                }
            }

            rootNodes = Enumerable.Range(0, nodes.Count).Where(index => !children.Contains(index)).ToArray();
        }

        var stack = new Stack<(int Node, Affine3d Parent, int Depth)>();
        foreach (var node in rootNodes.Reverse())
        {
            stack.Push((node, Affine3d.Identity, 0));
        }

        while (stack.Count > 0)
        {
            var (nodeIndex, parent, depth) = stack.Pop();
            if (nodeIndex < 0 || nodeIndex >= nodes.Count || depth > 64)
            {
                throw new GlbFormatException("Gerarchia dei nodi non valida.");
            }

            var node = nodes[nodeIndex];
            var local = Affine3d.Identity;
            if (node.TryGetProperty("matrix", out var matrix))
            {
                local = Affine3d.FromGltfColumnMajor(matrix.EnumerateArray().Select(value => value.GetDouble()).ToArray());
            }
            else if (node.TryGetProperty("translation", out _) || node.TryGetProperty("rotation", out _) || node.TryGetProperty("scale", out _))
            {
                local = Affine3d.FromTrs(ReadNumbers(node, "translation"), ReadNumbers(node, "rotation"), ReadNumbers(node, "scale"));
            }

            var world = Affine3d.Compose(parent, local);
            if (node.TryGetProperty("mesh", out var mesh))
            {
                result.Add((mesh.GetInt32(), world));
            }

            if (node.TryGetProperty("children", out var children))
            {
                foreach (var child in children.EnumerateArray().Reverse())
                {
                    stack.Push((child.GetInt32(), world, depth + 1));
                }
            }
        }

        return result;
    }

    private static double[]? ReadNumbers(JsonElement element, string name) =>
        element.TryGetProperty(name, out var array) ? array.EnumerateArray().Select(value => value.GetDouble()).ToArray() : null;

    private static (string Kind, IReadOnlyList<string> Details) DescribeTextures(JsonElement root, IReadOnlyList<JsonElement> bufferViews)
    {
        var images = GetArray(root, "images");
        if (images.Count == 0)
        {
            return ("nessuna", []);
        }

        var details = new List<string>();
        var embedded = false;
        var external = false;
        foreach (var image in images)
        {
            var mime = image.TryGetProperty("mimeType", out var mimeElement) ? mimeElement.GetString() : null;
            if (image.TryGetProperty("bufferView", out var viewElement))
            {
                embedded = true;
                var view = bufferViews[viewElement.GetInt32()];
                var length = view.GetProperty("byteLength").GetInt64();
                details.Add($"incorporata {mime ?? "?"}, {length / (1024.0 * 1024.0):0.0} MB");
            }
            else if (image.TryGetProperty("uri", out var uriElement))
            {
                var uri = uriElement.GetString() ?? string.Empty;
                if (uri.StartsWith("data:", StringComparison.OrdinalIgnoreCase))
                {
                    embedded = true;
                    details.Add("incorporata come data URI");
                }
                else
                {
                    external = true;
                    details.Add($"file esterno {uri}");
                }
            }
        }

        var kind = embedded && external ? "incorporata ed esterna" : embedded ? "incorporata" : external ? "esterna" : "nessuna";
        return (kind, details);
    }

    private static AccessorSource ResolveAccessor(
        IReadOnlyList<JsonElement> accessors,
        IReadOnlyList<JsonElement> bufferViews,
        int accessorIndex,
        long binOffset,
        long binLength,
        string label)
    {
        if (accessorIndex < 0 || accessorIndex >= accessors.Count)
        {
            throw new GlbFormatException($"Accessor {accessorIndex} di {label} inesistente.");
        }

        var accessor = accessors[accessorIndex];
        if (accessor.TryGetProperty("sparse", out _))
        {
            throw new GlbFormatException($"Accessor sparso per {label}: non supportato.");
        }

        if (!accessor.TryGetProperty("bufferView", out var viewElement))
        {
            throw new GlbFormatException($"L'accessor di {label} non ha bufferView: non supportato.");
        }

        if (binOffset < 0)
        {
            throw new GlbFormatException("Il GLB non contiene un blocco binario.");
        }

        var componentType = accessor.GetProperty("componentType").GetInt32();
        var type = accessor.GetProperty("type").GetString();
        var components = type switch
        {
            "SCALAR" => 1,
            "VEC2" => 2,
            "VEC3" => 3,
            "VEC4" => 4,
            _ => throw new GlbFormatException($"Tipo di accessor {type} non supportato per {label}."),
        };
        var count = accessor.GetProperty("count").GetInt64();
        var normalized = accessor.TryGetProperty("normalized", out var normalizedElement) && normalizedElement.GetBoolean();
        var accessorOffset = accessor.TryGetProperty("byteOffset", out var accessorOffsetElement) ? accessorOffsetElement.GetInt64() : 0;

        var view = bufferViews[viewElement.GetInt32()];
        var buffer = view.TryGetProperty("buffer", out var bufferElement) ? bufferElement.GetInt32() : 0;
        if (buffer != 0)
        {
            throw new GlbFormatException("Il GLB usa più buffer: è supportato solo il blocco binario interno.");
        }

        var viewOffset = view.TryGetProperty("byteOffset", out var viewOffsetElement) ? viewOffsetElement.GetInt64() : 0;
        var viewLength = view.GetProperty("byteLength").GetInt64();
        var componentSize = ComponentSize(componentType);
        var elementSize = componentSize * components;
        var stride = view.TryGetProperty("byteStride", out var strideElement) ? strideElement.GetInt32() : elementSize;
        if (stride < elementSize)
        {
            throw new GlbFormatException($"byteStride di {label} minore della dimensione dell'elemento.");
        }

        if (count > 0 && accessorOffset + (count - 1) * stride + elementSize > viewLength)
        {
            throw new GlbFormatException($"L'accessor di {label} supera la lunghezza del suo bufferView.");
        }

        if (viewOffset + viewLength > binLength)
        {
            throw new GlbFormatException($"Il bufferView di {label} supera il blocco binario.");
        }

        double[]? min = null;
        double[]? max = null;
        if (accessor.TryGetProperty("min", out var minElement) && accessor.TryGetProperty("max", out var maxElement))
        {
            min = minElement.EnumerateArray().Select(value => value.GetDouble()).ToArray();
            max = maxElement.EnumerateArray().Select(value => value.GetDouble()).ToArray();
        }

        return new AccessorSource(binOffset + viewOffset + accessorOffset, count, stride, elementSize, componentType, components, normalized, min, max);
    }

    private static int ComponentSize(int componentType) => componentType switch
    {
        ComponentByte or ComponentUnsignedByte => 1,
        ComponentShort or ComponentUnsignedShort => 2,
        ComponentUnsignedInt or ComponentFloat => 4,
        _ => throw new GlbFormatException($"componentType {componentType} non supportato."),
    };

    private static string ComponentName(int componentType) => componentType switch
    {
        ComponentByte => "BYTE",
        ComponentUnsignedByte => "UNSIGNED_BYTE",
        ComponentShort => "SHORT",
        ComponentUnsignedShort => "UNSIGNED_SHORT",
        ComponentUnsignedInt => "UNSIGNED_INT",
        ComponentFloat => "FLOAT",
        _ => componentType.ToString(System.Globalization.CultureInfo.InvariantCulture),
    };

    private static IReadOnlyList<JsonElement> GetArray(JsonElement element, string name) =>
        element.TryGetProperty(name, out var array) && array.ValueKind == JsonValueKind.Array
            ? array.EnumerateArray().ToArray()
            : [];

    /// <summary>
    /// Legge <paramref name="count"/> elementi consecutivi dell'accessor, a partire da <paramref name="first"/>,
    /// in un unico accesso contiguo (stride compreso).
    /// </summary>
    private byte[] ReadElements(AccessorSource accessor, long first, int count, byte[] scratch)
    {
        var bytes = (long)(count - 1) * accessor.Stride + accessor.ElementSize;
        if (bytes > int.MaxValue)
        {
            throw new GlbFormatException("Blocco di lettura troppo grande.");
        }

        if (scratch.Length < bytes)
        {
            scratch = new byte[bytes];
        }

        ReadExactly(accessor.Offset + first * accessor.Stride, scratch.AsSpan(0, (int)bytes));
        return scratch;
    }

    private void ReadExactly(long offset, Span<byte> destination)
    {
        var total = 0;
        while (total < destination.Length)
        {
            var read = RandomAccess.Read(_handle, destination[total..], offset + total);
            if (read <= 0)
            {
                throw new GlbFormatException("Fine del file inattesa durante la lettura.");
            }

            total += read;
        }
    }

    private static void DecodePositions(PrimitiveSource primitive, byte[] data, int count, float[] output)
    {
        var accessor = primitive.Position;
        if (accessor.Stride == 12)
        {
            MemoryMarshal.Cast<byte, float>(data.AsSpan(0, count * 12)).CopyTo(output);
        }
        else
        {
            for (var k = 0; k < count; k++)
            {
                var source = data.AsSpan(k * accessor.Stride, 12);
                output[k * 3] = BinaryPrimitives.ReadSingleLittleEndian(source);
                output[k * 3 + 1] = BinaryPrimitives.ReadSingleLittleEndian(source[4..]);
                output[k * 3 + 2] = BinaryPrimitives.ReadSingleLittleEndian(source[8..]);
            }
        }

        if (!primitive.Transform.IsIdentity)
        {
            var t = primitive.Transform;
            for (var k = 0; k < count; k++)
            {
                var q = t.Apply(new Vec3d(output[k * 3], output[k * 3 + 1], output[k * 3 + 2]));
                output[k * 3] = (float)q.X;
                output[k * 3 + 1] = (float)q.Y;
                output[k * 3 + 2] = (float)q.Z;
            }
        }
    }

    private static void DecodeColors(AccessorSource accessor, byte[] data, int count, float[] output)
    {
        for (var k = 0; k < count; k++)
        {
            var source = data.AsSpan(k * accessor.Stride, accessor.ElementSize);
            for (var c = 0; c < 3; c++)
            {
                output[k * 3 + c] = accessor.ComponentType switch
                {
                    ComponentFloat => BinaryPrimitives.ReadSingleLittleEndian(source[(c * 4)..]),
                    ComponentUnsignedByte => source[c] / 255f,
                    _ => BinaryPrimitives.ReadUInt16LittleEndian(source[(c * 2)..]) / 65535f,
                };
            }
        }
    }

    private void DecodeIndices(PrimitiveSource primitive, byte[] data, int values, int[] output)
    {
        var accessor = primitive.Index!;
        var vertexBase = primitive.VertexBase;
        var limit = primitive.VertexCount;
        if (accessor.ComponentType == ComponentUnsignedInt && accessor.Stride == 4)
        {
            var raw = MemoryMarshal.Cast<byte, uint>(data.AsSpan(0, values * 4));
            for (var k = 0; k < values; k++)
            {
                var local = raw[k];
                if (local >= limit)
                {
                    throw new GlbFormatException($"Indice di vertice {local} fuori intervallo (vertici della primitiva: {limit}).");
                }

                output[k] = (int)(vertexBase + local);
            }

            return;
        }

        for (var k = 0; k < values; k++)
        {
            var source = data.AsSpan(k * accessor.Stride, accessor.ElementSize);
            long local = accessor.ComponentType switch
            {
                ComponentUnsignedInt => BinaryPrimitives.ReadUInt32LittleEndian(source),
                ComponentUnsignedShort => BinaryPrimitives.ReadUInt16LittleEndian(source),
                _ => source[0],
            };
            if (local >= limit)
            {
                throw new GlbFormatException($"Indice di vertice {local} fuori intervallo (vertici della primitiva: {limit}).");
            }

            output[k] = (int)(vertexBase + local);
        }
    }

    private sealed record AccessorSource(
        long Offset,
        long Count,
        int Stride,
        int ElementSize,
        int ComponentType,
        int Components,
        bool Normalized,
        double[]? Min,
        double[]? Max);

    private sealed record PrimitiveSource(
        long VertexBase,
        long VertexCount,
        Affine3d Transform,
        AccessorSource Position,
        AccessorSource? Color,
        AccessorSource? Index);
}
