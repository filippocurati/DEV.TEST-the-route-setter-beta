namespace TheRouteSetter.Api.Services.Routes;

/// <summary>
/// Configura la cartella dei dati di zone, vie e revisioni.
/// </summary>
public sealed class RouteStorageOptions
{
    /// <summary>
    /// Nome della sezione di configurazione (sovrascrivibile con RouteStorage__RootPath).
    /// </summary>
    public const string SectionName = "RouteStorage";

    /// <summary>
    /// Cartella dei dati; se relativa e risolta rispetto al content root del backend.
    /// Default: routes-data nella radice asset, accanto a holds.
    /// </summary>
    public string RootPath { get; init; } = "../../../../routes-data";
}
