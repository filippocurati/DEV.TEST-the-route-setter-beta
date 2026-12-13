using System.Globalization;

namespace HoldsSplitter.Core;

/// <summary>
/// Formato dei numeri per i testi mostrati all'utente: virgola decimale e punto per le migliaia.
/// Il progetto gira in modalità di globalizzazione invariante (la cultura «it-IT» non è disponibile),
/// quindi si parte dalla cultura invariante cambiando solo i separatori.
/// </summary>
public static class ItalianNumbers
{
    /// <summary>Fornitore di formato da passare a <see cref="string.Format(IFormatProvider, string, object[])"/>.</summary>
    public static readonly NumberFormatInfo Format = Create();

    private static NumberFormatInfo Create()
    {
        var format = (NumberFormatInfo)CultureInfo.InvariantCulture.NumberFormat.Clone();
        format.NumberDecimalSeparator = ",";
        format.NumberGroupSeparator = ".";
        format.PercentDecimalSeparator = ",";
        format.PercentGroupSeparator = ".";
        return NumberFormatInfo.ReadOnly(format);
    }
}
