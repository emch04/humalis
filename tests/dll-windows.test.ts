/**
 * Les DLL natives toutes prêtes de la cible Windows : choix selon le programme, téléchargement vérifié, copie de la
 * seule architecture construite, installateur et avis de licence. Aucun réseau : un dossier ou un serveur local joue
 * l'hébergement, avec de fausses DLL et leur propre table d'empreintes.
 */
import { createHash } from 'node:crypto';
import { execFile, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';
import { gzipSync } from 'node:zlib';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { DLL_DE_L_APPLICATION_WINDOWS } from '../src/cibles/windows/chargement-natif.js';
import {
  ADRESSE_DLL_WINDOWS,
  DLL_PAR_MOTEUR,
  MOTEURS_WINDOWS,
  architectureWindows,
  installerDllWindows,
  preparerDllWindows,
  provenanceDllWindows,
  type EmpreintesDllWindows,
  type MoteurWindows,
} from '../src/cibles/windows/dll-pretes.js';
import { EMPREINTES_DLL_WINDOWS } from '../src/cibles/windows/dll-pretes-empreintes.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { pourLaCible } from '../src/ri/plateforme.js';

const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex');
// Ces essais disent eux-mêmes d'où viennent les DLL : les réglages de la machine qui les joue ne comptent pas.
delete process.env.HUMALIS_DLL_WINDOWS;
delete process.env.HUMALIS_HORS_LIGNE;
const racine = mkdtempSync(join(tmpdir(), 'humalis-dll-'));
afterAll(() => rmSync(racine, { recursive: true, force: true }));

/** Un hébergement de fausses DLL et la table d'empreintes qui va avec. */
function hebergement(dossier: string): EmpreintesDllWindows {
  mkdirSync(dossier, { recursive: true });
  const table = {} as EmpreintesDllWindows;
  for (const moteur of MOTEURS_WINDOWS) {
    const parArch = { sources: '', x64: {}, arm64: {} } as unknown as EmpreintesDllWindows[MoteurWindows];
    for (const arch of ['x64', 'arm64'] as const) {
      for (const nom of DLL_PAR_MOTEUR[moteur]) {
        const dll = Buffer.from(`fausse ${nom} ${arch} `.repeat(50));
        const gz = gzipSync(dll);
        const fichier = `${nom.slice(0, -4)}-win-${arch}.dll.gz`;
        writeFileSync(join(dossier, fichier), gz);
        parArch[arch][nom] = { fichier, taille: dll.length, sha256: sha(dll), tailleCompressee: gz.length, sha256Compresse: sha(gz) };
      }
    }
    const licences = Buffer.from(`licences de ${moteur}`);
    writeFileSync(join(dossier, `${moteur}-LICENCES.txt`), licences);
    parArch.licences = { fichier: `${moteur}-LICENCES.txt`, taille: licences.length, sha256: sha(licences) };
    table[moteur] = parArch;
  }
  return table;
}

const projet = (source: string, options: Record<string, unknown> = {}) => {
  const res = compiler(source);
  expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return genererProjetWindows(pourLaCible(res.application!, 'windows'), { nom: 'essai', source: 'essai.humalis', ...options });
};

const OPTIM = `page "accueil" :
    variable marge = 0
    bouton "Calculer"
    texte "{marge}"
    quand l'utilisateur clique sur "Calculer" :
        variable plan = optimiser :
            choisir pains (nombre entier entre 0 et 100)
            maximiser 2 * pains
            contrainte pains est inferieur ou egal a 10
        changer marge par plan.objectif
`;
const SIMPLE = 'page "accueil" :\n    titre "Bonjour"\n';

describe('DLL Windows toutes prêtes : la table', () => {
  it('épingle chaque DLL de chaque moteur, pour x64 et ARM64, avec ses licences', () => {
    const hexa = /^[0-9a-f]{64}$/;
    for (const moteur of MOTEURS_WINDOWS) {
      const m = EMPREINTES_DLL_WINDOWS[moteur];
      for (const arch of ['x64', 'arm64'] as const) {
        expect(Object.keys(m[arch]).sort(), `${moteur} ${arch}`).toEqual([...DLL_PAR_MOTEUR[moteur]].sort());
        for (const e of Object.values(m[arch])) {
          expect(e.sha256).toMatch(hexa);
          expect(e.sha256Compresse).toMatch(hexa);
          expect(e.taille).toBeGreaterThan(0);
          expect(e.fichier).toMatch(new RegExp(`^[a-z_-]+-win-${arch}\\.dll\\.gz$`));
        }
      }
      expect(m.licences.sha256).toMatch(hexa);
    }
  });

  it('les DLL épinglées viennent des enveloppes d’aujourd’hui : une enveloppe changée demande de les reconstruire', async () => {
    const { empreinteDesSources } = await import(new URL('../scripts/dll-windows/sources.mjs', import.meta.url).href) as { empreinteDesSources: (m: string) => string };
    const perimes = MOTEURS_WINDOWS.filter((m) => EMPREINTES_DLL_WINDOWS[m].sources !== empreinteDesSources(m));
    expect(perimes, 'reconstruire avec scripts/construire-dll-windows.mjs, puis --epingler').toEqual([]);
  });

  it('récrire un commentaire de l’enveloppe ne demande pas de refaire la DLL, changer son code oui', async () => {
    const { sansCommentaires } = await import(new URL('../scripts/dll-windows/sources.mjs', import.meta.url).href) as { sansCommentaires: (c: string) => string };
    const code = (c: string, n: number) => `/* ${c} */\nint f(void) { return ${n}; } // ${c}\nconst char *u = "https://exemple.test/*";`;
    expect(sansCommentaires(code('avant', 1))).toBe(sansCommentaires(code('après', 1)));
    expect(sansCommentaires(code('avant', 1))).not.toBe(sansCommentaires(code('avant', 2)));
    expect(sansCommentaires(code('avant', 1))).toContain('"https://exemple.test/*"');
  });

  it('les DLL appelées par le C# sont toutes chargées par leur chemin complet (zone 11)', () => {
    for (const moteur of MOTEURS_WINDOWS) expect(DLL_DE_L_APPLICATION_WINDOWS).toContain(DLL_PAR_MOTEUR[moteur][0]!.slice(0, -4));
  });
});

describe('DLL Windows toutes prêtes : le choix', () => {
  it('un programme sans moteur natif ne demande aucune DLL, et son projet n’en parle pas', () => {
    const { fichiers, moteurs } = projet(SIMPLE);
    expect(moteurs).toEqual([]);
    expect(fichiers.get('Essai.csproj')).not.toContain('natif/dll');
    expect(fichiers.get('installateur/Application.wxs')).not.toContain('SourceNatifs');
  });

  it('l’optimisation demande HiGHS seul', () => {
    expect(projet(OPTIM).moteurs).toEqual(['optim']);
  });

  it('le modèle .gguf demande llama.cpp, le .onnx ONNX Runtime, sans rien d’autre', () => {
    const modele = (f: string) => `ia "locale" sur l'appareil avec le modele "modeles/m.${f}"\n\npage "accueil" :\n    variable r = ""\n    bouton "Demander"\n    texte r\n    quand l'utilisateur clique sur "Demander" :\n        demander a ia "locale" "Bonjour" dans r\n`;
    const options = { modelesIa: Object.fromEntries(['gguf', 'onnx'].map((f) => [`modeles/m.${f}`, { adresse: `https://exemple.fr/m.${f}`, sha256: 'a'.repeat(64), tailleMaxMo: 10 }])) };
    expect(projet(modele('gguf'), options).moteurs).toEqual(['llama']);
    expect(projet(modele('onnx'), options).moteurs).toEqual(['onnx']);
  });

  it('architecture inconnue : refus clair, en français', () => {
    expect(architectureWindows('win-x64')).toBe('x64');
    expect(architectureWindows('arm64')).toBe('arm64');
    expect(() => architectureWindows('win-x86')).toThrow(/« win-x86 »[\s\S]*win-x64[\s\S]*win-arm64/);
  });
});

describe('DLL Windows toutes prêtes : le téléchargement vérifié', () => {
  let n = 0;
  let dossier = '';
  let cache = '';
  let empreintes: EmpreintesDllWindows;
  beforeEach(() => {
    dossier = join(racine, `hebergement-${++n}`);
    cache = join(racine, `cache-${n}`);
    empreintes = hebergement(dossier);
  });
  const preparer = (moteurs: MoteurWindows[], plus: Record<string, unknown> = {}) =>
    preparerDllWindows(moteurs, { provenance: dossier, cache, empreintes, ...plus });

  it('ne copie dans le projet que les DLL du programme, pour les deux architectures, et leurs licences', () => {
    const sortie = join(racine, `projet-${n}`);
    installerDllWindows(sortie, preparer(['optim', 'llama']));
    const attendues = ['humalis-optim.dll', 'llama_humalis-base.dll', 'llama_humalis-rapide.dll', 'llama_humalis.dll'];
    expect(readdirSync(join(sortie, 'natif', 'dll', 'win-x64')).sort()).toEqual(attendues);
    expect(readdirSync(join(sortie, 'natif', 'dll', 'win-arm64')).sort()).toEqual(attendues);
    expect(readdirSync(join(sortie, 'natif', 'dll', 'licences')).sort()).toEqual(['llama.txt', 'optim.txt']);
    expect(readFileSync(join(sortie, 'natif', 'dll', 'win-arm64', 'humalis-optim.dll'), 'utf8')).toContain('arm64');
    // Le programme n'emploie plus llama.cpp : ses DLL quittent le projet.
    installerDllWindows(sortie, preparer(['optim']));
    expect(readdirSync(join(sortie, 'natif', 'dll', 'win-x64'))).toEqual(['humalis-optim.dll']);
  });

  it('ne télécharge rien d’autre que ce que le programme emploie', async () => {
    const demandes: string[] = [];
    const serveur: Server = createServer((q, r) => {
      demandes.push(q.url!);
      const f = join(dossier, q.url!.slice(1));
      if (!existsSync(f)) { r.writeHead(404).end(); return; }
      r.end(readFileSync(f));
    });
    await new Promise<void>((ok) => serveur.listen(0, '127.0.0.1', ok));
    const programme = join(racine, `telecharger-${n}.mjs`);
    writeFileSync(join(racine, `table-${n}.json`), JSON.stringify(empreintes));
    writeFileSync(programme, `import { readFileSync } from 'node:fs';
import { preparerDllWindows } from ${JSON.stringify(new URL('../src/cibles/windows/dll-pretes.ts', import.meta.url).href)};
for (let i = 0; i < 2; i++) preparerDllWindows(['symbolique'], { provenance: process.argv[2], cache: ${JSON.stringify(cache)}, empreintes: JSON.parse(readFileSync(${JSON.stringify(join(racine, `table-${n}.json`))}, 'utf8')) });
`);
    try {
      // Un autre processus : curl attendrait sinon le serveur de cet essai, arrêté pendant l'appel.
      await promisify(execFile)(process.execPath, ['--no-warnings', '--experimental-loader', new URL('../scripts/charger-typescript.mjs', import.meta.url).href, programme, `http://127.0.0.1:${(serveur.address() as AddressInfo).port}`]);
    } finally {
      serveur.close();
    }
    // Une seule fois chacun, malgré deux préparations : la seconde vient du cache.
    expect(demandes.sort()).toEqual(['/humalis-symbolique-win-arm64.dll.gz', '/humalis-symbolique-win-x64.dll.gz', '/symbolique-LICENCES.txt']);
  }, 30_000);

  it('refuse un fichier compressé falsifié, et ne garde rien', () => {
    writeFileSync(join(dossier, 'humalis-optim-win-x64.dll.gz'), gzipSync(Buffer.from('autre chose')));
    expect(() => preparer(['optim'])).toThrow(/humalis-optim\.dll \(Windows x64\)[\s\S]*empreinte SHA-256[\s\S]*écart/);
    expect(existsSync(join(cache, 'dll-windows'))  && JSON.stringify(readdirSync(join(cache, 'dll-windows'), { recursive: true })).includes('humalis-optim.dll')).toBe(false);
  });

  it('refuse une DLL dont le contenu décompressé n’a pas l’empreinte attendue', () => {
    const fausse = gzipSync(Buffer.from('x'.repeat(empreintes.optim.x64['humalis-optim.dll']!.taille)));
    writeFileSync(join(dossier, 'humalis-optim-win-x64.dll.gz'), fausse);
    empreintes.optim.x64['humalis-optim.dll'] = { ...empreintes.optim.x64['humalis-optim.dll']!, sha256Compresse: sha(fausse), tailleCompressee: fausse.length };
    expect(() => preparer(['optim'])).toThrow(/empreinte SHA-256/);
  });

  it('une archive qui gonfle au-delà de la taille annoncée est arrêtée', () => {
    const bombe = gzipSync(Buffer.alloc(5_000_000));
    writeFileSync(join(dossier, 'humalis-optim-win-x64.dll.gz'), bombe);
    empreintes.optim.x64['humalis-optim.dll'] = { ...empreintes.optim.x64['humalis-optim.dll']!, sha256Compresse: sha(bombe), tailleCompressee: bombe.length };
    expect(() => preparer(['optim'])).toThrow(/humalis-optim\.dll/);
  });

  it('une DLL modifiée dans le cache est écartée puis reprise', () => {
    const [premiere] = preparer(['optim']).dll.filter((d) => d.architecture === 'x64');
    writeFileSync(premiere!.chemin, 'remplacée');
    preparer(['optim']);
    expect(sha(readFileSync(premiere!.chemin))).toBe(empreintes.optim.x64['humalis-optim.dll']!.sha256);
    writeFileSync(premiere!.chemin, 'remplacée');
    expect(() => preparer(['optim'], { horsLigne: true, provenance: undefined })).toThrow(/hors ligne/);
  });

  it('réseau absent, page introuvable : refus clair qui dit quoi faire', () => {
    expect(() => preparer(['vision'], { provenance: 'http://127.0.0.1:9' })).toThrow(/humalis-vision\.dll \(Windows x64\)[\s\S]*n'a pas pu être téléchargée[\s\S]*connexion[\s\S]*HUMALIS_DLL_WINDOWS/);
    rmSync(join(dossier, 'humalis-vision-win-x64.dll.gz'));
    expect(() => preparer(['vision'])).toThrow(/humalis-vision-win-x64\.dll\.gz[\s\S]*introuvable/);
  });

  it('hors ligne sans cache : refus clair', () => {
    expect(() => preparer(['onnx'], { horsLigne: true, provenance: undefined })).toThrow(/onnx_humalis\.dll[\s\S]*hors ligne/);
  });

  it('d’où viennent les DLL : l’adresse par défaut, https, un dossier, à la main ; le reste est refusé', () => {
    expect(provenanceDllWindows(undefined)).toEqual({ genre: 'adresse', adresse: ADRESSE_DLL_WINDOWS });
    expect(provenanceDllWindows('https://exemple.fr/dll/')).toEqual({ genre: 'adresse', adresse: 'https://exemple.fr/dll' });
    expect(provenanceDllWindows('http://localhost:8080')).toEqual({ genre: 'adresse', adresse: 'http://localhost:8080' });
    expect(provenanceDllWindows(dossier)).toEqual({ genre: 'dossier', dossier });
    expect(provenanceDllWindows('a-la-main')).toEqual({ genre: 'a-la-main' });
    expect(() => provenanceDllWindows('http://exemple.fr/dll')).toThrow(/https/);
    expect(() => provenanceDllWindows(join(dossier, 'absent'))).toThrow(/HUMALIS_DLL_WINDOWS[\s\S]*dossier/);
  });
});

describe('DLL Windows toutes prêtes : le projet produit', () => {
  it('copie la seule architecture construite à côté du .exe, hors du fichier unique, et refuse les autres', () => {
    const { fichiers } = projet(OPTIM);
    const cs = fichiers.get('Essai.csproj')!;
    expect(cs).toContain('natif/dll/$(CibleDllHumalis)/humalis-optim.dll');
    expect(cs).toContain('<Link>humalis-optim.dll</Link>');
    expect(cs).toContain('<ExcludeFromSingleFile>true</ExcludeFromSingleFile>');
    expect(cs).toContain("'$(CibleDllHumalis)' != 'win-x64' And '$(CibleDllHumalis)' != 'win-arm64'");
    expect(cs).not.toMatch(/cmake|Visual Studio/i);
    expect(cs).not.toContain('humalis-ortools.dll');
  });

  it('l’installateur prend les DLL et leurs licences, et publier.ps1 les signe', () => {
    const { fichiers } = projet(OPTIM);
    const wxs = fichiers.get('installateur/Application.wxs')!;
    expect(wxs).toContain('Source="$(var.SourceNatifs)\\humalis-optim.dll" Name="humalis-optim.dll"');
    expect(wxs).toContain('licences\\optim.txt');
    const ps1 = fichiers.get('publier.ps1')!;
    expect(ps1).toContain("'humalis-optim.dll'");
    expect(ps1).toContain('-d "SourceNatifs=$sortie"');
  });

  it('LISEZMOI : ni Visual Studio ni CMake à installer, les DLL restent à côté du .exe', () => {
    const lisezmoi = projet(OPTIM).fichiers.get('LISEZMOI.md')!;
    expect(lisezmoi).toContain('`humalis-optim.dll`');
    expect(lisezmoi).toMatch(/à côté du `\.exe`/);
    expect(lisezmoi).toMatch(/Ni Visual Studio ni CMake/);
  });

  it('à la main : le projet garde ses sources et son CMake, et dit où poser la DLL', () => {
    const { fichiers } = projet(OPTIM, { dllALaMain: true });
    expect(fichiers.has('natif/optim/CMakeLists.txt')).toBe(true);
    expect(fichiers.get('LISEZMOI.md')).toMatch(/natif\/dll\/win-x64[\s\S]*`humalis-optim\.dll` : `natif\/optim`/);
  });
});

const DOTNET = process.env.HUMALIS_DOTNET ?? 'dotnet';
const dotnetDisponible = spawnSync(DOTNET, ['--version'], { stdio: 'ignore' }).status === 0;

describe.skipIf(!dotnetDisponible)('DLL Windows toutes prêtes : dotnet publish', () => {
  const dossier = join(racine, 'publier');
  const publier = (...args: string[]) => spawnSync(DOTNET, ['publish', join(dossier, 'Essai.csproj'), '-c', 'Release', '-nologo', '-v', 'q', '-p:UseSharedCompilation=false', ...args], { encoding: 'utf8' });

  it('met à côté du .exe les DLL de la seule architecture construite, avec leurs licences', () => {
    const { fichiers, moteurs } = projet(OPTIM);
    for (const [chemin, contenu] of fichiers) {
      mkdirSync(dirname(join(dossier, chemin)), { recursive: true });
      writeFileSync(join(dossier, chemin), contenu);
    }
    const heberge = join(racine, 'hebergement-publier');
    const empreintes = hebergement(heberge);
    installerDllWindows(dossier, preparerDllWindows(moteurs, { provenance: heberge, cache: join(racine, 'cache-publier'), empreintes }));
    const sortie = join(dossier, 'sortie');
    const r = publier('-r', 'win-arm64', '-o', sortie);
    expect(r.status, r.stdout + r.stderr).toBe(0);
    const produits = (readdirSync(sortie, { recursive: true }) as string[]).filter((f) => !f.endsWith('licences')).sort();
    expect(produits).toEqual(['Essai.exe', 'humalis-optim.dll', join('licences', 'optim.txt')]);
    expect(sha(readFileSync(join(sortie, 'humalis-optim.dll')))).toBe(empreintes.optim.arm64['humalis-optim.dll']!.sha256);
  }, 240_000);

  it('une application de vision se compile (la classe V, en deux fichiers, ne reçoit qu’une fois son attribut)', () => {
    const vision = join(racine, 'vision');
    const { fichiers, moteurs } = projet(`page "vision" :
    variable image_choisie = rien
    variable mesure = ""
    fichier "Image" dans image_choisie accepte images
    bouton "Analyser"
    texte mesure
    quand l'utilisateur clique sur "Analyser" :
        variable gris = niveaux de gris de image_choisie
        changer mesure par "{gris.largeur}"
`);
    expect(moteurs).toEqual(['vision']);
    for (const [chemin, contenu] of fichiers) {
      mkdirSync(dirname(join(vision, chemin)), { recursive: true });
      writeFileSync(join(vision, chemin), contenu);
    }
    const r = spawnSync(DOTNET, ['build', join(vision, 'Essai.csproj'), '-nologo', '-v', 'q', '-p:UseSharedCompilation=false'], { encoding: 'utf8' });
    expect(r.status, r.stdout + r.stderr).toBe(0);
  }, 240_000);

  it('refuse clairement une architecture sans DLL et une DLL absente', () => {
    const x86 = publier('-r', 'win-x86', '-o', join(dossier, 'x86'));
    expect(x86.status).not.toBe(0);
    expect(x86.stdout + x86.stderr).toContain("il n'y en a pas pour « win-x86 ». Choisissez win-x64 ou win-arm64.");
    rmSync(join(dossier, 'natif', 'dll', 'win-arm64', 'humalis-optim.dll'));
    const absente = publier('-r', 'win-arm64', '-o', join(dossier, 'absente'));
    expect(absente.status).not.toBe(0);
    expect(absente.stdout + absente.stderr).toMatch(/Bibliothèque native absente : natif[\\/]dll[\\/]win-arm64[\\/]humalis-optim\.dll\. Recompilez le programme avec Humalis/);
  }, 240_000);
});

/** La DLL d'aiguillage et le lecteur de DLL du script de construction, quand le compilateur croisé est là. */
describe('DLL Windows toutes prêtes : les contrôles de la construction', () => {
  it('refuse une DLL qui dépend de Visual C++ ou qui emploie le réseau, même chargé plus tard par son nom', async () => {
    const { defautsImportations } = await import(new URL('../scripts/dll-windows/lire-pe.mjs', import.meta.url).href) as { defautsImportations: (i: string[], b: Buffer) => string[] };
    const rien = Buffer.from('calcul');
    expect(defautsImportations(['KERNEL32.dll', 'api-ms-win-crt-heap-l1-1-0.dll', 'imagehlp.dll'], rien)).toEqual([]);
    expect(defautsImportations(['MSVCP140.dll'], rien).join()).toMatch(/dépend de MSVCP140\.dll, absente d'un Windows neuf/);
    expect(defautsImportations(['WS2_32.dll'], rien).join()).toMatch(/emploie le réseau \(ws2_32\)/);
    expect(defautsImportations([], Buffer.from('WinHttp.dll')).join()).toMatch(/emploie le réseau \(winhttp\)/);
    expect(defautsImportations([], Buffer.from('wininet.dll', 'utf16le')).join()).toMatch(/emploie le réseau \(wininet\)/);
  });

  it('un jeu d’instructions garde ses propres fonctions communes : AVX-512 ne prend jamais la place des autres', async () => {
    const { jeuxParObjet, renommages } = await import(new URL('../scripts/dll-windows/isoler.mjs', import.meta.url).href) as {
      jeuxParObjet: (n: string) => Map<string, string>;
      renommages: (j: Map<string, string>, d: Map<string, [string, string][]>) => Map<string, [string, string][]>;
    };
    const regle = (objet: string, options: string) => `build ${objet}: CXX_COMPILER__noyaux_Release source.cpp || ordre\n  DEFINES = -DMLAS\n  FLAGS = -O3 ${options} -std=c++20\n\n`;
    const jeux = jeuxParObjet(regle('commun.cpp.obj', '-mno-red-zone') + regle('avx2.cpp.obj', '-mavx2 -mfma') + regle('C$:/noyaux/avx512.cpp.obj', '-mavx512f'));
    expect([...jeux]).toEqual([['commun.cpp.obj', ''], ['avx2.cpp.obj', '-mavx2 -mfma'], ['C:/noyaux/avx512.cpp.obj', '-mavx512f']]);

    // Le cas d'ONNX Runtime : la même fonction d'en-tête dans deux jeux, sans exemplaire de base.
    const definis = new Map<string, [string, string][]>([
      ['commun.cpp.obj', [['T', 'Lancer'], ['T', '_ZN5boiteD2Ev'], ['R', '_ZTV5boite'], ['B', '_ZZ6reglervE1r']]],
      ['avx2.cpp.obj', [['T', 'NoyauAvx2'], ['T', 'PackQuantB']]],
      ['C:/noyaux/avx512.cpp.obj', [['T', 'NoyauAvx512'], ['T', 'PackQuantB'], ['T', '_ZN5boiteD2Ev'], ['R', '_ZTV5boite'], ['R', '.refptr._ZTV5boite'], ['T', '_ZNSt6vectorE4pushEv'], ['R', '_ZTI5boite'], ['B', '_ZZ6reglervE1r']]],
    ]);
    const faits = renommages(jeux, definis);
    const noms = (o: string) => (faits.get(o) ?? []).map(([avant]) => avant);
    expect(noms('commun.cpp.obj')).toEqual([]);
    expect(noms('avx2.cpp.obj')).toEqual(['PackQuantB']);
    // Ni le point d'entrée du noyau, ni l'identité du type, ni la donnée partagée (un singleton n'a qu'un exemplaire).
    expect(noms('C:/noyaux/avx512.cpp.obj')).toEqual(['.refptr._ZTV5boite', 'PackQuantB', '_ZN5boiteD2Ev', '_ZNSt6vectorE4pushEv', '_ZTV5boite']);
    expect(faits.get('avx2.cpp.obj')![0]![1]).not.toBe(faits.get('C:/noyaux/avx512.cpp.obj')!.find(([a]) => a === 'PackQuantB')![1]);
    // Une fois renommés, plus rien n'est commun : la construction peut le vérifier en recommençant.
    const apres = new Map([...definis].map(([o, s]) => [o, s.map(([t, n]) => [t, new Map(faits.get(o)).get(n) ?? n] as [string, string])]));
    expect(renommages(jeux, apres).size).toBe(0);
  });

  it('lire-pe refuse ce qui n’est pas une DLL Windows', async () => {
    const { lirePe } = await import(new URL('../scripts/dll-windows/lire-pe.mjs', import.meta.url).href) as { lirePe: (b: Buffer) => unknown };
    expect(() => lirePe(Buffer.alloc(200))).toThrow(/DLL Windows/);
  });
});
