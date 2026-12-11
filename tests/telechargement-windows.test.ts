import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { NOM_TELECHARGEMENT_CS, TELECHARGEMENT_BORNE_CS } from '../src/cibles/windows/telechargement.js';

/**
 * Z4-W (défauts IA9 D5 & D7) : sur Windows, le modèle d'une IA de l'appareil (IA5) et celui de la transcription (IA7)
 * se téléchargent en flux, bornés, et le fichier vérifié est renommé (sans copie). Le C# produit est compilé par .NET 10
 * et lancé contre un faux serveur local : modèle juste, flux infini de 200 Mo coupé avant 64 Mo, taille annoncée trop
 * grande, transfert coupé, redirection non sûre refusée, redirection sûre suivie, 404.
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

const PRINCIPAL = `using System;
using System.Collections.Generic;
using System.IO;
using System.Text.Json;
using System.Threading.Tasks;
using Humalis;

public static class ProgrammeEssai
{
    public static async Task<int> Main(string[] args)
    {
        var url = new Uri(args[0]);
        var destination = args[1];
        var tailleMax = long.Parse(args[2]);
        static bool EstSure(Uri u)
        {
            var schema = u.Scheme.ToLowerInvariant();
            if (schema == "https") return true;
            return schema == "http" && (u.Host == "127.0.0.1" || u.Host == "localhost");
        }
        var sortie = new Dictionary<string, object?>();
        try
        {
            var (empreinte, octets) = await TelechargementBorneHumalis.Telecharger(url, destination, tailleMax, EstSure);
            sortie["ok"] = true;
            sortie["empreinte"] = empreinte;
            sortie["octets"] = octets;
        }
        catch (RefusTelechargementHumalis refus)
        {
            sortie["ok"] = false;
            sortie["refus"] = refus.Code == CodeRefusTelechargement.Statut ? $"statut({refus.StatutHttp})" : refus.Code.ToString();
        }
        catch (Exception)
        {
            sortie["ok"] = false;
            sortie["refus"] = "autre";
        }
        sortie["existe"] = File.Exists(destination);
        Console.WriteLine(JsonSerializer.Serialize(sortie));
        return 0;
    }
}
`;

describe.skipIf(!dotnetDisponible())('Z4-W / D5 — téléchargement borné des modèles sur Windows (C# compilé)', () => {
  let dossier = '';
  let dll = '';
  let serveur: Server;
  let base = '';
  const MODELE = Buffer.alloc(100_000, 7);
  let envoyesFleuve = 0;

  beforeAll(async () => {
    dossier = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), 'humalis-telechargement-cs-'));
    writeFileSync(join(dossier, 'Essai.csproj'), CSPROJ);
    writeFileSync(join(dossier, 'TelechargementBorne.cs'), TELECHARGEMENT_BORNE_CS);
    writeFileSync(join(dossier, 'Program.cs'), PRINCIPAL);
    const sortie = join(dossier, 'sortie');
    const r = spawnSync(DOTNET, ['build', join(dossier, 'Essai.csproj'), '-c', 'Release', '-o', sortie, '-p:UseSharedCompilation=false', '-nologo', '-v', 'q'], { encoding: 'utf8' });
    expect(r.status, `${r.stdout}\n${r.stderr}`).toBe(0);
    dll = join(sortie, 'Essai.dll');
    serveur = createServer((req, res) => {
      if (req.url === '/exact') { res.writeHead(200, { 'content-length': MODELE.length }); res.end(MODELE); return; }
      if (req.url === '/fleuve') {
        res.writeHead(200, { 'content-type': 'application/octet-stream' });
        const morceau = Buffer.alloc(64 * 1024, 1);
        const envoyer = () => {
          while (envoyesFleuve < 200 * 1024 * 1024) {
            envoyesFleuve += morceau.length;
            if (!res.write(morceau)) { res.once('drain', envoyer); return; }
          }
          res.end();
        };
        res.on('close', () => { envoyesFleuve = -Math.abs(envoyesFleuve); });
        envoyer();
        return;
      }
      if (req.url === '/annonce') { res.writeHead(200, { 'content-length': 50 * 1024 * 1024 }); res.write(Buffer.alloc(1024)); return; }
      if (req.url === '/coupe') { res.writeHead(200, { 'content-length': MODELE.length }); res.write(MODELE.subarray(0, 40_000)); setTimeout(() => res.socket?.destroy(), 50); return; }
      if (req.url === '/redirige') { res.writeHead(302, { location: 'http://10.255.255.1/modele.gguf' }); res.end(); return; }
      if (req.url === '/redirige-sure') { res.writeHead(302, { location: '/exact' }); res.end(); return; }
      res.writeHead(404); res.end();
    });
    await new Promise<void>((ok) => serveur.listen(0, '127.0.0.1', ok));
    base = `http://127.0.0.1:${(serveur.address() as { port: number }).port}`;
  }, 180_000);

  afterAll(async () => {
    await new Promise<void>((ok) => (serveur ? serveur.close(() => ok()) : ok()));
    if (dossier) rmSync(dossier, { recursive: true, force: true });
  });

  const telecharger = (chemin: string, tailleMax: number) =>
    new Promise<{ ok: boolean; empreinte?: string; octets?: number; refus?: string; existe: boolean }>((ok, ko) => {
      const destination = join(dossier, chemin.replace(/\W/g, '') + '.part');
      const env = { ...process.env, HTTP_PROXY: '', HTTPS_PROXY: '', http_proxy: '', https_proxy: '', ALL_PROXY: '', all_proxy: '', NO_PROXY: '127.0.0.1,localhost' };
      const p = spawn(DOTNET, [dll, base + chemin, destination, String(tailleMax)], { env });
      let sortie = '';
      let err = '';
      p.stdout.on('data', (d) => { sortie += d; });
      p.stderr.on('data', (d) => { err += d; });
      p.on('error', ko);
      p.on('close', () => { try { ok(JSON.parse(sortie.trim())); } catch { ko(new Error(`sortie illisible : ${sortie}\nstderr: ${err}`)); } });
    });

  it('un modèle juste : empreinte calculée en flux, fichier gardé', async () => {
    const r = await telecharger('/exact', 1024 * 1024);
    expect(r).toMatchObject({ ok: true, octets: MODELE.length, existe: true, empreinte: createHash('sha256').update(MODELE).digest('hex') });
    expect(statSync(join(dossier, 'exact.part')).size).toBe(MODELE.length);
  }, 60_000);

  it('un serveur qui n’annonce pas sa taille et envoie sans fin : coupé au-delà de la taille maximale, rien ne reste', async () => {
    envoyesFleuve = 0;
    const r = await telecharger('/fleuve', 1024 * 1024);
    expect(r).toMatchObject({ ok: false, refus: 'TropGrand', existe: false });
    expect(envoyesFleuve).toBeLessThan(0);
    expect(-envoyesFleuve).toBeLessThan(64 * 1024 * 1024);
  }, 60_000);

  it('une taille annoncée trop grande est refusée avant de rien écrire', async () => {
    expect(await telecharger('/annonce', 1024 * 1024)).toMatchObject({ ok: false, refus: 'TropGrand', existe: false });
  }, 60_000);

  it('un transfert coupé avant la fin est refusé et effacé', async () => {
    const r = await telecharger('/coupe', 1024 * 1024);
    expect(r.ok).toBe(false);
    expect(['Interrompu', 'Reseau']).toContain(r.refus);
    expect(r.existe).toBe(false);
  }, 60_000);

  it('une redirection vers une adresse qui n’est pas sûre est refusée ; vers une adresse sûre, suivie', async () => {
    expect(await telecharger('/redirige', 1024 * 1024)).toMatchObject({ ok: false, refus: 'Redirection', existe: false });
    expect(await telecharger('/redirige-sure', 1024 * 1024)).toMatchObject({ ok: true, octets: MODELE.length });
  }, 60_000);

  it('un refus du serveur garde son statut', async () => {
    expect(await telecharger('/absent', 1024 * 1024)).toMatchObject({ ok: false, refus: 'statut(404)', existe: false });
  }, 60_000);
});

describe('Z4-W / D5 — les deux téléchargements Windows passent par TelechargementBorne.cs', () => {
  it('IaAppareil.cs (IA5) et Parole.cs (IA7) l’appellent, et le fichier est produit avec eux', () => {
    const source = `ia "locale" sur l'appareil avec le modele "modeles/petit.gguf"

page "notes" :
    titre "Notes"
    variable note = rien
    variable dit = ""
    variable resume = ""
    texte dit
    bouton "Dicter"
    bouton "Résumer"
    quand l'utilisateur clique sur "Dicter" :
        enregistrer audio dans note
        transcrire note dans dit
    quand l'utilisateur clique sur "Résumer" :
        demander a ia "locale" "Résume : {dit}" dans resume
`;
    const { application, diagnostics } = compiler(source);
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const sha = 'a'.repeat(64);
    const modelesIa = {
      'modeles/petit.gguf': { adresse: 'https://exemple.fr/petit.gguf', sha256: sha, tailleMaxMo: 10 },
      'modeles/ggml-base-q5_1.bin': { adresse: 'https://exemple.fr/ggml.bin', sha256: sha, tailleMaxMo: 10, pour: 'transcrire' as const },
    };
    const { fichiers, diagnostics: dw } = genererProjetWindows(application!, { nom: 'notes', source: 'notes.humalis', modelesIa, whisperWindows: true });
    expect(dw.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(fichiers.has(NOM_TELECHARGEMENT_CS)).toBe(true);
    const ia = fichiers.get('Humalis/IaAppareil.cs')!;
    const parole = fichiers.get('Humalis/Parole.cs')!;
    for (const code of [ia, parole]) {
      expect(code).toContain('TelechargementBorneHumalis.Telecharger(');
      expect(code).toContain('File.Move(');
    }
  });

  it('une application sans modèle ne reçoit pas TelechargementBorne.cs', () => {
    const { application } = compiler('page "a" :\n    titre "A"\n');
    const { fichiers } = genererProjetWindows(application!, { nom: 'a', source: 'a.humalis' });
    expect(fichiers.has(NOM_TELECHARGEMENT_CS)).toBe(false);
  });
});
