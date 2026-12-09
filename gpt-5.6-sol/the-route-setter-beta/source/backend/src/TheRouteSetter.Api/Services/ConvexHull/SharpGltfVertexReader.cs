using System.Numerics;
using SharpGLTF.Schema2;
using SharpGLTF.Validation;

namespace TheRouteSetter.Api.Services.ConvexHull;

/// <summary>
/// Legge le posizioni delle mesh GLB tramite SharpGLTF.
/// </summary>
public sealed class SharpGltfVertexReader : IGltfVertexReader
{
    // La validazione Strict rifiuta GLB che il browser carica (es. min/max incoerenti): i controlli restano a valle.
    private static readonly ReadSettings Settings = new() { Validation = ValidationMode.Skip };
    private static readonly string[] UnsupportedCompressions = ["KHR_draco_mesh_compression", "EXT_meshopt_compression"];

    /// <inheritdoc />
    public IReadOnlyList<Vector3> ReadVertices(string modelPath)
    {
        Vector3[] vertices;
        try
        {
            var model = ModelRoot.Load(modelPath, Settings);
            if (model.ExtensionsUsed.Intersect(UnsupportedCompressions, StringComparer.Ordinal).Any())
            {
                throw new ColliderGenerationException(ColliderFailureReasons.UnsupportedCompression);
            }

            // Come three.js: solo la scena di default; nodi orfani o di altre scene non sono renderizzati.
            var scene = model.DefaultScene ?? model.LogicalScenes.FirstOrDefault();
            vertices = (scene is null ? [] : Node.Flatten(scene))
                .Where(node => node.Mesh is not null)
                .SelectMany(node => node.Mesh!.Primitives.Select(primitive => (primitive, node.WorldMatrix)))
                .Select(item => (accessor: item.primitive.GetVertexAccessor("POSITION"), item.WorldMatrix))
                .Where(item => item.accessor is not null)
                .SelectMany(item => item.accessor!.AsVector3Array().Select(vertex => Vector3.Transform(vertex, item.WorldMatrix)))
                .Where(IsFinite)
                .Distinct()
                .ToArray();
        }
        catch (Exception exception) when (exception is not ColliderGenerationException)
        {
            // Senza validazione preventiva SharpGLTF puo fallire con eccezioni eterogenee su file corrotti.
            // Un'estensione richiesta e non supportata viene rifiutata gia al caricamento, citandone il nome.
            var compressed = UnsupportedCompressions.Any(name => exception.Message.Contains(name, StringComparison.Ordinal));
            throw new ColliderGenerationException(
                compressed ? ColliderFailureReasons.UnsupportedCompression : ColliderFailureReasons.UnreadableModel,
                exception);
        }

        if (vertices.Length < 4)
        {
            throw new ColliderGenerationException(ColliderFailureReasons.DegenerateGeometry);
        }

        return vertices;
    }

    /// <summary>
    /// Verifica che una posizione non contenga valori non numerici o infiniti.
    /// </summary>
    private static bool IsFinite(Vector3 vertex) =>
        float.IsFinite(vertex.X) && float.IsFinite(vertex.Y) && float.IsFinite(vertex.Z);
}
