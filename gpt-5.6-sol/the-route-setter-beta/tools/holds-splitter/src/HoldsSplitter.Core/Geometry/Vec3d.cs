namespace HoldsSplitter.Core.Geometry;

/// <summary>
/// Vettore tridimensionale in doppia precisione, usato per i calcoli di geometria del pannello.
/// </summary>
/// <param name="X">Componente X.</param>
/// <param name="Y">Componente Y.</param>
/// <param name="Z">Componente Z.</param>
public readonly record struct Vec3d(double X, double Y, double Z)
{
    /// <summary>Vettore nullo.</summary>
    public static Vec3d Zero => new(0, 0, 0);

    /// <summary>Lunghezza euclidea.</summary>
    public double Length => Math.Sqrt(X * X + Y * Y + Z * Z);

    /// <summary>Somma di due vettori.</summary>
    public static Vec3d operator +(Vec3d a, Vec3d b) => new(a.X + b.X, a.Y + b.Y, a.Z + b.Z);

    /// <summary>Differenza di due vettori.</summary>
    public static Vec3d operator -(Vec3d a, Vec3d b) => new(a.X - b.X, a.Y - b.Y, a.Z - b.Z);

    /// <summary>Opposto.</summary>
    public static Vec3d operator -(Vec3d a) => new(-a.X, -a.Y, -a.Z);

    /// <summary>Prodotto per uno scalare.</summary>
    public static Vec3d operator *(Vec3d a, double s) => new(a.X * s, a.Y * s, a.Z * s);

    /// <summary>Prodotto per uno scalare.</summary>
    public static Vec3d operator *(double s, Vec3d a) => a * s;

    /// <summary>Prodotto scalare.</summary>
    public static double Dot(Vec3d a, Vec3d b) => a.X * b.X + a.Y * b.Y + a.Z * b.Z;

    /// <summary>Prodotto vettoriale (terna destrorsa).</summary>
    public static Vec3d Cross(Vec3d a, Vec3d b) => new(
        a.Y * b.Z - a.Z * b.Y,
        a.Z * b.X - a.X * b.Z,
        a.X * b.Y - a.Y * b.X);

    /// <summary>Versore; il vettore nullo resta nullo.</summary>
    public Vec3d Normalized()
    {
        var length = Length;
        return length > 0 ? this * (1.0 / length) : this;
    }

    /// <summary>Componenti come array, per la serializzazione JSON.</summary>
    public double[] ToArray() => [X, Y, Z];

    /// <summary>Crea un vettore da un array di tre componenti.</summary>
    public static Vec3d FromArray(IReadOnlyList<double> values) => new(values[0], values[1], values[2]);
}
