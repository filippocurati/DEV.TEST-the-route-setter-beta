using HoldsSplitter.Api.Sessions;
using HoldsSplitter.Core;
using HoldsSplitter.Core.Holds;
using HoldsSplitter.Core.Ply;
using HoldsSplitter.Core.Reconstruction;
using HoldsSplitter.Core.Sessions;
using HoldsSplitter.Core.Zones;

namespace HoldsSplitter.Api.Endpoints;

/// <summary>
/// Zone grip e lucido di una presa (§6.9, §9.2): lettura, salvataggio, rimozione e proposta automatica. La lettura
/// funziona sempre; salvataggio, rimozione e proposta richiedono le prese lucide attive nella sessione.
/// </summary>
public static class ZoneEndpoints
{
    /// <summary>Registra gli endpoint.</summary>
    public static void Map(WebApplication app)
    {
        app.MapGet("/api/sessions/{id}/holds/{hid:int}/zones", Get);
        app.MapPut("/api/sessions/{id}/holds/{hid:int}/zones", Put);
        app.MapDelete("/api/sessions/{id}/holds/{hid:int}/zones", Delete);
        app.MapPost("/api/sessions/{id}/holds/{hid:int}/zones/propose", Propose);
    }

    private static IResult Get(string id, int hid, SessionService sessions)
    {
        var session = sessions.OpenForRead(id);
        var hold = HoldEndpoints.ReadHold(session, hid);
        return Results.Ok(Describe(session, hold, HoldCatalog.HoldDirectory(session.Directory, hid)));
    }

    private static IResult Put(string id, int hid, ZonesRequest? request, SessionService sessions)
    {
        if (request is null)
        {
            throw new ApiException(StatusCodes.Status400BadRequest, "Il corpo della richiesta deve essere un oggetto JSON con reconFingerprint e labels.");
        }

        lock (sessions.Gate)
        {
            sessions.EnsureNotBusy(id);
            var session = sessions.OpenForRead(id);
            var hold = HoldEndpoints.ReadHold(session, hid);
            RequireGlossy(session);
            var directory = HoldCatalog.HoldDirectory(session.Directory, hid);
            try
            {
                HoldZones.Save(directory, request.ReconFingerprint, request.Labels, request.Source, request.GlossySmoothingIterations ?? 0, request.GlossySmoothingStrength);
            }
            catch (ArgumentException exception)
            {
                throw new ApiException(StatusCodes.Status422UnprocessableEntity, exception.Message);
            }
            catch (InvalidOperationException exception)
            {
                throw new ApiException(StatusCodes.Status409Conflict, exception.Message);
            }

            session.InvalidateAfter(Stages.Reconstruction);
            return Results.Ok(Describe(session, hold, directory));
        }
    }

    private static IResult Delete(string id, int hid, SessionService sessions)
    {
        lock (sessions.Gate)
        {
            sessions.EnsureNotBusy(id);
            var session = sessions.OpenForRead(id);
            var hold = HoldEndpoints.ReadHold(session, hid);
            RequireGlossy(session);
            var directory = HoldCatalog.HoldDirectory(session.Directory, hid);
            if (HoldZones.Delete(directory))
            {
                session.InvalidateAfter(Stages.Reconstruction);
            }

            return Results.Ok(Describe(session, hold, directory));
        }
    }

    private static IResult Propose(string id, int hid, SessionService sessions)
    {
        var session = sessions.OpenForRead(id);
        HoldEndpoints.ReadHold(session, hid);
        RequireGlossy(session);
        var directory = HoldCatalog.HoldDirectory(session.Directory, hid);
        var fingerprint = HoldZones.ReconFingerprint(directory)
            ?? throw new ApiException(StatusCodes.Status409Conflict, "La presa non è ricostruita: la proposta delle zone lavora sulla mesh ricostruita.");
        var proposal = HoldZones.Propose(directory);
        return Results.Ok(new ZoneProposalResponse(fingerprint, proposal));
    }

    private static void RequireGlossy(Session session)
    {
        if (!session.Document.User.HasGlossyHolds)
        {
            throw new ApiException(StatusCodes.Status409Conflict,
                "Le prese lucide non sono attive in questa sessione: attivale nelle impostazioni della sessione per usare le zone.");
        }
    }

    /// <summary>Stato delle zone per il browser: etichette solo se valide, materiali come nell'export.</summary>
    private static ZonesResponse Describe(Session session, HoldDocument hold, string directory)
    {
        var glossy = session.Document.User.HasGlossyHolds;
        var status = HoldZones.Read(directory);
        var reconPath = Path.Combine(directory, HoldDocument.FileNames.Recon);
        IReadOnlyList<ZoneMaterialDto> materials = [];
        var triangleCount = 0;
        if (status.ReconFingerprint is not null)
        {
            var mesh = PlyReader.Read(reconPath);
            triangleCount = mesh.TriangleCount;
            var metrics = JsonFiles.ReadIfExists<ReconstructionMetrics>(Path.Combine(directory, HoldDocument.FileNames.Metrics));
            var labels = glossy && status.State == ZonesState.Valid ? status.Document!.Labels : null;

            // Materiali come nell'export, con il colore delle zone dai riporti di colore dalla foto (ambito zona); i colori
            // dalla foto su una selezione sono nell'aspetto finale (GET .../appearance).
            materials = Core.Photos.PhotoTransfers.Appearance(directory, mesh, labels, HoldZones.MeanColorLinear(metrics, hold), status.ReconFingerprint)
                .Materials.Where(material => material.Zone is 0 or 1)
                .Select(material => new ZoneMaterialDto(
                    material.Zone, material.Name,
                    [Math.Round(material.BaseColorLinear.X, 5), Math.Round(material.BaseColorLinear.Y, 5), Math.Round(material.BaseColorLinear.Z, 5)],
                    Math.Round(material.Roughness, 3)))
                .ToList();
        }

        var document = status.Document;
        return new ZonesResponse(
            glossy,
            status.State,
            glossy && status.State == ZonesState.Valid,
            status.ReconFingerprint,
            triangleCount,
            status.State == ZonesState.Valid ? document!.Labels : null,
            document?.Source,
            document?.UpdatedAt,
            document?.GlossyFraction,
            document?.Revision,
            materials,
            document?.GlossySmoothingIterations ?? 0,
            document?.GlossySmoothingStrength ?? ZoneSmoothing.Strengths.Normal);
    }
}

/// <summary>Salvataggio delle zone.</summary>
public sealed record ZonesRequest
{
    /// <summary>Impronta di <c>recon.ply</c> su cui sono state disegnate (dalla lettura delle zone).</summary>
    public string? ReconFingerprint { get; init; }

    /// <summary>Un'etichetta per triangolo di <c>recon.ply</c>: 0 = grip, 1 = lucido.</summary>
    public int[]? Labels { get; init; }

    /// <summary><c>proposta</c> se è la proposta automatica salvata senza modifiche, altrimenti <c>manuale</c>.</summary>
    public string? Source { get; init; }

    /// <summary>Passate di levigatura della zona lucida, da 0 (nessuna, valore predefinito) a 100.</summary>
    public int? GlossySmoothingIterations { get; init; }

    /// <summary>Intensità della levigatura: <c>normale</c> (valore predefinito) o <c>forte</c>.</summary>
    public string? GlossySmoothingStrength { get; init; }
}

/// <summary>Materiale come nell'export (§5.3).</summary>
/// <param name="Zone">0 = grip, 1 = lucido.</param>
/// <param name="Name">Nome del materiale.</param>
/// <param name="BaseColorLinear">Colore lineare (già moltiplicato per 0,85 per il lucido).</param>
/// <param name="Roughness"><c>roughnessFactor</c>.</param>
public sealed record ZoneMaterialDto(int Zone, string Name, double[] BaseColorLinear, double Roughness);

/// <summary>Stato delle zone di una presa.</summary>
/// <param name="Enabled">Prese lucide attive nella sessione.</param>
/// <param name="State">Nessuna zona, valide o non più valide (presa ricostruita dopo il salvataggio).</param>
/// <param name="Used">Vero se anteprima ed export usano le zone (attive e valide).</param>
/// <param name="ReconFingerprint">Impronta della ricostruzione attuale, da rimandare al salvataggio; nulla se non ricostruita.</param>
/// <param name="TriangleCount">Triangoli della ricostruzione attuale.</param>
/// <param name="Labels">Etichette salvate, solo se valide.</param>
/// <param name="Source">Origine delle zone salvate.</param>
/// <param name="UpdatedAt">Data del salvataggio.</param>
/// <param name="GlossyFraction">Quota d'area lucida delle zone salvate.</param>
/// <param name="Revision">Revisione delle zone salvate.</param>
/// <param name="Materials">Materiali che l'export scriverebbe ora (uno o due).</param>
/// <param name="GlossySmoothingIterations">Passate di levigatura della zona lucida salvate (0 senza zone).</param>
/// <param name="GlossySmoothingStrength">Intensità della levigatura salvata (<c>normale</c> o <c>forte</c>).</param>
public sealed record ZonesResponse(
    bool Enabled, ZonesState State, bool Used, string? ReconFingerprint, int TriangleCount, int[]? Labels, string? Source,
    DateTimeOffset? UpdatedAt, double? GlossyFraction, string? Revision, IReadOnlyList<ZoneMaterialDto> Materials,
    int GlossySmoothingIterations, string GlossySmoothingStrength);

/// <summary>Proposta automatica, non salvata.</summary>
/// <param name="ReconFingerprint">Impronta della ricostruzione su cui è calcolata.</param>
/// <param name="Proposal">Esito.</param>
public sealed record ZoneProposalResponse(string ReconFingerprint, ZoneProposal Proposal);
