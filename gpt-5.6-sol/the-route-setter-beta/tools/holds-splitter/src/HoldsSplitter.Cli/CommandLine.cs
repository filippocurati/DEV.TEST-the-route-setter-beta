using System.Globalization;

namespace HoldsSplitter.Cli;

/// <summary>
/// Argomenti della riga di comando: comando, argomenti posizionali, opzioni <c>--nome valore</c> e opzioni senza valore.
/// </summary>
public sealed class CommandLine
{
    private static readonly HashSet<string> Flags = new(StringComparer.Ordinal)
    {
        "--glossy", "--force", "--include-review", "--no-auto-cell", "--help", "--noisy-band", "--realign", "--save", "--clear",
    };

    private readonly Dictionary<string, string> _options = new(StringComparer.Ordinal);
    private readonly HashSet<string> _flags = new(StringComparer.Ordinal);
    private readonly HashSet<string> _used = new(StringComparer.Ordinal);

    /// <summary>Analizza gli argomenti.</summary>
    public CommandLine(IReadOnlyList<string> args)
    {
        Command = args.Count > 0 ? args[0] : string.Empty;
        for (var k = 1; k < args.Count; k++)
        {
            var argument = args[k];
            if (argument.StartsWith("--", StringComparison.Ordinal))
            {
                if (Flags.Contains(argument))
                {
                    _flags.Add(argument);
                    continue;
                }

                if (k + 1 >= args.Count)
                {
                    throw new ArgumentException($"Manca il valore dell'opzione {argument}.");
                }

                _options[argument] = args[++k];
            }
            else
            {
                Positional.Add(argument);
            }
        }
    }

    /// <summary>Comando.</summary>
    public string Command { get; }

    /// <summary>Argomenti posizionali.</summary>
    public List<string> Positional { get; } = [];

    /// <summary>Vero se l'opzione senza valore è presente.</summary>
    public bool Flag(string name)
    {
        _used.Add(name);
        return _flags.Contains(name);
    }

    /// <summary>Valore testuale di un'opzione, oppure <c>null</c>.</summary>
    public string? Text(string name)
    {
        _used.Add(name);
        return _options.TryGetValue(name, out var value) ? value : null;
    }

    /// <summary>Valore testuale obbligatorio.</summary>
    public string RequiredText(string name) => Text(name) ?? throw new ArgumentException($"Opzione obbligatoria mancante: {name}.");

    /// <summary>Valore numerico di un'opzione, oppure <c>null</c>.</summary>
    public double? Number(string name)
    {
        var text = Text(name);
        if (text is null)
        {
            return null;
        }

        return double.TryParse(text.Replace(',', '.'), NumberStyles.Float, CultureInfo.InvariantCulture, out var value)
            ? value
            : throw new ArgumentException($"Valore non numerico per {name}: {text}.");
    }

    /// <summary>Valore intero di un'opzione, oppure <c>null</c>.</summary>
    public int? Integer(string name)
    {
        var text = Text(name);
        if (text is null)
        {
            return null;
        }

        return int.TryParse(text, NumberStyles.Integer, CultureInfo.InvariantCulture, out var value)
            ? value
            : throw new ArgumentException($"Valore non intero per {name}: {text}.");
    }

    /// <summary>Elenco di identificativi separati da virgole, oppure <c>null</c>.</summary>
    public IReadOnlyCollection<int>? Ids(string name)
    {
        var text = Text(name);
        if (text is null)
        {
            return null;
        }

        return text.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            .Select(part => int.TryParse(part, NumberStyles.Integer, CultureInfo.InvariantCulture, out var id)
                ? id
                : throw new ArgumentException($"Identificativo non valido in {name}: {part}."))
            .ToHashSet();
    }

    /// <summary>Solleva un errore se ci sono opzioni non riconosciute dal comando.</summary>
    public void RejectUnknown()
    {
        var unknown = _options.Keys.Concat(_flags).Where(name => !_used.Contains(name)).ToArray();
        if (unknown.Length > 0)
        {
            throw new ArgumentException($"Opzioni non riconosciute per '{Command}': {string.Join(", ", unknown)}.");
        }
    }
}
