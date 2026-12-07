using System.Buffers.Binary;
using System.Globalization;
using System.Text;

namespace HoldsSplitter.Core.Ply;

/// <summary>
/// Mesh triangolare letta da un file PLY: posizioni, colori facoltativi e facce.
/// </summary>
public sealed class PlyMesh
{
    /// <summary>Posizioni x, y, z (float32).</summary>
    public required float[] Positions { get; init; }

    /// <summary>Colori r, g, b sRGB 0–255, oppure <c>null</c>.</summary>
    public byte[]? Colors { get; init; }

    /// <summary>Proprietà di vertice aggiuntive di tipo byte (ad esempio <c>reconstructed</c>).</summary>
    public Dictionary<string, byte[]> ExtraByteProperties { get; init; } = new(StringComparer.Ordinal);

    /// <summary>Indici dei triangoli, tre per faccia.</summary>
    public required int[] Triangles { get; init; }

    /// <summary>Numero di vertici.</summary>
    public int VertexCount => Positions.Length / 3;

    /// <summary>Numero di triangoli.</summary>
    public int TriangleCount => Triangles.Length / 3;
}

/// <summary>
/// Lettore PLY binario little-endian (e ASCII per i file piccoli). Accetta posizioni float32 e float64,
/// colori uint8 o float, facce con liste di qualsiasi tipo intero; i poligoni con più di tre vertici vengono divisi a ventaglio.
/// </summary>
public static class PlyReader
{
    /// <summary>Legge un file PLY.</summary>
    public static PlyMesh Read(string path)
    {
        using var stream = new BufferedStream(File.OpenRead(path), 1 << 16);
        return Read(stream, path);
    }

    /// <summary>Legge un PLY da un flusso.</summary>
    public static PlyMesh Read(Stream stream, string name = "PLY")
    {
        var header = ReadHeader(stream, name);
        var vertex = header.Elements.FirstOrDefault(element => element.Name == "vertex")
            ?? throw new InvalidDataException($"{name}: elemento 'vertex' assente.");
        var positions = new float[checked(vertex.Count * 3)];
        byte[]? colors = HasColor(vertex) ? new byte[vertex.Count * 3] : null;
        var extras = vertex.Properties
            .Where(property => !property.IsList && property.Type is "uchar" or "uint8" && property.Name is not ("red" or "green" or "blue" or "alpha"))
            .ToDictionary(property => property.Name, _ => new byte[vertex.Count], StringComparer.Ordinal);
        var triangles = new List<int>();
        var polygonBuffer = new int[16];

        foreach (var element in header.Elements)
        {
            for (var row = 0; row < element.Count; row++)
            {
                if (element.Name == "vertex")
                {
                    foreach (var property in element.Properties)
                    {
                        var value = ReadValue(stream, header.Ascii, property.Type, name);
                        switch (property.Name)
                        {
                            case "x":
                                positions[row * 3] = (float)value;
                                break;
                            case "y":
                                positions[row * 3 + 1] = (float)value;
                                break;
                            case "z":
                                positions[row * 3 + 2] = (float)value;
                                break;
                            case "red" or "green" or "blue" when colors is not null:
                                var channel = property.Name == "red" ? 0 : property.Name == "green" ? 1 : 2;
                                colors[row * 3 + channel] = property.Type is "float" or "float32" or "double" or "float64"
                                    ? (byte)Math.Clamp(Math.Round(value * 255), 0, 255)
                                    : (byte)Math.Clamp(value, 0, 255);
                                break;
                            default:
                                if (extras.TryGetValue(property.Name, out var extra))
                                {
                                    extra[row] = (byte)value;
                                }

                                break;
                        }
                    }
                }
                else if (element.Name == "face")
                {
                    foreach (var property in element.Properties)
                    {
                        if (!property.IsList)
                        {
                            ReadValue(stream, header.Ascii, property.Type, name);
                            continue;
                        }

                        var count = (int)ReadValue(stream, header.Ascii, property.CountType!, name);
                        if (polygonBuffer.Length < count)
                        {
                            polygonBuffer = new int[count];
                        }

                        var polygon = polygonBuffer;
                        for (var k = 0; k < count; k++)
                        {
                            polygon[k] = (int)ReadValue(stream, header.Ascii, property.Type, name);
                        }

                        if (property.Name is "vertex_indices" or "vertex_index")
                        {
                            for (var k = 1; k + 1 < count; k++)
                            {
                                triangles.Add(polygon[0]);
                                triangles.Add(polygon[k]);
                                triangles.Add(polygon[k + 1]);
                            }
                        }
                    }
                }
                else
                {
                    foreach (var property in element.Properties)
                    {
                        if (property.IsList)
                        {
                            var count = (int)ReadValue(stream, header.Ascii, property.CountType!, name);
                            for (var k = 0; k < count; k++)
                            {
                                ReadValue(stream, header.Ascii, property.Type, name);
                            }
                        }
                        else
                        {
                            ReadValue(stream, header.Ascii, property.Type, name);
                        }
                    }
                }
            }
        }

        var result = triangles.ToArray();
        foreach (var index in result)
        {
            if ((uint)index >= (uint)vertex.Count)
            {
                throw new InvalidDataException($"{name}: indice di vertice {index} fuori intervallo.");
            }
        }

        return new PlyMesh { Positions = positions, Colors = colors, Triangles = result, ExtraByteProperties = extras };
    }

    private static bool HasColor(PlyElement vertex) =>
        vertex.Properties.Any(property => property.Name == "red") &&
        vertex.Properties.Any(property => property.Name == "green") &&
        vertex.Properties.Any(property => property.Name == "blue");

    private static PlyHeader ReadHeader(Stream stream, string name)
    {
        var lines = new List<string>();
        var line = new StringBuilder();
        while (true)
        {
            var value = stream.ReadByte();
            if (value < 0)
            {
                throw new InvalidDataException($"{name}: intestazione PLY incompleta.");
            }

            if (value == '\n')
            {
                var text = line.ToString().TrimEnd('\r');
                lines.Add(text);
                line.Clear();
                if (text == "end_header")
                {
                    break;
                }

                if (lines.Count > 10_000)
                {
                    throw new InvalidDataException($"{name}: intestazione PLY troppo lunga.");
                }
            }
            else
            {
                line.Append((char)value);
            }
        }

        if (lines.Count == 0 || lines[0] != "ply")
        {
            throw new InvalidDataException($"{name}: non è un file PLY.");
        }

        var ascii = false;
        var elements = new List<PlyElement>();
        foreach (var text in lines.Skip(1))
        {
            var parts = text.Split(' ', StringSplitOptions.RemoveEmptyEntries);
            if (parts.Length == 0 || parts[0] is "comment" or "obj_info" or "end_header")
            {
                continue;
            }

            switch (parts[0])
            {
                case "format":
                    ascii = parts[1] switch
                    {
                        "ascii" => true,
                        "binary_little_endian" => false,
                        _ => throw new InvalidDataException($"{name}: formato PLY '{parts[1]}' non supportato."),
                    };
                    break;
                case "element":
                    elements.Add(new PlyElement(parts[1], int.Parse(parts[2], CultureInfo.InvariantCulture)));
                    break;
                case "property" when elements.Count > 0:
                    elements[^1].Properties.Add(parts[1] == "list"
                        ? new PlyProperty(parts[4], parts[3], parts[2])
                        : new PlyProperty(parts[2], parts[1], null));
                    break;
                default:
                    throw new InvalidDataException($"{name}: riga di intestazione non riconosciuta: {text}");
            }
        }

        return new PlyHeader(ascii, elements);
    }

    private static double ReadValue(Stream stream, bool ascii, string type, string name)
    {
        if (ascii)
        {
            return ReadAsciiToken(stream, name);
        }

        Span<byte> buffer = stackalloc byte[8];
        var size = type switch
        {
            "char" or "int8" or "uchar" or "uint8" => 1,
            "short" or "int16" or "ushort" or "uint16" => 2,
            "int" or "int32" or "uint" or "uint32" or "float" or "float32" => 4,
            "double" or "float64" => 8,
            _ => throw new InvalidDataException($"{name}: tipo PLY '{type}' non supportato."),
        };
        stream.ReadExactly(buffer[..size]);
        return type switch
        {
            "char" or "int8" => (sbyte)buffer[0],
            "uchar" or "uint8" => buffer[0],
            "short" or "int16" => BinaryPrimitives.ReadInt16LittleEndian(buffer),
            "ushort" or "uint16" => BinaryPrimitives.ReadUInt16LittleEndian(buffer),
            "int" or "int32" => BinaryPrimitives.ReadInt32LittleEndian(buffer),
            "uint" or "uint32" => BinaryPrimitives.ReadUInt32LittleEndian(buffer),
            "float" or "float32" => BinaryPrimitives.ReadSingleLittleEndian(buffer),
            _ => BinaryPrimitives.ReadDoubleLittleEndian(buffer),
        };
    }

    private static double ReadAsciiToken(Stream stream, string name)
    {
        var token = new StringBuilder();
        while (true)
        {
            var value = stream.ReadByte();
            if (value < 0)
            {
                if (token.Length > 0)
                {
                    break;
                }

                throw new InvalidDataException($"{name}: fine del file PLY inattesa.");
            }

            if (char.IsWhiteSpace((char)value))
            {
                if (token.Length > 0)
                {
                    break;
                }

                continue;
            }

            token.Append((char)value);
        }

        return double.Parse(token.ToString(), NumberStyles.Float, CultureInfo.InvariantCulture);
    }

    private sealed record PlyHeader(bool Ascii, List<PlyElement> Elements);

    private sealed record PlyElement(string Name, int Count)
    {
        public List<PlyProperty> Properties { get; } = [];
    }

    private sealed record PlyProperty(string Name, string Type, string? CountType)
    {
        public bool IsList => CountType is not null;
    }
}
