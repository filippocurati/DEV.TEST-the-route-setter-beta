using System.Numerics;
using MIConvexHull;

namespace TheRouteSetter.Api.Services.ConvexHull;

/// <summary>
/// Calcola l'inviluppo convesso tridimensionale tramite MIConvexHull.
/// </summary>
public sealed class MiConvexHullBuilder : IConvexHullBuilder
{
    /// <summary>
    /// Numero massimo di vertici dell'hull: oltre questa soglia le query Rapier nel browser diventano lente.
    /// </summary>
    public const int MaxHullVertices = 2048;

    /// <summary>
    /// Spessore minimo, in metri, di bounding box e hull: sotto 0,1 mm la presa non ha volume utilizzabile.
    /// </summary>
    public const double MinExtent = 1e-4;

    /// <inheritdoc />
    public ConvexHullGeometry Build(IReadOnlyList<Vector3> vertices)
    {
        var input = vertices.Select(vertex => new HullVertex(vertex)).ToArray();
        if (input.Length < 4 || MinimumExtent(input) < MinExtent)
        {
            throw new ColliderGenerationException(ColliderFailureReasons.DegenerateGeometry);
        }

        var hull = Compute(input);
        var hullVertices = Sort(hull.Points);
        if (hullVertices.Length > MaxHullVertices)
        {
            // Approssimazione interna: i punti scelti sono vertici dell'hull esatto.
            hull = Compute(SelectSupportPoints(hullVertices));
            hullVertices = Sort(hull.Points);
        }

        // Il bounding box non rivela una mesh piatta ruotata: si misura anche lo spessore dell'hull finale.
        if (MinimumThickness(hull.Faces, hullVertices) < MinExtent)
        {
            throw new ColliderGenerationException(ColliderFailureReasons.DegenerateGeometry);
        }

        var vertexIndices = hullVertices
            .Select((vertex, index) => (vertex, index))
            .ToDictionary(item => item.vertex, item => item.index);
        var coordinates = hullVertices
            .SelectMany(vertex => new[] { vertex.X, vertex.Y, vertex.Z })
            .ToArray();
        var indices = hull.Faces
            .Select(face => face.Vertices.Select(vertex => vertexIndices[vertex]).ToArray())
            .OrderBy(face => face.Min())
            .ThenBy(face => face[0])
            .ThenBy(face => face[1])
            .ThenBy(face => face[2])
            .SelectMany(face => face)
            .ToArray();

        return new ConvexHullGeometry(coordinates, indices);
    }

    /// <summary>
    /// Invoca MIConvexHull convertendo ogni suo fallimento in un errore di dominio.
    /// </summary>
    private static ConvexHull<HullVertex, HullFace> Compute(IList<HullVertex> points)
    {
        ConvexHullCreationResult<HullVertex, HullFace> creation;
        try
        {
            creation = MIConvexHull.ConvexHull.Create<HullVertex, HullFace>(points, 1e-10);
        }
        catch (Exception exception)
        {
            // Punti coplanari o collineari fanno fallire la libreria con eccezioni generiche.
            throw new ColliderGenerationException(ColliderFailureReasons.DegenerateGeometry, exception);
        }

        if (creation.Outcome != ConvexHullCreationResultOutcome.Success || creation.Result is null)
        {
            throw new ColliderGenerationException(
                ColliderFailureReasons.DegenerateGeometry,
                new InvalidDataException($"MIConvexHull: {creation.Outcome}, {creation.ErrorMessage}"));
        }

        return creation.Result;
    }

    /// <summary>
    /// Ordina i vertici per coordinate, rendendo deterministici documento e riduzione.
    /// </summary>
    private static HullVertex[] Sort(IEnumerable<HullVertex> points) => points
        .OrderBy(vertex => vertex.X)
        .ThenBy(vertex => vertex.Y)
        .ThenBy(vertex => vertex.Z)
        .ToArray();

    /// <summary>
    /// Restituisce la dimensione piu piccola del bounding box allineato agli assi.
    /// </summary>
    private static double MinimumExtent(HullVertex[] points) => new[]
    {
        points.Max(point => point.X) - points.Min(point => point.X),
        points.Max(point => point.Y) - points.Min(point => point.Y),
        points.Max(point => point.Z) - points.Min(point => point.Z)
    }.Min();

    /// <summary>
    /// Restituisce lo spessore minimo dell'hull misurato lungo le normali delle sue facce.
    /// </summary>
    private static double MinimumThickness(IEnumerable<HullFace> faces, HullVertex[] points)
    {
        var minimum = double.PositiveInfinity;
        foreach (var face in faces)
        {
            var origin = face.Vertices[0];
            var normal = Vector3D.Cross(Vector3D.Between(origin, face.Vertices[1]), Vector3D.Between(origin, face.Vertices[2]));
            var length = Math.Sqrt(Vector3D.Dot(normal, normal));
            if (length > 0)
            {
                var thickness = points.Max(point => Math.Abs(Vector3D.Dot(Vector3D.Between(origin, point), normal))) / length;
                minimum = Math.Min(minimum, thickness);
            }
        }

        return minimum;
    }

    /// <summary>
    /// Riduce un hull troppo dettagliato ai punti piu esterni lungo direzioni uniformi: al massimo uno per direzione.
    /// </summary>
    private static HullVertex[] SelectSupportPoints(HullVertex[] points)
    {
        var selected = new HashSet<HullVertex>();
        foreach (var (x, y, z) in SupportDirections())
        {
            var best = points[0];
            var bestDistance = double.NegativeInfinity;
            foreach (var point in points)
            {
                var distance = point.X * x + point.Y * y + point.Z * z;
                if (distance > bestDistance)
                {
                    best = point;
                    bestDistance = distance;
                }
            }

            selected.Add(best);
        }

        return selected.ToArray();
    }

    /// <summary>
    /// Elenca i sei assi, che conservano il bounding box, e una sfera di Fibonacci fino alla soglia di vertici.
    /// </summary>
    private static IEnumerable<(double X, double Y, double Z)> SupportDirections()
    {
        yield return (1, 0, 0);
        yield return (-1, 0, 0);
        yield return (0, 1, 0);
        yield return (0, -1, 0);
        yield return (0, 0, 1);
        yield return (0, 0, -1);

        var count = MaxHullVertices - 6;
        var goldenAngle = Math.PI * (3 - Math.Sqrt(5));
        for (var index = 0; index < count; index++)
        {
            var z = 1 - (2 * index + 1) / (double)count;
            var radius = Math.Sqrt(1 - z * z);
            yield return (radius * Math.Cos(goldenAngle * index), radius * Math.Sin(goldenAngle * index), z);
        }
    }

    /// <summary>
    /// Operazioni vettoriali in doppia precisione sulle posizioni dell'hull.
    /// </summary>
    private readonly record struct Vector3D(double X, double Y, double Z)
    {
        /// <summary>Vettore dal primo al secondo vertice.</summary>
        public static Vector3D Between(HullVertex from, HullVertex to) => new(to.X - from.X, to.Y - from.Y, to.Z - from.Z);

        /// <summary>Prodotto scalare.</summary>
        public static double Dot(Vector3D a, Vector3D b) => a.X * b.X + a.Y * b.Y + a.Z * b.Z;

        /// <summary>Prodotto vettoriale.</summary>
        public static Vector3D Cross(Vector3D a, Vector3D b) =>
            new(a.Y * b.Z - a.Z * b.Y, a.Z * b.X - a.X * b.Z, a.X * b.Y - a.Y * b.X);
    }

    /// <summary>
    /// Adatta una posizione numerica al contratto vertice di MIConvexHull.
    /// </summary>
    private sealed class HullVertex : IVertex
    {
        /// <summary>
        /// Inizializza il vertice dalla posizione GLB.
        /// </summary>
        public HullVertex(Vector3 position)
        {
            X = position.X;
            Y = position.Y;
            Z = position.Z;
            Position = [X, Y, Z];
        }

        /// <summary>
        /// Coordinata X usata per l'ordinamento deterministico.
        /// </summary>
        public double X { get; }

        /// <summary>
        /// Coordinata Y usata per l'ordinamento deterministico.
        /// </summary>
        public double Y { get; }

        /// <summary>
        /// Coordinata Z usata per l'ordinamento deterministico.
        /// </summary>
        public double Z { get; }

        /// <inheritdoc />
        public double[] Position { get; }
    }

    /// <summary>
    /// Rappresenta una faccia triangolare prodotta da MIConvexHull.
    /// </summary>
    private sealed class HullFace : ConvexFace<HullVertex, HullFace>;
}
