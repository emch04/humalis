import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { lancerApi, PROGRAMME } from './api-existante/aide-web.js';

/** Les applications natives face à une API faite avec les packs : mêmes routes, même preuve récente que le site. */
const application = (adresse: string, source = PROGRAMME(adresse)) => {
  const r = compiler(source);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return r.application!;
};
const options = { nom: 'Essai', source: 'a.humalis' };
const fichier = (fichiers: Map<string, string>, nom: string) => [...fichiers].find(([c]) => c.endsWith(`/${nom}`))?.[1];
const ADRESSE = 'https://api.exemple.org';

describe('API existante : ce que chaque application native emporte', () => {
  it('Apple : les routes du pack, la preuve récente branchée, et le domaine de l’API dans les droits', () => {
    const { fichiers } = genererProjetApple(application(ADRESSE), { ...options, equipe: 'ABCDE12345' });
    const compte = fichier(fichiers, 'CompteSecurise.swift')!;
    for (const route of ['/auth/webauthn/register/options', '/auth/webauthn/register/verify', '/auth/webauthn/authenticate/options', '/auth/preuve-recente']) expect(compte).toContain(`"${route}"`);
    expect(fichier(fichiers, 'Configuration.swift')).toContain('static let erreurDeLApi: String? = "message"');
    expect([...fichiers.values()].join('\n')).toContain('CompteSecuriseHumalis.brancher()');
    expect([...fichiers.values()].join('\n')).toContain('webcredentials:api.exemple.org');
  });

  it('Android : la preuve récente branchée au lancement, et la clé d’accès du système', () => {
    const { fichiers } = genererProjetAndroid(application(ADRESSE), options as never);
    expect(fichier(fichiers, 'ClesAcces.kt')).toContain('"/auth/webauthn/authenticate/options"');
    expect(fichier(fichiers, 'Configuration.kt')).toContain('val ERREUR_DE_L_API: String? = "message"');
    expect([...fichiers.values()].join('\n')).toContain('PreuveRecente.demander = { prouverParCle() }');
  });

  it('Windows : la session se prend à l’adresse de l’API, jamais à localhost', () => {
    const { fichiers } = genererProjetWindows(application(ADRESSE), options as never);
    const tout = [...fichiers.values()].join('\n');
    expect(tout).toContain(`Configuration.Serveur = "${ADRESSE}";`);
    expect(tout).toContain('Configuration.ErreurDeLApi = "message";');
    expect(tout).toContain('PreuveRecente.Demander = CompteSecurise.Prouver;');
  });

  it('une clé perdue, sur chaque système : le code de secours est demandé, puis le geste ou l’ajout d’une clé reprend', () => {
    const apple = fichier(genererProjetApple(application(ADRESSE), { ...options, equipe: 'ABCDE12345' }).fichiers, 'CompteSecurise.swift')!;
    const android = fichier(genererProjetAndroid(application(ADRESSE), options as never).fichiers, 'ClesAcces.kt')!;
    const windows = fichier(genererProjetWindows(application(ADRESSE), options as never).fichiers, 'CompteSecurise.cs')!;
    // La preuve et l'ajout d'une clé, dans cet ordre : chacun rattrape la clé qui ne signe pas, et rien d'autre.
    expect(apple.match(/catch let perdue as CleIndisponibleHumalis/g)).toHaveLength(2);
    expect(android.match(/catch \(perdue: CleIndisponible\)/g)).toHaveLength(2);
    expect(windows.match(/catch \(CleIndisponible perdue\)/g)).toHaveLength(2);
    for (const code of [apple, android, windows]) expect(code.match(/"\/auth\/preuve-secours"/g)).toHaveLength(1);
  });

  it('sans clé d’accès dans le programme, rien de tout cela n’est ajouté', () => {
    const sans = PROGRAMME(ADRESSE).replace('        se connecter par cle d\'acces\n', '        changer problemes par []\n').replace('        ajouter cle d\'acces\n', '        changer problemes par []\n');
    const apple = genererProjetApple(application(ADRESSE, sans), { ...options, equipe: 'ABCDE12345' }).fichiers;
    expect(fichier(apple, 'CompteSecurise.swift')).toBeUndefined();
    expect([...apple.values()].join('\n')).not.toContain('webcredentials:');
    expect(fichier(genererProjetAndroid(application(ADRESSE, sans), options as never).fichiers, 'ClesAcces.kt')).toBeUndefined();
  });

  it('un serveur Humalis garde ses routes, sans la preuve d’une API existante', () => {
    const humalis = 'serveur "s" :\n    donnee note :\n        texte : texte\n    route "notes" :\n        connecte peut lire note\n    connexion par cle d\'acces\n\npage "accueil" :\n    titre "A"\n    bouton "Ajouter"\n    quand l\'utilisateur clique sur "Ajouter" :\n        ajouter cle d\'acces\n';
    expect(fichier(genererProjetApple(application(ADRESSE, humalis), options).fichiers, 'Configuration.swift')).toContain('static let erreurDeLApi: String? = nil');
    expect([...genererProjetAndroid(application(ADRESSE, humalis), options as never).fichiers.values()].join('\n')).not.toContain('PreuveRecente.demander = {');
    expect([...genererProjetWindows(application(ADRESSE, humalis), options as never).fichiers.values()].join('\n')).not.toContain('PreuveRecente.Demander = ');
  });
});

const DOTNET = process.env.HUMALIS_DOTNET ?? 'dotnet';
const dotnet = spawnSync(DOTNET, ['--list-sdks'], { encoding: 'utf8' }).stdout?.split('\n').some((l) => /^10\./.test(l)) ?? false;

describe.skipIf(!dotnet)('la preuve récente en C# : le Serveur.cs produit, contre les vrais packs', () => {
  let api: Awaited<ReturnType<typeof lancerApi>>;
  beforeAll(async () => { api = await lancerApi(); }, 300_000);
  afterAll(() => void api?.enfant.kill());

  it('une seule demande pour trois requêtes, chacune repart une fois ; annuler ne renvoie rien', async () => {
    await api.ordre('semer');
    const { fichiers } = genererProjetWindows(application(api.base), options as never);
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-preuve-cs-'));
    try {
      writeFileSync(join(dossier, 'Essai.csproj'), '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><TargetFramework>net10.0</TargetFramework><OutputType>Exe</OutputType><Nullable>enable</Nullable><InvariantGlobalization>false</InvariantGlobalization></PropertyGroup></Project>');
      for (const nom of ['Valeurs.cs', 'Fonctions.cs', 'Serveur.cs', 'Sources.cs']) writeFileSync(join(dossier, nom), fichier(fichiers, nom)!);
      // Ce que Windows apporte (WPF, le coffre), remplacé par le strict nécessaire.
      writeFileSync(join(dossier, 'Bouchons.cs'), `using System;
using System.Collections.Generic;
using System.Threading.Tasks;
namespace Humalis;
public static class Langues { public static System.Globalization.CultureInfo Culture => V.Fr; public static string Actuelle => "fr"; }
public static class Configuration { public static string Serveur = ${JSON.stringify(api.base)}; public static string? ErreurDeLApi = "message"; public static string Identifiant = "essai"; }
public static class Coffre { static readonly Dictionary<string, string> d = new(); public static string? Lire(string c) => d.GetValueOrDefault(c); public static void Ecrire(string c, string v) => d[c] = v; public static void Effacer(string c) => d.Remove(c); }
public static class Messages { public static readonly List<string> Recus = new(); public static void Afficher(string t, string g = "info") => Recus.Add(t); }
public static class UI { public static Task OuvrirExterne(string u) => Task.CompletedTask; }
public static class Limites { public static string? Faute(string a, string v, string? i, Fiche e) => null; }
public sealed class Signal { public object? Valeur; public Signal(object? v = null) { Valeur = v; } public object? Lire() => Valeur; public void Ecrire(object? v) { Valeur = v; } }
public sealed class EtatRequete { public readonly List<string> Suite = new(); public void Changer(string s, string m = "") => Suite.Add((s + " " + m).Trim()); }
`);
      writeFileSync(join(dossier, 'Program.cs'), `using System;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using System.Threading.Tasks;
using Humalis;
Console.OutputEncoding = new UTF8Encoding(false);
var demandes = 0;
var compteur = 0u;
string B64(byte[] o) => Convert.ToBase64String(o).TrimEnd('=').Replace('+', '-').Replace('/', '_');
// Une clé d'accès logicielle, à la place de Windows Hello : celle que l'API connaît déjà.
async Task Signer()
{
    demandes++;
    var (_, defi) = await Session.Direct("/auth/webauthn/authenticate/options", "POST", new Fiche());
    var o = V.Champ(defi, "data");
    await Task.Delay(150);
    var d = Enumerable.Repeat((byte)7, 32).ToArray();
    using var cle = ECDsa.Create(new ECParameters { Curve = ECCurve.NamedCurves.nistP256, D = d });
    var client = Encoding.UTF8.GetBytes("{\\"type\\":\\"webauthn.get\\",\\"challenge\\":\\"" + V.T(V.Champ(o, "challenge")) + "\\",\\"origin\\":${JSON.stringify(api.origine).replace(/"/g, '\\"')},\\"crossOrigin\\":false}");
    compteur++;
    var donnees = SHA256.HashData(Encoding.UTF8.GetBytes(V.T(V.Champ(o, "rpId")))).Concat(new byte[] { 5, 0, 0, 0, (byte)compteur }).ToArray();
    var signature = cle.SignData(donnees.Concat(SHA256.HashData(client)).ToArray(), HashAlgorithmName.SHA256, DSASignatureFormat.Rfc3279DerSequence);
    var id = B64(Encoding.UTF8.GetBytes("cle-d-essai"));
    var reponse = V.FicheDe(("id", id), ("rawId", id), ("type", "public-key"), ("clientExtensionResults", new Fiche()), ("response", V.FicheDe(("clientDataJSON", B64(client)), ("authenticatorData", B64(donnees)), ("signature", B64(signature)))));
    var (statut, _) = await Session.Direct("/auth/preuve-recente", "POST", V.FicheDe(("assertionHex", Convert.ToHexString(Encoding.UTF8.GetBytes(V.EnJson(reponse))).ToLowerInvariant())));
    if (statut != 200) throw new ErreurHumalis("preuve refusée " + statut);
}
Task<object?> Creer(string titre, EtatRequete? suivi = null) => Serveur.Appel(AdresseHumalis.Avec(new[] { "v1/organisations/", "/problemes" }, "o1"), envoi: V.FicheDe(("titre", titre)), source: Sources.Suivi, dans: "probleme", suivi: suivi);
Console.WriteLine("connecte " + await Session.SeConnecter("awa@essai.test", "Essai-Solide-2026!"));
// Sans clé d'accès branchée : le refus de l'API s'affiche tel quel.
try { await Creer("non"); } catch (ErreurHumalis e) { Console.WriteLine(e.Message); }
// Annuler : la raison, et rien ne repart.
PreuveRecente.Demander = () => { demandes++; return Task.FromException(new ErreurHumalis("Vous n'avez pas confirmé : rien n'a été fait.")); };
var etat = new EtatRequete();
try { await Creer("non", etat); } catch (ErreurHumalis e) { Console.WriteLine(e.Message); }
Console.WriteLine(string.Join(" / ", etat.Suite));
PreuveRecente.Demander = Signer;
demandes = 0;
var trois = await Task.WhenAll(Creer("a"), Creer("b"), Creer("c"));
Console.WriteLine(string.Join(",", trois.Select(p => V.T(V.Champ(p, "titre"))).OrderBy(t => t)) + " demandes " + demandes);
// Une API qui demande toujours une preuve : pas de boucle.
try { await Serveur.Appel("v1/toujours", envoi: new Fiche(), source: Sources.Suivi); } catch (ErreurHumalis e) { Console.WriteLine(e.Message + " demandes " + demandes); }
`);
      await api.ordre('vider');
      const r = spawnSync(DOTNET, ['build', '-v', 'q', '-nologo', '-p:UseSharedCompilation=false'], { cwd: dossier, encoding: 'utf8', timeout: 180_000 });
      expect(r.status, r.stdout + r.stderr).toBe(0);
      // L'API tourne dans un autre processus : l'essai peut attendre l'application.
      const x = spawnSync(DOTNET, ['run', '--no-build'], { cwd: dossier, encoding: 'utf8', timeout: 60_000 });
      expect(x.stdout.trim().split('\n').map((l) => l.trim()), x.stderr).toEqual([
        'connecte True',
        'Confirmez que c’est bien vous.',
        "Vous n'avez pas confirmé : rien n'a été fait.",
        "chargement / erreur Vous n'avez pas confirmé : rien n'a été fait.",
        'a,b,c demandes 1',
        'Confirmez que c’est bien vous. demandes 2',
      ]);
      const envois = (await api.journal()).filter((l) => l.includes('/v1/'));
      expect(envois.filter((l) => l === 'POST /v1/organisations/o1/problemes 403')).toHaveLength(5);
      expect(envois.filter((l) => l === 'POST /v1/organisations/o1/problemes 201')).toHaveLength(3);
      expect(envois.filter((l) => l === 'POST /v1/toujours 403')).toHaveLength(2);
    } finally { rmSync(dossier, { recursive: true, force: true }); }
  }, 300_000);
});
