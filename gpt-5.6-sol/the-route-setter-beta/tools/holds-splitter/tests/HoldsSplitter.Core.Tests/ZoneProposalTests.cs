using System.Numerics;
using HoldsSplitter.Core.Zones;
using Xunit.Abstractions;

namespace HoldsSplitter.Core.Tests;

/// <summary>
/// Proposta automatica delle zone (§6.9, §10.2 "Zone") su cupole sintetiche con rumore di colore e ombre: proposta sulla
/// presa a due colori, nessuna proposta sulla presa a colore unico, anche con una variazione graduale di luminosità.
/// Questi casi tarano la soglia di separazione (<see cref="ZoneProposalOptions.MinSeparation"/>).
/// </summary>
public sealed class ZoneProposalTests(ITestOutputHelper output)
{
    private const double Radius = 25;

    /// <summary>Rosa chiaro (grip) e rosa scuro (lucido), i due toni della presa rosa del checkpoint 3.</summary>
    private static readonly Vector3 LightPink = ZoneTestMeshes.Srgb(232, 140, 170);
    private static readonly Vector3 DarkPink = ZoneTestMeshes.Srgb(176, 62, 108);

    /// <summary>Ombreggiatura graduale tipo occlusione ambientale: più scura verso la base (fattore da 0,45 a 1).</summary>
    private static float Occlusion(Vector3 position) => (float)(0.45 + 0.55 * Math.Clamp(position.Z / Radius, 0, 1));

    /// <summary>Luce laterale avvolgente: un lato della presa più scuro dell'altro (fattore da 0,35 a 1).</summary>
    private static float SideLight(Vector3 normal) => (float)(0.35 + 0.65 * (0.5 + 0.5 * Vector3.Dot(normal, Vector3.Normalize(new Vector3(1, 0.3f, 0.4f)))));

    private ZoneProposal Run(string name, Zones.ZoneProposal proposal)
    {
        output.WriteLine($"{name}: proposta={proposal.Proposed} separazione={proposal.Separation:0.00} valle={proposal.ValleyRatio:0.00} ΔE={proposal.CenterDistance:0.0} quote={string.Join("/", proposal.SampleFractions)} — {proposal.Message}");
        return proposal;
    }

    [Fact]
    public void UniformColorWithNoiseGivesNoProposal()
    {
        var mesh = ZoneTestMeshes.Dome(Radius, 40, 80, (_, _) => LightPink, noiseBytes: 8);
        var proposal = Run("colore unico con rumore", ZoneProposer.Propose(mesh));
        Assert.False(proposal.Proposed);
        Assert.Null(proposal.Labels);
    }

    [Fact]
    public void GradualLightnessVariationGivesNoProposal()
    {
        // Colore unico con le ombre di una scansione: variazione graduale di luminosità (dalla base alla cima) e rumore.
        var occluded = ZoneTestMeshes.Dome(Radius, 40, 80, (p, _) => LightPink * Occlusion(p), noiseBytes: 6);
        Assert.False(Run("colore unico, ombra graduale verso la base", ZoneProposer.Propose(occluded)).Proposed);

        // Colore unico illuminato di lato: un lato più scuro dell'altro, con continuità.
        var sideLit = ZoneTestMeshes.Dome(Radius, 40, 80, (_, n) => ZoneTestMeshes.Srgb(240, 120, 20) * SideLight(n), noiseBytes: 6, seed: 11);
        Assert.False(Run("colore unico, luce laterale", ZoneProposer.Propose(sideLit)).Proposed);

        // Le due cose insieme, su un colore poco saturo.
        var both = ZoneTestMeshes.Dome(Radius, 40, 80, (p, n) => ZoneTestMeshes.Srgb(150, 150, 160) * Occlusion(p) * SideLight(n), noiseBytes: 5, seed: 3);
        Assert.False(Run("grigio, ombra e luce laterale", ZoneProposer.Propose(both)).Proposed);

        // Ombra forte e non lineare (fattore da 0,15 a 1, quadratico) su un colore saturo, senza rumore.
        var strong = ZoneTestMeshes.Dome(Radius, 40, 80, (p, _) => ZoneTestMeshes.Srgb(30, 90, 200) * (float)(0.15 + 0.85 * Math.Pow(p.Z / Radius, 2)));
        Assert.False(Run("blu, ombra forte quadratica", ZoneProposer.Propose(strong)).Proposed);

        // Ombra solo nella fascia bassa (raccordo con il pannello), il resto uniforme.
        var band = ZoneTestMeshes.Dome(Radius, 40, 80, (p, _) => LightPink * (float)Math.Min(1, 0.3 + p.Z / (0.3 * Radius)), noiseBytes: 4, seed: 5);
        Assert.False(Run("rosa, ombra nella fascia bassa", ZoneProposer.Propose(band)).Proposed);
    }

    [Fact]
    public void TwoColorsSeparatedByAnEdgeGiveAProposal()
    {
        // Calotta superiore (z > 0,55 R) rosa scuro, resto rosa chiaro; ombre e rumore come sopra.
        static bool IsCap(Vector3 p) => p.Z > 0.55 * Radius;
        var mesh = ZoneTestMeshes.Dome(Radius, 40, 80, (p, n) => (IsCap(p) ? DarkPink : LightPink) * Occlusion(p) * (0.6f + 0.4f * SideLight(n)), noiseBytes: 6);
        var proposal = Run("due toni di rosa con ombre", ZoneProposer.Propose(mesh));
        Assert.True(proposal.Proposed);
        Assert.NotNull(proposal.Labels);
        Assert.Equal(mesh.TriangleCount, proposal.Labels!.Length);

        // Il candidato "lucido" è l'insieme più scuro: la calotta.
        var truth = ZoneTestMeshes.TruthLabels(mesh, IsCap);
        var agreement = ZoneTestMeshes.Agreement(mesh, proposal.Labels, truth);
        output.WriteLine($"accordo con la verità: {agreement:P1}; quote d'area {string.Join("/", proposal.AreaFractions)}");
        Assert.True(agreement > 0.93, $"accordo {agreement:P1}");
        Assert.True(proposal.CentersLab[1][0] < proposal.CentersLab[0][0], "il lucido proposto deve essere il più scuro");
        Assert.InRange(proposal.AreaFractions[1], 0.25, 0.6);
    }

    [Fact]
    public void SameLightnessDifferentHueProposesTheMoreSaturatedAsGlossy()
    {
        // Due colori di uguale luminosità: arancione saturo sulla metà x > 0, beige sull'altra.
        var orange = ZoneTestMeshes.Srgb(214, 120, 40);
        var beige = ZoneTestMeshes.Srgb(176, 145, 120);
        var mesh = ZoneTestMeshes.Dome(Radius, 40, 80, (p, _) => p.X > 2 ? orange : beige, noiseBytes: 5);
        var proposal = Run("stessa luminosità, tinta diversa", ZoneProposer.Propose(mesh));
        Assert.True(proposal.Proposed);
        var truth = ZoneTestMeshes.TruthLabels(mesh, p => p.X > 2);
        Assert.True(ZoneTestMeshes.Agreement(mesh, proposal.Labels!, truth) > 0.93);
        var glossy = new LabColor(proposal.CentersLab[1][0], proposal.CentersLab[1][1], proposal.CentersLab[1][2]);
        var grip = new LabColor(proposal.CentersLab[0][0], proposal.CentersLab[0][1], proposal.CentersLab[0][2]);
        Assert.True(glossy.Chroma > grip.Chroma);
    }

    [Fact]
    public void SmallSecondColorGivesNoProposal()
    {
        // La seconda zona copre circa il 5% della superficie: sotto il 10% richiesto.
        static bool IsTip(Vector3 p) => p.Z > 0.95 * Radius;
        var mesh = ZoneTestMeshes.Dome(Radius, 40, 80, (p, _) => IsTip(p) ? DarkPink : LightPink, noiseBytes: 4);
        var proposal = Run("seconda zona piccola", ZoneProposer.Propose(mesh));
        Assert.False(proposal.Proposed);
        Assert.Contains("10", proposal.Message);
    }

    [Fact]
    public void ReconstructedVerticesAreIgnored()
    {
        // Metà della cupola "inventata" dal riempimento: grigio medio, da non considerare come un secondo colore.
        var mesh = ZoneTestMeshes.Dome(Radius, 40, 80, (_, _) => LightPink, noiseBytes: 4, reconstructed: p => p.X > 5);
        var proposal = Run("vertici ricostruiti", ZoneProposer.Propose(mesh));
        Assert.False(proposal.Proposed);
    }

    [Fact]
    public void MajorityVoteRemovesIsolatedTriangles()
    {
        var mesh = ZoneTestMeshes.Dome(Radius, 20, 40, (_, _) => LightPink);
        var adjacency = ZoneMeshTools.TriangleAdjacency(mesh.Triangles);
        Assert.DoesNotContain(-1, adjacency);
        var labels = new int[mesh.TriangleCount];
        labels[100] = 1;
        labels[300] = -1;
        ZoneMeshTools.MajoritySmooth(labels, adjacency, 3);
        Assert.All(labels, label => Assert.Equal(0, label));

        // Una zona compatta resta.
        var cap = ZoneTestMeshes.TruthLabels(mesh, p => p.Z > 0.5 * Radius);
        var smoothed = (int[])cap.Clone();
        ZoneMeshTools.MajoritySmooth(smoothed, adjacency, 5);
        Assert.True(ZoneTestMeshes.Agreement(mesh, cap, smoothed) > 0.97);
    }

    [Fact]
    public void ZoneMeanColorsFollowTheWorkerRule()
    {
        // Calotta scura e corpo chiaro; ogni zona ha il colore della propria parte (il 10% più scuro escluso).
        static bool IsCap(Vector3 p) => p.Z > 0.55 * Radius;
        var mesh = ZoneTestMeshes.Dome(Radius, 30, 60, (p, _) => IsCap(p) ? DarkPink : LightPink);
        var labels = ZoneTestMeshes.TruthLabels(mesh, IsCap);
        var means = ZoneMeshTools.ZoneMeanColors(mesh, labels);
        Assert.NotNull(means[0]);
        Assert.NotNull(means[1]);
        Assert.True(Vector3.Distance(means[0]!.Value, LightPink) < 0.02, $"grip {means[0]}");
        Assert.True(Vector3.Distance(means[1]!.Value, DarkPink) < 0.04, $"lucido {means[1]}");

        var materials = HoldZones.Materials(mesh, labels, new Vector3(0.5f, 0.5f, 0.5f));
        Assert.Equal(2, materials.Count);
        Assert.Equal(0.9f, materials[0].Roughness);
        Assert.Equal(0.25f, materials[1].Roughness);
        Assert.Equal(means[1]!.Value.X * 0.85f, materials[1].BaseColorLinear.X, 5);

        // Tutta lucida: una primitiva con il materiale lucido e il colore medio della presa.
        var allGlossy = HoldZones.Materials(mesh, Enumerable.Repeat(1, mesh.TriangleCount).ToArray(), new Vector3(0.5f, 0.4f, 0.3f));
        var single = Assert.Single(allGlossy);
        Assert.Equal("lucido", single.Name);
        Assert.Equal(0.5f * 0.85f, single.BaseColorLinear.X, 5);
    }
}
