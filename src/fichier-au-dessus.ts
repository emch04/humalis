import { closeSync, existsSync, fstatSync, openSync, readFileSync, readSync, realpathSync, statSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import type { LecteurMorceau } from './fichiers.js';

/**
 * « utiliser fichier "../source.humalis" » : un fichier Humalis commun, rangé au-dessus du programme. Rien d'autre du disque
 * ne se lit ainsi : ni un autre genre de fichier, ni un dossier caché, ni un lien qui mènerait ailleurs.
 */
export function humalisAuDessus(dossier: string, cible: string): boolean {
  const chemin = relative(dossier, cible);
  if (!cible.endsWith('.humalis') || chemin.split(sep).some((partie) => partie !== '..' && partie.startsWith('.'))) return false;
  try {
    return chemin === relative(realpathSync(dossier), realpathSync(cible));
  } catch {
    return false;
  }
}

function resteDansRacine(racineReelle: string, cibleReelle: string): boolean {
  const rel = relative(racineReelle, cibleReelle);
  return rel !== '' && rel !== '..' && !rel.startsWith('..' + sep) && !isAbsolute(rel);
}

/**
 * Si `cible` désigne un chemin situé sous un paquet Humalis légitime (`<ancetre>/paquets/<nom>` ou
 * `<ancetre>/node_modules/<nom>`, avec `paquet.humalis` présent, pour `ancetre` = `base` ou un parent de `base`),
 * retourne `{ dansPaquet: true, reel }` où `reel` vaut le chemin réel uniquement s'il reste confiné dans le dossier réel
 * de ce paquet (aucun lien symbolique sortant du paquet, aucun fichier caché).
 */
function resoudreDansPaquetAutorise(base: string, racineReelleProjet: string | undefined, cible: string): { dansPaquet: true; reel?: string } | { dansPaquet: false } {
  for (let d = base; ; d = dirname(d)) {
    for (const conteneur of ['paquets', 'node_modules'] as const) {
      const dossierConteneur = join(d, conteneur);
      if (!cible.startsWith(dossierConteneur + sep)) continue;
      const morceaux = relative(dossierConteneur, cible).split(sep);
      const nbNiveauxNom = morceaux[0]?.startsWith('@') ? 2 : 1;
      if (morceaux.length <= nbNiveauxNom) continue;
      const dossierPaquet = join(dossierConteneur, ...morceaux.slice(0, nbNiveauxNom));
      const manifeste = join(dossierPaquet, 'paquet.humalis');
      if (!existsSync(manifeste)) continue;
      // `cible` appartient lexicalement à ce paquet : il ne peut plus retomber sur les fichiers privés du projet hôte.
      const relLex = relative(dossierPaquet, cible);
      if (!relLex || relLex === '..' || relLex.startsWith('..' + sep) || isAbsolute(relLex)) return { dansPaquet: true };
      if (relLex.split(sep).some((p) => p.startsWith('.'))) return { dansPaquet: true };
      try {
        const racineReellePaquet = realpathSync(dossierPaquet);
        // Un paquet embarqué dans ./paquets/ du projet ne peut pas lui-même être un lien symbolique vers un dossier externe.
        if (conteneur === 'paquets' && d === base && racineReelleProjet && !resteDansRacine(racineReelleProjet, racineReellePaquet)) {
          return { dansPaquet: true };
        }
        const manifesteReel = realpathSync(manifeste);
        if (!resteDansRacine(racineReellePaquet, manifesteReel)) return { dansPaquet: true };
        const cibleReelle = realpathSync(cible);
        if (!resteDansRacine(racineReellePaquet, cibleReelle)) return { dansPaquet: true };
        if (!statSync(cibleReelle).isFile()) return { dansPaquet: true };
        return { dansPaquet: true, reel: cibleReelle };
      } catch {
        return { dansPaquet: true };
      }
    }
    const parent = dirname(d);
    if (parent === d) break;
  }
  return { dansPaquet: false };
}

/**
 * Construit les lecteurs (`lire`, `lireMorceau`) confinés au dossier du projet, aux paquets Humalis légitimes de sa
 * chaîne d'ancêtres (sans lien symbolique sortant du paquet) et aux seuls fichiers `.humalis` partagés au-dessus.
 */
export function creerLecteurProjet(dossierProjet: string): {
  resoudreAutorise: (autre: string, autoriserHumalisParent?: boolean) => string | undefined;
  lire: (autre: string) => string | undefined;
  lireMorceau: LecteurMorceau;
} {
  const base = resolve(dossierProjet);
  let racineReelleProjet: string | undefined;
  try { racineReelleProjet = realpathSync(base); } catch { racineReelleProjet = undefined; }

  const resoudreAutorise = (autre: string, autoriserHumalisParent = true): string | undefined => {
    try {
      if (!autre || autre.includes('\0')) return undefined;
      const cible = resolve(autre);
      const paquet = resoudreDansPaquetAutorise(base, racineReelleProjet, cible);
      if (paquet.dansPaquet) return paquet.reel;

      const rel = relative(base, cible);
      const dansProjet = rel !== '' && rel !== '..' && !rel.startsWith('..' + sep) && !isAbsolute(rel);
      if (dansProjet) {
        if (!racineReelleProjet) return undefined;
        const cibleReelle = realpathSync(cible);
        if (!resteDansRacine(racineReelleProjet, cibleReelle)) return undefined;
        return statSync(cibleReelle).isFile() ? cibleReelle : undefined;
      }
      if (autoriserHumalisParent && humalisAuDessus(base, cible)) {
        const cibleReelle = realpathSync(cible);
        return statSync(cibleReelle).isFile() ? cibleReelle : undefined;
      }
      return undefined;
    } catch {
      return undefined;
    }
  };

  const lire = (autre: string): string | undefined => {
    const reel = resoudreAutorise(autre, true);
    if (!reel) return undefined;
    try { return readFileSync(reel, 'utf8'); } catch { return undefined; }
  };

  const lireMorceau: LecteurMorceau = (autre, ou, taille) => {
    try {
      if (!Number.isFinite(taille) || taille <= 0) return undefined;
      const reel = resoudreAutorise(autre, false);
      if (!reel) return undefined;
      const descripteur = openSync(reel, 'r');
      try {
        const total = fstatSync(descripteur).size;
        const n = Math.min(Math.floor(taille), total, 16 * 1024 * 1024);
        const tampon = Buffer.allocUnsafe(n);
        const debut = ou === 'fin' ? Math.max(0, total - n) : 0;
        const lus = readSync(descripteur, tampon, 0, n, debut);
        return { octets: new Uint8Array(tampon.buffer, tampon.byteOffset, lus), complet: lus === total };
      } finally {
        closeSync(descripteur);
      }
    } catch {
      return undefined;
    }
  };

  return { resoudreAutorise, lire, lireMorceau };
}
