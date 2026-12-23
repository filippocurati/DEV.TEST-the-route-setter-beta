using HoldsSplitter.Api.Sessions;
using HoldsSplitter.Core.Holds;
using HoldsSplitter.Core.Ply;
using HoldsSplitter.Core.Sessions;
using HoldsSplitter.Core.Smoothing;
using HoldsSplitter.Core.Zones;

namespace HoldsSplitter.Api.Endpoints;

/// <summary>
/// Quadro unico delle levigature di una presa (levigatura della ricostruzione, "liscia qui", levigatura della presa,
/// levigatura della zona lucida) e mesh esatta di <c>recon.ply</c> per l'anteprima dal vivo nel browser.
/// </summary>
public static class SmoothingEndpoints
{
    /// <summary>Registra gli endpoint.</summary>
    public static void Map(WebApplication app)
    {
        app.MapGet("/api/sessions/{id}/holds/{hid:int}/smoothing", Get);
        app.MapPatch("/api/sessions/{id}/holds/{hid:int}/smoothing", Patch);
        app.MapGet("/api/sessions/{id}/holds/{hid:int}/recon-mesh", ReconMesh);
    }

    private static IResult Get(string id, int hid, SessionService sessions, bool? metrics)
    {
        var session = sessions.OpenForRead(id);
        HoldEndpoints.ReadHold(session, hid);
        var directory = HoldCatalog.HoldDirectory(session.Directory, hid);
        return Results.Ok(SmoothingPanel.Read(directory, session.Document.User.HasGlossyHolds, metrics ?? true));
    }

    private static IResult Patch(string id, int hid, SmoothingPatch? patch, SessionService sessions, bool? metrics)
    {
        if (patch is null)
        {
            throw new ApiException(StatusCodes.Status400BadRequest, "Il corpo della richiesta deve essere un oggetto JSON.");
        }

        lock (sessions.Gate)
        {
            sessions.EnsureNotBusy(id);
            var session = sessions.OpenForRead(id);
            HoldEndpoints.ReadHold(session, hid);
            var directory = HoldCatalog.HoldDirectory(session.Directory, hid);
            bool immediate;
            try
            {
                immediate = SmoothingPanel.Apply(directory, patch, session.Document.User.HasGlossyHolds);
            }
            catch (ArgumentException exception)
            {
                throw new ApiException(StatusCodes.Status422UnprocessableEntity, exception.Message);
            }
            catch (InvalidOperationException exception)
            {
                throw new ApiException(StatusCodes.Status409Conflict, exception.Message);
            }

            if (immediate)
            {
                // La forma esportata è cambiata: l'export va rifatto (estrazione e ricostruzione restano valide).
                session.InvalidateAfter(Stages.Reconstruction);
            }

            return Results.Ok(SmoothingPanel.Read(directory, session.Document.User.HasGlossyHolds, metrics ?? true));
        }
    }

    private static IResult ReconMesh(string id, int hid, SessionService sessions, HttpContext http)
    {
        var session = sessions.OpenForRead(id);
        var hold = HoldEndpoints.ReadHold(session, hid);
        var directory = HoldCatalog.HoldDirectory(session.Directory, hid);
        var path = Path.Combine(directory, HoldDocument.FileNames.Recon);
        if (!File.Exists(path))
        {
            throw new ApiException(StatusCodes.Status404NotFound, "La presa non è ancora ricostruita.");
        }

        var mesh = PlyReader.Read(path);
        var positions = new byte[mesh.Positions.Length * 4];
        Buffer.BlockCopy(mesh.Positions, 0, positions, 0, positions.Length);
        var triangles = new byte[mesh.Triangles.Length * 4];
        Buffer.BlockCopy(mesh.Triangles, 0, triangles, 0, triangles.Length);
        if (!BitConverter.IsLittleEndian)
        {
            throw new ApiException(StatusCodes.Status500InternalServerError, "Piattaforma big-endian non supportata.");
        }

        http.Response.Headers.CacheControl = "no-cache";
        return Results.Ok(new ReconMeshResponse(
            HoldZones.ReconFingerprint(directory),
            mesh.VertexCount,
            mesh.TriangleCount,
            Convert.ToBase64String(positions),
            Convert.ToBase64String(triangles),
            hold.SmoothingFixedBelowZMm));
    }
}

/// <summary>Mesh esatta di <c>recon.ply</c> per i calcoli nel browser.</summary>
/// <param name="ReconFingerprint">Impronta di <c>recon.ply</c>.</param>
/// <param name="VertexCount">Vertici.</param>
/// <param name="TriangleCount">Triangoli.</param>
/// <param name="PositionsF32">Posizioni in mm, float32 little-endian (x, y, z per vertice), in base64: le stesse di <c>recon.ply</c> al bit.</param>
/// <param name="TrianglesU32">Indici dei triangoli, uint32 little-endian, in base64, nell'ordine di <c>recon.ply</c> (= <c>view.glb</c>).</param>
/// <param name="FixedBelowZMm">Quota sotto la quale (compresa) base e gonna restano ferme nella levigatura della presa, mm.</param>
public sealed record ReconMeshResponse(string? ReconFingerprint, int VertexCount, int TriangleCount, string PositionsF32, string TrianglesU32, double FixedBelowZMm);
