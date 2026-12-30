import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import { compiler } from '../../src/compilateur.js';
import { genererProjetDesktop } from '../../src/cibles/desktop/projet.js';
import { genererProjetWindows } from '../../src/cibles/windows/projet.js';

const SOURCE_CLES = `site :
    nom "Atelier"
    adresse "https://app.atelier.example"

source "api" :
    adresse "https://api.atelier.example"
    session astratra
    donnee ordre :
        action : texte
        options : dictionnaire
    route "actions/defi" :
        creer ordre

page "accueil" :
    titre "Atelier"
    variable defi = rien
    variable signature = rien
    lien "Site" vers "https://atelier.example"
    bouton "Connexion"
    quand l'utilisateur clique sur "Connexion" :
        se connecter par cle d'acces
    bouton "Signer"
    quand l'utilisateur clique sur "Signer" :
        si defi est different de rien :
            signer defi.options avec cle d'acces dans signature
`;

const DOTNET = process.env.HUMALIS_DOTNET ?? 'dotnet';
const avecDotnet10 = spawnSync(DOTNET, ['--list-sdks'], { encoding: 'utf8' }).stdout?.split('\n').some((l) => /^10\./.test(l)) ?? false;

describe('Revue Carbon — WebAuthn rpId (hameçonnage inter-domaines) et adresses externes / CSRF Electron', () => {
  it('Electron (electron/cles.ts) refuse tout rpId malformé ou étranger aux domaines HTTPS de l’application tout en acceptant son domaine et son domaine parent', async () => {
    const r = compiler(SOURCE_CLES);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const fichiers = genererProjetDesktop(r.application!, {
      nom: 'Atelier',
      source: 'atelier.humalis',
      serveur: 'https://api.atelier.example',
    });

    const principalTs = fichiers.get('electron/principal.ts')!;
    const clesTs = fichiers.get('electron/cles.ts')!;

    const dossier = mkdtempSync(join(tmpdir(), 'revue-carbon-cles-electron-'));
    mkdirSync(join(dossier, 'electron'), { recursive: true });
    mkdirSync(join(dossier, 'natif'), { recursive: true });
    mkdirSync(join(dossier, 'donnees'), { recursive: true });

    let appelsGardien = 0;
    writeFileSync(
      join(dossier, 'natif', 'humalis-cles'),
      `#!/usr/bin/env node
const fs = require('node:fs');
const c = require('node:crypto');
fs.appendFileSync(${JSON.stringify(join(dossier, 'appels.log'))}, '1\\n');
const ec = c.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const j = ec.publicKey.export({ format: 'jwk' });
process.stdout.write(JSON.stringify({
  cle: ec.privateKey.export({ type: 'pkcs8', format: 'der' }).toString('base64'),
  publique: Buffer.concat([Buffer.from(j.x, 'base64url'), Buffer.from(j.y, 'base64url')]).toString('base64'),
}));
`,
    );
    chmodSync(join(dossier, 'natif', 'humalis-cles'), 0o755);

    writeFileSync(
      join(dossier, 'electron', 'electron-simule.mjs'),
      `export const handlers = new Map();
export const app = { isPackaged: false, getPath: () => ${JSON.stringify(join(dossier, 'donnees'))} };
export const BrowserWindow = { fromWebContents: () => null };
export const dialog = { showMessageBox: async () => ({ response: 0 }) };
export const ipcMain = { handle: (nom, f) => handlers.set(nom, f) };
`,
    );
    const clesJs = stripTypeScriptTypes(clesTs).replace("from 'electron'", "from './electron-simule.mjs'");
    writeFileSync(join(dossier, 'electron', 'cles.mjs'), clesJs);

    // Extraire l'appel ouvrirLesCles généré dans electron/principal.ts pour vérifier que les domaines autorisés sont bien transmis.
    expect(principalTs).toContain('ouvrirLesCles(');
    const modCles = await import(pathToFileURL(join(dossier, 'electron', 'cles.mjs')).href);
    const simule = await import(pathToFileURL(join(dossier, 'electron', 'electron-simule.mjs')).href);

    // Extraire la liste des domaines passée par principal.ts si présente :
    const mAppel = /ouvrirLesCles\(NOM,\s*\([^)]*\)\s*=>\s*dansLApplication\([^)]*\)(?:,\s*(\[[^\]]*\]))?\)/.exec(principalTs);
    const domaines = mAppel?.[1] ? (JSON.parse(mAppel[1].replace(/'/g, '"').replace('new URL(SERVEUR).hostname', '"localhost"')) as string[]) : undefined;
    modCles.ouvrirLesCles('Atelier', () => true, domaines);

    const creer = simule.handlers.get('humalis:cles:creer') as (ev: unknown, o: unknown) => Promise<{ ok: boolean; raison?: string }>;
    const signer = simule.handlers.get('humalis:cles:signer') as (ev: unknown, o: unknown) => Promise<{ ok: boolean; raison?: string }>;
    const ev = { sender: {} };

    // 1. rpId étranger (hameçonnage WebAuthn vers un autre site via une réponse API compromise) -> DOIT être refusé.
    const hameconnageCreation = await creer(ev, {
      challenge: 'AQIDBA',
      rp: { id: 'github.com', name: 'GitHub' },
      user: { id: 'dTE', name: 'alice@atelier.example' },
    });
    expect(hameconnageCreation.ok).toBe(false);

    const hameconnageSignature = await signer(ev, {
      challenge: 'AQIDBA',
      rpId: 'github.com',
      allowCredentials: [],
    });
    expect(hameconnageSignature.ok).toBe(false);

    // 2. rpId malformé injectant un port/chemin/userinfo dans origin: "https://" + rpId -> DOIT être refusé même sans liste de domaines.
    const malforme = await creer(ev, {
      challenge: 'AQIDBA',
      rp: { id: 'api.atelier.example:8443/chemin', name: 'Atelier' },
      user: { id: 'dTE', name: 'alice@atelier.example' },
    });
    expect(malforme.ok).toBe(false);

    // 3. TLD public seul ("example" ou "com") -> DOIT être refusé.
    const tldSeul = await creer(ev, {
      challenge: 'AQIDBA',
      rp: { id: 'example', name: 'Example' },
      user: { id: 'dTE', name: 'alice@atelier.example' },
    });
    expect(tldSeul.ok).toBe(false);

    // Le serveur de développement, sur cet ordinateur : ses clés portent « localhost », même quand le site a son domaine.
    if (process.platform === 'darwin') {
      expect((await creer(ev, { challenge: 'AQIDBA', rp: { id: 'localhost', name: 'Atelier' }, user: { id: 'dTE', name: 'alice@atelier.example' } })).ok).toBe(true);
    }

    // 4. Domaine exact ("api.atelier.example") et domaine parent multi-labels ("atelier.example") -> acceptés (sur darwin où le gardien simulé tourne).
    if (process.platform === 'darwin') {
      const okParent = await creer(ev, {
        challenge: 'AQIDBA',
        rp: { id: 'atelier.example', name: 'Atelier' },
        user: { id: 'dTE', name: 'alice@atelier.example' },
      });
      expect(okParent.ok, JSON.stringify(okParent)).toBe(true);
    }
    void appelsGardien;
  });

  it('Electron (electron/principal.ts) bloque mailto:?attach=, userinfo @, caractères bidi et tel: piégés avant shell.openExternal, et ignore un cookie astratra_csrf mal encodé sans URIError', async () => {
    const r = compiler(SOURCE_CLES);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const fichiers = genererProjetDesktop(r.application!, {
      nom: 'Atelier',
      source: 'atelier.humalis',
      serveur: 'https://api.atelier.example',
    });
    const principalTs = fichiers.get('electron/principal.ts')!;
    const js = stripTypeScriptTypes(principalTs)
      .replace(/^import\s+[\s\S]*?from\s+['"][^'"]+['"];?\s*$/gm, '')
      .replace(/import\.meta\.url/g, JSON.stringify('file:///app/electron/dist/principal.js'));

    const ouvertes: string[] = [];
    const ecouteursContenu = new Map<string, (...args: any[]) => any>();
    let windowOpenHandler: ((d: { url: string; referrer?: { url?: string } }) => unknown) | undefined;
    let gestionnaireProtocole: ((req: Request) => Promise<Response>) | undefined;
    const requetesServeur: { url: string; csrf: string | null }[] = [];

    const contexte = vm.createContext({
      console,
      process: { platform: 'darwin', env: {}, argv: [], cwd: () => '/app', resourcesPath: '/app' },
      URL,
      URLSearchParams,
      Headers,
      Request,
      Response,
      Buffer,
      setTimeout,
      clearTimeout,
      fileURLToPath: () => '/app/electron/dist/principal.js',
      pathToFileURL: (p: string) => new URL('file://' + p),
      dirname: (p: string) => p.split('/').slice(0, -1).join('/') || '/',
      extname: (p: string) => { const m = /(\.[^./]+)$/.exec(p); return m ? m[1] : ''; },
      join: (...ps: string[]) => ps.join('/').replace(/\/+/g, '/'),
      normalize: (p: string) => p,
      sep: '/',
      existsSync: () => false,
      statSync: () => ({ isFile: () => false, size: 0 }),
      app: {
        isPackaged: true,
        enableSandbox: () => {},
        requestSingleInstanceLock: () => true,
        on: (ev: string, fn: (...args: any[]) => void) => {
          if (ev === 'web-contents-created') {
            fn({}, {
              mainFrame: {},
              on: (nom: string, cb: (...a: any[]) => void) => ecouteursContenu.set(nom, cb),
              setWindowOpenHandler: (cb: typeof windowOpenHandler) => { windowOpenHandler = cb; },
            });
          }
        },
        whenReady: () => Promise.resolve(),
        quit: () => {},
      },
      BrowserWindow: Object.assign(
        class {
          webContents = { navigationHistory: {} };
          once() {}
          on() {}
          loadURL() {}
          show() {}
          isDestroyed() { return false; }
          isMinimized() { return false; }
          focus() {}
        },
        { getFocusedWindow: () => null, getAllWindows: () => [], fromWebContents: () => null },
      ),
      Menu: { buildFromTemplate: () => ({}), setApplicationMenu: () => {} },
      nativeTheme: { shouldUseDarkColors: false },
      protocol: {
        registerSchemesAsPrivileged: () => {},
        handle: (_schema: string, fn: typeof gestionnaireProtocole) => { gestionnaireProtocole = fn; },
      },
      session: {
        defaultSession: {
          setPermissionRequestHandler: () => {},
          setPermissionCheckHandler: () => {},
          cookies: {
            // Un sous-domaine voisin a injecté un cookie astratra_csrf mal encodé avant le vrai cookie :
            get: async () => [{ value: '%E0%A4%A' }, { value: 'jeton-csrf-valide' }],
          },
        },
      },
      net: {
        fetch: async (url: string, init?: RequestInit) => {
          const h = new Headers(init?.headers);
          requetesServeur.push({ url, csrf: h.get('x-csrf-token') });
          return new Response('{"ok":true}', { status: 200, headers: { 'content-type': 'application/json' } });
        },
      },
      shell: {
        openExternal: async (u: string) => { ouvertes.push(u); },
      },
      ouvrirLesCles: () => {},
    });

    vm.runInContext(js, contexte);
    await new Promise((ok) => setTimeout(ok, 10));

    const willNavigate = ecouteursContenu.get('will-navigate')!;
    const testerLien = (u: string) => {
      willNavigate({ preventDefault: () => {} }, u);
      windowOpenHandler?.({ url: u, referrer: { url: 'humalis://application/accueil' } });
    };

    // Liens externes piégés : AUCUN ne doit atteindre shell.openExternal
    testerLien('mailto:support@atelier.example?subject=Aide&attach=/etc/passwd');
    testerLien('mailto:support@atelier.example?attachment=C:\\Users\\alice\\secret.txt');
    testerLien('https://banque.example@attaquant.test/connexion');
    testerLien('https://atelier.example/\u202Egpj.exe');
    testerLien('tel:+33102030405?inject=1');
    testerLien('mailto:support@atelier.example" --option-dangereuse');
    expect(ouvertes).toEqual([]);

    // Liens externes sains : autorisés
    willNavigate({ preventDefault: () => {} }, 'https://atelier.example/aide');
    willNavigate({ preventDefault: () => {} }, 'mailto:support@atelier.example?subject=Bonjour');
    willNavigate({ preventDefault: () => {} }, 'tel:+33102030405');
    expect(ouvertes.length).toBe(3);

    // Relais CSRF résilient face à un cookie astratra_csrf=%E0%A4%A : pas d'URIError, le jeton valide suivant est retenu.
    const reponse = await gestionnaireProtocole!(
      new Request('http://application/auth/logout', {
        method: 'POST',
        headers: { origin: 'humalis://application', 'sec-fetch-site': 'same-origin' },
        body: '{}',
      }),
    );
    expect(reponse.status).toBe(200);
    expect(requetesServeur[0]?.csrf).toBe('jeton-csrf-valide');
  });

  it.runIf(avecDotnet10)('Windows (.NET 10, CleAcces) refuse un rpId étranger ou malformé avant tout appel à webauthn.dll', () => {
    const r = compiler(SOURCE_CLES);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const { fichiers } = genererProjetWindows(r.application!, {
      nom: 'Atelier',
      source: 'atelier.humalis',
      serveur: 'https://api.atelier.example',
    });
    const cleAccesCs = fichiers.get('Humalis/CleAcces.cs')!;
    const valeursCs = fichiers.get('Humalis/Valeurs.cs')!;

    const dossier = mkdtempSync(join(tmpdir(), 'revue-carbon-cleacces-cs-'));
    writeFileSync(
      join(dossier, 'Essai.csproj'),
      '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><TargetFramework>net10.0</TargetFramework><OutputType>Exe</OutputType><Nullable>enable</Nullable></PropertyGroup></Project>',
    );
    writeFileSync(join(dossier, 'Valeurs.cs'), valeursCs);
    writeFileSync(
      join(dossier, 'Configuration.cs'),
      `namespace Humalis;
public static class Langues { public static System.Globalization.CultureInfo Culture => V.Fr; public static string Actuelle => "fr"; }
public static class Configuration {
    public static string Serveur = "https://api.atelier.example";
    public static string AdresseDuSite = "https://app.atelier.example";
}
`,
    );
    writeFileSync(join(dossier, 'CleAcces.cs'), cleAccesCs);
    writeFileSync(
      join(dossier, 'Program.cs'),
      `using System;
using System.Threading.Tasks;
using Humalis;

async Task<string> TesterSigner(string rpId)
{
    try
    {
        await CleAcces.Signer(V.FicheDe(("challenge", "AQIDBA"), ("rpId", rpId)), IntPtr.Zero);
        return "accepte";
    }
    catch (RefusCleAcces e) { return "refus:" + e.Message; }
    catch (DllNotFoundException) { return "dll-appelee"; }
    catch (EntryPointNotFoundException) { return "dll-appelee"; }
}

var etranger = await TesterSigner("github.com");
var malforme = await TesterSigner("api.atelier.example:8443/chemin");
var tldSeul = await TesterSigner("example");
var autorise = await TesterSigner("atelier.example");
Console.WriteLine($"{etranger}|{malforme}|{tldSeul}|{autorise}");
`,
    );

    const build = spawnSync(DOTNET, ['build', '-v', 'q', '-nologo', '-p:UseSharedCompilation=false'], {
      cwd: dossier,
      encoding: 'utf8',
      timeout: 60_000,
    });
    expect(build.status, build.stdout + build.stderr).toBe(0);
    const run = spawnSync(DOTNET, ['run', '--no-build'], { cwd: dossier, encoding: 'utf8', timeout: 30_000 });
    expect(run.status, run.stdout + run.stderr).toBe(0);
    const [etranger, malforme, tldSeul, autorise] = run.stdout.trim().split('|');
    expect(etranger?.startsWith('refus:')).toBe(true);
    expect(malforme?.startsWith('refus:')).toBe(true);
    expect(tldSeul?.startsWith('refus:')).toBe(true);
    // Sur macOS (sans webauthn.dll), le rpId valide franchit le garde-fou et atteint l'appel P/Invoke (DllNotFoundException -> "dll-appelee").
    expect(autorise).toBe('dll-appelee');
  }, 90_000);
});
