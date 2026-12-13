using HoldsSplitter.Core.Imaging;

namespace HoldsSplitter.Core.Tests;

/// <summary>
/// Colori delle regioni: l'interfaccia (web/src/identify/overlay.ts) usa la stessa formula, verificata sugli stessi valori.
/// </summary>
public sealed class RasterImagesColorTests
{
    [Theory]
    [InlineData(1, 38, 101, 255)]
    [InlineData(2, 164, 255, 38)]
    [InlineData(37, 255, 38, 210)]
    public void RegionColorMatchesTheWebInterface(int id, byte r, byte g, byte b)
    {
        Assert.Equal(new[] { r, g, b }, RasterImages.RegionColor(id));
    }
}
