/**
 * Revue 4.1.0 — Cible Windows, Constat 4 (Attaquant 4 : serveur / utilisateur hostile) :
 * - `Serveur.cs` (`PayerOuEchouer`, `Adresse`, `Lancer`) :
 *   `http://localhost.evil.com` accepté par `StartsWith("http://localhost")`,
 *   traversée `id = ".."` non échappée par `Uri.EscapeDataString`, réponse HTTP non plafonnée ;
 * - `Salons.cs` (`Adresse`, `Lire`) :
 *   traversée `salon = ".."` dans l'URL WebSocket, réception de trames WebSocket sans plafond mémoire ;
 * - `Valeurs.cs` (`Chemins`) + appelants WPF (`Fichiers.cs`, `Captures.cs`, `Medias.cs`, `Interface.cs`) :
 *   rejet UNC (`\\serveur\partage`, `file://serveur/...`), périphériques Windows, flux NTFS, points finaux, symlinks.
 */
import { createHash } from 'node:crypto';
import { execFile, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';
import { afterAll, describe, expect, it } from 'vitest';
import { compiler } from '../../src/compilateur.js';
import { genererProjetWindows } from '../../src/cibles/windows/projet.js';
import { RECADRAGE_CS } from '../../src/cibles/windows/bibliotheque/captures.js';
import { FICHIERS_CS } from '../../src/cibles/windows/bibliotheque/fichiers.js';
import { INTERFACE_CS } from '../../src/cibles/windows/bibliotheque/interface.js';
import { MEDIAS_CS } from '../../src/cibles/windows/bibliotheque/medias.js';
import { SERVEUR_CS } from '../../src/cibles/windows/bibliotheque/serveur.js';
import { SALONS_CS } from '../../src/cibles/windows/salons.js';
import { pourLaCible } from '../../src/ri/plateforme.js';

const DOTNET = process.env.HUMALIS_DOTNET ?? 'dotnet';
const DOTNET_PRET = (spawnSync(DOTNET, ['--list-sdks'], { encoding: 'utf8' }).stdout ?? '').split('\n').some((l) => /^10\./.test(l));

const racine = mkdtempSync(join(tmpdir(), 'humalis-r410-srv-'));
afterAll(() => rmSync(racine, { recursive: true, force: true }));

function compilerProjetCSharp(dossier: string, sources: Record<string, string>): void {
  mkdirSync(dossier, { recursive: true });
  for (const [nom, texte] of Object.entries(sources)) {
    mkdirSync(dirname(join(dossier, nom)), { recursive: true });
    writeFileSync(join(dossier, nom), texte);
  }
  writeFileSync(
    join(dossier, 'Essai.csproj'),
    `<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup><OutputType>Exe</OutputType><TargetFramework>net10.0</TargetFramework><Nullable>enable</Nullable><EnableDefaultCompileItems>false</EnableDefaultCompileItems></PropertyGroup>
  <ItemGroup>${Object.keys(sources).map((s) => `<Compile Include="${s}" />`).join('')}</ItemGroup>
</Project>`,
  );
  const build = spawnSync(DOTNET, ['build', '--nologo', '-v:q'], {
    cwd: dossier,
    encoding: 'utf8',
    timeout: 180_000,
    env: { ...process.env, DOTNET_NOLOGO: '1', DOTNET_CLI_TELEMETRY_OPTOUT: '1' },
  });
  if (build.status !== 0) throw new Error(`dotnet build a échoué :\n${build.stdout}\n${build.stderr}`);
}

/** Construit une trame WebSocket texte (FIN=1, opcode=1, serveur sans masque). */
function trameWsTexte(texte: string): Buffer {
  const payload = Buffer.from(texte, 'utf8');
  if (payload.length < 126) {
    return Buffer.concat([Buffer.from([0x81, payload.length]), payload]);
  }
  if (payload.length < 65536) {
    const hdr = Buffer.alloc(4);
    hdr[0] = 0x81;
    hdr[1] = 126;
    hdr.writeUInt16BE(payload.length, 2);
    return Buffer.concat([hdr, payload]);
  }
  const hdr = Buffer.alloc(10);
  hdr[0] = 0x81;
  hdr[1] = 127;
  hdr.writeBigUInt64BE(BigInt(payload.length), 2);
  return Buffer.concat([hdr, payload]);
}

describe.skipIf(!DOTNET_PRET)('Revue 4.1.0 — Windows Constat 4 : serveur, salons WebSocket et fichiers reçus', () => {
  it('Serveur.cs et Salons.cs bloquent localhost.evil.com, traversée .. et messages WebSocket hors limite', async () => {
    const appDir = join(racine, 'net-app');
    const appelsHttp: string[] = [];
    const cheminsWs: string[] = [];

    const httpSrv: Server = createServer((req, res) => {
      appelsHttp.push(req.url ?? '');
      if (req.url === '/payer/1') {
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ url: 'http://localhost.evil.com/piege' }));
        return;
      }
      if (req.url === '/payer/sain') {
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ url: 'https://paiement.exemple.fr/ok' }));
        return;
      }
      if (req.url === '/latin') {
        res.setHeader('Content-Type', 'application/json; charset=iso-8859-1');
        res.end(Buffer.from('{"nom":"été"}', 'latin1'));
        return;
      }
      if (req.url === '/marque') {
        res.setHeader('Content-Type', 'application/json');
        res.end('\ufeff{"nom":"été"}');
        return;
      }
      if (req.url === '/bombe' || req.url === '/bombe-annoncee') {
        // 160 Mio, sans taille annoncée ou avec : au-delà du plafond de 128 Mio.
        const bloc = Buffer.alloc(8 * 1024 * 1024, 'a');
        res.setHeader('Content-Type', 'application/json');
        if (req.url === '/bombe-annoncee') res.setHeader('Content-Length', String(20 * bloc.length));
        res.on('error', () => {});
        let reste = 20;
        const suite = () => { while (reste-- > 0) if (!res.write(bloc)) { res.once('drain', suite); return; } res.end(); };
        suite();
        return;
      }
      if (req.url === '/grande') {
        // 40 Mio : une longue liste avec des images reste permise.
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ nom: 'a'.repeat(40 * 1024 * 1024) }));
        return;
      }
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ ok: true }));
    });
    httpSrv.on('upgrade', (req, socket) => {
      socket.on('error', () => {});
      cheminsWs.push(req.url ?? '');
      const key = req.headers['sec-websocket-key'];
      if (typeof key !== 'string') { socket.destroy(); return; }
      const accept = createHash('sha1').update(`${key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest('base64');
      socket.write(
        'HTTP/1.1 101 Switching Protocols\r\n'
        + 'Upgrade: websocket\r\n'
        + 'Connection: Upgrade\r\n'
        + `Sec-WebSocket-Accept: ${accept}\r\n\r\n`,
      );
      socket.write(trameWsTexte(JSON.stringify({ t: 'entre', code: 'SAL1', cadence: 50, s: 0 })));
      if ((req.url ?? '').includes('bombe')) {
        // Message WebSocket de 5 Mio (> plafond 4 Mio)
        const payload = JSON.stringify({ t: 'ev', s: 1, n: 'trop_grand', d: { txt: 'A'.repeat(5 * 1024 * 1024) } });
        setTimeout(() => { if (!socket.destroyed) socket.write(trameWsTexte(payload)); }, 30);
      } else {
        const payload = JSON.stringify({ t: 'ev', s: 1, n: 'salut', d: { msg: 'ok' } });
        setTimeout(() => { if (!socket.destroyed) socket.write(trameWsTexte(payload)); }, 30);
      }
    });
    await new Promise<void>((ok) => httpSrv.listen(0, '127.0.0.1', ok));
    const port = (httpSrv.address() as AddressInfo).port;

    try {
      const projet = genererProjetWindows(
        pourLaCible(compiler('programme :\n    afficher "ok"\n').application!, 'windows'),
        { nom: 'essai', source: 'essai.humalis' },
      ).fichiers;

      const stubsCs = `using System;
using System.Collections.Generic;
using System.Threading.Tasks;

namespace Humalis;

public static class Configuration
{
    public const string Serveur = "http://127.0.0.1:${port}";
    public const string AdresseDuSite = "";
    public const string Nom = "Essai";
    public const string Identifiant = "essai";
}
public static class Langues { public static System.Globalization.CultureInfo Culture => V.Fr; public static string Actuelle => "fr"; }
public static class Messages { public static string Dernier = ""; public static void Afficher(string m, string g) { Dernier = g + ":" + m; } }
public static class UI
{
    public static string? DerniereUrlOuverte;
    public static Task OuvrirExterne(string url) { DerniereUrlOuverte = url; return Task.CompletedTask; }
}
public static class Coffre
{
    public static string? Lire(string cle) => null;
    public static void Ecrire(string cle, string valeur) {}
    public static void Effacer(string cle) {}
}
public static class Limites { public static string? Faute(string a, string v, string? i, Fiche f) => null; }
public sealed class EtatRequete { public void Changer(string s, string? m = null) {} }
public sealed class Signal
{
    public object? Valeur;
    public Signal(object? v = null) { Valeur = v; }
    public object? Lire() => Valeur;
    public void Ecrire(object? v) => Valeur = v;
}
`;

      const programCs = `using System;
using System.Threading.Tasks;
using Humalis;

static async Task<string> Tester(Func<Task<string>> f)
{
    try { return "OK:" + await f(); }
    catch (Exception e) { return "REFUS:" + e.Message.Replace("\\n", " "); }
}

UI.DerniereUrlOuverte = null;
Console.WriteLine("payer_evil=" + await Tester(async () => { await Serveur.PayerOuEchouer("/payer", "1"); return UI.DerniereUrlOuverte ?? ""; }));
UI.DerniereUrlOuverte = null;
Console.WriteLine("payer_sain=" + await Tester(async () => { await Serveur.PayerOuEchouer("/payer", "sain"); return UI.DerniereUrlOuverte ?? ""; }));
foreach (var adresse in new[] { "latin", "marque" })
    Console.WriteLine(adresse + "=" + await Tester(async () => V.T(V.Champ(await Serveur.Appel("/" + adresse, "GET"), "nom"))));
Console.WriteLine("grande=" + await Tester(async () => V.T(V.Champ(await Serveur.Appel("/grande", "GET"), "nom")).Length.ToString()));
foreach (var adresse in new[] { "bombe", "bombe-annoncee" })
    Console.WriteLine(adresse + "=" + await Tester(async () => { await Serveur.Appel("/" + adresse, "GET"); return "PASSE"; }));
Console.WriteLine("id_parent=" + await Tester(async () => { await Serveur.Appel("/items", "GET", null, ".."); return "PASSE"; }));
Console.WriteLine("salon_parent=" + await Tester(async () => { await SalonHumalis.Rejoindre(".."); return "PASSE"; }));

// Test réception message WebSocket de 5 Mio -> doit être rejeté sans déclencher Ecouter
var recusBombe = 0;
try {
    using (SalonHumalis.Ecouter(_ => recusBombe++))
    {
        await SalonHumalis.Rejoindre("bombe");
        await Task.Delay(350);
    }
} catch {} finally { SalonHumalis.Quitter(); }
Console.WriteLine("ws_bombe=" + recusBombe);

// Test message WebSocket sain
var recusSain = 0;
try {
    using (SalonHumalis.Ecouter(_ => recusSain++))
    {
        await SalonHumalis.Rejoindre("sain");
        await Task.Delay(250);
    }
} catch {} finally { SalonHumalis.Quitter(); }
Console.WriteLine("ws_sain=" + recusSain);
`;

      compilerProjetCSharp(appDir, {
        'Valeurs.cs': projet.get('Humalis/Valeurs.cs') as string,
        'Stubs.cs': stubsCs,
        'Serveur.cs': SERVEUR_CS,
        'Salons.cs': SALONS_CS,
        'Program.cs': programCs,
      });

      const dll = join(appDir, 'bin', 'Debug', 'net10.0', 'Essai.dll');
      const envDirect = { ...process.env, DOTNET_NOLOGO: '1', DOTNET_CLI_TELEMETRY_OPTOUT: '1', NO_PROXY: '127.0.0.1,localhost' };
      delete envDirect.HTTP_PROXY;
      delete envDirect.HTTPS_PROXY;
      delete envDirect.http_proxy;
      delete envDirect.https_proxy;
      const r = await promisify(execFile)(DOTNET, [dll], {
        cwd: appDir,
        encoding: 'utf8',
        timeout: 60_000,
        env: envDirect,
      });
      const res = Object.fromEntries(
        r.stdout.trim().split('\n').map((l) => {
          const i = l.indexOf('=');
          return [l.slice(0, i), l.slice(i + 1)];
        }),
      );

      expect(res.payer_evil).toMatch(/^REFUS:/);
      expect(res.payer_sain).toBe('OK:https://paiement.exemple.fr/ok');
      expect(res.latin).toBe('OK:été');
      expect(res.marque).toBe('OK:été');
      expect(res.grande).toBe(`OK:${40 * 1024 * 1024}`);
      expect(res.bombe).toBe('REFUS:La réponse du serveur est trop volumineuse.');
      expect(res['bombe-annoncee']).toBe('REFUS:La réponse du serveur est trop volumineuse.');
      expect(res.id_parent).toMatch(/^REFUS:/);
      expect(appelsHttp).not.toContain('/items/..');
      expect(res.salon_parent).toMatch(/^REFUS:/);
      expect(cheminsWs).not.toContain('/humalis/salons/..');
      expect(res.ws_bombe).toBe('0');
      expect(res.ws_sain).toBe('1');
    } finally {
      httpSrv.close();
    }
  }, 180_000);

  it('Chemins : les refus, une adresse file:, et ce que la personne a choisi (exécuté en C#)', () => {
    const appDir = join(racine, 'valeurs-chemin');
    const projet = genererProjetWindows(
      pourLaCible(compiler('programme :\n    afficher "ok"\n').application!, 'windows'),
      { nom: 'essai', source: 'essai.humalis' },
    ).fichiers;

    const programCs = `using System;
using System.IO;
using Humalis;

static string Tester(Func<string> f)
{
    try { return "OK:" + f(); }
    catch (Exception e) { return "REFUS:" + e.GetType().Name + ":" + e.Message; }
}

File.WriteAllText("photo [2026] été.png", "x");
var absolu = Path.GetFullPath("photo [2026] été.png");
Console.WriteLine("unc=" + Tester(() => Chemins.DUneFiche("\\\\\\\\serveur\\\\partage\\\\a.png")));
Console.WriteLine("con=" + Tester(() => Chemins.DUneFiche("CON.png")));
Console.WriteLine("ads=" + Tester(() => Chemins.DUneFiche("a.png:flux")));
Console.WriteLine("point=" + Tester(() => Chemins.DUneFiche("sous/photo.png.")));
Console.WriteLine("absolu_du_projet=" + Tester(() => Chemins.DuProjet(absolu)));
Console.WriteLine("sain=" + Tester(() => Chemins.DUneFiche("photo [2026] été.png")));
// Un fichier de cette machine : seulement s'il a été choisi dans l'application, à ce lancement ou à un lancement d'avant.
Chemins.Registre = Path.GetFullPath("fichiers-choisis");
Console.WriteLine("absolu_jamais_choisi=" + Tester(() => Chemins.DUneFiche(absolu)));
Console.WriteLine("absolu_du_programme=" + Tester(() => Chemins.DeCetteMachine(absolu) == absolu ? "oui" : "non"));
var demain = Path.GetFullPath("choisi hier [été].png");
Console.WriteLine("choisi_avant=" + Tester(() => Chemins.DUneFiche(demain) == demain ? "oui" : "non"));
Chemins.Retenir(absolu);
Chemins.Retenir(absolu);
Console.WriteLine("sain_absolu=" + Tester(() => Chemins.DUneFiche(absolu) == absolu ? "oui" : "non"));
var lignes = File.ReadAllLines("fichiers-choisis");
Console.WriteLine("registre=" + lignes.Length + "|" + string.Join("", lignes).Contains("photo", StringComparison.OrdinalIgnoreCase));
for (var i = 0; i < 4100; i++) Chemins.Retenir(Path.GetFullPath("f" + i));
Console.WriteLine("registre_borne=" + File.ReadAllLines("fichiers-choisis").Length);
Console.WriteLine("adresse_unc=" + (Chemins.DUneAdresse("file://serveur/partage/a.png") is null));
Console.WriteLine("adresse_web=" + (Chemins.DUneAdresse("https://exemple.fr/a.png") is null));
Console.WriteLine("adresse_saine=" + (Chemins.DUneAdresse(new Uri(absolu).AbsoluteUri)?.LocalPath == absolu));
`;
    compilerProjetCSharp(appDir, {
      'Valeurs.cs': projet.get('Humalis/Valeurs.cs') as string,
      'Langues.cs': 'namespace Humalis;\npublic static class Langues { public static System.Globalization.CultureInfo Culture => V.Fr; public static string Actuelle => "fr"; }\n',
      'Program.cs': programCs,
    });
    // Le lancement d'avant : la personne y avait choisi un fichier (l'empreinte de son chemin, en majuscules).
    writeFileSync(join(appDir, 'fichiers-choisis'), createHash('sha256').update(join(realpathSync(appDir), 'choisi hier [été].png').toUpperCase()).digest('hex').toUpperCase() + '\n');
    const r = spawnSync(DOTNET, [join(appDir, 'bin', 'Debug', 'net10.0', 'Essai.dll')], {
      cwd: appDir, encoding: 'utf8', timeout: 60_000, env: { ...process.env, DOTNET_NOLOGO: '1', DOTNET_CLI_TELEMETRY_OPTOUT: '1' },
    });
    if (r.status !== 0) throw new Error(r.stdout + r.stderr);
    const res = Object.fromEntries(r.stdout.trim().split('\n').map((l) => { const k = l.indexOf('='); return [l.slice(0, k), l.slice(k + 1)]; }));
    expect(res.unc).toMatch(/^REFUS:InvalidOperationException:.*réseau/);
    expect(res.con).toMatch(/^REFUS:InvalidOperationException:.*périphérique/);
    expect(res.ads).toMatch(/^REFUS:InvalidOperationException:.*flux caché/);
    expect(res.point).toMatch(/^REFUS:InvalidOperationException:.*terminé par un point/);
    expect(res.absolu_du_projet).toMatch(/^REFUS:InvalidOperationException:.*chemin relatif/);
    expect(res.sain).toBe('OK:photo [2026] été.png');
    expect(res.absolu_jamais_choisi).toMatch(/^REFUS:InvalidOperationException:.*pas été choisi dans l'application/);
    expect(res.absolu_du_programme).toBe('OK:oui');
    expect(res.choisi_avant).toBe('OK:oui');
    expect(res.sain_absolu).toBe('OK:oui');
    expect(res.registre).toBe('2|False');
    expect(res.registre_borne).toBe('4000');
    expect([res.adresse_unc, res.adresse_web, res.adresse_saine]).toEqual(['True', 'True', 'True']);
  }, 180_000);

  it('les fichiers ouverts par WPF (envoi, recadrage, son, image) passent par cette règle ; un fichier choisi est retenu', () => {
    // WPF ne s'exécute que sous Windows : ici on lit le code ; l'exécution est jouée dans la machine Windows (voir les notes).
    expect(FICHIERS_CS).toContain('File.ReadAllBytesAsync(Chemins.DUneFiche(chemin))');
    expect(FICHIERS_CS).toContain('Chemins.Retenir(info.FullName);');
    expect(RECADRAGE_CS).toContain('Lire(Chemins.DUneFiche(chemin))');
    expect(MEDIAS_CS).toContain('return Chemins.DUneAdresse(chemin);');
    expect(INTERFACE_CS).toContain('if (locale) Chemins.DeCetteMachine(uri.LocalPath);');
  });
});
