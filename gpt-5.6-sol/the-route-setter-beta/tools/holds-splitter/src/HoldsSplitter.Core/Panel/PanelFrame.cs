using HoldsSplitter.Core.Geometry;

namespace HoldsSplitter.Core.Panel;

/// <summary>
/// Riferimento del pannello (§5.1): origine in un angolo, X lungo il lato lungo, Y lungo il lato corto,
/// Z normale verso il lato delle prese, in millimetri. La terna è destrorsa.
/// La quota "piatta" è la distanza dal piano; l'altezza sopra il pannello sottrae la superficie quadratica.
/// </summary>
public sealed class PanelFrame
{
    /// <summary>
    /// Crea il riferimento e verifica che la terna sia destrorsa.
    /// </summary>
    public PanelFrame(Vec3d originFile, Vec3d axisX, Vec3d axisY, Vec3d axisZ, double mmPerUnit, double[]? surface = null)
    {
        OriginFile = originFile;
        AxisX = axisX;
        AxisY = axisY;
        AxisZ = axisZ;
        MmPerUnit = mmPerUnit;
        Surface = surface ?? new double[6];
        if (Surface.Length != 6)
        {
            throw new ArgumentException("La superficie deve avere sei coefficienti.", nameof(surface));
        }

        if (Determinant <= 0)
        {
            throw new InvalidOperationException("La terna del pannello non è destrorsa: le prese risulterebbero specchiate.");
        }
    }

    /// <summary>Origine del riferimento (angolo del rettangolo, sul piano), nel riferimento del file.</summary>
    public Vec3d OriginFile { get; }

    /// <summary>Asse X (lato lungo), versore nel riferimento del file.</summary>
    public Vec3d AxisX { get; }

    /// <summary>Asse Y (lato corto), versore nel riferimento del file: Y = Z × X.</summary>
    public Vec3d AxisY { get; }

    /// <summary>Asse Z (normale verso le prese), versore nel riferimento del file.</summary>
    public Vec3d AxisZ { get; }

    /// <summary>Scala: millimetri per unità del file.</summary>
    public double MmPerUnit { get; }

    /// <summary>
    /// Coefficienti della superficie <c>z = a + b·x + c·y + d·x² + e·x·y + f·y²</c> (x, y, z in millimetri).
    /// </summary>
    public double[] Surface { get; }

    /// <summary>Determinante della parte lineare della trasformazione dal file al pannello (positivo).</summary>
    public double Determinant => Vec3d.Dot(Vec3d.Cross(AxisX, AxisY), AxisZ) * MmPerUnit * MmPerUnit * MmPerUnit;

    /// <summary>Trasformazione affine dal riferimento del file al pannello, senza la superficie (quota dal piano).</summary>
    public Affine3d FileToPanelFlat
    {
        get
        {
            var s = MmPerUnit;
            var o = OriginFile;
            return new Affine3d(
                AxisX.X * s, AxisX.Y * s, AxisX.Z * s,
                AxisY.X * s, AxisY.Y * s, AxisY.Z * s,
                AxisZ.X * s, AxisZ.Y * s, AxisZ.Z * s,
                -Vec3d.Dot(AxisX, o) * s, -Vec3d.Dot(AxisY, o) * s, -Vec3d.Dot(AxisZ, o) * s);
        }
    }

    /// <summary>Quota della superficie del pannello nel punto (x, y), in millimetri.</summary>
    public double SurfaceAt(double x, double y)
    {
        var c = Surface;
        return c[0] + c[1] * x + c[2] * y + c[3] * x * x + c[4] * x * y + c[5] * y * y;
    }

    /// <summary>Converte un punto del file nel riferimento del pannello, con Z = altezza sopra la superficie.</summary>
    public Vec3d FileToPanel(Vec3d file)
    {
        var flat = FileToPanelFlat.Apply(file);
        return flat with { Z = flat.Z - SurfaceAt(flat.X, flat.Y) };
    }

    /// <summary>Converte un punto del pannello (Z = altezza sopra la superficie) nel riferimento del file.</summary>
    public Vec3d PanelToFile(Vec3d panel)
    {
        var zFlat = panel.Z + SurfaceAt(panel.X, panel.Y);
        var u = 1.0 / MmPerUnit;
        return OriginFile + AxisX * (panel.X * u) + AxisY * (panel.Y * u) + AxisZ * (zFlat * u);
    }

    /// <summary>Copia con una superficie diversa.</summary>
    public PanelFrame WithSurface(double[] surface) => new(OriginFile, AxisX, AxisY, AxisZ, MmPerUnit, surface);
}
