using System.Globalization;
using System.Numerics;
using System.Runtime.InteropServices;
using System.Text.RegularExpressions;
using HoldsSplitter.Core.Geometry;
using HoldsSplitter.Core.Holds;
using HoldsSplitter.Core.Ply;
using HoldsSplitter.Core.Raster;
using HoldsSplitter.Core.Reconstruction;
using HoldsSplitter.Core.Regions;
using SharpGLTF.Schema2;

namespace HoldsSplitter.Core.Export;

/// <summary>
/// Voce di <c>export.json</c>: corrispondenza tra presa e cartella creata.
/// </summary>
public sealed class ExportEntry
{
    /// <summary>Identificativo della presa (regione).</summary>
    public int HoldId { get; set; }

    /// <summary>Nome della presa.</summary>
    public string Name { get; set; } = string.Empty;

    /// <summary>Numero della cartella <c>Hold&lt;n&gt;</c>.</summary>
    public int Number { get; set; }

    /// <summary>Percorso della cartella creata.</summary>
    public string Folder { get; set; } = string.Empty;

    /// <summary>Triangoli esportati.</summary>
    public int Triangles { get; set; }

    /// <summary>Colore del materiale (lineare).</summary>
    public double[] BaseColorLinear { get; set; } = [];

    /// <summary>Ingombro in metri: x, y, z.</summary>
    public double[] SizeMeters { get; set; } = [];

    /// <summary>Data e ora (UTC).</summary>
    public DateTimeOffset ExportedAt { get; set; }

    /// <summary>Nome del file di anteprima copiato (<c>PREV_hold&lt;n&gt;.png</c>), oppure <c>null</c> se mancava.</summary>
    public string? Preview { get; set; }

    /// <summary>Avvisi della verifica finale.</summary>
    public List<string> Warnings { get; set; } = [];
}

/// <summary>
/// Contenuto di <c>export.json</c> nella sessione.
/// </summary>
public sealed class ExportDocument
{
    /// <summary>Versione dello schema.</summary>
    public int SchemaVersion { get; set; } = 1;

    /// <summary>Esportazioni eseguite, in ordine.</summary>
    public List<ExportEntry> Entries { get; set; } = [];
}

/// <summary>
/// Esito di un export.
/// </summary>
/// <param name="Exported">Prese esportate.</param>
/// <param name="Skipped">Prese saltate, con il motivo.</param>
public sealed record ExportResult(IReadOnlyList<ExportEntry> Exported, IReadOnlyList<string> Skipped);

/// <summary>
/// Export delle prese nel formato del §5.3 (cartelle <c>Hold&lt;n&gt;</c>), con materiale unico (§6.10, fase 1).
/// </summary>
public static partial class HoldExporter
{
    /// <summary>Messaggio di fine export (§6.10).</summary>
    public const string RestartMessage =
        "Riavvia il backend dell'applicazione principale: i collider delle nuove prese vengono generati solo all'avvio.";

    /// <summary>Rugosità del materiale a finitura unica.</summary>
    public const float GripRoughness = 0.9f;

    /// <summary>
    /// Esporta le prese valide della sessione (e quelle da rivedere se <paramref name="includeToReview"/>) in <paramref name="targetDirectory"/>.
    /// </summary>
    public static ExportResult Export(
        string sessionDirectory,
        RegionsDocument regions,
        string targetDirectory,
        bool includeToReview = false,
        int maxTriangles = 30_000,
        IProgress<PipelineProgress>? progress = null,
        CancellationToken cancellationToken = default)
    {
        targetDirectory = Path.GetFullPath(targetDirectory);
        Directory.CreateDirectory(targetDirectory);
        var exported = new List<ExportEntry>();
        var skipped = new List<string>();
        var candidates = new List<(int Id, HoldDocument Hold, string Directory)>();
        foreach (var region in regions.Regions)
        {
            var directory = Path.Combine(sessionDirectory, "holds", region.Id.ToString(CultureInfo.InvariantCulture));
            var hold = JsonFiles.ReadIfExists<HoldDocument>(Path.Combine(directory, HoldDocument.FileNames.Hold));
            if (hold is null)
            {
                skipped.Add($"{region.Id}: non estratta");
                continue;
            }

            if (hold.MaskFingerprint != region.Fingerprint)
            {
                skipped.Add($"{region.Id}: estrazione non aggiornata");
                continue;
            }

            var accepted = hold.Status == HoldStatus.Valid || (includeToReview && hold.Status == HoldStatus.ToReview);
            if (!accepted)
            {
                skipped.Add($"{region.Id}: stato '{HoldReconstructor.DescribeStatus(hold.Status)}'");
                continue;
            }

            if (!File.Exists(Path.Combine(directory, HoldDocument.FileNames.Recon)))
            {
                skipped.Add($"{region.Id}: recon.ply assente");
                continue;
            }

            candidates.Add((region.Id, hold, directory));
        }

        var exportPath = Path.Combine(sessionDirectory, "export.json");
        var document = JsonFiles.ReadIfExists<ExportDocument>(exportPath) ?? new ExportDocument();
        var index = 0;
        foreach (var (id, hold, directory) in candidates)
        {
            cancellationToken.ThrowIfCancellationRequested();
            index++;
            progress.Report("export", (double)(index - 1) / candidates.Count, $"Esportazione della presa {id}");
            var mesh = PlyReader.Read(Path.Combine(directory, HoldDocument.FileNames.Recon));
            var metrics = JsonFiles.ReadIfExists<ReconstructionMetrics>(Path.Combine(directory, HoldDocument.FileNames.Metrics));
            var color = metrics?.MeanColorLinear is { Length: 3 } linear
                ? new Vector4((float)linear[0], (float)linear[1], (float)linear[2], 1)
                : new Vector4(
                    ColorSpace.SrgbByteToLinear((byte)hold.MeanColorSrgb[0]),
                    ColorSpace.SrgbByteToLinear((byte)hold.MeanColorSrgb[1]),
                    ColorSpace.SrgbByteToLinear((byte)hold.MeanColorSrgb[2]),
                    1);

            // Scrittura in sessione, verifica, poi copia in una cartella nuova della destinazione.
            var staging = Path.Combine(directory, "export.glb");
            WriteGlb(staging, mesh, color, hold.Name);
            var (errors, warnings, size, triangles) = Verify(staging, maxTriangles);
            if (errors.Count > 0)
            {
                skipped.Add($"{id}: verifica del GLB fallita ({string.Join("; ", errors)})");
                continue;
            }

            var number = NextHoldNumber(targetDirectory);
            var folder = Path.Combine(targetDirectory, $"Hold{number}");
            if (Directory.Exists(folder) || File.Exists(folder))
            {
                throw new IOException($"La cartella {folder} esiste già: l'export non sovrascrive.");
            }

            Directory.CreateDirectory(folder);
            File.Copy(staging, Path.Combine(folder, $"hold{number}.glb"), overwrite: false);
            File.Delete(staging);

            // Anteprima generata dal browser (§6.10): solo se corrisponde alla ricostruzione esportata.
            string? previewName = null;
            if (hold.HasCurrentPreview(directory))
            {
                previewName = $"PREV_hold{number}.png";
                File.Copy(Path.Combine(directory, HoldDocument.FileNames.Preview), Path.Combine(folder, previewName), overwrite: false);
            }
            else
            {
                warnings.Add("anteprima assente: l'applicazione mostrerà la presa senza immagine");
            }

            var entry = new ExportEntry
            {
                HoldId = id,
                Name = hold.Name,
                Number = number,
                Folder = folder,
                Triangles = triangles,
                BaseColorLinear = [color.X, color.Y, color.Z],
                SizeMeters = size,
                ExportedAt = DateTimeOffset.UtcNow,
                Preview = previewName,
                Warnings = warnings,
            };
            exported.Add(entry);
            document.Entries.Add(entry);
            JsonFiles.WriteAtomic(exportPath, document);
        }

        progress.Report("export", 1, $"Esportate {exported.Count} prese");
        return new ExportResult(exported, skipped);
    }

    /// <summary>
    /// Numero successivo al più alto tra le cartelle <c>Hold&lt;n&gt;</c> già presenti.
    /// </summary>
    public static int NextHoldNumber(string targetDirectory)
    {
        var max = 0;
        if (Directory.Exists(targetDirectory))
        {
            foreach (var directory in Directory.GetDirectories(targetDirectory))
            {
                var match = HoldFolderName().Match(Path.GetFileName(directory));
                if (match.Success && int.TryParse(match.Groups[1].Value, NumberStyles.None, CultureInfo.InvariantCulture, out var number))
                {
                    max = Math.Max(max, number);
                }
            }
        }

        return max + 1;
    }

    /// <summary>
    /// Scrive il GLB della presa: millimetri convertiti in metri, normali per vertice, <c>COLOR_0</c> bianco,
    /// un materiale con il colore medio lineare, <c>metallicFactor</c> 0 e <c>roughnessFactor</c> 0,9.
    /// </summary>
    public static void WriteGlb(string path, PlyMesh mesh, Vector4 baseColorLinear, string name)
    {
        var colors = new float[mesh.VertexCount * 4];
        Array.Fill(colors, 1f);
        BuildModel(mesh, colors, baseColorLinear, string.IsNullOrWhiteSpace(name) ? "hold" : name, "grip", null).SaveGLB(path);
    }

    /// <summary>
    /// Scrive il modello del visualizzatore (<c>view.glb</c>): stessa geometria e stesso riferimento del GLB esportato
    /// (metri, base su Z = 0, +Z fuori dalla parete, nessuna trasformazione sul nodo, vedi <see cref="HoldViewFrame"/>),
    /// con i colori di scansione in <c>COLOR_0</c> (lineari), materiale bianco e, se presente in <c>recon.ply</c>,
    /// l'attributo <c>_RECONSTRUCTED</c> (1 sui vertici inventati dal riempimento).
    /// </summary>
    public static void WriteViewGlb(string path, PlyMesh mesh)
    {
        var count = mesh.VertexCount;
        var colors = new float[count * 4];
        for (var v = 0; v < count; v++)
        {
            for (var c = 0; c < 3; c++)
            {
                colors[v * 4 + c] = mesh.Colors is { } srgb ? ColorSpace.SrgbByteToLinear(srgb[v * 3 + c]) : 0.6f;
            }

            colors[v * 4 + 3] = 1f;
        }

        float[]? reconstructed = null;
        if (mesh.ExtraByteProperties.TryGetValue("reconstructed", out var flags) && flags.Length == count)
        {
            reconstructed = flags.Select(flag => flag != 0 ? 1f : 0f).ToArray();
        }

        var temporary = $"{path}.{Guid.NewGuid():N}.tmp";
        try
        {
            BuildModel(mesh, colors, Vector4.One, "view", "scansione", reconstructed).SaveGLB(temporary);
            SafeFile.Replace(temporary, path);
        }
        finally
        {
            SafeFile.TryDelete(temporary);
        }
    }

    private static ModelRoot BuildModel(PlyMesh mesh, float[] colors, Vector4 baseColorLinear, string name, string materialName, float[]? reconstructed)
    {
        var count = mesh.VertexCount;
        var positions = new float[count * 3];
        for (var k = 0; k < positions.Length; k++)
        {
            positions[k] = (float)(mesh.Positions[k] * HoldViewFrame.MetersPerMillimeter);
        }

        var normals = MeshChecks.VertexNormals(positions, mesh.Triangles);
        var indices = mesh.Triangles.Select(index => (uint)index).ToArray();

        var model = ModelRoot.CreateModel();
        model.Asset.Generator = "HoldsSplitter";
        var material = model.CreateMaterial(materialName);
        material.InitializePBRMetallicRoughness();
        var baseColor = material.FindChannel("BaseColor")!.Value;
        baseColor.Color = baseColorLinear;
        var metallicRoughness = material.FindChannel("MetallicRoughness")!.Value;
        metallicRoughness.SetFactor("MetallicFactor", 0f);
        metallicRoughness.SetFactor("RoughnessFactor", GripRoughness);

        var gltfMesh = model.CreateMesh(name);
        var primitive = gltfMesh.CreatePrimitive();
        primitive.DrawPrimitiveType = PrimitiveType.TRIANGLES;
        primitive.SetVertexAccessor("POSITION", CreateVertexAccessor(model, positions, count, DimensionType.VEC3));
        primitive.SetVertexAccessor("NORMAL", CreateVertexAccessor(model, normals, count, DimensionType.VEC3));
        primitive.SetVertexAccessor("COLOR_0", CreateVertexAccessor(model, colors, count, DimensionType.VEC4));
        if (reconstructed is not null)
        {
            primitive.SetVertexAccessor("_RECONSTRUCTED", CreateVertexAccessor(model, reconstructed, count, DimensionType.SCALAR));
        }

        var indexView = model.UseBufferView(MemoryMarshal.AsBytes(indices.AsSpan()).ToArray(), 0, null, 0, BufferMode.ELEMENT_ARRAY_BUFFER);
        var indexAccessor = model.CreateAccessor("indices");
        indexAccessor.SetIndexData(indexView, 0, indices.Length, IndexEncodingType.UNSIGNED_INT);
        primitive.SetIndexAccessor(indexAccessor);
        primitive.Material = material;
        model.UseScene("scene").CreateNode("hold").Mesh = gltfMesh;
        return model;
    }

    /// <summary>
    /// Verifica finale rileggendo il GLB: mesh chiusa, quota minima 0, unità plausibili (ingombro tra 1 cm e 3 m), triangoli.
    /// </summary>
    /// <returns>Errori bloccanti, avvisi, ingombro in metri e numero di triangoli.</returns>
    public static (List<string> Errors, List<string> Warnings, double[] SizeMeters, int Triangles) Verify(string path, int maxTriangles)
    {
        var errors = new List<string>();
        var warnings = new List<string>();
        var model = ModelRoot.Load(path);
        var positions = new List<float>();
        var triangles = new List<int>();
        foreach (var node in model.LogicalNodes.Where(node => node.Mesh is not null))
        {
            if (node.LocalMatrix != Matrix4x4.Identity)
            {
                errors.Add("il nodo ha una trasformazione");
            }

            foreach (var primitive in node.Mesh!.Primitives)
            {
                var offset = positions.Count / 3;
                foreach (var p in primitive.GetVertexAccessor("POSITION")!.AsVector3Array())
                {
                    positions.Add(p.X);
                    positions.Add(p.Y);
                    positions.Add(p.Z);
                }

                triangles.AddRange(primitive.GetIndices().Select(index => (int)index + offset));
            }
        }

        var triangleCount = triangles.Count / 3;
        if (positions.Count == 0 || triangleCount == 0)
        {
            errors.Add("mesh vuota");
            return (errors, warnings, [0, 0, 0], 0);
        }

        // La chiusura si verifica sui vertici fusi per posizione: le primitive possono duplicare i vertici di confine.
        var welded = WeldByPosition(positions, triangles);
        if (!MeshChecks.IsClosedAndConsistent(welded))
        {
            errors.Add("mesh non chiusa o con orientamento incoerente");
        }

        if (MeshChecks.SignedVolume(positions, triangles) <= 0)
        {
            errors.Add("volume non positivo (normali verso l'interno)");
        }

        var min = new[] { float.MaxValue, float.MaxValue, float.MaxValue };
        var max = new[] { float.MinValue, float.MinValue, float.MinValue };
        for (var k = 0; k < positions.Count; k += 3)
        {
            for (var c = 0; c < 3; c++)
            {
                min[c] = Math.Min(min[c], positions[k + c]);
                max[c] = Math.Max(max[c], positions[k + c]);
            }
        }

        if (Math.Abs(min[2]) > 1e-6)
        {
            errors.Add(string.Format(ItalianNumbers.Format, "quota minima {0:0.######} m invece di 0", min[2]));
        }

        var size = new double[] { max[0] - min[0], max[1] - min[1], max[2] - min[2] };
        var largest = size.Max();
        if (largest < 0.01 || largest > 3)
        {
            errors.Add(string.Format(ItalianNumbers.Format, "ingombro {0:0.###} m non plausibile (atteso tra 1 cm e 3 m)", largest));
        }

        if (triangleCount > maxTriangles)
        {
            errors.Add($"{triangleCount} triangoli, oltre il massimo di {maxTriangles}");
        }
        else if (triangleCount < 15_000)
        {
            warnings.Add($"{triangleCount} triangoli, sotto i 15.000 indicati dal formato");
        }

        return (errors, warnings, size.Select(value => Math.Round(value, 5)).ToArray(), triangleCount);
    }

    private static int[] WeldByPosition(List<float> positions, List<int> triangles)
    {
        var map = new Dictionary<(float, float, float), int>();
        var remap = new int[positions.Count / 3];
        for (var v = 0; v < remap.Length; v++)
        {
            var key = (positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]);
            if (!map.TryGetValue(key, out var index))
            {
                index = map.Count;
                map[key] = index;
            }

            remap[v] = index;
        }

        return triangles.Select(index => remap[index]).ToArray();
    }

    private static Accessor CreateVertexAccessor(ModelRoot model, float[] data, int count, DimensionType dimension)
    {
        var view = model.UseBufferView(MemoryMarshal.AsBytes(data.AsSpan()).ToArray(), 0, null, 0, BufferMode.ARRAY_BUFFER);
        var accessor = model.CreateAccessor();
        accessor.SetVertexData(view, 0, count, dimension, EncodingType.FLOAT, false);
        return accessor;
    }

    [GeneratedRegex(@"\AHold([0-9]+)\z", RegexOptions.CultureInvariant)]
    private static partial Regex HoldFolderName();
}
