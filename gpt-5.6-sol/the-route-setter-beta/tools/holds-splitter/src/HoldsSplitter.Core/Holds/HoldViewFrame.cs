using HoldsSplitter.Core.Geometry;

namespace HoldsSplitter.Core.Holds;

/// <summary>
/// Riferimento del modello del visualizzatore (<c>view.glb</c>) e conversione verso il riferimento della presa (§5.1).
/// </summary>
/// <remarks>
/// Il visualizzatore usa la stessa convenzione dei GLB esportati (§5.3): gli assi sono quelli del riferimento della
/// presa (X lungo il lato lungo del pannello, Y lungo il lato corto, Z fuori dalla parete, terna destrorsa), l'origine è
/// la stessa e l'unità è il metro. Nessuno scambio di assi e nessuna specchiatura: un punto cliccato sul modello in
/// metri diventa il punto della presa in millimetri moltiplicando per 1000. La stessa funzione esiste nell'interfaccia
/// (<c>web/src/holds/viewFrame.ts</c>); i test di entrambe le parti usano gli stessi valori di riferimento.
/// </remarks>
public static class HoldViewFrame
{
    /// <summary>Metri per millimetro.</summary>
    public const double MetersPerMillimeter = 0.001;

    /// <summary>Da coordinate del visualizzatore (metri) al riferimento della presa (millimetri).</summary>
    public static Vec3d ViewToHoldMm(Vec3d viewMeters) => new(viewMeters.X / MetersPerMillimeter, viewMeters.Y / MetersPerMillimeter, viewMeters.Z / MetersPerMillimeter);

    /// <summary>Dal riferimento della presa (millimetri) alle coordinate del visualizzatore (metri).</summary>
    public static Vec3d HoldMmToView(Vec3d holdMm) => new(holdMm.X * MetersPerMillimeter, holdMm.Y * MetersPerMillimeter, holdMm.Z * MetersPerMillimeter);
}
