/**
 * Revue 4.1.0 — IA et agents sous Windows, constat 3 (les agents de l'appareil, `Humalis/AgentsAppareil.cs`) :
 * - un autre compte du même PC : la mémoire et le journal d'un agent (questions, arguments des outils, en clair) n'étaient
 *   oubliés à la déconnexion que si un agent avait déjà parlé depuis le lancement ; l'application relancée, puis la
 *   déconnexion, les laissait à la personne suivante ;
 * - le journal et la mémoire se lisaient sans limite (`File.ReadAllText`) ;
 * - la décision n'était pas lue comme par la boucle JavaScript : un entier hors des entiers sûrs passait à l'outil, un bloc
 *   « ```JSON » n'était pas reconnu, et un texte mal formé (demi-paire) levait une exception hors de la boucle.
 *
 * Le vrai C# produit (AgentsAppareil.cs, Serveur.cs avec la session, Reactif.cs) est compilé (.NET 10, sans WPF) et lancé
 * plusieurs fois de suite sur le même dossier de données, contre un faux serveur local.
 */
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { compiler } from '../../src/compilateur.js';
import { genererProjetWindows } from '../../src/cibles/windows/projet.js';
import { pourLaCible } from '../../src/ri/plateforme.js';
import { construireCs, dossierEssai, DOTNET_PRET, lancerCs } from './aide-windows-ia.js';
import { DECISIONS, decisionsAttendues, DEMI_PAIRES, ILLISIBLE, SOURCE_COFFRE as SOURCE } from './decisions-agent.js';

describe.skipIf(!DOTNET_PRET)('Revue 4.1.0 — Windows, agents de l’appareil : oubli à la déconnexion, lectures bornées, même décision que JavaScript', () => {
  let dossier = '';
  let dll = '';
  let serveur: Server;
  let attendu: string[] = [];
  let enPanne = false;

  beforeAll(async () => {
    serveur = createServer((req, res) => {
      req.resume();
      req.on('end', () => {
        const jeton = (req.headers.authorization ?? '').replace(/^Bearer /, '');
        res.setHeader('content-type', 'application/json');
        if (req.url === '/auth/me') {
          if (enPanne) { res.writeHead(503); res.end('<html>maintenance</html>'); return; }
          const comptes: Record<string, string> = { 'jeton-a': 'compte-a', 'jeton-b': 'compte-b' };
          if (comptes[jeton]) { res.end(JSON.stringify({ data: { id: comptes[jeton], email: `${comptes[jeton]}@essai.test`, role: 'user' } })); return; }
          res.writeHead(401);
          res.end('{}');
          return;
        }
        if (req.url === '/auth/login') { res.end(JSON.stringify({ data: { token: 'jeton-b', refreshToken: 'suite-b' } })); return; }
        if (req.url === '/auth/logout') { res.end('{}'); return; }
        res.writeHead(404);
        res.end('{}');
      });
    });
    await new Promise<void>((ok) => serveur.listen(0, '127.0.0.1', ok));
    const base = `http://127.0.0.1:${(serveur.address() as AddressInfo).port}`;

    const { application, diagnostics } = compiler(SOURCE);
    expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
    const { fichiers } = genererProjetWindows(pourLaCible(application!, 'windows'), { nom: 'coffre', source: 'coffre.humalis', serveur: base });
    dossier = dossierEssai('ia-win-agents');
    const donnees = join(dossier, 'donnees');
    mkdirSync(donnees, { recursive: true });

    // La boucle JavaScript produite, pour comparer chaque décision.
    attendu = await decisionsAttendues(join(dossier, 'js'));
    writeFileSync(join(dossier, 'decisions.json'), JSON.stringify([...DECISIONS, ...DEMI_PAIRES]));

    const sources: Record<string, string> = {};
    for (const nom of ['Valeurs.cs', 'Reactif.cs', 'Serveur.cs', 'AgentsAppareil.cs']) sources[nom] = fichiers.get(`Humalis/${nom}`)!;
    // Ce que l'application ajoute à son lancement, tel que produit (rien sur l'ancien code).
    const lancement = /^\s*(AgentsAppareil\.[A-Za-z]+\(\);)\s*$/m.exec(fichiers.get('App.cs')!)?.[1] ?? '';
    sources['Bouchons.cs'] = `using System;
using System.Collections.Generic;
using System.IO;
using System.Text.Json;
using System.Threading.Tasks;

namespace Humalis;

public static class Configuration
{
    public const string Serveur = ${JSON.stringify(base)};
    public const string AdresseDuSite = "";
    public const string Nom = "Essai";
    public const string Identifiant = "essai.r410";
}
public static class Langues { public static System.Globalization.CultureInfo Culture => V.Fr; public static string Actuelle => "fr"; }
public static class Messages { public static readonly List<string> Recus = new(); public static void Afficher(string m, string g = "info") => Recus.Add(g + ":" + m); }
public static class UI { public static Task OuvrirExterne(string url) => Task.CompletedTask; }
public static class Limites { public static string? Faute(string a, string v, string? i, Fiche f) => null; }
public sealed class EtatRequete { public void Changer(string s, string? m = null) {} }
public static class Memoire { public static string Dossier = ${JSON.stringify(donnees)}; }

/// Le coffre du PC, gardé d'un lancement à l'autre (un fichier ici, DPAPI sous Windows).
public static class Coffre
{
    private static string Chemin => Path.Combine(Memoire.Dossier, "coffre-essai.txt");
    private static Dictionary<string, string> Tout() => File.Exists(Chemin) ? JsonSerializer.Deserialize<Dictionary<string, string>>(File.ReadAllText(Chemin))! : new();
    public static string? Lire(string cle) => Tout().TryGetValue(cle, out var v) ? v : null;
    public static void Ecrire(string cle, string valeur) { var t = Tout(); t[cle] = valeur; File.WriteAllText(Chemin, JsonSerializer.Serialize(t)); }
    public static void Effacer(string cle) { var t = Tout(); t.Remove(cle); File.WriteAllText(Chemin, JsonSerializer.Serialize(t)); }
}

/// Le moteur de l'appareil : remplacé par des décisions écrites.
public static class IaAppareil
{
    public static List<string> Sorties = new();
    public static int Historique = -1;

    private sealed class Conversation : IConversationAgentHumalis
    {
        private int index;
        public Task<string> Tour(string entree, Action<string> surBrut)
        {
            var brut = Sorties[Math.Min(index, Sorties.Count - 1)];
            index++;
            surBrut(brut);
            return Task.FromResult(brut);
        }
        public void Fermer() { }
    }

    public static Task<IConversationAgentHumalis> OuvrirConversationAgent(string nom, string systeme, List<MessageAgent> historique, string decisionJson, string grammaire, string nomAgent)
    {
        Historique = historique.Count;
        return Task.FromResult<IConversationAgentHumalis>(new Conversation());
    }
}
`;
    sources['Program.cs'] = `using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.Json;
using System.Threading.Tasks;
using Humalis;

public static class Programme
{
    static string Dossier => Path.Combine(Memoire.Dossier, "agents");
    static int Fichiers() => Directory.Exists(Dossier) ? Directory.GetFiles(Dossier, "*.json").Length : 0;
    static bool JournalDit(string texte) => AgentsAppareil.Journal().Any(e => e.Values.Any(v => v.Contains(texte)));

    static async Task Parler(string message, string code)
    {
        IaAppareil.Sorties = new List<string> { "{\\"outil\\":\\"noter_code\\",\\"arguments\\":{\\"code\\":\\"" + code + "\\",\\"fois\\":2}}", "{\\"reponse\\":\\"C'est rangé [été].\\"}" };
        var outils = new Dictionary<string, OutilAgentHumalis>(StringComparer.Ordinal) { ["noter_code"] = _ => Task.FromResult<string?>(null) };
        await AgentsAppareil.ParlerOuEchouer("coffre", message, outils, _ => { });
    }

    static string Decision(string brut)
    {
        try
        {
            var d = AgentsAppareil.DecisionDe(brut, AgentsAppareil.Agents["coffre"]);
            return d.Genre switch
            {
                GenreDecisionAgent.Reponse => "reponse:" + d.Reponse,
                GenreDecisionAgent.Erreur => "erreur:" + d.Raison,
                GenreDecisionAgent.Refus => "refus:" + d.Outil + ":" + d.Raison,
                _ => "appel:" + d.Outil + ":" + AgentsAppareil.Json(d.Arguments!.OrderBy(p => p.Key, StringComparer.Ordinal).ToDictionary(p => p.Key, p => p.Value)),
            };
        }
        catch (Exception e) { return "PANNE:" + e.GetType().Name; }
    }

    public static async Task<int> Main(string[] args)
    {
        var lancement = args[0];
        // La personne s'était connectée avant ce lancement : son jeton est dans le coffre.
        if (lancement == "a_parle") { Coffre.Ecrire("humalis.jeton", "jeton-a"); Coffre.Ecrire("humalis.renouvellement", "suite-a"); }
        ${lancement}
        if (lancement == "decisions")
        {
            var brutes = JsonSerializer.Deserialize<List<string>>(File.ReadAllText(args[1]))!;
            Console.WriteLine("decisions=" + JsonSerializer.Serialize(brutes.Select(Decision).ToList()));
            return 0;
        }
        if (lancement == "gros")
        {
            // Un journal et une mémoire démesurés, posés là par un autre programme du PC.
            Directory.CreateDirectory(Dossier);
            using (var f = File.Create(Path.Combine(Dossier, "journal.json"))) f.SetLength(96L * 1024 * 1024);
            var avant = GC.GetTotalAllocatedBytes(true);
            var n = AgentsAppareil.Journal().Count;
            Console.WriteLine("gros_journal=" + n + "|" + ((GC.GetTotalAllocatedBytes(true) - avant) / (1024 * 1024) >= 48 ? "lu" : "leger"));
            await Parler("Bonjour", "x");
            Console.WriteLine("gros_apres=" + AgentsAppareil.Journal().Count);
            return 0;
        }
        await Session.Attendre();
        Console.WriteLine("compte=" + (Session.IdCompte ?? "personne"));
        switch (lancement)
        {
            case "a_parle":
                await Parler("Range mon code 4812-secret", "4812-secret");
                break;
            case "a_revient":
                // Le même compte, l'application relancée : sa mémoire est toujours là.
                await Parler("Et encore", "0000");
                Console.WriteLine("historique=" + IaAppareil.Historique);
                break;
            case "a_se_deconnecte":
                // L'application relancée, aucun agent n'a parlé : la personne se déconnecte.
                await Session.SeDeconnecter();
                Console.WriteLine("apres=" + (Session.IdCompte ?? "personne"));
                break;
            case "b_arrive":
                // La session de A a expiré pendant que l'application était fermée ; B se connecte sur ce PC.
                Coffre.Effacer("humalis.jeton");
                await Session.SeConnecter("b@essai.test", "secret-b");
                Console.WriteLine("apres=" + (Session.IdCompte ?? "personne"));
                await Parler("Bonjour", "code-de-b");
                Console.WriteLine("historique=" + IaAppareil.Historique);
                break;
        }
        Console.WriteLine("fichiers=" + Fichiers());
        Console.WriteLine("journal_de_a=" + JournalDit("4812-secret"));
        return 0;
    }
}
`;
    dll = construireCs(dossier, sources);
  }, 300_000);

  afterAll(async () => {
    serveur?.closeAllConnections();
    await new Promise<void>((ok) => (serveur ? serveur.close(() => ok()) : ok()));
    if (dossier) rmSync(dossier, { recursive: true, force: true });
  });

  const lancer = (...args: string[]) => lancerCs(dll, args, dossier);
  const vider = () => rmSync(join(dossier, 'donnees', 'agents'), { recursive: true, force: true });

  it('oublie la mémoire et le journal quand la personne se déconnecte après un relancement', async () => {
    vider();
    const a = await lancer('a_parle');
    expect(a).toMatchObject({ compte: 'compte-a', fichiers: '2', journal_de_a: 'True' });
    // Le même compte retrouve sa mémoire : deux messages gardés.
    const retour = await lancer('a_revient');
    expect(retour).toMatchObject({ compte: 'compte-a', historique: '2', fichiers: '2', journal_de_a: 'True' });
    const sortie = await lancer('a_se_deconnecte');
    expect(sortie).toMatchObject({ compte: 'compte-a', apres: 'personne', fichiers: '0', journal_de_a: 'False' });
  }, 120_000);

  it('garde la mémoire quand le serveur est en panne (503) : personne ne s’est déconnecté', async () => {
    vider();
    expect(await lancer('a_parle')).toMatchObject({ compte: 'compte-a', fichiers: '2' });
    enPanne = true;
    try {
      expect(await lancer('a_revient')).toMatchObject({ compte: 'compte-a', historique: '2', fichiers: '2', journal_de_a: 'True' });
    } finally { enPanne = false; }
    expect(await lancer('a_revient')).toMatchObject({ compte: 'compte-a', historique: '4' });
  }, 120_000);

  it('oublie la mémoire et le journal quand un autre compte arrive sur le même PC', async () => {
    vider();
    expect(await lancer('a_parle')).toMatchObject({ compte: 'compte-a', fichiers: '2', journal_de_a: 'True' });
    const b = await lancer('b_arrive');
    // B a sa mémoire (vide au départ) et son journal ; rien de A.
    expect(b).toMatchObject({ apres: 'compte-b', historique: '0', fichiers: '2', journal_de_a: 'False' });
  }, 120_000);

  it('ne lit pas un journal démesuré, et continue', async () => {
    vider();
    const r = await lancer('gros');
    expect(r.gros_journal).toBe('0|leger');
    // L'agent répond quand même, et son journal repart : l'appel de l'outil, puis rien d'autre.
    expect(r.gros_apres).toBe('1');
  }, 120_000);

  it('lit chaque décision comme la boucle JavaScript', async () => {
    const obtenu = JSON.parse((await lancer('decisions', join(dossier, 'decisions.json'))).decisions!) as string[];
    // Un texte que .NET ne sait pas lire : une décision illisible, jamais une exception.
    const tout = [...attendu, ...DEMI_PAIRES.map(() => ILLISIBLE)];
    const ecarts = [...DECISIONS, ...DEMI_PAIRES].flatMap((brut, i) => (obtenu[i] === tout[i] ? [] : [{ brut, attendu: tout[i], windows: obtenu[i] }]));
    expect(ecarts).toEqual([]);
    // Sans avoir à comparer : les cas qui comptent.
    expect(attendu[1]).toBe("refus:noter_code:arguments refusés pour l'outil « noter_code » : le champ « fois » devait être un entier.");
    expect(attendu[3]).toBe('appel:noter_code:{"code":"a","fois":9007199254740991}');
    expect(attendu[15]).toBe('appel:noter_code:{"code":"Vélo [été] « 12 »","fois":1}');
    expect(attendu[16]).toBe('reponse:Bonjour [été]');
  }, 120_000);
});
