using System.Text;
using HoldsSplitter.Core.Ply;

namespace HoldsSplitter.Core.Tests;

/// <summary>
/// Lettore e scrittore PLY (float32 e float64, proprietà aggiuntive) e risoluzione dei percorsi dello strumento.
/// </summary>
public sealed class PlyAndPathsTests : IDisposable
{
    private readonly TempDirectory _directory = new();

    public void Dispose() => _directory.Dispose();

    [Fact]
    public void RoundTripsBinaryFloat32()
    {
        var mesh = PrismBuilder.Build([(0, 0), (1, 0), (1, 1)], 2, -3, -2, 5, [10, 20, 30]);
        var path = _directory.File("mesh.ply");
        PlyWriter.Write(path, mesh, "prova");
        var read = PlyReader.Read(path);
        Assert.Equal(mesh.Positions, read.Positions);
        Assert.Equal(mesh.Colors, read.Colors);
        Assert.Equal(mesh.Triangles, read.Triangles);
    }

    [Fact]
    public void ReadsBinaryFloat64WithExtraProperty()
    {
        var path = _directory.File("double.ply");
        using (var stream = File.Create(path))
        {
            var header = "ply\nformat binary_little_endian 1.0\ncomment scritto dal test\nelement vertex 3\nproperty double x\nproperty double y\nproperty double z\n" +
                         "property uchar red\nproperty uchar green\nproperty uchar blue\nproperty uchar reconstructed\n" +
                         "element face 1\nproperty list uchar int vertex_indices\nend_header\n";
            stream.Write(Encoding.ASCII.GetBytes(header));
            using var writer = new BinaryWriter(stream);
            var vertices = new[] { (0.5, 1.25, -2.0, 1), (10.0, 0.0, 0.0, 0), (0.0, 10.0, 3.75, 1) };
            foreach (var (x, y, z, flag) in vertices)
            {
                writer.Write(x);
                writer.Write(y);
                writer.Write(z);
                writer.Write((byte)255);
                writer.Write((byte)128);
                writer.Write((byte)0);
                writer.Write((byte)flag);
            }

            writer.Write((byte)3);
            writer.Write(0);
            writer.Write(1);
            writer.Write(2);
        }

        var mesh = PlyReader.Read(path);
        Assert.Equal(new[] { 0.5f, 1.25f, -2f, 10f, 0f, 0f, 0f, 10f, 3.75f }, mesh.Positions);
        Assert.Equal([255, 128, 0, 255, 128, 0, 255, 128, 0], mesh.Colors!.Select(b => (int)b));
        Assert.Equal([1, 0, 1], mesh.ExtraByteProperties["reconstructed"].Select(b => (int)b));
        Assert.Equal(new[] { 0, 1, 2 }, mesh.Triangles);
    }

    [Fact]
    public void ReadsAsciiAndSplitsQuads()
    {
        var path = _directory.File("ascii.ply");
        File.WriteAllText(path,
            "ply\nformat ascii 1.0\nelement vertex 4\nproperty float x\nproperty float y\nproperty float z\n" +
            "element face 1\nproperty list uchar int vertex_indices\nend_header\n0 0 0\n1 0 0\n1 1 0\n0 1 0\n4 0 1 2 3\n");
        var mesh = PlyReader.Read(path);
        Assert.Equal(4, mesh.VertexCount);
        Assert.Null(mesh.Colors);
        Assert.Equal(2, mesh.TriangleCount);
    }

    [Fact]
    public void RejectsInvalidPly()
    {
        var path = _directory.File("bad.ply");
        File.WriteAllText(path, "non un ply");
        Assert.Throws<InvalidDataException>(() => PlyReader.Read(path));
    }

    [Fact]
    public void FindsToolRootFromTestBinaries()
    {
        var root = ToolPaths.FindRoot(AppContext.BaseDirectory);
        Assert.NotNull(root);
        Assert.True(File.Exists(Path.Combine(root!, "HoldsSplitter.sln")));
        Assert.Null(ToolPaths.FindRoot(_directory.Path));
    }

    [Fact]
    public void ResolvesRelativePathsAgainstToolRoot()
    {
        var root = ToolPaths.FindRoot(AppContext.BaseDirectory)!;
        var paths = ToolPaths.Resolve(new HoldsSplitterOptions(), startDirectory: Path.Combine(root, "src", "HoldsSplitter.Core"));
        Assert.Equal(root, paths.Root);
        Assert.Equal(Path.Combine(root, "sessions"), paths.SessionsRoot);
        Assert.Equal(Path.Combine(root, ".venv", "Scripts", "python.exe"), paths.PythonPath);
        Assert.Equal(Path.Combine(root, "worker"), paths.WorkerDirectory);

        var explicitRoot = ToolPaths.Resolve(new HoldsSplitterOptions
        {
            ToolRoot = _directory.Path,
            SessionsRoot = "../altre-sessioni",
            PythonPath = Path.Combine(_directory.Path, "py", "python.exe"),
        });
        Assert.Equal(Path.GetFullPath(Path.Combine(_directory.Path, "..", "altre-sessioni")), explicitRoot.SessionsRoot);
        Assert.Equal(Path.Combine(_directory.Path, "py", "python.exe"), explicitRoot.PythonPath);
        Assert.Equal(Path.Combine(_directory.Path, "worker"), explicitRoot.WorkerDirectory);
    }
}
