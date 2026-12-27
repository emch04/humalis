/** « pages gardees sur l'appareil », sur Windows : le moteur tourne pour de vrai, avec un serveur d'essai. */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { LECTURES_GARDEES_CS } from '../src/cibles/windows/lectures-gardees.js';
import { REACTIF_CS } from '../src/cibles/windows/bibliotheque/reactif.js';
import { compiler } from '../src/compilateur.js';
import { pourLaCible } from '../src/ri/plateforme.js';
import { programme } from './analyse/aide.js';

const dotnet = process.env.HUMALIS_DOTNET ?? 'dotnet';

/** Ce que le moteur attend du reste de l'application, réduit au nécessaire. */
const AUTOUR = String.raw`using System; using System.Collections.Generic; using System.IO; using System.Linq; using System.Text.Json; using System.Threading.Tasks;
namespace Humalis;
public sealed class Liste : List<object?> { public Liste(IEnumerable<object?> e) : base(e) { } }
public sealed class ErreurHumalis(string m, bool sansReseau = false, int? statut = null) : Exception(m) { public bool SansReseau => sansReseau; public int? Statut => statut; }
public sealed record Source(string Nom);
public sealed class EtatRequete { public string Statut = "repos"; public List<string> Vus = new(); public void Changer(string s, string m = "") { Statut = s; if (s == "chargement") Vus.Add("…"); } }
public static class V { public static Liste ListeDe(params object?[] e) => new(e); public static string T(object? v) => v?.ToString() ?? ""; public static string EnJson(object? v) => JsonSerializer.Serialize(v is Liste l ? l.Select(T).ToArray() : v); public static object? LireJson(string t) => new Liste(JsonSerializer.Deserialize<string[]>(t)!); }
public static class Langues { public static string Actuelle = "fr"; }
public static class Memoire { public static string Dossier = ""; }
public static class Messages { public static int Dits; public static readonly List<string> Montres = new(); public static void Afficher(string t, string g = "info", bool persistant = false) { Dits++; Montres.Add(t); } public static bool EstMontre(string t, string g) => Montres.Contains(t); public static void Retirer(string t, string g) => Montres.Remove(t); }
public static class Coffre { static readonly Dictionary<string, string> tout = new(); public static string? Lire(string c) { lock (tout) return tout.GetValueOrDefault(c); } public static void Ecrire(string c, string v) { lock (tout) tout[c] = v; } public static void Effacer(string c) { lock (tout) tout.Remove(c); } }
public static class Session { public static string? IdCompte = "anna"; public static event Action? SessionFermee; public static void Fermer() { IdCompte = null; SessionFermee?.Invoke(); } }
public static class Routeur { public static object? Page = "accueil"; }
public static class UI { public static async void Lancer(Func<Task>? a) { if (a is not null) await a(); } }
public static class Serveur
{
    public static readonly Dictionary<string, Liste> Reponses = new(); public static readonly Dictionary<string, int> Refus = new(); public static readonly HashSet<string> Prives = new(); public static bool Coupe; public static int Delai = 20; public static int Demandes;
    public static string AdresseDeLecture(string a, string? id, Source? s, IEnumerable<(string, object?)>? f) => a;
    public static async Task<object?> Appel(string a, string? id = null, Source? source = null, IEnumerable<(string, object?)>? filtres = null, string? dans = null, EtatRequete? suivi = null, Action<bool>? prive = null, Action<string>? introuvable = null)
    {
        suivi?.Changer("chargement"); Demandes++;
        if (!Coupe) await Task.Delay(Delai);
        if (Coupe) { suivi?.Changer("erreur"); throw new ErreurHumalis("coupé", true); }
        if (Refus.TryGetValue(a, out var s)) { suivi?.Changer("erreur"); throw new ErreurHumalis("refusé", statut: s); }
        LecturesGardees.ServeurRevenu(); prive?.Invoke(Prives.Contains(a)); suivi?.Changer("repos");
        return Reponses.GetValueOrDefault(a);
    }
}
`;
const ESSAI = String.raw`using Humalis; using System; using System.Collections.Generic; using System.IO; using System.Linq; using System.Threading.Tasks;
Memoire.Dossier = args[0];
static Liste L(params string[] l) => new(l);
static string Dit(object? v) => v is Liste l ? string.Join("+", l) : "rien";
void Dire(string q, object? v) => Console.WriteLine($"§{q} : {v}");
async Task<string> Geste(string a) => Dit((await LecturesGardees.Lire(a)).valeur);
// Sur une machine chargée, la réponse du serveur arrive plus tard : on l'attend, trois secondes au plus, au lieu d'une durée fixe.
async Task Attendre(Func<bool> la) { for (var i = 0; i < 150 && !la(); i++) await Task.Delay(20); }
Serveur.Reponses["/l"] = L("a");
var p = new Page(); await p.Ouvrir("montrer"); Dire("première fois", p);
await Task.Delay(2100); Serveur.Reponses["/l"] = L("a", "b");
p = new(); await p.Ouvrir("montrer"); Dire("déjà lue", p); await Attendre(() => p.ToString()!.Contains("a+b")); await Task.Delay(80); Dire("puis le serveur", p);
await Task.Delay(2100); p = new(); await p.Ouvrir("montrer"); await Task.Delay(80); Dire("réponse pareille", p);
LecturesGardees.Fraicheur = TimeSpan.FromMinutes(1); await Task.Delay(2100); var vues = Serveur.Demandes;
p = new(); await p.Ouvrir("montrer"); await Task.Delay(80); Dire("revue dans la durée", $"{p}, {Serveur.Demandes - vues} demande");
LecturesGardees.DemanderDuNeuf(); p = new(); await p.Ouvrir("montrer"); await Task.Delay(80); Dire("page relue", $"{p}, {Serveur.Demandes - vues} demande"); LecturesGardees.Fraicheur = TimeSpan.FromSeconds(2);
await Task.Delay(2100); Serveur.Reponses["/l"] = L("a", "b", "c");
p = new(); await p.Ouvrir("rejouer"); Dire("la suite s'en sert", p.Combien); await Attendre(() => p.Tours == 2); await Task.Delay(100); Dire("rejouée une fois", $"{p.Combien} en {p.Tours} tours");
await Task.Delay(2100); Serveur.Reponses["/l"] = L("d");
p = new(); await p.Ouvrir("peindre"); Dire("la suite attend le serveur", p);
await Task.Delay(5); LecturesGardees.EnvoiReussi(); Serveur.Reponses["/l"] = L("e");
p = new(); await p.Ouvrir("montrer"); Dire("après un envoi", p);
await Task.Delay(5); LecturesGardees.EnvoiReussi(); Serveur.Delai = 700;
p = new(); await p.Ouvrir("montrer"); Dire("après un envoi, serveur lent", p); await Task.Delay(800); Serveur.Delai = 20;
await Task.Delay(2100); Serveur.Coupe = true;
p = new(); await p.Ouvrir("montrer"); await Task.Delay(60); Dire("hors ligne", $"{p} {p.Etat.Statut} {Messages.Dits} message");
Dire("un geste hors ligne", await Geste("/l"));
await Geste("/jamais-lue"); Dire("une lecture sans rien de gardé", $"{Messages.Montres.Count} message, daté : {Messages.Montres[0].Contains("Données du")}"); Serveur.Coupe = false;
await Geste("/l"); Dire("le serveur revient", $"{Messages.Montres.Count} message");
async Task Coupee(string genre, string a, string quoi, string? vers = null)
{
    await Task.Delay(2100); Serveur.Coupe = true; var p = new Page(a); await p.Ouvrir(genre); await Task.Delay(60);
    Serveur.Reponses[a] = L("n1", "n2"); Serveur.Coupe = false; if (vers is not null) Routeur.Page = vers;
    for (var i = 0; i < 80 && (Messages.Montres.Count > 0 || p.Etat.Statut == "erreur"); i++) await Task.Delay(100); await Task.Delay(300); Dire(quoi, $"{p} {p.Etat.Statut}, {p.Combien} en {p.Tours} tours, {Messages.Montres.Count} message"); Serveur.Reponses["/l"] = L("e"); await Geste("/l");
}
await Coupee("montrer", "/l", "le serveur revient sans geste");
await Coupee("rejouer", "/l", "et la suite se rejoue");
await Coupee("montrer", "/neuve", "rien de gardé, puis le serveur");
await Coupee("montrer", "/l", "page quittée entre-temps", "ailleurs"); Routeur.Page = "accueil";
Serveur.Prives.Add("/p"); Serveur.Reponses["/p"] = L("secret"); await Geste("/p"); Serveur.Coupe = true;
Dire("réponse privée, hors ligne", await Geste("/p")); Serveur.Coupe = false;
var avant = Serveur.Demandes; for (var i = 0; i < 3; i++) await LecturesGardees.Preparer("/p"); Dire("trois pages préparées lisent une réponse privée", $"{Serveur.Demandes - avant} demande");
await Task.Delay(2100); Serveur.Refus["/l"] = 403;
p = new(); await p.Ouvrir("montrer"); await Attendre(() => p.Etat.Statut == "erreur"); await Task.Delay(80); Dire("droit retiré", $"{p} {p.Etat.Statut}"); Serveur.Coupe = true;
Dire("puis hors ligne", await Geste("/l")); Serveur.Coupe = false; Serveur.Refus.Clear();
await Geste("/l"); Session.IdCompte = "boris"; Serveur.Coupe = true; Dire("un autre compte", await Geste("/l")); Serveur.Coupe = false; Session.IdCompte = "anna"; await Task.Delay(60);
var dossier = Path.Combine(args[0], "lectures"); var fichiers = Directory.GetFiles(dossier);
Dire("sur le disque", $"{fichiers.Length} fichier, lisible : {fichiers.Any(f => File.ReadAllText(f).Contains("\"e\""))}");
Serveur.Reponses["/tard"] = L("x"); var tard = Geste("/tard"); await Task.Delay(5); Session.Fermer(); await tard; await Task.Delay(100);
Dire("après la déconnexion", $"{(Directory.Exists(dossier) ? Directory.GetFiles(dossier).Length : 0)} fichier, clé {(Coffre.Lire("humalis.lectures") is null ? "effacée" : "restée")}");

sealed class Page(string a = "/l")
{
    public object? Liste; public int Combien, Tours; public readonly EtatRequete Etat = new(); readonly LecturesGardees.Chargement c = new();
    public async Task Ouvrir(string genre)
    {
        c.Commencer(() => Ouvrir(genre)); Tours++;
        await c.Lire(genre, a, v => { Liste = v; Etat.Vus.Add(v is Liste l ? string.Join("+", l) : "rien"); }, suivi: Etat);
        Combien = (Liste as Liste)?.Count ?? 0;
    }
    public override string ToString() => "[" + string.Join(", ", Etat.Vus) + "]";
}
`;

describe('les lectures gardées, sur Windows', () => {
  it.skipIf(spawnSync(dotnet, ['--version']).status !== 0)('ce qui est gardé d’abord, le serveur derrière ; rien ne reste d’un droit retiré, d’une réponse privée ou d’une session fermée (exécuté)', () => {
    const d = mkdtempSync(join(tmpdir(), 'humalis-lectures-win-'));
    try {
      writeFileSync(join(d, 'Essai.csproj'), '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><OutputType>Exe</OutputType><TargetFramework>net10.0</TargetFramework><Nullable>enable</Nullable></PropertyGroup></Project>');
      writeFileSync(join(d, 'Reactif.cs'), REACTIF_CS);
      writeFileSync(join(d, 'Lectures.cs'), LECTURES_GARDEES_CS);
      writeFileSync(join(d, 'Autour.cs'), AUTOUR);
      writeFileSync(join(d, 'Programme.cs'), ESSAI);
      const r = spawnSync(dotnet, ['run', '--project', join(d, 'Essai.csproj'), '-v', 'q', '-p:UseSharedCompilation=false', '--', join(d, 'donnees')], { encoding: 'utf8', timeout: 230_000 });
      expect(r.status, (r.stdout + r.stderr).split('\n').filter((l) => /error|xception/.test(l)).slice(0, 8).join('\n')).toBe(0);
      expect(r.stdout.split('\n').filter((l) => l.startsWith('§')).map((l) => l.slice(1).trimEnd())).toEqual([
        'première fois : […, a]', 'déjà lue : [a]', 'puis le serveur : [a, a+b]', 'réponse pareille : [a+b]', 'revue dans la durée : [a+b], 0 demande', 'page relue : [a+b], 1 demande', "la suite s'en sert : 2", 'rejouée une fois : 3 en 2 tours',
        'la suite attend le serveur : [a+b+c, d]', 'après un envoi : [e]', 'après un envoi, serveur lent : [e]', 'hors ligne : [e] repos 1 message', 'un geste hors ligne : e', 'une lecture sans rien de gardé : 1 message, daté : True', 'le serveur revient : 0 message',
        'le serveur revient sans geste : [e, n1+n2] repos, 1 en 1 tours, 0 message', 'et la suite se rejoue : [e, n1+n2] repos, 2 en 2 tours, 0 message',
        'rien de gardé, puis le serveur : […, n1+n2] repos, 0 en 1 tours, 0 message', 'page quittée entre-temps : [e] repos, 1 en 1 tours, 0 message',
        'réponse privée, hors ligne : rien', 'trois pages préparées lisent une réponse privée : 1 demande', 'droit retiré : [e, ] erreur', 'puis hors ligne : rien', 'un autre compte : rien', 'sur le disque : 2 fichier, lisible : False',
        'après la déconnexion : 0 fichier, clé effacée',
      ]);
    } finally { rmSync(d, { recursive: true, force: true }); }
  }, 280_000);
  it('sans la phrase, le projet ne change pas ; avec elle, les pages préparées ne changent aucune variable', () => {
    const page = ['variable espace = "" avec partagee', '', 'page "accueil" :', '>titre "A"', '>variable lignes = []', '>quand la page se charge :', '>>envoyer requete vers "espaces/{espace}/clients" de la source "api" dans lignes', '>texte "{espace}"'];
    const produire = (...lignes: string[]) => {
      const r = compiler(programme('source "api" :', '>adresse "https://api.exemple.fr"', '>session astratra', '', ...lignes));
      expect(r.diagnostics.filter((x) => x.gravite === 'erreur').map((x) => x.message)).toEqual([]);
      return genererProjetWindows(pourLaCible(r.application!, 'windows'), { nom: 'Essai', source: 'a.humalis' } as never).fichiers as Map<string, unknown>;
    };
    expect([...produire(...page).values()].join('\n')).not.toMatch(/LecturesGardees|chargementHumalis/);
    const avec = produire("pages gardees sur l'appareil :", '>preparer "accueil"', ...page);
    expect(String(avec.get('Humalis/Preparations.cs'))).toMatch(/LecturesGardees\.Preparer\(/);
    expect(String(avec.get('Humalis/Preparations.cs'))).not.toMatch(/Partage\.\w+\.Ecrire/);
    expect([...avec.values()].join('\n')).toContain('LecturesGardees.Demarrer(Preparations.Pages, Preparations.Reperes)');
  });
});
