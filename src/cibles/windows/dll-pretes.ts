/**
 * Les DLL natives toutes prêtes de la cible Windows : HiGHS, OR-Tools, SymEngine, OpenCV, llama.cpp, whisper.cpp,
 * ONNX Runtime et le transcodeur de textures KTX2, chacune avec notre enveloppe C. Elles sont construites une fois par
 * `scripts/construire-dll-windows.mjs`, pour x64 et ARM64, et n'importent que des bibliothèques de Windows : celui qui
 * écrit un programme Humalis n'installe ni Visual Studio, ni CMake, ni « Visual C++ Redistributable ».
 *
 * Humalis ne télécharge que les DLL des moteurs que le programme emploie, une seule fois, dans HUMALIS_CACHE. Chaque
 * fichier est vérifié par son empreinte SHA-256 (table `dll-pretes-empreintes.ts`), au téléchargement puis à chaque
 * emploi. Le projet produit les reçoit dans `natif/dll/win-x64` et `natif/dll/win-arm64` ; MSBuild ne copie à côté du
 * .exe que l'architecture construite.
 *
 * HUMALIS_DLL_WINDOWS change leur provenance : une adresse https, un dossier local (mêmes empreintes exigées), ou
 * « a-la-main » pour les construire soi-même avec les CMakeLists.txt du projet produit.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, lstatSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { dossierCacheHumalis } from '../commun/whisper-natif.js';
import { EMPREINTES_DLL_WINDOWS, REVISION_DLL_WINDOWS } from './dll-pretes-empreintes.js';

export type ArchitectureWindows = 'x64' | 'arm64';
export const ARCHITECTURES_WINDOWS: readonly ArchitectureWindows[] = ['x64', 'arm64'];

/** Les DLL de chaque moteur ; la première est celle que le C# appelle, les autres sont ses variantes par processeur. */
export const DLL_PAR_MOTEUR = {
  optim: ['humalis-optim.dll'],
  ortools: ['humalis-ortools.dll'],
  symbolique: ['humalis-symbolique.dll'],
  vision: ['humalis-vision.dll'],
  llama: ['llama_humalis.dll', 'llama_humalis-base.dll', 'llama_humalis-rapide.dll'],
  whisper: ['whisper_humalis.dll', 'whisper_humalis-base.dll', 'whisper_humalis-rapide.dll'],
  onnx: ['onnx_humalis.dll'],
  textures: ['textures_humalis.dll'],
} as const satisfies Record<string, readonly string[]>;
export type MoteurWindows = keyof typeof DLL_PAR_MOTEUR;
export const MOTEURS_WINDOWS = Object.keys(DLL_PAR_MOTEUR) as MoteurWindows[];

export interface EmpreinteDll {
  /** Le nom du fichier compressé sur l'hébergement. */
  fichier: string;
  taille: number;
  sha256: string;
  tailleCompressee: number;
  sha256Compresse: string;
}
export interface EmpreintesMoteur {
  /** L'empreinte des sources (enveloppe, correctif, version du moteur) dont viennent ces DLL. */
  sources: string;
  x64: Record<string, EmpreinteDll>;
  arm64: Record<string, EmpreinteDll>;
  licences: { fichier: string; taille: number; sha256: string };
}
export type EmpreintesDllWindows = Record<MoteurWindows, EmpreintesMoteur>;

/** Où les DLL sont publiées. HUMALIS_DLL_WINDOWS la remplace. */
export const ADRESSE_DLL_WINDOWS = `https://github.com/emch04/humalis/releases/download/dll-windows-${REVISION_DLL_WINDOWS}`;

export type ProvenanceDll = { genre: 'adresse'; adresse: string } | { genre: 'dossier'; dossier: string } | { genre: 'a-la-main' };

/** Lit HUMALIS_DLL_WINDOWS : rien (l'adresse de Humalis), « a-la-main », une adresse https ou un dossier local. */
export function provenanceDllWindows(reglage: string | undefined = process.env.HUMALIS_DLL_WINDOWS): ProvenanceDll {
  const voulu = reglage?.trim();
  if (!voulu) return { genre: 'adresse', adresse: ADRESSE_DLL_WINDOWS };
  if (voulu === 'a-la-main') return { genre: 'a-la-main' };
  if (/[\u0000-\u001f\u007f]/.test(voulu)) {
    throw new Error(`HUMALIS_DLL_WINDOWS : valeur invalide contenant des caractères de contrôle.`);
  }
  if (/^[a-z][a-z0-9+.-]+:\/\//i.test(voulu)) {
    if (/\s/.test(voulu)) {
      throw new Error(`HUMALIS_DLL_WINDOWS : l'adresse « ${voulu} » ne doit pas contenir d'espaces.`);
    }
    let url: URL;
    try { url = new URL(voulu); } catch {
      throw new Error(`HUMALIS_DLL_WINDOWS : l'adresse « ${voulu} » est invalide.`);
    }
    const estLocal = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
    if (url.protocol !== 'https:' && !(url.protocol === 'http:' && estLocal)) {
      throw new Error(`HUMALIS_DLL_WINDOWS : l'adresse « ${voulu} » doit commencer par https:// (http:// seulement vers cette machine).`);
    }
    if (!url.hostname || url.username || url.password) {
      throw new Error(`HUMALIS_DLL_WINDOWS : l'adresse « ${voulu} » ne doit pas contenir d'identifiants.`);
    }
    return { genre: 'adresse', adresse: voulu.replace(/\/+$/, '') };
  }
  if (!existsSync(voulu) || !statSync(voulu).isDirectory()) {
    throw new Error(`HUMALIS_DLL_WINDOWS : « ${voulu} » n'est ni une adresse https, ni un dossier qui existe, ni « a-la-main ».`);
  }
  return { genre: 'dossier', dossier: resolve(voulu) };
}

/** L'architecture d'un nom comme « win-x64 » ou « arm64 » ; toute autre est refusée. */
export function architectureWindows(nom: string): ArchitectureWindows {
  const a = nom.replace(/^win-/, '');
  if (a === 'x64' || a === 'arm64') return a;
  throw new Error(`l'architecture « ${nom} » n'a pas de DLL toutes prêtes : choisissez win-x64 ou win-arm64.`);
}

export interface OptionsDllWindows {
  /** Remplace HUMALIS_DLL_WINDOWS. */
  provenance?: string | undefined;
  cache?: string;
  horsLigne?: boolean;
  empreintes?: EmpreintesDllWindows;
  dire?: (message: string) => void;
}
export interface DllPreparee {
  moteur: MoteurWindows;
  architecture: ArchitectureWindows;
  nom: string;
  chemin: string;
  taille: number;
  sha256: string;
}
export interface DllPreparees {
  dll: DllPreparee[];
  licences: { moteur: MoteurWindows; chemin: string; taille: number; sha256: string }[];
}

const sha256 = (donnees: Buffer): string => createHash('sha256').update(donnees).digest('hex');
const NOMS: Record<ArchitectureWindows, string> = { x64: 'Windows x64', arm64: 'Windows ARM64' };

function exigerSansLienSymbolique(chemin: string): void {
  try {
    if (lstatSync(chemin).isSymbolicLink()) {
      throw new Error(`« ${chemin} » est un lien symbolique : refus d'y installer les DLL.`);
    }
  } catch (e) {
    if ((e as NodeJS.ErrnoException)?.code !== 'ENOENT') throw e;
  }
}

function verifierNomFichierSimple(nom: string, libelle: string): void {
  if (!nom || nom.includes('/') || nom.includes('\\') || nom.includes('..') || nom.includes('\0')) {
    throw new Error(`${libelle} : nom de fichier invalide « ${nom} ».`);
  }
}

/**
 * Télécharge (si absentes du cache) et vérifie les DLL des moteurs demandés, pour les deux architectures. Rien n'est
 * gardé d'un fichier dont l'empreinte est fausse. Rend leurs chemins dans le cache.
 */
export function preparerDllWindows(moteurs: readonly MoteurWindows[], options: OptionsDllWindows = {}): DllPreparees {
  const empreintes = options.empreintes ?? EMPREINTES_DLL_WINDOWS;
  const horsLigne = options.horsLigne ?? ['1', 'true', 'oui'].includes(process.env.HUMALIS_HORS_LIGNE ?? '');
  const racine = join(options.cache ?? dossierCacheHumalis(), 'dll-windows', REVISION_DLL_WINDOWS);
  const preparees: DllPreparees = { dll: [], licences: [] };

  /** Un fichier vérifié dans le cache ; « deballer » rend son contenu à partir de ce qui a été téléchargé. */
  const obtenir = (destination: string, attendue: string, fichier: string, shaRecu: string, tailleRecue: number, libelle: string, deballer: (recu: Buffer) => Buffer): string => {
    verifierNomFichierSimple(fichier, libelle);
    if (existsSync(destination)) {
      if (sha256(readFileSync(destination)) === attendue) return destination;
      rmSync(destination, { force: true });
    }
    const provenance = provenanceDllWindows(options.provenance ?? process.env.HUMALIS_DLL_WINDOWS);
    if (provenance.genre === 'a-la-main') throw new Error(`${libelle} : HUMALIS_DLL_WINDOWS=a-la-main ne télécharge aucune DLL.`);
    if (horsLigne && provenance.genre === 'adresse') throw new Error(`${libelle} n'est pas dans le cache, et le mode hors ligne (HUMALIS_HORS_LIGNE=1) interdit de la télécharger.`);
    mkdirSync(join(destination, '..'), { recursive: true });
    const temporaire = `${destination}.${process.pid}.part`;
    try {
      if (provenance.genre === 'dossier') {
        const source = join(provenance.dossier, fichier);
        if (!existsSync(source)) throw new Error(`${libelle} : « ${fichier} » est introuvable dans ${provenance.dossier} (HUMALIS_DLL_WINDOWS).`);
        copyFileSync(source, temporaire);
      } else {
        options.dire?.(`Téléchargement de ${libelle} (${(tailleRecue / 1e6).toFixed(1).replace('.', ',')} Mo), une seule fois…`);
        const protocoles = provenance.adresse.startsWith('https:') ? '=https' : '=http,https';
        try {
          execFileSync('curl', ['-sSfL', '--proto', protocoles, '--proto-redir', '=https', '--connect-timeout', '30', '--max-filesize', String(tailleRecue), '-o', temporaire, `${provenance.adresse}/${fichier}`], { stdio: ['ignore', 'ignore', 'pipe'] });
        } catch {
          throw new Error(`${libelle} n'a pas pu être téléchargée depuis ${provenance.adresse}/${fichier} : vérifiez la connexion, puis recompilez. Vous pouvez aussi donner un dossier ou une autre adresse dans HUMALIS_DLL_WINDOWS, ou « a-la-main » pour construire les DLL vous-même.`);
        }
      }
      const recu = readFileSync(temporaire);
      const faux = () => new Error(`${libelle} n'a pas l'empreinte SHA-256 attendue : le fichier est abîmé ou a été remplacé. Il a été écarté, et rien n'a été copié dans le projet.`);
      if (recu.length !== tailleRecue || sha256(recu) !== shaRecu) throw faux();
      let contenu: Buffer;
      try { contenu = deballer(recu); } catch { throw faux(); }
      if (sha256(contenu) !== attendue) throw faux();
      writeFileSync(temporaire, contenu);
      renameSync(temporaire, destination);
      return destination;
    } finally {
      rmSync(temporaire, { force: true });
    }
  };

  for (const moteur of moteurs) {
    const m = empreintes[moteur];
    for (const architecture of ARCHITECTURES_WINDOWS) {
      for (const nom of DLL_PAR_MOTEUR[moteur]) {
        const e = m[architecture][nom];
        if (!e) throw new Error(`${nom} (${NOMS[architecture]}) n'a pas d'empreinte connue dans cette version de Humalis.`);
        const chemin = obtenir(join(racine, `win-${architecture}`, nom), e.sha256, e.fichier, e.sha256Compresse, e.tailleCompressee, `${nom} (${NOMS[architecture]})`,
          (recu) => gunzipSync(recu, { maxOutputLength: e.taille }));
        preparees.dll.push({ moteur, architecture, nom, chemin, taille: e.taille, sha256: e.sha256 });
      }
    }
    const l = m.licences;
    preparees.licences.push({
      moteur,
      chemin: obtenir(join(racine, 'licences', `${moteur}.txt`), l.sha256, l.fichier, l.sha256, l.taille, `La notice de licences « ${l.fichier} »`, (recu) => recu),
      taille: l.taille,
      sha256: l.sha256,
    });
  }
  return preparees;
}

/** Copie les DLL préparées dans le projet produit, et retire celles que le programme n'emploie plus. */
export function installerDllWindows(sortie: string, { dll, licences }: DllPreparees): void {
  const natif = join(sortie, 'natif');
  const racine = join(natif, 'dll');
  exigerSansLienSymbolique(natif);
  exigerSansLienSymbolique(racine);

  const verifieesDll = dll.map((d) => {
    exigerSansLienSymbolique(d.chemin);
    const contenu = readFileSync(d.chemin);
    if (contenu.length !== d.taille || sha256(contenu) !== d.sha256) {
      throw new Error(`${d.nom} (${NOMS[d.architecture]}) n'a plus l'empreinte SHA-256 attendue dans le cache : il a été remplacé ou abîmé.`);
    }
    return { ...d, contenu };
  });
  const verifieesLicences = licences.map((l) => {
    exigerSansLienSymbolique(l.chemin);
    const contenu = readFileSync(l.chemin);
    if (contenu.length !== l.taille || sha256(contenu) !== l.sha256) {
      throw new Error(`La notice de licences « ${l.moteur}.txt » n'a plus l'empreinte SHA-256 attendue dans le cache : elle a été remplacée ou abîmée.`);
    }
    return { ...l, contenu };
  });

  rmSync(racine, { recursive: true, force: true });
  for (const d of verifieesDll) {
    const dossier = join(racine, `win-${d.architecture}`);
    mkdirSync(dossier, { recursive: true });
    exigerSansLienSymbolique(dossier);
    const cible = join(dossier, d.nom);
    exigerSansLienSymbolique(cible);
    writeFileSync(cible, d.contenu);
  }
  for (const l of verifieesLicences) {
    const dossier = join(racine, 'licences');
    mkdirSync(dossier, { recursive: true });
    exigerSansLienSymbolique(dossier);
    const cible = join(dossier, `${l.moteur}.txt`);
    exigerSansLienSymbolique(cible);
    writeFileSync(cible, l.contenu);
  }
}

/**
 * Les noms des DLL d'une liste de moteurs. Construites à la main, llama.cpp et whisper.cpp n'ont qu'une DLL : celle du
 * CMakeLists.txt du projet, sans variantes par processeur.
 */
export const nomsDllWindows = (moteurs: readonly MoteurWindows[], aLaMain = false): string[] =>
  moteurs.flatMap((m) => (aLaMain ? [DLL_PAR_MOTEUR[m][0]] : [...DLL_PAR_MOTEUR[m]]));

/**
 * La cible MSBuild qui met à côté du .exe les DLL de l'architecture construite. Hors de Windows, un simple
 * `dotnet build` sans architecture sert à vérifier le C# : les DLL n'y sont pas copiées.
 */
export function copieDllMsbuild(moteurs: readonly MoteurWindows[], aLaMain = false): string {
  if (moteurs.length === 0) return '';
  const element = (include: string, lien: string, condition = '') => `      <None Include="${include}"${condition}>
        <Link>${lien}</Link>
        <CopyToOutputDirectory>PreserveNewest</CopyToOutputDirectory>
        <CopyToPublishDirectory>PreserveNewest</CopyToPublishDirectory>
        <ExcludeFromSingleFile>true</ExcludeFromSingleFile>
      </None>`;
  const noms = nomsDllWindows(moteurs, aLaMain);
  return `  <!-- Les bibliothèques natives du programme : celles de l'architecture construite, à côté du .exe. -->
  <Target Name="InclureDllHumalis" BeforeTargets="PrepareForBuild;AssignTargetPaths" Condition="'$(DesignTimeBuild)' != 'true'">
    <PropertyGroup>
      <CibleDllHumalis>$(RuntimeIdentifier)</CibleDllHumalis>
      <CibleDllHumalis Condition="'$(CibleDllHumalis)' == '' And $([MSBuild]::IsOSPlatform('Windows'))">$(DefaultAppHostRuntimeIdentifier)</CibleDllHumalis>
      <CibleDllHumalis Condition="'$(CibleDllHumalis)' == '' And $([MSBuild]::IsOSPlatform('Windows'))">$(NETCoreSdkRuntimeIdentifier)</CibleDllHumalis>
    </PropertyGroup>
    <Message Condition="'$(CibleDllHumalis)' == ''" Importance="high" Text="Bibliothèques natives : choisissez une architecture (-r win-x64 ou -r win-arm64) pour les joindre à l'application." />
    <Error Condition="'$(CibleDllHumalis)' != '' And '$(CibleDllHumalis)' != 'win-x64' And '$(CibleDllHumalis)' != 'win-arm64'" Text="Bibliothèques natives : il n'y en a pas pour « $(CibleDllHumalis) ». Choisissez win-x64 ou win-arm64." />
    <ItemGroup Condition="'$(CibleDllHumalis)' != ''">
${noms.map((n) => `      <DllHumalis Include="natif/dll/$(CibleDllHumalis)/${n}" />`).join('\n')}
    </ItemGroup>
    <Error Condition="'@(DllHumalis)' != '' And !Exists('%(DllHumalis.FullPath)')" Text="Bibliothèque native absente : %(DllHumalis.Identity). Recompilez le programme avec Humalis (connexion requise la première fois), ou construisez-la (LISEZMOI.md, « Construire les bibliothèques natives soi-même »)." />
    <ItemGroup Condition="'$(CibleDllHumalis)' != ''">
${noms.map((n) => element(`natif/dll/$(CibleDllHumalis)/${n}`, n)).join('\n')}
${moteurs.map((m) => element(`natif/dll/licences/${m}.txt`, `licences/${m}.txt`, ` Condition="Exists('natif/dll/licences/${m}.txt')"`)).join('\n')}
    </ItemGroup>
  </Target>
`;
}
