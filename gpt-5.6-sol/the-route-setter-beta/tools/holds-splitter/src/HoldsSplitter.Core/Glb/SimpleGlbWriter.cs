using System.Buffers.Binary;
using System.Text;
using System.Text.Json.Nodes;

namespace HoldsSplitter.Core.Glb;

/// <summary>
/// Scrittore GLB minimale: dato il JSON glTF e il contenuto del blocco binario, compone il file
/// con gli allineamenti richiesti. Usato per i modelli sintetici, dove serve pieno controllo del formato.
/// </summary>
public static class SimpleGlbWriter
{
    /// <summary>
    /// Scrive il file GLB.
    /// </summary>
    /// <param name="path">Percorso di destinazione.</param>
    /// <param name="json">Documento glTF; <c>buffers[0].byteLength</c> viene impostato qui.</param>
    /// <param name="binary">Contenuto del blocco binario (può essere vuoto).</param>
    public static void Write(string path, JsonObject json, ReadOnlySpan<byte> binary)
    {
        var paddedBinaryLength = (binary.Length + 3) & ~3;
        if (binary.Length > 0)
        {
            if (json["buffers"] is not JsonArray buffers || buffers.Count == 0)
            {
                json["buffers"] = new JsonArray(new JsonObject { ["byteLength"] = binary.Length });
            }
            else if (buffers[0] is JsonObject buffer && !buffer.ContainsKey("uri"))
            {
                buffer["byteLength"] = binary.Length;
            }
        }

        var jsonBytes = Encoding.UTF8.GetBytes(json.ToJsonString());
        var paddedJsonLength = (jsonBytes.Length + 3) & ~3;
        var total = 12 + 8 + paddedJsonLength + (binary.Length > 0 ? 8 + paddedBinaryLength : 0);

        using var stream = new FileStream(path, FileMode.Create, FileAccess.Write, FileShare.None, 1 << 16);
        var word = new byte[4];
        void WriteUInt32(uint value)
        {
            BinaryPrimitives.WriteUInt32LittleEndian(word, value);
            stream.Write(word);
        }

        WriteUInt32(0x46546C67);
        WriteUInt32(2);
        WriteUInt32((uint)total);
        WriteUInt32((uint)paddedJsonLength);
        WriteUInt32(0x4E4F534A);
        stream.Write(jsonBytes);
        for (var k = jsonBytes.Length; k < paddedJsonLength; k++)
        {
            stream.WriteByte(0x20);
        }

        if (binary.Length > 0)
        {
            WriteUInt32((uint)paddedBinaryLength);
            WriteUInt32(0x004E4942);
            stream.Write(binary);
            for (var k = binary.Length; k < paddedBinaryLength; k++)
            {
                stream.WriteByte(0);
            }
        }
    }
}
