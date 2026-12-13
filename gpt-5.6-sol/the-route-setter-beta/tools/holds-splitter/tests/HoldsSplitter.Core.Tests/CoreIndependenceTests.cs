using HoldsSplitter.Core;

namespace HoldsSplitter.Core.Tests;

/// <summary>
/// Vincoli architetturali del nucleo (§8 del piano).
/// </summary>
public sealed class CoreIndependenceTests
{
    /// <summary>
    /// <c>HoldsSplitter.Core</c> non deve referenziare assembly ASP.NET.
    /// </summary>
    [Fact]
    public void CoreDoesNotReferenceAspNet()
    {
        var references = typeof(HoldsSplitterOptions).Assembly.GetReferencedAssemblies();
        Assert.DoesNotContain(references, reference => reference.Name!.StartsWith("Microsoft.AspNetCore", StringComparison.Ordinal));
    }

    /// <summary>
    /// Valori predefiniti delle impostazioni.
    /// </summary>
    [Fact]
    public void OptionsHaveDocumentedDefaults()
    {
        var options = new HoldsSplitterOptions();
        Assert.Equal("sessions", options.SessionsRoot);
        Assert.Equal(".venv/Scripts/python.exe", options.PythonPath);
        Assert.Equal("worker", options.WorkerDirectory);
    }
}
