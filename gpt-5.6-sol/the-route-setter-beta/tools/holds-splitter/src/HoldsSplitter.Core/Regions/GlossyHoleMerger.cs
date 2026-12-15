using HoldsSplitter.Core.Raster;

namespace HoldsSplitter.Core.Regions;

/// <summary>
/// Unione automatica avvenuta durante l'identificazione: più regioni separate da un buco senza dati.
/// </summary>
/// <param name="Label">Etichetta della regione risultante.</param>
/// <param name="Parts">Numero di regioni unite.</param>
/// <param name="HoleCells">Celle dei buchi assorbiti.</param>
/// <param name="RegionBoundaryFraction">Quota del contorno dei buchi che confina con regioni (la più bassa tra i buchi).</param>
public sealed record HoleMerge(int Label, int Parts, int HoleCells, double RegionBoundaryFraction);

/// <summary>
/// Identificazione consapevole dei buchi per le sessioni con prese lucide (§6.5, aggiunta).
/// Sulle parti lucide la fotogrammetria lascia quasi solo celle senza dati: una presa si spezza in più regioni
/// (le facce opache) separate da un buco. Un buco racchiuso quasi solo da regioni viene assorbito e le regioni
/// che tocca vengono unite. Le soglie sono tarate sul "lingotto azzurro" della sessione multicolor f4
/// e controllate sulle sessioni red e black, dove non producono unioni.
/// </summary>
public static class GlossyHoleMerger
{
    /// <summary>
    /// Quota minima del contorno del buco che confina con regioni; il resto è pannello misurato basso.
    /// Il lingotto reale arriva a 0,78 (la fascia lucida scende fino al pannello alle due estremità).
    /// </summary>
    public const double MinRegionBoundaryFraction = 0.65;

    /// <summary>
    /// Larghezza minima del buco, mm: il buco viene prima "aperto" con un disco di diametro pari a questo valore.
    /// Le strisce più strette (spazi tra due prese vicine, canali sottili verso il fuori senza dati) spariscono
    /// e non uniscono nulla; un buco collegato al fuori da un canale stretto viene valutato da solo.
    /// </summary>
    public const double MinHoleWidthMm = 4;

    /// <summary>Quota minima di celle senza dati nel buco (il resto sono macchie di dati non assegnate).</summary>
    public const double MinNoDataFraction = 0.5;

    /// <summary>
    /// Area minima di una macchia di pannello misurato basso per contare come pannello, mm²: le macchie più piccole
    /// dentro il buco (singole celle con quota bassa) sono rumore e contano come buco.
    /// </summary>
    public const double MinPanelPatchMm2 = 20;

    /// <summary>Lunghezza minima del contatto tra il buco e una regione perché la regione venga unita, mm.</summary>
    public const double MinContactMm = 5;

    /// <summary>Quota minima del contatto con le regioni che spetta a una regione perché venga unita.</summary>
    public const double MinContactShare = 0.05;

    /// <summary>Il buco non può essere più grande di questo multiplo dell'area delle regioni che unisce.</summary>
    public const double MaxHoleToRegionsRatio = 3;

    /// <summary>
    /// Cerca i buchi da assorbire e unisce le regioni che toccano. Modifica <paramref name="labels"/>: le celle del buco e
    /// delle regioni unite prendono l'etichetta più bassa del gruppo. I buchi sul bordo del raster sono ignorati.
    /// </summary>
    /// <param name="raster">Raster di analisi.</param>
    /// <param name="labels">Etichette, già con i buchi racchiusi da una sola regione riempiti.</param>
    /// <param name="minHeightMm">Sporgenza minima delle regioni: sotto, una cella misurata è pannello.</param>
    /// <returns>Unioni eseguite, una per regione risultante.</returns>
    public static IReadOnlyList<HoleMerge> Apply(AnalysisRaster raster, LabelMap labels, double minHeightMm)
    {
        var w = labels.Width;
        var h = labels.Height;
        var cells = labels.Labels;
        var cellArea = labels.CellMm * labels.CellMm;

        // Pannello: celle di sfondo misurate sotto la soglia, in macchie non troppo piccole.
        var low = new bool[cells.Length];
        for (var cell = 0; cell < cells.Length; cell++)
        {
            low[cell] = cells[cell] == 0 && raster.Count[cell] > 0 && raster.HeightMm[cell] <= minHeightMm;
        }

        var lowComponents = RegionDetector.ConnectedComponents(low, w, h, out var lowCount);
        var lowSizes = new int[lowCount + 1];
        foreach (var component in lowComponents)
        {
            lowSizes[component]++;
        }

        var panel = new bool[cells.Length];
        var unknown = new bool[cells.Length];
        for (var cell = 0; cell < cells.Length; cell++)
        {
            panel[cell] = low[cell] && lowSizes[lowComponents[cell]] * cellArea >= MinPanelPatchMm2;
            unknown[cell] = cells[cell] == 0 && !panel[cell];
        }

        var radius = Math.Max(1, (int)Math.Round(MinHoleWidthMm / 2 / labels.CellMm));
        var opened = RegionDetector.Dilate(RegionDetector.Erode(unknown, w, h, radius), w, h, radius);
        for (var cell = 0; cell < cells.Length; cell++)
        {
            opened[cell] &= unknown[cell];
        }

        var holes = RegionDetector.ConnectedComponents(opened, w, h, out var holeCount);
        var size = new int[holeCount + 1];
        var noData = new int[holeCount + 1];
        var border = new bool[holeCount + 1];
        var panelEdges = new int[holeCount + 1];
        var regionEdges = new Dictionary<int, Dictionary<int, int>>();
        for (var j = 0; j < h; j++)
        {
            for (var i = 0; i < w; i++)
            {
                var cell = j * w + i;
                var hole = holes[cell];
                if (hole == 0)
                {
                    continue;
                }

                size[hole]++;
                if (raster.Count[cell] == 0)
                {
                    noData[hole]++;
                }

                if (i == 0 || j == 0 || i == w - 1 || j == h - 1)
                {
                    border[hole] = true;
                }

                if (border[hole])
                {
                    continue;
                }

                foreach (var other in (ReadOnlySpan<int>)[cell - 1, cell + 1, cell - w, cell + w])
                {
                    if (holes[other] == hole)
                    {
                        continue;
                    }

                    int label = cells[other];
                    if (label != 0)
                    {
                        if (!regionEdges.TryGetValue(hole, out var contacts))
                        {
                            contacts = [];
                            regionEdges[hole] = contacts;
                        }

                        contacts[label] = contacts.GetValueOrDefault(label) + 1;
                    }
                    else if (panel[other])
                    {
                        panelEdges[hole]++;
                    }
                }
            }
        }

        var regionCells = new Dictionary<int, int>();
        foreach (var label in cells)
        {
            if (label != 0)
            {
                regionCells[label] = regionCells.GetValueOrDefault(label) + 1;
            }
        }

        // Buchi accettati e unione delle regioni (un gruppo può nascere da più buchi a catena).
        var parent = new Dictionary<int, int>();
        int Find(int label)
        {
            while (parent.TryGetValue(label, out var up) && up != label)
            {
                label = up;
            }

            return label;
        }

        var accepted = new List<(int Hole, int Anchor, double Fraction)>();
        foreach (var (hole, contacts) in regionEdges)
        {
            if (border[hole] || noData[hole] < MinNoDataFraction * size[hole])
            {
                continue;
            }

            var total = contacts.Values.Sum();
            var fraction = (double)total / (total + panelEdges[hole]);
            if (fraction < MinRegionBoundaryFraction)
            {
                continue;
            }

            var parts = contacts
                .Where(pair => pair.Value * labels.CellMm >= MinContactMm && pair.Value >= MinContactShare * total)
                .Select(pair => pair.Key)
                .Order()
                .ToList();
            if (parts.Count < 2 || size[hole] > MaxHoleToRegionsRatio * parts.Sum(label => regionCells[label]))
            {
                continue;
            }

            foreach (var label in parts)
            {
                parent.TryAdd(label, label);
            }

            var anchor = Find(parts[0]);
            foreach (var label in parts.Skip(1))
            {
                var root = Find(label);
                if (root != anchor)
                {
                    // La radice resta l'etichetta più bassa: è quella che il gruppo conserva.
                    var (lower, higher) = root < anchor ? (root, anchor) : (anchor, root);
                    parent[higher] = lower;
                    anchor = lower;
                }
            }

            accepted.Add((hole, parts[0], fraction));
        }

        if (accepted.Count == 0)
        {
            return [];
        }

        var holeTarget = accepted.ToDictionary(item => item.Hole, item => item.Anchor);
        for (var cell = 0; cell < cells.Length; cell++)
        {
            int label = cells[cell];
            if (label != 0)
            {
                if (parent.ContainsKey(label))
                {
                    cells[cell] = (ushort)Find(label);
                }
            }
            else if (holes[cell] != 0 && holeTarget.TryGetValue(holes[cell], out var anchor))
            {
                cells[cell] = (ushort)Find(anchor);
            }
        }

        return parent.Keys
            .GroupBy(Find)
            .Select(group =>
            {
                var groupHoles = accepted.Where(item => Find(item.Anchor) == group.Key).ToList();
                return new HoleMerge(group.Key, group.Count(), groupHoles.Sum(item => size[item.Hole]), Math.Round(groupHoles.Min(item => item.Fraction), 3));
            })
            .OrderBy(merge => merge.Label)
            .ToList();
    }
}
