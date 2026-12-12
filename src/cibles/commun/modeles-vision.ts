/**
 * Les modèles ONNX de « objets dans … avec le modele "…" » dans une application native (iPhone, Android, Windows).
 *
 * Le modèle est pris à la compilation (à côté du programme, ou à l'adresse de `humalis.modeles.json`), vérifié par son
 * empreinte, puis rangé dans l'application. Son empreinte et ses étiquettes sont écrites dans le code produit : lues dans un
 * fichier posé à côté du modèle, elles ne protégeraient de rien, car qui remplace l'un remplace l'autre.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { modelesVisionDans } from '../../analyse/vision.js';
import type { TableModelesIa } from './ia-appareil.js';
import { dossierCacheHumalis } from './whisper-natif.js';

export interface ModeleVision {
  sha256: string;
  etiquettes: string[];
}
/** Les modèles que le programme emploie et que `humalis.modeles.json` déclare, par leur chemin. */
export type ModelesVision = ReadonlyMap<string, ModeleVision>;

/** Le plus gros modèle qu'une application emporte : un téléphone le lit en entier en mémoire. */
export const TAILLE_MAX_MODELE_VISION_MO = 256;

/** Le nom du modèle dans l'application : son empreinte, pour que deux modèles ne se confondent jamais. */
export const nomModeleVision = (sha256: string): string => `vision-${sha256}.onnx`;

export function modelesVisionDeclares(racine: unknown, table: TableModelesIa | undefined): ModelesVision {
  const modeles = new Map<string, ModeleVision>();
  for (const chemin of modelesVisionDans(racine)) {
    const regle = table && Object.hasOwn(table, chemin) ? table[chemin] : undefined;
    if (regle) modeles.set(chemin, { sha256: regle.sha256, etiquettes: regle.etiquettes ?? [] });
  }
  return modeles;
}

export interface OptionsModelesVision {
  /** Le dossier du programme : un modèle déjà là, avec la bonne empreinte, n'est pas téléchargé. */
  dossier: string;
  cache?: string;
  horsLigne?: boolean;
  dire?: (message: string) => void;
}

const sha256 = (donnees: Buffer): string => createHash('sha256').update(donnees).digest('hex');

/** Le contenu vérifié de chaque modèle, par son nom dans l'application. Lève une erreur claire si l'un d'eux manque. */
export function preparerModelesVision(racine: unknown, table: TableModelesIa | undefined, options: OptionsModelesVision): Map<string, Buffer> {
  const horsLigne = options.horsLigne ?? ['1', 'true', 'oui'].includes(process.env.HUMALIS_HORS_LIGNE ?? '');
  const prets = new Map<string, Buffer>();
  const declares = modelesVisionDeclares(racine, table);
  for (const chemin of modelesVisionDans(racine)) {
    const modele = declares.get(chemin);
    if (!modele) {
      options.dire?.(`Attention : le modèle « ${chemin} » n'est pas déclaré dans humalis.modeles.json. « objets dans … avec le modele » le refusera dans l'application.`);
      continue;
    }
    const nom = nomModeleVision(modele.sha256);
    if (prets.has(nom)) continue;
    const max = Math.min(table![chemin]!.tailleMaxMo ?? TAILLE_MAX_MODELE_VISION_MO, TAILLE_MAX_MODELE_VISION_MO) * 1024 * 1024;
    /** Le fichier, s'il a la bonne taille et la bonne empreinte. */
    const lire = (fichier: string): Buffer | undefined => {
      if (!existsSync(fichier) || !statSync(fichier).isFile() || statSync(fichier).size > max) return undefined;
      const donnees = readFileSync(fichier);
      return sha256(donnees) === modele.sha256 ? donnees : undefined;
    };
    const garde = join(options.cache ?? join(dossierCacheHumalis(), 'modeles-vision'), nom);
    const pret = lire(join(options.dossier, chemin)) ?? lire(garde);
    if (pret) {
      prets.set(nom, pret);
      continue;
    }
    const { adresse } = table![chemin]!;
    if (horsLigne) throw new Error(`le modèle « ${chemin} » n'est ni à côté du programme, ni dans le cache avec la bonne empreinte, et le mode hors ligne (HUMALIS_HORS_LIGNE=1) interdit de le télécharger.`);
    options.dire?.(`Téléchargement du modèle « ${chemin} », une seule fois…`);
    mkdirSync(join(garde, '..'), { recursive: true });
    const partiel = `${garde}.${process.pid}.part`;
    try {
      try {
        execFileSync('curl', ['-sSfL', '--proto', adresse.startsWith('https:') ? '=https' : '=http,https', '--proto-redir', '=https', '--connect-timeout', '30', '--max-filesize', String(max), '-o', partiel, '--', adresse], { stdio: ['ignore', 'ignore', 'pipe'] });
      } catch {
        throw new Error(`le modèle « ${chemin} » n'a pas pu être téléchargé depuis ${adresse} (${max / 1024 / 1024} Mo au plus) : vérifiez la connexion et l'adresse dans humalis.modeles.json, ou posez le fichier à côté du programme.`);
      }
      const recu = lire(partiel);
      if (!recu) throw new Error(`le modèle « ${chemin} » n'a pas l'empreinte sha256 écrite dans humalis.modeles.json : le fichier a été écarté.`);
      renameSync(partiel, garde);
      prets.set(nom, recu);
    } finally {
      rmSync(partiel, { force: true });
    }
  }
  return prets;
}
