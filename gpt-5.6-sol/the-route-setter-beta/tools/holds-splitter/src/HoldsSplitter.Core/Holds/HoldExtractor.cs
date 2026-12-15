using System.Globalization;
using HoldsSplitter.Core.Glb;
using HoldsSplitter.Core.Panel;
using HoldsSplitter.Core.Ply;
using HoldsSplitter.Core.Raster;
using HoldsSplitter.Core.Regions;
using RegionInfo = HoldsSplitter.Core.Regions.RegionInfo;

namespace HoldsSplitter.Core.Holds;

/// <summary>
/// Parametri dell'estrazione (§6.7).
/// </summary>
public sealed record ExtractionParameters
{
    /// <summary>Margine attorno alla regione, in mm.</summary>
    public double MarginMm { get; init; } = 3;

    /// <summary>Altezza minima di un vertice sopra il pannello, in mm.</summary>
    public double MinVertexHeightMm { get; init; } = -2;

    /// <summary>Se vero, estrae anche le regioni la cui impronta non è cambiata.</summary>
    public bool Force { get; init; }
}

/// <summary>
/// Esito dell'estrazione di una regione.
/// </summary>
/// <param name="RegionId">Identificativo della regione.</param>
/// <param name="Extracted">Vero se estratta, falso se saltata perché aggiornata.</param>
/// <param name="Vertices">Vertici scritti.</param>
/// <param name="Triangles">Triangoli scritti.</param>
public sealed record ExtractionResult(int RegionId, bool Extracted, int Vertices, int Triangles);

/// <summary>
/// Estrazione delle prese dal sorgente a piena risoluzione (§6.7): una passata sui vertici, una sugli indici,
/// flussi su disco per regione e scrittura di <c>raw.ply</c> e <c>hold.json</c>.
/// </summary>
public static class HoldExtractor
{
    /// <summary>
    /// Estrae le regioni indicate (tutte se <paramref name="onlyIds"/> è nullo) la cui impronta è cambiata.
    /// </summary>
    /// <param name="reader">Lettore del GLB sorgente.</param>
    /// <param name="panel">Documento del pannello.</param>
    /// <param name="labels">Etichette correnti.</param>
    /// <param name="regions">Regioni correnti.</param>
    /// <param name="holdsDirectory">Cartella <c>holds</c> della sessione.</param>
    /// <param name="parameters">Parametri; <c>null</c> per i predefiniti.</param>
    /// <param name="onlyIds">Regioni da considerare; <c>null</c> per tutte.</param>
    /// <param name="progress">Avanzamento.</param>
    /// <param name="cancellationToken">Annullamento.</param>
    public static IReadOnlyList<ExtractionResult> Extract(
        GlbStreamReader reader,
        PanelDocument panel,
        LabelMap labels,
        RegionsDocument regions,
        string holdsDirectory,
        ExtractionParameters? parameters = null,
        IReadOnlyCollection<int>? onlyIds = null,
        IProgress<PipelineProgress>? progress = null,
        CancellationToken cancellationToken = default)
    {
        parameters ??= new ExtractionParameters();
        var byId = regions.Regions.ToDictionary(region => region.Id);
        if (onlyIds is not null)
        {
            var missing = onlyIds.Where(id => !byId.ContainsKey(id)).ToArray();
            if (missing.Length > 0)
            {
                throw new ArgumentException($"Regioni inesistenti: {string.Join(", ", missing)}.");
            }
        }

        var results = new List<ExtractionResult>();
        var selected = new List<RegionInfo>();
        foreach (var region in regions.Regions)
        {
            if (onlyIds is not null && !onlyIds.Contains(region.Id))
            {
                continue;
            }

            var holdDirectory = Path.Combine(holdsDirectory, region.Id.ToString(CultureInfo.InvariantCulture));
            var existing = JsonFiles.ReadIfExists<HoldDocument>(Path.Combine(holdDirectory, HoldDocument.FileNames.Hold));
            if (!parameters.Force && existing is not null && existing.MaskFingerprint == region.Fingerprint &&
                File.Exists(Path.Combine(holdDirectory, HoldDocument.FileNames.Raw)))
            {
                results.Add(new ExtractionResult(region.Id, false, existing.VertexCount, existing.TriangleCount));
                continue;
            }

            selected.Add(region);
        }

        if (selected.Count == 0)
        {
            progress.Report("estrazione", 1, "Nessuna regione da estrarre: tutte aggiornate");
            return results;
        }

        if (selected.Count >= ushort.MaxValue)
        {
            throw new InvalidOperationException("Troppe regioni da estrarre in una sola volta.");
        }

        progress.Report("estrazione", 0, $"Estensione delle regioni di {parameters.MarginMm:0.#} mm");
        var extended = ExpandRegions(labels, parameters.MarginMm);
        var slotOfLabel = new ushort[ushort.MaxValue + 1];
        var origins = new (double X, double Y)[selected.Count + 1];
        for (var slot = 1; slot <= selected.Count; slot++)
        {
            var region = selected[slot - 1];
            slotOfLabel[region.Id] = (ushort)slot;
            origins[slot] = ((region.BoundsMm[0] + region.BoundsMm[2]) / 2, (region.BoundsMm[1] + region.BoundsMm[3]) / 2);
        }

        var frame = panel.ToFrame();
        var transform = frame.FileToPanelFlat;
        var surface = frame.Surface;
        var width = labels.Width;
        var height = labels.Height;
        var inverseCell = 1.0 / labels.CellMm;
        var vertexCount = reader.VertexCount;
        var vertexSlot = new ushort[vertexCount];
        var localIndex = new int[vertexCount];
        var counts = new int[selected.Count + 1];
        var bounds = new double[selected.Count + 1][];
        for (var slot = 1; slot <= selected.Count; slot++)
        {
            bounds[slot] = [double.MaxValue, double.MaxValue, double.MaxValue, double.MinValue, double.MinValue, double.MinValue];
        }

        var temporary = Path.Combine(holdsDirectory, ".extract-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(temporary);
        var vertexStreams = new FileStream?[selected.Count + 1];
        var triangleStreams = new FileStream?[selected.Count + 1];
        try
        {
            for (var slot = 1; slot <= selected.Count; slot++)
            {
                vertexStreams[slot] = new FileStream(Path.Combine(temporary, $"{slot}.v"), FileMode.Create, FileAccess.ReadWrite, FileShare.None, 1 << 16);
                triangleStreams[slot] = new FileStream(Path.Combine(temporary, $"{slot}.t"), FileMode.Create, FileAccess.ReadWrite, FileShare.None, 1 << 16);
            }

            // Passata sui vertici.
            var encoded = new byte[PlyWriter.VertexBytes];
            foreach (var block in reader.ReadVertices(includeColors: true))
            {
                cancellationToken.ThrowIfCancellationRequested();
                var positions = block.Positions;
                var colors = block.Colors;
                for (var k = 0; k < block.Count; k++)
                {
                    double px = positions[k * 3], py = positions[k * 3 + 1], pz = positions[k * 3 + 2];
                    var x = transform.M00 * px + transform.M01 * py + transform.M02 * pz + transform.T0;
                    var y = transform.M10 * px + transform.M11 * py + transform.M12 * pz + transform.T1;
                    var i = (int)Math.Floor(x * inverseCell);
                    var j = (int)Math.Floor(y * inverseCell);
                    if ((uint)i >= (uint)width || (uint)j >= (uint)height)
                    {
                        continue;
                    }

                    var slot = slotOfLabel[extended[j * width + i]];
                    if (slot == 0)
                    {
                        continue;
                    }

                    var zFlat = transform.M20 * px + transform.M21 * py + transform.M22 * pz + transform.T2;
                    var z = zFlat - (surface[0] + surface[1] * x + surface[2] * y + surface[3] * x * x + surface[4] * x * y + surface[5] * y * y);
                    if (z <= parameters.MinVertexHeightMm)
                    {
                        continue;
                    }

                    var global = block.Start + k;
                    vertexSlot[global] = slot;
                    localIndex[global] = counts[slot]++;
                    var hx = x - origins[slot].X;
                    var hy = y - origins[slot].Y;
                    var b = bounds[slot];
                    b[0] = Math.Min(b[0], hx);
                    b[1] = Math.Min(b[1], hy);
                    b[2] = Math.Min(b[2], z);
                    b[3] = Math.Max(b[3], hx);
                    b[4] = Math.Max(b[4], hy);
                    b[5] = Math.Max(b[5], z);
                    byte r = 200, g = 200, bl = 200;
                    if (colors is not null)
                    {
                        r = ColorSpace.LinearToSrgbByte(colors[k * 3]);
                        g = ColorSpace.LinearToSrgbByte(colors[k * 3 + 1]);
                        bl = ColorSpace.LinearToSrgbByte(colors[k * 3 + 2]);
                    }

                    PlyWriter.EncodeVertex(encoded, (float)hx, (float)hy, (float)z, r, g, bl);
                    vertexStreams[slot]!.Write(encoded);
                }

                progress.Report("estrazione", 0.5 * (block.Start + block.Count) / vertexCount, $"Passata sui vertici {(block.Start + block.Count) * 100.0 / vertexCount:0}%");
            }

            // Passata sugli indici.
            var triangleCounts = new int[selected.Count + 1];
            var encodedTriangle = new byte[12];
            var totalTriangles = reader.TriangleCount;
            foreach (var block in reader.ReadTriangles())
            {
                cancellationToken.ThrowIfCancellationRequested();
                var indices = block.Indices;
                for (var t = 0; t < block.Count; t++)
                {
                    var a = indices[t * 3];
                    var slot = vertexSlot[a];
                    if (slot == 0)
                    {
                        continue;
                    }

                    var b = indices[t * 3 + 1];
                    var c = indices[t * 3 + 2];
                    if (vertexSlot[b] != slot || vertexSlot[c] != slot)
                    {
                        continue;
                    }

                    BitConverter.TryWriteBytes(encodedTriangle, localIndex[a]);
                    BitConverter.TryWriteBytes(encodedTriangle.AsSpan(4), localIndex[b]);
                    BitConverter.TryWriteBytes(encodedTriangle.AsSpan(8), localIndex[c]);
                    triangleStreams[slot]!.Write(encodedTriangle);
                    triangleCounts[slot]++;
                }

                progress.Report("estrazione", 0.5 + 0.4 * (block.FirstTriangle + block.Count) / Math.Max(1, totalTriangles), $"Passata sugli indici {(block.FirstTriangle + block.Count) * 100.0 / Math.Max(1, totalTriangles):0}%");
            }

            // Scrittura delle prese.
            for (var slot = 1; slot <= selected.Count; slot++)
            {
                cancellationToken.ThrowIfCancellationRequested();
                var region = selected[slot - 1];
                var holdDirectory = Path.Combine(holdsDirectory, region.Id.ToString(CultureInfo.InvariantCulture));
                Directory.CreateDirectory(holdDirectory);
                var (written, triangles) = WritePly(
                    vertexStreams[slot]!, triangleStreams[slot]!, counts[slot], triangleCounts[slot],
                    Path.Combine(holdDirectory, HoldDocument.FileNames.Raw), region.Id);
                vertexStreams[slot]!.Dispose();
                triangleStreams[slot]!.Dispose();

                var document = JsonFiles.ReadIfExists<HoldDocument>(Path.Combine(holdDirectory, HoldDocument.FileNames.Hold)) ?? new HoldDocument
                {
                    Name = $"Presa {region.Id}",
                };
                var (ox, oy) = origins[slot];
                document.RegionId = region.Id;
                document.MaskFingerprint = region.Fingerprint;
                document.OriginPanelMm = [Math.Round(ox, 4), Math.Round(oy, 4), 0];
                document.Contour = TraceRegion(labels.Labels, labels, region, (ushort)region.Id, ox, oy, 0);
                document.ExtractionContour = TraceRegion(extended, labels, region, (ushort)region.Id, ox, oy, parameters.MarginMm);
                document.RegionBoundsMm = [region.BoundsMm[0] - ox, region.BoundsMm[1] - oy, region.BoundsMm[2] - ox, region.BoundsMm[3] - oy];
                var b = bounds[slot];
                document.RawBoundsMm = counts[slot] > 0 ? b.Select(value => Math.Round(value, 4)).ToArray() : new double[6];
                document.MeanColorSrgb = region.MeanColorSrgb;
                document.NoDataFraction = region.NoDataFraction;
                document.TouchesBorder = region.TouchesBorder;
                document.MarginMm = parameters.MarginMm;
                document.VertexCount = written;
                document.TriangleCount = triangles;
                document.ExtractedAt = DateTimeOffset.UtcNow;
                if (!document.StatusSetByUser || document.Status != HoldStatus.Discarded)
                {
                    document.Status = HoldStatus.Extracted;
                    document.StatusSetByUser = false;
                    document.StatusReasons = [];
                }

                document.LastReconstruction = null;
                document.ReconstructedWith = null;
                document.StatusNotes = [];
                document.AutoStatus = null;
                document.PreviewOfReconstruction = null;
                foreach (var stale in new[] { HoldDocument.FileNames.Recon, HoldDocument.FileNames.Metrics, HoldDocument.FileNames.View, HoldDocument.FileNames.Preview })
                {
                    var path = Path.Combine(holdDirectory, stale);
                    if (File.Exists(path))
                    {
                        File.Delete(path);
                    }
                }

                JsonFiles.WriteAtomic(Path.Combine(holdDirectory, HoldDocument.FileNames.Hold), document);
                results.Add(new ExtractionResult(region.Id, true, written, triangles));
                progress.Report("estrazione", 0.9 + 0.1 * slot / selected.Count, $"Scritta la presa {region.Id} ({written} vertici, {triangles} triangoli)");
            }
        }
        finally
        {
            foreach (var stream in vertexStreams.Concat(triangleStreams))
            {
                stream?.Dispose();
            }

            try
            {
                Directory.Delete(temporary, recursive: true);
            }
            catch (IOException)
            {
                // La cartella temporanea verrà rimossa alla prossima estrazione.
            }
        }

        return results.OrderBy(result => result.RegionId).ToList();
    }

    /// <summary>
    /// Estende ogni regione di <paramref name="marginMm"/>: ogni cella di sfondo entro il margine va alla regione più vicina.
    /// </summary>
    public static ushort[] ExpandRegions(LabelMap labels, double marginMm)
    {
        var w = labels.Width;
        var h = labels.Height;
        var result = (ushort[])labels.Labels.Clone();
        var radius = marginMm / labels.CellMm;
        if (radius <= 0)
        {
            return result;
        }

        var radius2 = radius * radius;
        var distance = new double[w * h];
        Array.Fill(distance, double.MaxValue);
        var seed = new int[w * h];
        var queue = new PriorityQueue<(int Cell, int Seed), double>();
        for (var j = 0; j < h; j++)
        {
            for (var i = 0; i < w; i++)
            {
                var cell = j * w + i;
                if (labels.Labels[cell] == 0)
                {
                    continue;
                }

                distance[cell] = 0;
                seed[cell] = cell;
                var border = (i > 0 && labels.Labels[cell - 1] == 0) || (i < w - 1 && labels.Labels[cell + 1] == 0) ||
                             (j > 0 && labels.Labels[cell - w] == 0) || (j < h - 1 && labels.Labels[cell + w] == 0);
                if (border)
                {
                    queue.Enqueue((cell, cell), 0);
                }
            }
        }

        while (queue.TryDequeue(out var item, out var d))
        {
            if (d > distance[item.Cell])
            {
                continue;
            }

            var ci = item.Cell % w;
            var cj = item.Cell / w;
            var si = item.Seed % w;
            var sj = item.Seed / w;
            for (var dj = -1; dj <= 1; dj++)
            {
                for (var di = -1; di <= 1; di++)
                {
                    var ni = ci + di;
                    var nj = cj + dj;
                    if ((di == 0 && dj == 0) || (uint)ni >= (uint)w || (uint)nj >= (uint)h)
                    {
                        continue;
                    }

                    var neighbor = nj * w + ni;
                    if (labels.Labels[neighbor] != 0)
                    {
                        continue;
                    }

                    double d2 = (ni - si) * (ni - si) + (nj - sj) * (nj - sj);
                    if (d2 > radius2 || d2 >= distance[neighbor])
                    {
                        continue;
                    }

                    distance[neighbor] = d2;
                    seed[neighbor] = item.Seed;
                    result[neighbor] = labels.Labels[item.Seed];
                    queue.Enqueue((neighbor, item.Seed), d2);
                }
            }
        }

        return result;
    }

    private static List<List<double[]>> TraceRegion(ushort[] source, LabelMap labels, RegionInfo region, ushort id, double originX, double originY, double marginMm)
    {
        var pad = (int)Math.Ceiling(marginMm / labels.CellMm) + 2;
        var i0 = Math.Max(0, region.BoundsCells[0] - pad);
        var j0 = Math.Max(0, region.BoundsCells[1] - pad);
        var i1 = Math.Min(labels.Width - 1, region.BoundsCells[2] + pad);
        var j1 = Math.Min(labels.Height - 1, region.BoundsCells[3] + pad);
        var cw = i1 - i0 + 1;
        var ch = j1 - j0 + 1;
        var crop = new ushort[cw * ch];
        for (var j = 0; j < ch; j++)
        {
            Array.Copy(source, (j + j0) * labels.Width + i0, crop, j * cw, cw);
        }

        return ContourTracer.Trace(crop, cw, ch, id, labels.CellMm, originX - i0 * labels.CellMm, originY - j0 * labels.CellMm);
    }

    private static (int Vertices, int Triangles) WritePly(FileStream vertexStream, FileStream triangleStream, int vertexCount, int triangleCount, string path, int regionId)
    {
        // Vertici usati da almeno un triangolo, con nuova numerazione compatta.
        var remap = new int[vertexCount];
        Array.Fill(remap, -1);
        triangleStream.Flush();
        triangleStream.Position = 0;
        var triangleBuffer = new byte[12 * 8192];
        var remaining = (long)triangleCount * 12;
        while (remaining > 0)
        {
            var chunk = (int)Math.Min(triangleBuffer.Length, remaining);
            triangleStream.ReadExactly(triangleBuffer, 0, chunk);
            for (var offset = 0; offset < chunk; offset += 4)
            {
                remap[BitConverter.ToInt32(triangleBuffer, offset)] = 0;
            }

            remaining -= chunk;
        }

        var used = 0;
        for (var v = 0; v < vertexCount; v++)
        {
            if (remap[v] == 0)
            {
                remap[v] = used++;
            }
        }

        var temporary = path + ".tmp";
        using (var output = new BufferedStream(new FileStream(temporary, FileMode.Create, FileAccess.Write, FileShare.None), 1 << 16))
        {
            PlyWriter.WriteHeader(output, used, triangleCount, $"Holds Splitter: regione {regionId}, mm nel riferimento della presa");
            vertexStream.Flush();
            vertexStream.Position = 0;
            var vertexBuffer = new byte[PlyWriter.VertexBytes * 8192];
            var index = 0;
            remaining = (long)vertexCount * PlyWriter.VertexBytes;
            while (remaining > 0)
            {
                var chunk = (int)Math.Min(vertexBuffer.Length, remaining);
                vertexStream.ReadExactly(vertexBuffer, 0, chunk);
                for (var offset = 0; offset < chunk; offset += PlyWriter.VertexBytes, index++)
                {
                    if (remap[index] >= 0)
                    {
                        output.Write(vertexBuffer, offset, PlyWriter.VertexBytes);
                    }
                }

                remaining -= chunk;
            }

            triangleStream.Position = 0;
            remaining = (long)triangleCount * 12;
            var face = new byte[PlyWriter.FaceBytes];
            while (remaining > 0)
            {
                var chunk = (int)Math.Min(triangleBuffer.Length, remaining);
                triangleStream.ReadExactly(triangleBuffer, 0, chunk);
                for (var offset = 0; offset < chunk; offset += 12)
                {
                    PlyWriter.EncodeFace(
                        face,
                        remap[BitConverter.ToInt32(triangleBuffer, offset)],
                        remap[BitConverter.ToInt32(triangleBuffer, offset + 4)],
                        remap[BitConverter.ToInt32(triangleBuffer, offset + 8)]);
                    output.Write(face);
                }

                remaining -= chunk;
            }
        }

        SafeFile.Replace(temporary, path);
        return (used, triangleCount);
    }
}
