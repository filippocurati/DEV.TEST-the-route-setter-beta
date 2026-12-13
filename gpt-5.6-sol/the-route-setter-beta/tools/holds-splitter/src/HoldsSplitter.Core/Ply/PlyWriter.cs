using System.Buffers.Binary;
using System.Text;

namespace HoldsSplitter.Core.Ply;

/// <summary>
/// Scrittura di file PLY binari little-endian nel formato di <c>raw.ply</c>:
/// vertici con posizione float32 e colore uint8, facce con lista uchar/int.
/// </summary>
public static class PlyWriter
{
    /// <summary>Dimensione in byte di un vertice nel formato di <c>raw.ply</c>.</summary>
    public const int VertexBytes = 15;

    /// <summary>Dimensione in byte di una faccia triangolare.</summary>
    public const int FaceBytes = 13;

    /// <summary>Scrive l'intestazione.</summary>
    public static void WriteHeader(Stream stream, int vertexCount, int faceCount, string? comment = null)
    {
        var header = new StringBuilder();
        header.Append("ply\nformat binary_little_endian 1.0\n");
        if (comment is not null)
        {
            header.Append("comment ").Append(comment.Replace('\n', ' ')).Append('\n');
        }

        header.Append("element vertex ").Append(vertexCount).Append('\n');
        header.Append("property float x\nproperty float y\nproperty float z\n");
        header.Append("property uchar red\nproperty uchar green\nproperty uchar blue\n");
        header.Append("element face ").Append(faceCount).Append('\n');
        header.Append("property list uchar int vertex_indices\nend_header\n");
        stream.Write(Encoding.ASCII.GetBytes(header.ToString()));
    }

    /// <summary>Codifica un vertice in <paramref name="destination"/> (15 byte).</summary>
    public static void EncodeVertex(Span<byte> destination, float x, float y, float z, byte r, byte g, byte b)
    {
        BinaryPrimitives.WriteSingleLittleEndian(destination, x);
        BinaryPrimitives.WriteSingleLittleEndian(destination[4..], y);
        BinaryPrimitives.WriteSingleLittleEndian(destination[8..], z);
        destination[12] = r;
        destination[13] = g;
        destination[14] = b;
    }

    /// <summary>Codifica una faccia triangolare in <paramref name="destination"/> (13 byte).</summary>
    public static void EncodeFace(Span<byte> destination, int a, int b, int c)
    {
        destination[0] = 3;
        BinaryPrimitives.WriteInt32LittleEndian(destination[1..], a);
        BinaryPrimitives.WriteInt32LittleEndian(destination[5..], b);
        BinaryPrimitives.WriteInt32LittleEndian(destination[9..], c);
    }

    /// <summary>
    /// Scrive una mesh completa. Le proprietà di vertice aggiuntive (<see cref="PlyMesh.ExtraByteProperties"/>, ad esempio
    /// <c>reconstructed</c> come in <c>recon.ply</c>) vengono scritte come <c>uchar</c> dopo il colore.
    /// </summary>
    public static void Write(string path, PlyMesh mesh, string? comment = null)
    {
        using var stream = new BufferedStream(new FileStream(path, FileMode.Create, FileAccess.Write, FileShare.None), 1 << 16);
        var extras = mesh.ExtraByteProperties.Where(pair => pair.Value.Length == mesh.VertexCount).OrderBy(pair => pair.Key, StringComparer.Ordinal).ToList();
        if (extras.Count == 0)
        {
            WriteHeader(stream, mesh.VertexCount, mesh.TriangleCount, comment);
        }
        else
        {
            var header = new StringBuilder();
            header.Append("ply\nformat binary_little_endian 1.0\n");
            if (comment is not null)
            {
                header.Append("comment ").Append(comment.Replace('\n', ' ')).Append('\n');
            }

            header.Append("element vertex ").Append(mesh.VertexCount).Append('\n');
            header.Append("property float x\nproperty float y\nproperty float z\n");
            header.Append("property uchar red\nproperty uchar green\nproperty uchar blue\n");
            foreach (var (name, _) in extras)
            {
                header.Append("property uchar ").Append(name).Append('\n');
            }

            header.Append("element face ").Append(mesh.TriangleCount).Append('\n');
            header.Append("property list uchar int vertex_indices\nend_header\n");
            stream.Write(Encoding.ASCII.GetBytes(header.ToString()));
        }

        Span<byte> vertex = stackalloc byte[VertexBytes];
        for (var v = 0; v < mesh.VertexCount; v++)
        {
            var colors = mesh.Colors;
            EncodeVertex(
                vertex,
                mesh.Positions[v * 3], mesh.Positions[v * 3 + 1], mesh.Positions[v * 3 + 2],
                colors?[v * 3] ?? 200, colors?[v * 3 + 1] ?? 200, colors?[v * 3 + 2] ?? 200);
            stream.Write(vertex);
            foreach (var (_, values) in extras)
            {
                stream.WriteByte(values[v]);
            }
        }

        Span<byte> face = stackalloc byte[FaceBytes];
        for (var t = 0; t < mesh.TriangleCount; t++)
        {
            EncodeFace(face, mesh.Triangles[t * 3], mesh.Triangles[t * 3 + 1], mesh.Triangles[t * 3 + 2]);
            stream.Write(face);
        }
    }
}
