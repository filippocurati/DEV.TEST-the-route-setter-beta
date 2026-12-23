using HoldsSplitter.Core.Holds;

namespace HoldsSplitter.Core.Photos;

/// <summary>
/// Dati per proiettare i vertici di una presa (riferimento della presa, o <c>view.glb</c>) su una foto allineata e
/// viceversa.
/// <para>
/// Formula esatta per un vertice di <c>view.glb</c> <c>v</c> (metri): <c>h = 1000·v</c> (mm, riferimento della presa);
/// <c>X = h.x + ox</c>, <c>Y = h.y + oy</c>, <c>Z = h.z + S(X, Y)</c> con <c>S(X, Y) = s0 + s1·X + s2·Y + s3·X² + s4·X·Y + s5·Y²</c>
/// (pannello, mm); poi la camera (<see cref="PhotoCamera"/>): <c>x_c = R·[X, Y, Z] + t</c>, distorsione radiale, pixel.
/// </para>
/// <para>
/// Approssimazione lineare (per uno shader): <see cref="ProjectionViewGlb"/> (3×4) applicata a <c>[v, 1]</c> dà
/// <c>[u·w, v·w, w]</c>; ignora la distorsione e linearizza la superficie del pannello al centro della presa. Lo scarto
/// massimo dalla formula esatta sull'ingombro della presa è in <see cref="ApproximationMaxErrorPx"/>.
/// </para>
/// </summary>
/// <param name="PhotoId">Foto.</param>
/// <param name="Width">Larghezza della foto a piena risoluzione.</param>
/// <param name="Height">Altezza della foto a piena risoluzione.</param>
/// <param name="Camera">Camera esatta (K, distorsione k1 k2, R e t pannello → camera, mm).</param>
/// <param name="OriginMm">Origine della presa nel pannello (ox, oy), mm.</param>
/// <param name="Surface">Superficie del pannello <c>S</c> (6 coefficienti, mm).</param>
/// <param name="ProjectionLocalMm">Matrice 3×4 approssimata per punti della presa in mm.</param>
/// <param name="ProjectionViewGlb">Matrice 3×4 approssimata per i vertici di <c>view.glb</c> (metri).</param>
/// <param name="ApproximationMaxErrorPx">Scarto massimo dell'approssimazione lineare sull'ingombro della presa, pixel.</param>
/// <param name="HoldRectPx">Rettangolo della presa nella foto [x0, y0, x1, y1] (pixel, con margine del 10%, ritagliato alla foto).</param>
/// <param name="InsideImageFraction">Quota del rettangolo (senza ritaglio) dentro la foto.</param>
/// <param name="InFront">Vero se la presa è davanti alla camera.</param>
/// <param name="ViewCos">Coseno tra la normale del pannello alla presa e la direzione verso la camera (1 = foto frontale).</param>
/// <param name="MmPerPx">Millimetri per pixel alla presa.</param>
/// <param name="DistanceMm">Distanza della camera dal centro della presa, mm.</param>
public sealed record HoldPhotoProjection(
    string PhotoId,
    int Width,
    int Height,
    PhotoCamera Camera,
    double[] OriginMm,
    double[] Surface,
    double[][] ProjectionLocalMm,
    double[][] ProjectionViewGlb,
    double ApproximationMaxErrorPx,
    double[] HoldRectPx,
    double InsideImageFraction,
    bool InFront,
    double ViewCos,
    double MmPerPx,
    double DistanceMm)
{
    /// <summary>Calcola i dati di proiezione della presa sulla foto.</summary>
    public static HoldPhotoProjection Compute(string photoId, PhotoCamera camera, HoldDocument hold, double[] surface)
    {
        var ox = hold.OriginPanelMm[0];
        var oy = hold.OriginPanelMm[1];
        var b = hold.RawBoundsMm is { Length: 6 } bounds && bounds.Any(value => value != 0) ? hold.RawBoundsMm : FromRegion(hold);
        double S(double x, double y) => surface[0] + surface[1] * x + surface[2] * y + surface[3] * x * x + surface[4] * x * y + surface[5] * y * y;
        (double X, double Y, double Z) ToPanel(double x, double y, double z) => (x + ox, y + oy, z + S(x + ox, y + oy));

        // Linearizzazione della superficie al centro della presa.
        var cxh = (b[0] + b[3]) / 2;
        var cyh = (b[1] + b[4]) / 2;
        var x0 = cxh + ox;
        var y0 = cyh + oy;
        var sx = surface[1] + 2 * surface[3] * x0 + surface[4] * y0;
        var sy = surface[2] + surface[4] * x0 + 2 * surface[5] * y0;
        var bz = S(x0, y0) - sx * x0 - sy * y0 + sx * ox + sy * oy;
        double[][] affine = [[1, 0, 0, ox], [0, 1, 0, oy], [sx, sy, 1, bz], [0, 0, 0, 1]];
        var p = camera.ProjectionMatrix();
        var local = Multiply(p, affine);
        var view = local.Select(row => new[] { row[0] * 1000, row[1] * 1000, row[2] * 1000, row[3] }).ToArray();

        // Ingombro proiettato (formula esatta) e scarto dell'approssimazione su una griglia dell'ingombro.
        double minU = double.PositiveInfinity, minV = double.PositiveInfinity, maxU = double.NegativeInfinity, maxV = double.NegativeInfinity;
        var maxError = 0.0;
        var inFront = true;
        for (var i = 0; i <= 4; i++)
        {
            for (var j = 0; j <= 4; j++)
            {
                for (var k = 0; k <= 2; k++)
                {
                    var x = b[0] + (b[3] - b[0]) * i / 4;
                    var y = b[1] + (b[4] - b[1]) * j / 4;
                    var z = b[2] + (b[5] - b[2]) * k / 2;
                    var (px, py, pz) = ToPanel(x, y, z);
                    var (u, v, depth) = camera.Project(px, py, pz);
                    inFront &= depth > 0;
                    minU = Math.Min(minU, u);
                    maxU = Math.Max(maxU, u);
                    minV = Math.Min(minV, v);
                    maxV = Math.Max(maxV, v);
                    var w = local[2][0] * x + local[2][1] * y + local[2][2] * z + local[2][3];
                    var ua = (local[0][0] * x + local[0][1] * y + local[0][2] * z + local[0][3]) / w;
                    var va = (local[1][0] * x + local[1][1] * y + local[1][2] * z + local[1][3]) / w;
                    maxError = Math.Max(maxError, Math.Sqrt((ua - u) * (ua - u) + (va - v) * (va - v)));
                }
            }
        }

        var marginU = (maxU - minU) * 0.1;
        var marginV = (maxV - minV) * 0.1;
        double[] rect = [minU - marginU, minV - marginV, maxU + marginU, maxV + marginV];
        var fullArea = Math.Max(1e-9, (rect[2] - rect[0]) * (rect[3] - rect[1]));
        double[] clipped = [Math.Clamp(rect[0], 0, camera.Width), Math.Clamp(rect[1], 0, camera.Height), Math.Clamp(rect[2], 0, camera.Width), Math.Clamp(rect[3], 0, camera.Height)];
        var inside = Math.Max(0, clipped[2] - clipped[0]) * Math.Max(0, clipped[3] - clipped[1]) / fullArea;

        var center = ToPanel(cxh, cyh, (b[2] + b[5]) / 2);
        var eye = camera.Center();
        var dx = eye[0] - center.X;
        var dy = eye[1] - center.Y;
        var dz = eye[2] - center.Z;
        var distance = Math.Sqrt(dx * dx + dy * dy + dz * dz);
        var normalLength = Math.Sqrt(sx * sx + sy * sy + 1);
        var cos = (-sx * dx - sy * dy + dz) / normalLength / Math.Max(1e-9, distance);
        var depthCenter = camera.ToCamera(center.X, center.Y, center.Z).Z;

        return new HoldPhotoProjection(
            photoId, camera.Width, camera.Height, camera, [ox, oy], (double[])surface.Clone(),
            Round(local, 9), Round(view, 9), Math.Round(maxError, 3),
            clipped.Select(value => Math.Round(value, 1)).ToArray(), Math.Round(inside, 4), inFront && depthCenter > 0,
            Math.Round(cos, 4), Math.Round(depthCenter / camera.Fx, 5), Math.Round(distance, 1));
    }

    private static double[] FromRegion(HoldDocument hold)
    {
        var r = hold.RegionBoundsMm;
        return [r[0], r[1], 0, r[2], r[3], 50];
    }

    private static double[][] Multiply(double[][] a, double[][] b)
    {
        var result = new double[a.Length][];
        for (var i = 0; i < a.Length; i++)
        {
            result[i] = new double[b[0].Length];
            for (var j = 0; j < b[0].Length; j++)
            {
                for (var k = 0; k < b.Length; k++)
                {
                    result[i][j] += a[i][k] * b[k][j];
                }
            }
        }

        return result;
    }

    private static double[][] Round(double[][] matrix, int digits) =>
        matrix.Select(row => row.Select(value => Math.Round(value, digits)).ToArray()).ToArray();
}
