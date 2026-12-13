using System.Net;
using System.Net.Http.Json;

namespace HoldsSplitter.Api.Tests;

/// <summary>
/// Navigazione del file system e ispezione (§9.2): solo percorsi assoluti locali, solo cartelle e file <c>.glb</c>.
/// </summary>
public sealed class FileSystemApiTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    [Fact]
    public async Task ListsDrivesWithoutPath()
    {
        using var client = factory.CreateClient();
        var body = await (await client.GetAsync("/api/fs")).Json();
        Assert.Null((string?)body["path"]);
        Assert.Contains(body["entries"]!.AsArray(), entry => (string?)entry!["kind"] == "drive");
    }

    [Fact]
    public async Task ListsOnlyDirectoriesAndGlbFiles()
    {
        var folder = Path.GetDirectoryName(factory.ModelPath)!;
        Directory.CreateDirectory(Path.Combine(folder, "sottocartella"));
        File.WriteAllText(Path.Combine(folder, "appunti.txt"), "non elencato");
        File.WriteAllText(Path.Combine(folder, "falso.glbx"), "non elencato");

        using var client = factory.CreateClient();
        var response = await client.GetAsync($"/api/fs?path={Uri.EscapeDataString(folder)}");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await response.Json();
        var entries = body["entries"]!.AsArray().Select(entry => ((string)entry!["name"]!, (string)entry["kind"]!)).ToList();
        Assert.Equal([("sottocartella", "directory"), ("sintetico.glb", "file")], entries);
        Assert.Equal(Path.GetDirectoryName(folder), (string?)body["parent"]);
    }

    [Theory]
    [InlineData("relativo\\cartella", HttpStatusCode.BadRequest)]
    [InlineData("..\\..", HttpStatusCode.BadRequest)]
    [InlineData("\\\\server\\condivisione", HttpStatusCode.BadRequest)]
    [InlineData("C:\\cartella-che-non-esiste-holds-splitter", HttpStatusCode.NotFound)]
    public async Task RejectsInvalidPaths(string path, HttpStatusCode expected)
    {
        using var client = factory.CreateClient();
        var response = await client.GetAsync($"/api/fs?path={Uri.EscapeDataString(path)}");
        Assert.Equal(expected, response.StatusCode);
        Assert.False(string.IsNullOrEmpty((string?)(await response.Json())["error"]));
    }

    [Fact]
    public async Task InspectsGlbAndRejectsOtherFiles()
    {
        using var client = factory.CreateClient();
        var response = await client.PostAsJsonAsync("/api/inspect", new { path = factory.ModelPath });
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var info = (await response.Json())["info"]!;
        Assert.True((long)info["vertexCount"]! > 1000);
        Assert.True((bool)info["hasVertexColor"]!);

        var text = Path.Combine(factory.Directory, "testo.txt");
        File.WriteAllText(text, "x");
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync("/api/inspect", new { path = text })).StatusCode);

        var fake = Path.Combine(factory.Directory, "finto.glb");
        File.WriteAllText(fake, "non è un glb");
        Assert.Equal(HttpStatusCode.UnprocessableEntity, (await client.PostAsJsonAsync("/api/inspect", new { path = fake })).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await client.PostAsJsonAsync("/api/inspect", new { path = Path.Combine(factory.Directory, "manca.glb") })).StatusCode);
    }
}
