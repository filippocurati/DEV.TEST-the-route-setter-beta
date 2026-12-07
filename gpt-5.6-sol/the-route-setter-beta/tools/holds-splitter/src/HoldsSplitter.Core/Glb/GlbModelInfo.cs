namespace HoldsSplitter.Core.Glb;

/// <summary>
/// Riepilogo di un file GLB ricavato dall'intestazione e dal blocco JSON, senza leggere i dati binari.
/// </summary>
public sealed record GlbModelInfo
{
    /// <summary>Percorso completo del file.</summary>
    public required string Path { get; init; }

    /// <summary>Dimensione del file in byte.</summary>
    public required long FileSizeBytes { get; init; }

    /// <summary>Lunghezza del blocco binario in byte (può superare i 2 GB).</summary>
    public required long BinaryChunkBytes { get; init; }

    /// <summary>Generatore dichiarato in <c>asset.generator</c>, se presente.</summary>
    public string? Generator { get; init; }

    /// <summary>Numero totale di vertici, sommando tutte le primitive.</summary>
    public required long VertexCount { get; init; }

    /// <summary>Numero totale di triangoli.</summary>
    public required long TriangleCount { get; init; }

    /// <summary>Numero di mesh referenziate dai nodi della scena.</summary>
    public required int MeshCount { get; init; }

    /// <summary>Numero di primitive lette.</summary>
    public required int PrimitiveCount { get; init; }

    /// <summary>Minimo dell'ingombro nel riferimento del file, dagli accessor (null se non disponibile).</summary>
    public double[]? BoundsMin { get; init; }

    /// <summary>Massimo dell'ingombro nel riferimento del file, dagli accessor (null se non disponibile).</summary>
    public double[]? BoundsMax { get; init; }

    /// <summary>Attributi di vertice presenti nella prima primitiva.</summary>
    public required IReadOnlyList<string> Attributes { get; init; }

    /// <summary>Vero se tutte le primitive hanno <c>COLOR_0</c>.</summary>
    public required bool HasVertexColor { get; init; }

    /// <summary>Formato di <c>COLOR_0</c> (ad esempio <c>FLOAT VEC3</c>), se presente.</summary>
    public string? ColorFormat { get; init; }

    /// <summary>Tipo di indici delle primitive (<c>UNSIGNED_INT</c>, <c>UNSIGNED_SHORT</c>…).</summary>
    public required IReadOnlyList<string> IndexTypes { get; init; }

    /// <summary>Tipo di texture: <c>nessuna</c>, <c>incorporata</c>, <c>esterna</c>.</summary>
    public required string TextureKind { get; init; }

    /// <summary>Descrizione delle immagini (tipo MIME, dimensione o percorso).</summary>
    public required IReadOnlyList<string> TextureDetails { get; init; }

    /// <summary>Vero se almeno un nodo ha una trasformazione diversa dall'identità.</summary>
    public required bool HasNodeTransform { get; init; }
}
