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
using HoldsSplitter.Core.Zones;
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

    /// <summary>Finitura: <c>unica</c>, oppure <c>zone</c> se il GLB usa le zone grip e lucido salvate.</summary>
    public string Finish { get; set; } = HoldExporter.Finishes.Single;

    /// <summary>Materiali scritti, nell'ordine delle primitive.</summary>
    public List<ExportMaterialEntry> Materials { get; set; } = [];

    /// <summary>Passate di levigatura della zona lucida applicate (0 senza zone o senza levigatura).</summary>
    public int GlossySmoothingIterations { get; set; }

    /// <summary>Intensità della levigatura applicata (<c>normale</c> o <c>forte</c>); nulla senza levigatura.</summary>
    public string? GlossySmoothingStrength { get; set; }

    /// <summary>Livello della levigatura della presa applicata (0 = nessuna).</summary>
    public int HoldSmoothingLevel { get; set; }

    /// <summary>Scala della levigatura della presa, mm (0 = nessuna).</summary>
    public double HoldSmoothingScaleMm { get; set; }

    /// <summary>Avvisi della verifica finale.</summary>
    public List<string> Warnings { get; set; } = [];
}

/// <summary>
/// Materiale di una presa esportata.
/// </summary>
public sealed class ExportMaterialEntry
{
    /// <summary>Nome del materiale (<c>grip</c> o <c>lucido</c>).</summary>
    public string Name { get; set; } = string.Empty;

    /// <summary><c>baseColorFactor</c> lineare (r, g, b).</summary>
    public double[] BaseColorLinear { get; set; } = [];

    /// <summary><c>roughnessFactor</c>.</summary>
    public double Roughness { get; set; }

    /// <summary>Triangoli della primitiva.</summary>
    public int Triangles { get; set; }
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
/// Export delle prese nel formato del §5.3 (cartelle <c>Hold&lt;n&gt;</c>), a finitura unica o con le zone grip e
/// lucido (§6.10).
/// </summary>
public static partial class HoldExporter
{
    /// <summary>Messaggio di fine export (§6.10).</summary>
    public const string RestartMessage =
        "Riavvia il backend dell'applicazione principale: i collider delle nuove prese vengono generati solo all'avvio.";

    /// <summary>Rugosità del materiale a finitura unica.</summary>
    public const float GripRoughness = HoldZones.GripRoughness;

    /// <summary>Valori di <see cref="ExportEntry.Finish"/>.</summary>
    public static class Finishes
    {
        /// <summary>Un materiale.</summary>
        public const string Single = "unica";

        /// <summary>Zone grip e lucido salvate.</summary>
        public const string Zones = "zone";
    }

    /// <summary>Motivo di esclusione di una presa con zone non più valide.</summary>
    public const string StaleZonesReason =
        "zone grip e lucido non più valide (la presa è stata ricostruita dopo il salvataggio): rifalle o rimuovile, poi esporta di nuovo";

    /// <summary>Motivo di esclusione di una presa con riporti di colore dalla foto da riapplicare.</summary>
    public const string StalePhotoColorsReason =
        "riporti di colore dalla foto calcolati su una ricostruzione precedente: usa \"riapplica i riporti dalla foto\" o rimuovili, poi esporta di nuovo";

    /// <summary>
    /// Esporta le prese valide della sessione (e quelle da rivedere se <paramref name="includeToReview"/>) in <paramref name="targetDirectory"/>.
    /// Con <paramref name="useZones"/> (prese lucide attive nella sessione) le prese con zone valide sono scritte con due
    /// materiali; quelle con zone non più valide sono escluse, con il motivo tra le saltate, finché le zone non vengono
    /// rifatte o rimosse: non si esportano in silenzio con una finitura diversa da quella scelta.
    /// </summary>
    public static ExportResult Export(
        string sessionDirectory,
        RegionsDocument regions,
        string targetDirectory,
        bool includeToReview = false,
        int maxTriangles = 30_000,
        IProgress<PipelineProgress>? progress = null,
        CancellationToken cancellationToken = default,
        bool useZones = false)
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

            if (useZones && HoldZones.Read(directory).State == ZonesState.Stale)
            {
                skipped.Add($"{region.Id}: {StaleZonesReason}");
                continue;
            }

            if (Photos.PhotoTransfers.StaleSelectionColors(directory) is { Count: > 0 } staleColors)
            {
                skipped.Add($"{region.Id}: {StalePhotoColorsReason} ({string.Join(", ", staleColors)})");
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
            var meanColor = HoldZones.MeanColorLinear(metrics, hold);

            // Zone: solo con le prese lucide attive e zone valide per questa ricostruzione (le non valide sono escluse sopra).
            var zones = useZones ? HoldZones.Read(directory) : null;
            var labels = zones?.State == ZonesState.Valid ? zones.Document!.Labels : null;

            // Riporti di colore dalla foto: colore delle zone ed eventuali materiali in più per le selezioni.
            var appearance = Photos.PhotoTransfers.Appearance(directory, mesh, labels, meanColor, HoldZones.ReconFingerprint(directory));
            var materials = appearance.Materials;
            var zonesKey = Photos.PhotoTransfers.AppearanceKey(directory, useZones);

            // Levigatura della presa (se accesa), poi della zona lucida (solo con le zone in uso): mesh derivata da
            // recon.ply, che resta com'è. Le verifiche sotto si applicano alla mesh levigata.
            var holdSmoothed = Smoothing.SmoothingPanel.ApplyHoldSmoothing(mesh, hold);
            var finalMesh = labels is not null ? HoldZones.FinalMesh(holdSmoothed, zones!.Document!) : holdSmoothed;

            // Scrittura in sessione, verifica, poi copia in una cartella nuova della destinazione.
            var staging = Path.Combine(directory, "export.glb");
            var primitives = WriteGlb(staging, finalMesh, materials, appearance.TriangleMaterial ?? labels, hold.Name);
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
            if (hold.HasCurrentPreview(directory, zonesKey))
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
                BaseColorLinear = [Math.Round(materials[0].BaseColorLinear.X, 5), Math.Round(materials[0].BaseColorLinear.Y, 5), Math.Round(materials[0].BaseColorLinear.Z, 5)],
                SizeMeters = size,
                ExportedAt = DateTimeOffset.UtcNow,
                Preview = previewName,
                Warnings = warnings,
                Finish = labels is not null ? Finishes.Zones : Finishes.Single,
                GlossySmoothingIterations = labels is not null ? zones!.Document!.GlossySmoothingIterations : 0,
                GlossySmoothingStrength = labels is not null && zones!.Document!.GlossySmoothingIterations > 0 ? zones.Document.GlossySmoothingStrength : null,
                HoldSmoothingLevel = hold.ShapeSmoothing is { Active: true } shape ? shape.Level : 0,
                HoldSmoothingScaleMm = hold.ShapeSmoothing is { Active: true } shapeScale ? Smoothing.HoldSmoothing.ScaleMm(shapeScale.Level) : 0,
                Materials = materials.Zip(primitives).Select(pair => new ExportMaterialEntry
                {
                    Name = pair.First.Name,
                    BaseColorLinear = [Math.Round(pair.First.BaseColorLinear.X, 5), Math.Round(pair.First.BaseColorLinear.Y, 5), Math.Round(pair.First.BaseColorLinear.Z, 5)],
                    Roughness = Math.Round(pair.First.Roughness, 3),
                    Triangles = pair.Second,
                }).ToList(),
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
    public static void WriteGlb(string path, PlyMesh mesh, Vector4 baseColorLinear, string name) =>
        WriteGlb(path, mesh, [new ZoneMaterial(0, "grip", baseColorLinear, GripRoughness)], null, name);

    /// <summary>
    /// Scrive il GLB della presa con i materiali indicati (§5.3): senza etichette una primitiva con il primo materiale;
    /// con le etichette per triangolo (0 = grip, 1 = lucido) una primitiva per ogni zona presente, nell'ordine dei
    /// materiali, nella stessa mesh. I vertici lungo il confine tra le zone sono duplicati nelle due primitive con la
    /// stessa posizione e la stessa normale (calcolata sulla mesh intera), così la superficie resta continua e chiusa.
    /// </summary>
    /// <returns>Triangoli di ciascuna primitiva, nell'ordine dei materiali.</returns>
    public static IReadOnlyList<int> WriteGlb(string path, PlyMesh mesh, IReadOnlyList<ZoneMaterial> materials, IReadOnlyList<int>? labels, string name)
    {
        if (materials.Count == 0)
        {
            throw new ArgumentException("Serve almeno un materiale.", nameof(materials));
        }

        var colors = new float[mesh.VertexCount * 4];
        Array.Fill(colors, 1f);
        var parts = new List<(ZoneMaterial Material, int[] Triangles)>();
        if (labels is null)
        {
            parts.Add((materials[0], mesh.Triangles));
        }
        else
        {
            if (labels.Count != mesh.TriangleCount)
            {
                throw new ArgumentException("Serve un'etichetta di zona per ogni triangolo.", nameof(labels));
            }

            foreach (var material in materials)
            {
                var triangles = new List<int>();
                for (var t = 0; t < mesh.TriangleCount; t++)
                {
                    if (labels[t] == material.Zone)
                    {
                        triangles.Add(mesh.Triangles[t * 3]);
                        triangles.Add(mesh.Triangles[t * 3 + 1]);
                        triangles.Add(mesh.Triangles[t * 3 + 2]);
                    }
                }

                if (triangles.Count > 0)
                {
                    parts.Add((material, triangles.ToArray()));
                }
            }

            if (parts.Sum(part => part.Triangles.Length) != mesh.Triangles.Length)
            {
                throw new ArgumentException("Alcune etichette di zona non hanno un materiale.", nameof(labels));
            }
        }

        BuildModel(mesh, colors, parts, string.IsNullOrWhiteSpace(name) ? "hold" : name, null).SaveGLB(path);
        return parts.Select(part => part.Triangles.Length / 3).ToList();
    }

    /// <summary>
    /// Scrive il modello del visualizzatore (<c>view.glb</c>): stessa geometria e stesso riferimento del GLB esportato
    /// (metri, base su Z = 0, +Z fuori dalla parete, nessuna trasformazione sul nodo, vedi <see cref="HoldViewFrame"/>),
    /// con i colori di scansione in <c>COLOR_0</c> (lineari), materiale bianco e, se presente in <c>recon.ply</c>,
    /// l'attributo <c>_RECONSTRUCTED</c> (1 sui vertici inventati dal riempimento) e, se presente, <c>_FILLED</c>
    /// (1 sui vertici sopra la zona lucida resa superficie tesa).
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

        // Attributi per vertice dalle proprietà di recon.ply: _RECONSTRUCTED (inventato dal riempimento) e _FILLED
        // (sopra la zona lucida resa superficie tesa, solo se il passo era acceso); i recon.ply vecchi non hanno il secondo.
        var flagAttributes = new List<(string Name, float[] Values)>();
        foreach (var (property, attribute) in new[] { ("reconstructed", "_RECONSTRUCTED"), ("filled", "_FILLED") })
        {
            if (mesh.ExtraByteProperties.TryGetValue(property, out var flags) && flags.Length == count)
            {
                flagAttributes.Add((attribute, flags.Select(flag => flag != 0 ? 1f : 0f).ToArray()));
            }
        }

        // _ERASED: vertice che richiude una parte tolta con la gomma; solo se c'erano tratti della gomma.
        if (mesh.ExtraByteProperties.TryGetValue("erased", out var erased) && erased.Length == count)
        {
            flagAttributes.Add(("_ERASED", erased.Select(flag => flag != 0 ? 1f : 0f).ToArray()));
        }

        // _SHAPED: indice (da 1) della forma dalla foto che ha generato il vertice, 0 altrove; solo se c'erano forme.
        if (mesh.ExtraByteProperties.TryGetValue("shaped", out var shaped) && shaped.Length == count)
        {
            flagAttributes.Add(("_SHAPED", shaped.Select(value => (float)value).ToArray()));
        }

        var temporary = $"{path}.{Guid.NewGuid():N}.tmp";
        try
        {
            // Una sola primitiva con gli indici di recon.ply nello stesso ordine: il triangolo i del visualizzatore è il
            // triangolo i di recon.ply, cioè l'etichetta i di zones.json.
            BuildModel(mesh, colors, [(new ZoneMaterial(0, "scansione", Vector4.One, GripRoughness), mesh.Triangles)], "view", flagAttributes).SaveGLB(temporary);
            SafeFile.Replace(temporary, path);
        }
        finally
        {
            SafeFile.TryDelete(temporary);
        }
    }

    /// <summary>
    /// Costruisce il modello: una mesh con una primitiva per parte. Le normali sono calcolate sulla mesh intera, poi
    /// ogni primitiva riceve i soli vertici che usa (in ordine crescente di indice originale: con una sola parte che li
    /// usa tutti, gli indici restano quelli di <c>recon.ply</c>).
    /// </summary>
    private static ModelRoot BuildModel(PlyMesh mesh, float[] colors, IReadOnlyList<(ZoneMaterial Material, int[] Triangles)> parts, string name, IReadOnlyList<(string Name, float[] Values)>? flagAttributes)
    {
        flagAttributes ??= [];
        var count = mesh.VertexCount;
        var positions = new float[count * 3];
        for (var k = 0; k < positions.Length; k++)
        {
            positions[k] = (float)(mesh.Positions[k] * HoldViewFrame.MetersPerMillimeter);
        }

        var normals = MeshChecks.VertexNormals(positions, mesh.Triangles);

        var model = ModelRoot.CreateModel();
        model.Asset.Generator = "HoldsSplitter";
        var gltfMesh = model.CreateMesh(name);
        var remap = new int[count];
        foreach (var (zoneMaterial, triangles) in parts)
        {
            var material = model.CreateMaterial(zoneMaterial.Name);
            material.InitializePBRMetallicRoughness();
            var baseColor = material.FindChannel("BaseColor")!.Value;
            baseColor.Color = zoneMaterial.BaseColorLinear;
            var metallicRoughness = material.FindChannel("MetallicRoughness")!.Value;
            metallicRoughness.SetFactor("MetallicFactor", 0f);
            metallicRoughness.SetFactor("RoughnessFactor", zoneMaterial.Roughness);

            // Vertici usati da questa primitiva, rinumerati.
            Array.Fill(remap, -1);
            foreach (var index in triangles)
            {
                remap[index] = 0;
            }

            var used = 0;
            for (var v = 0; v < count; v++)
            {
                if (remap[v] == 0)
                {
                    remap[v] = used++;
                }
            }

            var partPositions = new float[used * 3];
            var partNormals = new float[used * 3];
            var partColors = new float[used * 4];
            var partFlags = flagAttributes.Select(_ => new float[used]).ToArray();
            for (var v = 0; v < count; v++)
            {
                var target = remap[v];
                if (target < 0)
                {
                    continue;
                }

                Array.Copy(positions, v * 3, partPositions, target * 3, 3);
                Array.Copy(normals, v * 3, partNormals, target * 3, 3);
                Array.Copy(colors, v * 4, partColors, target * 4, 4);
                for (var a = 0; a < partFlags.Length; a++)
                {
                    partFlags[a][target] = flagAttributes[a].Values[v];
                }
            }

            var indices = triangles.Select(index => (uint)remap[index]).ToArray();
            var primitive = gltfMesh.CreatePrimitive();
            primitive.DrawPrimitiveType = PrimitiveType.TRIANGLES;
            primitive.SetVertexAccessor("POSITION", CreateVertexAccessor(model, partPositions, used, DimensionType.VEC3));
            primitive.SetVertexAccessor("NORMAL", CreateVertexAccessor(model, partNormals, used, DimensionType.VEC3));
            primitive.SetVertexAccessor("COLOR_0", CreateVertexAccessor(model, partColors, used, DimensionType.VEC4));
            for (var a = 0; a < partFlags.Length; a++)
            {
                primitive.SetVertexAccessor(flagAttributes[a].Name, CreateVertexAccessor(model, partFlags[a], used, DimensionType.SCALAR));
            }

            var indexView = model.UseBufferView(MemoryMarshal.AsBytes(indices.AsSpan()).ToArray(), 0, null, 0, BufferMode.ELEMENT_ARRAY_BUFFER);
            var indexAccessor = model.CreateAccessor("indices");
            indexAccessor.SetIndexData(indexView, 0, indices.Length, IndexEncodingType.UNSIGNED_INT);
            primitive.SetIndexAccessor(indexAccessor);
            primitive.Material = material;
        }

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
