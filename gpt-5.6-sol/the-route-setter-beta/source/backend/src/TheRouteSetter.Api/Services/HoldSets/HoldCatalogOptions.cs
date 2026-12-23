using TheRouteSetter.Api.Models;

namespace TheRouteSetter.Api.Services.HoldSets;

/// <summary>
/// Elenchi chiusi dell'anagrafica prese: fonte unica per GET /api/hold-options e per la validazione.
/// I codici sono persistiti in hold.json: rinominarli rende non validi i dati gia salvati.
/// </summary>
public static class HoldCatalogOptions
{
    /// <summary>Tipologie di presa nell'ordine di presentazione.</summary>
    public static IReadOnlyList<HoldOption> HoldTypes { get; } =
    [
        new("maniglione", "Maniglione (jug)"),
        new("tacca", "Tacca (crimp)"),
        new("lista", "Lista / regletta (edge)"),
        new("svaso", "Svaso (sloper)"),
        new("pinza", "Pinza (pinch)"),
        new("rovescio", "Rovescio (undercling)"),
        new("laterale", "Laterale (sidepull)"),
        new("buco", "Buco / tasca (pocket)"),
        new("monodito", "Monodito"),
        new("bidito", "Bidito"),
        new("corno", "Corno (horn)"),
        new("appoggio", "Appoggio / piede (foothold)"),
        new("macro", "Macro"),
        new("volume", "Volume"),
    ];

    /// <summary>Sistemi di ancoraggio nell'ordine di presentazione.</summary>
    public static IReadOnlyList<HoldOption> Anchorings { get; } =
    [
        new("viti", "Viti"),
        new("bullone", "Bullone"),
        new("viti-e-bullone", "Viti e bullone"),
    ];

    /// <summary>Risposta completa di GET /api/hold-options.</summary>
    public static HoldOptionsResponse Response { get; } = new(HoldTypes, Anchorings);

    /// <summary>Verifica che il codice (esatto, sensibile alle maiuscole) sia una tipologia ammessa.</summary>
    public static bool IsValidType(string? code) => code is not null && HoldTypes.Any(option => option.Code == code);

    /// <summary>Verifica che il codice (esatto, sensibile alle maiuscole) sia un ancoraggio ammesso.</summary>
    public static bool IsValidAnchoring(string? code) => code is not null && Anchorings.Any(option => option.Code == code);
}
