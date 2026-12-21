namespace TheRouteSetter.Api.Models;

/// <summary>
/// Stato di una revisione di via; serializzato come stringa.
/// </summary>
public enum RevisionStatus
{
    /// <summary>Revisione aperta e modificabile.</summary>
    InCorso,

    /// <summary>Revisione chiusa e pronta per il montaggio; ancora aperta a una riapertura.</summary>
    Completata,

    /// <summary>Revisione montata sulla parete.</summary>
    Montata,

    /// <summary>Revisione rimossa dalla parete: solo storico.</summary>
    Smontata
}

/// <summary>
/// Dati modificabili di una zona.
/// </summary>
/// <param name="Name">Nome obbligatorio, da 1 a 80 caratteri dopo il trim.</param>
/// <param name="Description">Descrizione facoltativa, fino a 2000 caratteri.</param>
public sealed record ZoneWriteRequest(string? Name, string? Description);

/// <summary>
/// Zona di raggruppamento delle vie.
/// </summary>
/// <param name="Id">Identificativo generato dal server (32 cifre esadecimali minuscole).</param>
/// <param name="Name">Nome della zona.</param>
/// <param name="Description">Descrizione della zona.</param>
/// <param name="PhotoUrl">URL relativo della foto con cache busting, null se assente.</param>
/// <param name="RouteCount">Numero di vie della zona.</param>
/// <param name="CreatedAt">Istante di creazione (UTC).</param>
/// <param name="UpdatedAt">Istante dell'ultima modifica (UTC).</param>
public sealed record ZoneResponse(
    string Id,
    string Name,
    string Description,
    string? PhotoUrl,
    int RouteCount,
    DateTimeOffset CreatedAt,
    DateTimeOffset UpdatedAt);

/// <summary>
/// Dati modificabili di una via.
/// </summary>
/// <param name="Name">Nome obbligatorio, da 1 a 80 caratteri dopo il trim.</param>
/// <param name="Description">Descrizione facoltativa, fino a 2000 caratteri.</param>
/// <param name="ChainNumber">Numero della catena facoltativo, fino a 20 caratteri (ad esempio "12" o "12A").</param>
public sealed record RouteWriteRequest(string? Name, string? Description, string? ChainNumber = null);

/// <summary>
/// Revisione aperta diversa da quella che determina lo stato della via.
/// </summary>
/// <param name="Number">Numero della revisione aperta.</param>
/// <param name="Status">Stato della revisione aperta (InCorso o Completata).</param>
public sealed record OpenRevisionInfo(int Number, RevisionStatus Status);

/// <summary>
/// Voce dello storico degli stati di una revisione.
/// </summary>
/// <param name="Status">Stato assunto.</param>
/// <param name="At">Istante del passaggio (UTC).</param>
public sealed record StatusChange(RevisionStatus Status, DateTimeOffset At);

/// <summary>
/// Sommario di una via per gli elenchi.
/// </summary>
/// <param name="Id">Identificativo della via.</param>
/// <param name="ZoneId">Identificativo della zona.</param>
/// <param name="Name">Nome della via.</param>
/// <param name="Description">Descrizione della via.</param>
/// <param name="Status">Stato effettivo: della revisione montata se esiste, altrimenti dell'ultima.</param>
/// <param name="OpenRevision">Revisione aperta diversa da quella che determina lo stato, altrimenti null.</param>
/// <param name="CurrentRevision">Numero della revisione che determina lo stato.</param>
/// <param name="PreviewUrl">Anteprima della revisione aperta se esiste, altrimenti di quella corrente.</param>
/// <param name="HoldCount">Numero di prese della stessa revisione usata per l'anteprima.</param>
/// <param name="CreatedAt">Istante di creazione (UTC).</param>
/// <param name="UpdatedAt">Ultima modifica della via o di una sua revisione (UTC).</param>
/// <param name="ChainNumber">Numero della catena, stringa vuota se non indicato.</param>
public sealed record RouteSummary(
    string Id,
    string ZoneId,
    string Name,
    string Description,
    RevisionStatus Status,
    OpenRevisionInfo? OpenRevision,
    int CurrentRevision,
    string? PreviewUrl,
    int HoldCount,
    DateTimeOffset CreatedAt,
    DateTimeOffset UpdatedAt,
    string ChainNumber = "");

/// <summary>
/// Riepilogo di una revisione nel dettaglio via.
/// </summary>
/// <param name="Number">Numero progressivo da 1.</param>
/// <param name="Status">Stato della revisione.</param>
/// <param name="Version">Versione per la concorrenza ottimistica.</param>
/// <param name="HoldCount">Numero di prese.</param>
/// <param name="PreviewUrl">URL relativo dell'anteprima con cache busting, null se assente.</param>
/// <param name="SupersededBy">Revisione che l'ha sostituita in parete, altrimenti null.</param>
/// <param name="CreatedAt">Istante di creazione (UTC).</param>
/// <param name="UpdatedAt">Istante dell'ultima modifica (UTC).</param>
/// <param name="StatusHistory">Storico degli stati, dal piu vecchio.</param>
public sealed record RevisionSummary(
    int Number,
    RevisionStatus Status,
    int Version,
    int HoldCount,
    string? PreviewUrl,
    int? SupersededBy,
    DateTimeOffset CreatedAt,
    DateTimeOffset UpdatedAt,
    IReadOnlyList<StatusChange> StatusHistory);

/// <summary>
/// Dettaglio di una via: sommario piu elenco delle revisioni.
/// </summary>
/// <param name="Id">Identificativo della via.</param>
/// <param name="ZoneId">Identificativo della zona.</param>
/// <param name="Name">Nome della via.</param>
/// <param name="Description">Descrizione della via.</param>
/// <param name="Status">Stato effettivo: della revisione montata se esiste, altrimenti dell'ultima.</param>
/// <param name="OpenRevision">Revisione aperta diversa da quella che determina lo stato, altrimenti null.</param>
/// <param name="CurrentRevision">Numero della revisione che determina lo stato.</param>
/// <param name="PreviewUrl">Anteprima della revisione aperta se esiste, altrimenti di quella corrente.</param>
/// <param name="HoldCount">Numero di prese della stessa revisione usata per l'anteprima.</param>
/// <param name="CreatedAt">Istante di creazione (UTC).</param>
/// <param name="UpdatedAt">Ultima modifica della via o di una sua revisione (UTC).</param>
/// <param name="Revisions">Revisioni in ordine di numero.</param>
/// <param name="ChainNumber">Numero della catena, stringa vuota se non indicato.</param>
public sealed record RouteDetail(
    string Id,
    string ZoneId,
    string Name,
    string Description,
    RevisionStatus Status,
    OpenRevisionInfo? OpenRevision,
    int CurrentRevision,
    string? PreviewUrl,
    int HoldCount,
    DateTimeOffset CreatedAt,
    DateTimeOffset UpdatedAt,
    IReadOnlyList<RevisionSummary> Revisions,
    string ChainNumber = "");

/// <summary>
/// Posizione della camera salvata con la revisione.
/// </summary>
/// <param name="Position">Posizione [x, y, z] in metri.</param>
/// <param name="Target">Punto osservato [x, y, z] in metri.</param>
public sealed record CameraPlacement(double[] Position, double[] Target);

/// <summary>
/// Presa posizionata in una revisione. Oggetto estendibile: il riferimento al modello e holdId.
/// </summary>
/// <param name="HoldId">Identificativo del modello di presa (Hold&lt;numero&gt;), unico nella revisione.</param>
/// <param name="PhysicalState">"detached" oppure "attached".</param>
/// <param name="Position">Posizione [x, y, z] in metri.</param>
/// <param name="Rotation">Quaternione [x, y, z, w].</param>
/// <param name="AttachmentNormal">Normale di aggancio [x, y, z], null se non agganciata.</param>
/// <param name="ContactPoint">Punto di contatto [x, y, z], null se non agganciata.</param>
/// <param name="ContactFeatureId">Identificativo della feature di contatto, null se assente.</param>
/// <param name="TwistRadians">Rotazione attorno alla normale di aggancio in radianti.</param>
public sealed record HoldPlacement(
    string HoldId,
    string PhysicalState,
    double[] Position,
    double[] Rotation,
    double[]? AttachmentNormal,
    double[]? ContactPoint,
    int? ContactFeatureId,
    double TwistRadians);

/// <summary>
/// Revisione completa di una via, cosi come salvata su disco.
/// </summary>
/// <param name="RouteId">Identificativo della via.</param>
/// <param name="Number">Numero progressivo da 1.</param>
/// <param name="Status">Stato della revisione.</param>
/// <param name="Version">Versione per la concorrenza ottimistica, incrementata a ogni modifica.</param>
/// <param name="CreatedAt">Istante di creazione (UTC).</param>
/// <param name="UpdatedAt">Istante dell'ultima modifica (UTC).</param>
/// <param name="StatusHistory">Storico degli stati, dal piu vecchio.</param>
/// <param name="SupersededBy">Revisione che l'ha sostituita in parete, altrimenti null.</param>
/// <param name="Camera">Camera salvata, null se assente.</param>
/// <param name="Holds">Prese posizionate.</param>
public sealed record Revision(
    string RouteId,
    int Number,
    RevisionStatus Status,
    int Version,
    DateTimeOffset CreatedAt,
    DateTimeOffset UpdatedAt,
    IReadOnlyList<StatusChange> StatusHistory,
    int? SupersededBy,
    CameraPlacement? Camera,
    IReadOnlyList<HoldPlacement> Holds);

/// <summary>
/// Camera ricevuta dal client, validata prima del salvataggio.
/// </summary>
/// <param name="Position">Posizione [x, y, z].</param>
/// <param name="Target">Punto osservato [x, y, z].</param>
public sealed record CameraPlacementRequest(double[]? Position, double[]? Target);

/// <summary>
/// Presa ricevuta dal client, validata prima del salvataggio.
/// </summary>
/// <param name="HoldId">Identificativo conforme a Hold&lt;numero&gt;.</param>
/// <param name="PhysicalState">"detached" oppure "attached".</param>
/// <param name="Position">Posizione [x, y, z].</param>
/// <param name="Rotation">Quaternione [x, y, z, w].</param>
/// <param name="AttachmentNormal">Normale [x, y, z] oppure null.</param>
/// <param name="ContactPoint">Punto [x, y, z] oppure null.</param>
/// <param name="ContactFeatureId">Intero oppure null.</param>
/// <param name="TwistRadians">Numero finito obbligatorio.</param>
public sealed record HoldPlacementRequest(
    string? HoldId,
    string? PhysicalState,
    double[]? Position,
    double[]? Rotation,
    double[]? AttachmentNormal,
    double[]? ContactPoint,
    int? ContactFeatureId,
    double? TwistRadians);

/// <summary>
/// Nuovo contenuto di una revisione InCorso.
/// </summary>
/// <param name="ExpectedVersion">Versione letta dal client; se diversa la richiesta e rifiutata con 409.</param>
/// <param name="Camera">Camera da salvare, null per nessuna.</param>
/// <param name="Holds">Prese posizionate, al massimo 500, holdId unici.</param>
public sealed record RevisionContentRequest(
    int? ExpectedVersion,
    CameraPlacementRequest? Camera,
    IReadOnlyList<HoldPlacementRequest?>? Holds);

/// <summary>
/// Richiesta di cambio di stato di una revisione.
/// </summary>
/// <param name="Target">Stato di destinazione.</param>
/// <param name="ExpectedVersion">Versione letta dal client; se diversa la richiesta e rifiutata con 409.</param>
public sealed record StatusChangeRequest(RevisionStatus? Target, int? ExpectedVersion);

/// <summary>
/// Prese di una revisione Completata o Montata di un'altra via della zona.
/// </summary>
/// <param name="RouteId">Identificativo della via.</param>
/// <param name="RouteName">Nome della via.</param>
/// <param name="Revision">Numero della revisione.</param>
/// <param name="Status">Stato della revisione (Completata o Montata).</param>
/// <param name="Holds">Prese posizionate.</param>
public sealed record PlacedHoldsEntry(
    string RouteId,
    string RouteName,
    int Revision,
    RevisionStatus Status,
    IReadOnlyList<HoldPlacement> Holds);

/// <summary>
/// Immagine salvata (foto di zona o anteprima di revisione).
/// </summary>
/// <param name="Content">Byte dell'immagine.</param>
/// <param name="ContentType">Tipo MIME ricavato dai magic byte.</param>
/// <param name="LastModified">Data di ultima scrittura (UTC).</param>
public sealed record StoredImage(byte[] Content, string ContentType, DateTimeOffset LastModified);
