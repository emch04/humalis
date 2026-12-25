/**
 * Une application construite, lue sans rien extraire : un dossier (.app, site) ou une archive ZIP (.apk, .aab, .ipa, .zip) par son
 * répertoire central, ou un programme seul (.exe). Un fichier abîmé ou piégé donne une phrase claire, jamais un arrêt brutal.
 */
import { createHash } from 'node:crypto';
import { closeSync, fstatSync, lstatSync, openSync, readSync, readdirSync } from 'node:fs';
import { basename, join } from 'node:path';
import { inflateRawSync } from 'node:zlib';

export class ErreurPoids extends Error {}

export interface EntreePoids {
  /** Dans l'application, avec des « / ». */
  chemin: string;
  /** Une fois installé. */
  taille: number;
  /** Dans l'archive ; la même taille dans un dossier. */
  serre: number;
  /** Deux entrées du même contenu ont la même empreinte. */
  empreinte(): string;
  /** Une partie du contenu ; plus courte à la fin du fichier. */
  lire(debut: number, longueur: number): Buffer;
}
export type FormePoids = 'app' | 'apk' | 'aab' | 'ipa' | 'exe' | 'zip' | 'dossier';
export interface ApplicationLue { nom: string; forme: FormePoids; total: number; entrees: EntreePoids[]; fermer(): void }

/** Plus d'entrées qu'aucune application n'en a : le fichier est abîmé, ou piégé. */
const ENTREES_MAX = 300_000;
/** Un contenu à décompresser en mémoire pour lire ses en-têtes. */
const DEPLIE_MAX = 512 * 1024 * 1024;

const lireA = (fd: number, debut: number, longueur: number): Buffer => {
  const b = Buffer.alloc(Math.max(0, longueur));
  let lus = 0;
  while (lus < b.length) {
    const n = readSync(fd, b, lus, b.length - lus, debut + lus);
    if (n === 0) break;
    lus += n;
  }
  return b.subarray(0, lus);
};

function duDossier(racine: string): EntreePoids[] {
  const entrees: EntreePoids[] = [];
  const visiter = (dossier: string, chemin: string): void => {
    for (const nom of readdirSync(dossier).sort()) {
      const ici = join(dossier, nom);
      const s = lstatSync(ici);
      const c = chemin ? `${chemin}/${nom}` : nom;
      // Un lien (« Versions/Current ») ne pèse rien : sa cible est déjà comptée.
      if (s.isSymbolicLink()) continue;
      if (s.isDirectory()) { visiter(ici, c); continue; }
      if (!s.isFile()) continue;
      if (entrees.length >= ENTREES_MAX) throw new ErreurPoids(`« ${basename(racine)} » contient plus de ${ENTREES_MAX} fichiers : ce n'est pas une application construite.`);
      const ouvrir = <T>(faire: (fd: number) => T): T => { const fd = openSync(ici, 'r'); try { return faire(fd); } finally { closeSync(fd); } };
      entrees.push({
        chemin: c, taille: s.size, serre: s.size,
        lire: (debut, longueur) => ouvrir((fd) => lireA(fd, debut, Math.min(longueur, Math.max(0, s.size - debut)))),
        empreinte: () => ouvrir((fd) => {
          const h = createHash('sha256');
          for (let p = 0; p < s.size; p += 1 << 20) h.update(lireA(fd, p, Math.min(1 << 20, s.size - p)));
          return h.digest('hex');
        }),
      });
    }
  };
  visiter(racine, '');
  return entrees;
}

function deLArchive(fd: number, taille: number, nom: string): EntreePoids[] {
  const abime = (quoi: string): ErreurPoids => new ErreurPoids(`« ${nom} » est une archive abîmée : ${quoi}.`);
  // La fin du répertoire central : dans les 64 derniers Kio, après un commentaire éventuel.
  const queue = lireA(fd, Math.max(0, taille - 65_557), Math.min(taille, 65_557));
  let fin = -1;
  for (let i = queue.length - 22; i >= 0; i--) if (queue.readUInt32LE(i) === 0x06054b50) { fin = i; break; }
  if (fin < 0) throw abime('sa table des fichiers manque');
  const nombre = queue.readUInt16LE(fin + 10), long = queue.readUInt32LE(fin + 12), debut = queue.readUInt32LE(fin + 16);
  if (nombre === 0xffff || long === 0xffffffff || debut === 0xffffffff) throw new ErreurPoids(`« ${nom} » est une archive de plus de 4 Go : elle ne se pèse pas ici.`);
  if (debut + long > taille) throw abime('sa table des fichiers sort du fichier');
  const table = lireA(fd, debut, long);
  const entrees: EntreePoids[] = [];
  // Un seul contenu déplié à la fois : le dernier demandé.
  let garde: { place: number; contenu: Buffer } | undefined;
  for (let p = 0, n = 0; n < nombre; n++) {
    if (p + 46 > table.length || table.readUInt32LE(p) !== 0x02014b50) throw abime(`le fichier n° ${n + 1} de sa table est illisible`);
    const methode = table.readUInt16LE(p + 10), crc = table.readUInt32LE(p + 16), serre = table.readUInt32LE(p + 20), deplie = table.readUInt32LE(p + 24);
    const lNom = table.readUInt16LE(p + 28), suite = lNom + table.readUInt16LE(p + 30) + table.readUInt16LE(p + 32), place = table.readUInt32LE(p + 42);
    if (p + 46 + suite > table.length) throw abime(`le fichier n° ${n + 1} de sa table est coupé`);
    const chemin = table.toString('utf8', p + 46, p + 46 + lNom).replaceAll('\\', '/');
    p += 46 + suite;
    if (chemin.endsWith('/')) continue;
    if (serre > taille) throw abime(`« ${chemin.slice(0, 80)} » se dit plus gros que l'archive`);
    const deplier = (): Buffer => {
      const tete = lireA(fd, place, 30);
      if (tete.length < 30 || tete.readUInt32LE(0) !== 0x04034b50) throw abime(`« ${chemin.slice(0, 80)} » est introuvable`);
      const brut = lireA(fd, place + 30 + tete.readUInt16LE(26) + tete.readUInt16LE(28), serre);
      if (methode === 0) return brut;
      if (methode !== 8) return Buffer.alloc(0);
      try { return inflateRawSync(brut, { maxOutputLength: DEPLIE_MAX }); } catch { throw abime(`« ${chemin.slice(0, 80)} » ne se décompresse pas`); }
    };
    entrees.push({ chemin, taille: deplie, serre, empreinte: () => `${crc.toString(16)}-${deplie}`, lire: (d, l) => { if (garde?.place !== place) garde = { place, contenu: deplier() }; return garde.contenu.subarray(d, d + l); } });
  }
  return entrees;
}

/** L'application à cette adresse. `fermer` rend le fichier ouvert. */
export function lireApplication(adresse: string): ApplicationLue {
  const chemin = adresse.replace(/[/\\]+$/, '');
  const nom = basename(chemin);
  let s;
  try { s = lstatSync(chemin); } catch { throw new ErreurPoids(`« ${nom} » est introuvable.`); }
  if (s.isDirectory()) {
    const entrees = duDossier(chemin);
    if (!entrees.length) throw new ErreurPoids(`« ${nom} » est un dossier vide.`);
    return { nom, forme: /\.app$/i.test(nom) ? 'app' : 'dossier', total: entrees.reduce((t, e) => t + e.taille, 0), entrees, fermer: () => {} };
  }
  if (!s.isFile()) throw new ErreurPoids(`« ${nom} » n'est ni un fichier ni un dossier.`);
  const fd = openSync(chemin, 'r');
  try {
    const { size } = fstatSync(fd);
    const extension = /\.([a-z]+)$/i.exec(nom)?.[1]?.toLowerCase();
    const debut = lireA(fd, 0, 4);
    if (extension === 'exe' || debut.toString('latin1', 0, 2) === 'MZ') {
      const seule: EntreePoids = { chemin: nom, taille: size, serre: size, empreinte: () => 'seule', lire: (d, l) => lireA(fd, d, Math.min(l, Math.max(0, size - d))) };
      return { nom, forme: 'exe', total: size, entrees: [seule], fermer: () => closeSync(fd) };
    }
    if (debut.length < 4 || debut.readUInt32LE(0) !== 0x04034b50) throw new ErreurPoids(`« ${nom} » n'est pas une application que Humalis sait peser : donnez un .app, un .ipa, un .apk, un .aab, un .exe, un .zip ou le dossier d'un site.`);
    const forme = extension === 'apk' || extension === 'aab' || extension === 'ipa' ? extension : 'zip';
    return { nom, forme, total: size, entrees: deLArchive(fd, size, nom), fermer: () => closeSync(fd) };
  } catch (e) { closeSync(fd); throw e; }
}
