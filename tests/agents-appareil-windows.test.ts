import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { CARNET, SCENARIOS_BOUCLE } from './agents-appareil-scenarios.js';

/**
 * Z4-W / IA6 : la boucle d'agent portée en C# (`Humalis/AgentsAppareil.cs` produit), compilée par .NET 10
 * et rejouée sur les 18 scénarios communs : elle doit faire exactement ce que font JavaScript, Swift et Kotlin.
 */

const DOTNET = process.env.HUMALIS_DOTNET ?? 'dotnet';
const dotnetDisponible = () => spawnSync(DOTNET, ['--version'], { stdio: 'ignore' }).status === 0;

const CSPROJ = `<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <OutputType>Exe</OutputType>
    <TargetFramework>net10.0</TargetFramework>
    <Nullable>enable</Nullable>
    <ImplicitUsings>disable</ImplicitUsings>
    <LangVersion>latest</LangVersion>
    <UseAppHost>false</UseAppHost>
  </PropertyGroup>
</Project>
`;

const BOUCHONS = `using System;
using System.Collections.Generic;
using System.Threading.Tasks;

namespace Humalis;

public sealed class ErreurHumalis : Exception
{
    public bool SansReseau { get; }
    public ErreurHumalis(string message, bool sansReseau = false) : base(message) { SansReseau = sansReseau; }
}

public sealed class Fiche : Dictionary<string, object?> { }
public sealed class Liste : List<object?> { public Liste() { } public Liste(IEnumerable<object?> e) : base(e) { } }

public static class Configuration { public static string Identifiant = "essai.carnet"; }
public static class Memoire { public static string Dossier = System.IO.Path.GetTempPath(); }
public static class Messages { public static void Afficher(string texte, string genre = "info") { } }
public static class Session { public static string? IdCompte = null; }
public sealed class Effet : IDisposable { public Effet(Action action) { action(); } public void Dispose() { } }

public static class IaAppareil
{
    public static Task<IConversationAgentHumalis> OuvrirConversationAgent(string nom, string systeme, List<MessageAgent> historique, string decisionJson, string grammaire, string nomAgent)
        => throw new ErreurHumalis("aucun moteur dans l'essai");
}
`;

const PRINCIPAL = (scenariosJson: string) => `using System;
using System.Collections.Generic;
using System.Text.Json;
using System.Threading.Tasks;
using Humalis;

public sealed class FausseConversation : IConversationAgentHumalis
{
    private readonly List<string> sorties;
    private int index;
    public List<string> Entrees { get; } = new();
    public FausseConversation(List<string> sorties) { this.sorties = sorties; }
    public Task<string> Tour(string entree, Action<string> surBrut)
    {
        Entrees.Add(entree);
        var brut = sorties[Math.Min(index, sorties.Count - 1)];
        index++;
        surBrut(brut);
        return Task.FromResult(brut);
    }
    public void Fermer() { }
}

public sealed class FauxMoteur : IMoteurAgentHumalis
{
    public FausseConversation Conversation { get; }
    public string Systeme { get; private set; } = "";
    public FauxMoteur(List<string> sorties) { Conversation = new FausseConversation(sorties); }
    public Task<IConversationAgentHumalis> Ouvrir(string systeme, List<MessageAgent> historique, string decisionJson, string grammaire, string nomAgent)
    {
        Systeme = systeme;
        return Task.FromResult<IConversationAgentHumalis>(Conversation);
    }
}

public sealed class ConversationTardive : IConversationAgentHumalis
{
    public Action<string>? Rappel;
    public Task<string> Tour(string entree, Action<string> surBrut)
    {
        Rappel = surBrut;
        return Task.FromResult("{\\"reponse\\":\\"Réponse complète.\\"}");
    }
    public void Fermer() { }
}

public sealed class MoteurTardif : IMoteurAgentHumalis
{
    public ConversationTardive Conversation { get; } = new();
    public Task<IConversationAgentHumalis> Ouvrir(string systeme, List<MessageAgent> historique, string decisionJson, string grammaire, string nomAgent)
        => Task.FromResult<IConversationAgentHumalis>(Conversation);
}

public static class ProgrammeBoucle
{
    private static object? ConvertirElement(JsonElement el) => el.ValueKind switch
    {
        JsonValueKind.String => el.GetString(),
        JsonValueKind.Number => el.GetDouble(),
        JsonValueKind.True => true,
        JsonValueKind.False => false,
        JsonValueKind.Null or JsonValueKind.Undefined => null,
        JsonValueKind.Array => ConvertirListe(el),
        JsonValueKind.Object => ConvertirObjet(el),
        _ => null,
    };

    private static List<object?> ConvertirListe(JsonElement el)
    {
        var l = new List<object?>();
        foreach (var item in el.EnumerateArray()) l.Add(ConvertirElement(item));
        return l;
    }

    private static Dictionary<string, object?> ConvertirObjet(JsonElement el)
    {
        var d = new Dictionary<string, object?>();
        foreach (var p in el.EnumerateObject()) d[p.Name] = ConvertirElement(p.Value);
        return d;
    }

    public static async Task<int> Main(string[] args)
    {
        AgentsAppareil.DossierEssai = args[0];
        using var doc = JsonDocument.Parse(${JSON.stringify(scenariosJson)});
        var resultats = new List<Dictionary<string, object?>>();

        foreach (var s in doc.RootElement.EnumerateArray())
        {
            var appels = new List<string>();
            object? premiers = null;
            var seances = new List<Dictionary<string, object?>>();
            var aResultatOutil = s.TryGetProperty("resultatOutil", out var resOutilEl);
            var resultatOutilJson = aResultatOutil ? resOutilEl.GetRawText() : null;
            var outilEchoue = s.TryGetProperty("outilEchoue", out var echEl) ? echEl.GetString() : null;

            var outils = new Dictionary<string, OutilAgentHumalis>
            {
                ["ajouter_seance"] = async a =>
                {
                    if (outilEchoue is not null) throw new ErreurHumalis(outilEchoue);
                    appels.Add("ajouter_seance");
                    if (appels.Count == 1) premiers = new Dictionary<string, object?>(a);
                    seances.Add(new Dictionary<string, object?> { ["sport"] = a.GetValueOrDefault("sport") ?? "", ["minutes"] = a.GetValueOrDefault("minutes") ?? 0d });
                    await Task.CompletedTask;
                    return null;
                },
                ["seances_de_la_semaine"] = async a =>
                {
                    appels.Add("seances_de_la_semaine");
                    if (appels.Count == 1) premiers = new Dictionary<string, object?>(a);
                    await Task.CompletedTask;
                    return resultatOutilJson ?? AgentsAppareil.Json(seances);
                },
            };

            var sorties = new List<string>();
            foreach (var x in s.GetProperty("sorties").EnumerateArray()) sorties.Add(x.GetString() ?? "");
            var moteur = new FauxMoteur(sorties);
            var textes = new List<string>();
            var r = await AgentsAppareil.ExecuterBoucle("coach", s.GetProperty("message").GetString() ?? "", moteur, outils, t => textes.Add(t));
            resultats.Add(new Dictionary<string, object?>
            {
                ["nom"] = s.GetProperty("nom").GetString(),
                ["ok"] = r.Ok,
                ["reponse"] = textes.Count > 0 ? textes[^1] : null,
                ["erreur"] = r.Erreur,
                ["etapes"] = r.Etapes,
                ["appels"] = appels,
                ["arguments"] = premiers,
                ["entrees"] = moteur.Conversation.Entrees,
                ["systeme"] = moteur.Systeme,
            });
        }

        // Morceau tardif ignoré après la fin du tour.
        var textesTardifs = new List<string>();
        var tardif = new MoteurTardif();
        _ = await AgentsAppareil.ExecuterBoucle("coach", "x", tardif, new Dictionary<string, OutilAgentHumalis>(), t => textesTardifs.Add(t));
        tardif.Conversation.Rappel?.Invoke("{\\"reponse\\":\\"Rép");

        var extras = new Dictionary<string, object?>
        {
            ["tardifs"] = textesTardifs,
            ["partielle1"] = AgentsAppareil.ReponsePartielle("{\\"reponse\\":\\"Bon"),
            ["partielle2"] = AgentsAppareil.ReponsePartielle("{\\"reponse\\":\\"a\\\\\\"b\\\\u00e9"),
            ["partielle3"] = AgentsAppareil.ReponsePartielle("{\\"outil\\":\\"x\\""),
            ["journal"] = AgentsAppareil.Journal().Count,
        };
        Console.WriteLine(JsonSerializer.Serialize(new Dictionary<string, object?> { ["resultats"] = resultats, ["extras"] = extras }));
        return 0;
    }
}
`;

describe('Z4-W / IA6 — la boucle d’agent en C# (.NET 10)', () => {
  it.skipIf(!dotnetDisponible())('rejoue les 18 scénarios communs exactement comme JavaScript, Swift et Kotlin', () => {
    const r = compiler(CARNET);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const { fichiers, diagnostics } = genererProjetWindows(r.application!, { nom: 'carnet', source: 'carnet.humalis' });
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const agents = fichiers.get('Humalis/AgentsAppareil.cs');
    expect(agents).toBeTruthy();

    const dossier = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), 'humalis-ia6-cs-'));
    try {
      writeFileSync(join(dossier, 'Essai.csproj'), CSPROJ);
      writeFileSync(join(dossier, 'Bouchons.cs'), BOUCHONS);
      writeFileSync(join(dossier, 'AgentsAppareil.cs'), agents!);
      writeFileSync(join(dossier, 'Program.cs'), PRINCIPAL(JSON.stringify(SCENARIOS_BOUCLE)));
      const sortie = join(dossier, 'sortie');
      const compilation = spawnSync(DOTNET, ['build', join(dossier, 'Essai.csproj'), '-c', 'Release', '-o', sortie, '-p:UseSharedCompilation=false', '-nologo', '-v', 'q'], { encoding: 'utf8' });
      expect(compilation.status, `${compilation.stdout}\n${compilation.stderr}`).toBe(0);

      const stockage = join(dossier, 'stockage');
      mkdirSync(stockage, { recursive: true });
      const execution = spawnSync(DOTNET, [join(sortie, 'Essai.dll'), stockage], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
      expect(execution.status, `${execution.stdout}\n${execution.stderr}`).toBe(0);

      const { resultats, extras } = JSON.parse(execution.stdout) as { resultats: Record<string, any>[]; extras: Record<string, unknown> };
      expect(resultats).toHaveLength(SCENARIOS_BOUCLE.length);
      for (const [n, s] of SCENARIOS_BOUCLE.entries()) {
        const obtenu = resultats[n]!;
        const msg = `« ${s.nom} » : ${JSON.stringify({ ...obtenu, entrees: obtenu.entrees.map((e: string) => e.slice(0, 200)), reponse: String(obtenu.reponse ?? '').slice(0, 80), systeme: undefined })}`;
        expect(obtenu.ok, msg).toBe(s.attendu.ok);
        if (s.attendu.reponse !== undefined) expect(obtenu.reponse, msg).toBe(s.attendu.reponse);
        if (s.attendu.reponseCommencePar !== undefined) expect(String(obtenu.reponse).startsWith(s.attendu.reponseCommencePar), msg).toBe(true);
        if (s.attendu.longueurMax !== undefined) expect(String(obtenu.reponse).length, msg).toBeLessThanOrEqual(s.attendu.longueurMax);
        if (s.attendu.erreurContient !== undefined) expect(String(obtenu.erreur ?? ''), msg).toContain(s.attendu.erreurContient);
        expect(obtenu.appels, msg).toEqual(s.attendu.appels);
        if (s.attendu.arguments) expect(obtenu.arguments, msg).toEqual(s.attendu.arguments);
        for (const [i, fragment] of s.attendu.entreeContient ?? []) expect(obtenu.entrees[i], msg).toContain(fragment);
        for (const [i, fragment] of s.attendu.entreeNeContientPas ?? []) expect(obtenu.entrees[i], msg).not.toContain(fragment);
        if (s.attendu.etapes !== undefined) expect(obtenu.etapes, msg).toBe(s.attendu.etapes);
        expect(obtenu.systeme).toMatch(/<DONNEE_[0-9a-f]{12}>/);
      }
      expect(extras.tardifs).toEqual(['Réponse complète.']);
      expect(extras.partielle1).toBe('Bon');
      expect(extras.partielle2).toBe('a"bé');
      expect(extras.partielle3).toBeNull();
      expect(extras.journal).toBeGreaterThan(0);
      expect(extras.journal).toBeLessThanOrEqual(200);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 240_000);
});
