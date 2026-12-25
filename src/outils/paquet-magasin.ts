/**
 * « humalis paquet-magasin » : le paquet .msix à déposer dans le Microsoft Store, depuis un projet Windows produit.
 *
 * Le programme est publié par .NET, le manifeste préparé à la compilation reçoit l'identité donnée par le compte, et le
 * paquet est écrit (msix.ts). Rien n'est propre à Windows : la commande marche aussi sur un Mac et sous Linux. Le paquet
 * n'est pas signé : c'est le magasin qui le signe.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { IMAGES_MAGASIN, remplirManifeste } from '../cibles/windows/magasin.js';
import { MARQUE_WINDOWS } from '../cibles/windows/projet.js';
import { ecrireMsix } from './msix.js';

export interface OutilsPaquet {
  dire: (message: string) => void;
  /** Publie le programme pour ce processeur dans le dossier donné ; rend la raison d'un échec. */
  publier: (projet: string, architecture: string, sortie: string) => string | undefined;
}

const USAGE = 'Utilisation : humalis paquet-magasin <projet Windows> --nom <nom> --editeur "CN=…" --editeur-affiche <nom> [--architecture x64,arm64]';
const OU_TROUVER = 'Ces valeurs viennent de votre compte du Microsoft Store (Partner Center) : ouvrez votre application, cherchez son identité (« Product identity », ou « View app identity details »), et recopiez-les à la lettre près.';

const OPTIONS: Record<string, { quoi: string; valable: (v: string) => boolean; refus: string }> = {
  nom: {
    quoi: '« Package/Identity/Name », par exemple --nom 12345Exemple.Boutique',
    valable: (v) => /^[-.A-Za-z0-9]{3,50}$/.test(v),
    refus: 'le nom du paquet a de 3 à 50 signes : des lettres sans accent, des chiffres, des points et des tirets, sans espace (par exemple 12345Exemple.Boutique)',
  },
  editeur: {
    quoi: '« Package/Identity/Publisher », par exemple --editeur "CN=0A1B2C3D-…"',
    valable: (v) => /^CN=(?:[^,+="<>#;\s][^,+="<>#;]*|"[^"]+")(?:, (?:CN|L|O|OU|E|C|S|STREET|T|G|I|SN|DC|SERIALNUMBER)=(?:[^,+="<>#;]+|"[^"]+"))*$/.test(v) && v === v.trim(),
    refus: 'l\'éditeur commence par « CN= » et se recopie en entier, entre guillemets (par exemple "CN=0A1B2C3D-0000-1111-2222-333344445555")',
  },
  'editeur-affiche': {
    quoi: '« Package/Properties/PublisherDisplayName », par exemple --editeur-affiche "Mon entreprise"',
    valable: (v) => v.trim() !== '' && v === v.trim() && v.length <= 256,
    refus: '--editeur-affiche est le nom que les gens lisent dans le magasin, sans espace au début ni à la fin',
  },
  architecture: {
    quoi: 'les processeurs : x64 (les PC ordinaires), arm64, ou x64,arm64',
    valable: (v) => v.split(',').every((a) => a === 'x64' || a === 'arm64') && new Set(v.split(',')).size === v.split(',').length,
    refus: '--architecture prend x64 ou arm64, ou les deux séparés par une virgule (x64,arm64), sans écrire deux fois le même',
  },
};

/** Les options lues, ou ce qui ne va pas. */
function lireOptions(arguments_: string[]): { projet: string; valeurs: Map<string, string> } | string {
  const valeurs = new Map<string, string>();
  let projet: string | undefined;
  for (let i = 0; i < arguments_.length; i++) {
    const argument = arguments_[i]!;
    if (!argument.startsWith('--')) {
      if (projet !== undefined) return `« ${argument} » est de trop : un seul projet à la fois, et un nom avec des espaces se met entre guillemets.\n${USAGE}`;
      projet = argument;
      continue;
    }
    const cle = argument.slice(2);
    const connue = OPTIONS[cle];
    if (!connue) return `L'option « ${argument} » n'existe pas.\n${USAGE}`;
    const valeur = arguments_[++i];
    if (valeur === undefined || valeur.startsWith('--')) return `Il manque la valeur de ${argument} : ${connue.quoi}.`;
    if (valeurs.has(cle)) return `${argument} est donné deux fois.`;
    if (!connue.valable(valeur)) return `« ${valeur} » ne convient pas : ${connue.refus}.\n${OU_TROUVER}`;
    valeurs.set(cle, valeur);
  }
  if (projet === undefined) return USAGE;
  const manquantes = ['nom', 'editeur', 'editeur-affiche'].filter((cle) => !valeurs.has(cle));
  if (manquantes.length > 0) return `Il manque :\n${manquantes.map((cle) => `  --${cle} : ${OPTIONS[cle]!.quoi}`).join('\n')}\n${OU_TROUVER}`;
  return { projet, valeurs };
}

/** Le projet prêt à empaqueter, ou ce qui ne va pas. */
function lireProjet(projet: string): { application: string; version: string; manifeste: string } | string {
  const programme = existsSync(join(projet, MARQUE_WINDOWS)) ? readdirSync(projet).find((f) => f.endsWith('.csproj')) : undefined;
  if (programme === undefined) return `« ${projet} » n'est pas un projet Windows produit par Humalis. Faites-le d'abord : humalis compile mon-fichier.humalis --cible windows --sortie ${JSON.stringify(projet)}`;
  const chemin = join(projet, 'magasin', 'AppxManifest.xml');
  if (!existsSync(chemin)) return `« ${projet} » vient d'une version plus ancienne de Humalis, sans le dossier « magasin » : recompilez votre fichier .humalis avec --cible windows.`;
  const manifeste = readFileSync(chemin, 'utf8');
  const version = /<Identity [^>]*Version="(\d+\.\d+\.\d+)\.0"/.exec(manifeste)?.[1];
  if (version === undefined) return 'Le magasin demande une version. Dans « site : », ajoutez « version "1.0.0" », puis recompilez.';
  if (version.startsWith('0.')) return `La version ${version} ne peut pas commencer par 0 dans le Microsoft Store. Dans « site : », écrivez par exemple « version "1.0.0" », puis recompilez.`;
  if (version.split('.').some((n) => Number(n) > 65535 || /^0\d/.test(n))) return `La version ${version} n'est pas acceptée par le Microsoft Store : trois nombres sans zéro devant, au plus 65535 chacun. Changez-la dans « site : », puis recompilez.`;
  if (IMAGES_MAGASIN.some((image) => !existsSync(join(projet, 'magasin', 'images', image)))) return 'Le magasin demande le logo de l\'application. Dans « site : », ajoutez « logo "./logo.png" » (un PNG carré d\'au moins 256 pixels), puis recompilez.';
  return { application: programme.slice(0, -'.csproj'.length), version, manifeste };
}

/** Les fichiers publiés, par leur nom avec « / », sans les fichiers de débogage. */
function fichiersPublies(dossier: string, prefixe = ''): [string, Buffer][] {
  return readdirSync(join(dossier, prefixe), { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1)).flatMap((e): [string, Buffer][] => {
    const nom = `${prefixe}${e.name}`;
    if (e.isDirectory()) return fichiersPublies(dossier, `${nom}/`);
    return nom.endsWith('.pdb') ? [] : [[nom, readFileSync(join(dossier, nom))]];
  });
}

export function paquetMagasin(arguments_: string[], outils: OutilsPaquet = { dire: (m) => console.error(m), publier: publierAvecDotnet }): number {
  const options = lireOptions(arguments_);
  if (typeof options === 'string') { outils.dire(options); return 2; }
  const { projet, valeurs } = options;
  const lu = lireProjet(projet);
  if (typeof lu === 'string') { outils.dire(lu); return 1; }
  const publication = resolve(projet, 'publication');
  for (const architecture of (valeurs.get('architecture') ?? 'x64').split(',')) {
    const sortie = join(publication, `magasin-${architecture}`);
    const paquet = join(publication, `${lu.application}-${lu.version}-${architecture}.msix`);
    // Ce qui reste d'une fois précédente n'entre pas dans le paquet.
    rmSync(sortie, { recursive: true, force: true });
    rmSync(paquet, { force: true });
    mkdirSync(sortie, { recursive: true });
    try {
      outils.dire(`Publication du programme pour ${architecture}…`);
      const echec = outils.publier(projet, architecture, sortie);
      if (echec !== undefined) { outils.dire(`Le paquet n'est pas fait : ${echec}`); return 1; }
      if (!existsSync(join(sortie, `${lu.application}.exe`))) { outils.dire(`Le paquet n'est pas fait : ${lu.application}.exe manque après la publication.`); return 1; }
      const fichiers = new Map([...fichiersPublies(sortie), ...fichiersPublies(join(projet, 'magasin', 'images')).map(([nom, c]): [string, Buffer] => [`images/${nom}`, c])]);
      const manifeste = remplirManifeste(lu.manifeste, { nom: valeurs.get('nom')!, editeur: valeurs.get('editeur')!, editeurAffiche: valeurs.get('editeur-affiche')!, processeur: architecture });
      const octets = ecrireMsix(manifeste, fichiers);
      writeFileSync(paquet, octets);
      outils.dire(`Paquet du Microsoft Store écrit : ${paquet} (${Math.ceil(octets.length / 1_000_000)} Mo, ${fichiers.size} fichiers).`);
    } catch (erreur) {
      outils.dire(`Le paquet n'est pas fait : ${(erreur as Error).message}`);
      return 1;
    } finally {
      rmSync(sortie, { recursive: true, force: true });
    }
  }
  outils.dire('Déposez-le dans Partner Center, à l\'étape « Packages ». Il n\'est pas signé : le magasin le signe après son contrôle.');
  return 0;
}

/** Le SDK .NET 10 : DOTNET, celui du PATH, puis celui du dossier personnel. */
function publierAvecDotnet(projet: string, architecture: string, sortie: string): string | undefined {
  const dotnet = [process.env.DOTNET, 'dotnet', join(homedir(), '.dotnet', 'dotnet')].find((outil) => {
    if (!outil) return false;
    const r = spawnSync(outil, ['--version'], { encoding: 'utf8' });
    return r.status === 0 && Number.parseInt(r.stdout, 10) >= 10;
  });
  if (dotnet === undefined) return 'le SDK .NET 10 est introuvable. Installez-le (https://dotnet.microsoft.com), ou donnez son chemin dans la variable DOTNET.';
  // Les bibliothèques natives restent à côté du .exe : dans un paquet, Windows les contrôle et rien n'a à être extrait ailleurs.
  const r = spawnSync(dotnet, ['publish', '-c', 'Release', '-r', `win-${architecture}`, '-p:IncludeNativeLibrariesForSelfExtract=false', '-o', sortie], { cwd: projet, stdio: ['ignore', 'inherit', 'inherit'] });
  return r.status === 0 ? undefined : 'dotnet publish a échoué (voir les messages ci-dessus).';
}
