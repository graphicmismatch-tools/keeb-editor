using Keeb.Core;

namespace KeebEditor;

/// <summary>
/// The attributes that give an element its help (Keeb.Core.Help, the same text the phone's editor shows): held down,
/// index.html's script shows it in a bubble; hovered, the browser shows it as a tooltip.
/// </summary>
public static class Hint
{
    public static Dictionary<string, object> Of(string id)
    {
        var t = Help.Get(id);
        return new() { ["data-help-title"] = t.Title, ["data-help"] = t.Text, ["title"] = $"{t.Title}: {t.Text}" };
    }

    /// <summary>For a palette action: its name and what it does.</summary>
    public static Dictionary<string, object> Of(string name, KeyAction action)
    {
        var text = Help.Explain(action);
        return new() { ["data-help-title"] = name, ["data-help"] = text, ["title"] = $"{name}: {text}" };
    }
}
