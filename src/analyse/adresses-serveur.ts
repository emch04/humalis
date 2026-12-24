/**
 * Analyse et détection de conflits pour les adresses HTTP exactes des routes du serveur
 * (`route "…" a l'adresse "/…/:groupe/…"` et `quand on recoit VERBE "/…"`).
 */
import type { RequeteLibre, Route, Serveur } from '../parser/ast.js';
import { simplifier } from './elements.js';

export type SegmentChemin = { genre: 'fixe'; texte: string } | { genre: 'parametre'; nom: string };

export interface CheminAnalyse {
  brut: string;
  segments: SegmentChemin[];
  parametres: string[];
}

export interface MotifRoute {
  methode: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'ALL';
  segments: SegmentChemin[];
  libelle: string;
  ligne: number;
}

const SEGMENT_FIXE = /^[a-zA-Z0-9._-]+$/;
const NOM_PARAMETRE = /^[a-zA-Z_][a-zA-Z0-9_]*$/;

/** Préfixes réservés par le serveur Humalis et les packs Astratra. */
const PREFIXES_RESERVES = [
  'auth',
  'health',
  'sante',
  'humalis',
  'paiements',
  'ws',
  '.well-known',
  'dashboard',
];

const EXACTES_RESERVEES = ['openapi.json', 'documentation'];

/** Découpe et valide une adresse HTTP exacte (« /shops/:boutique/orders »). */
export function analyserCheminServeur(
  chemin: string,
  ligne: number,
  options: { pourRouteDonnee?: boolean } = {},
): { ok: CheminAnalyse } | { erreur: string; ligne: number } {
  if (!chemin.startsWith('/')) {
    return { erreur: `l'adresse « ${chemin} » doit commencer par / (par exemple "/shops/:boutique/orders").`, ligne };
  }
  if (chemin.length === 1) {
    return { erreur: `l'adresse « / » ne peut pas servir de route : précisez un chemin, par exemple "/v1/envoi".`, ligne };
  }
  if (chemin.endsWith('/')) {
    return { erreur: `l'adresse « ${chemin} » ne doit pas finir par / : écrivez « ${chemin.replace(/\/+$/, '')} ».`, ligne };
  }
  if (/[?#\s%\\\0]/.test(chemin)) {
    return { erreur: `l'adresse « ${chemin} » contient un caractère interdit (?, #, %, \\, espace ou octet nul).`, ligne };
  }

  const parties = chemin.slice(1).split('/');
  const segments: SegmentChemin[] = [];
  const parametres: string[] = [];
  const vus = new Set<string>();

  for (const partie of parties) {
    if (partie === '') {
      return { erreur: `l'adresse « ${chemin} » contient un morceau vide (« // »).`, ligne };
    }
    if (partie === '.' || partie === '..') {
      return { erreur: `l'adresse « ${chemin} » ne peut pas contenir « ${partie} ».`, ligne };
    }
    if (partie.startsWith(':')) {
      const nom = partie.slice(1);
      if (!NOM_PARAMETRE.test(nom)) {
        return { erreur: `dans l'adresse « ${chemin} », le morceau « ${partie} » n'est pas un nom valide : écrivez des lettres, chiffres ou _ après « : ».`, ligne };
      }
      if (options.pourRouteDonnee && nom.toLowerCase() === 'id') {
        return { erreur: `dans l'adresse « ${chemin} », le morceau « :id » est déjà utilisé pour l'identifiant de la fiche : choisissez un autre nom.`, ligne };
      }
      const cle = simplifier(nom);
      if (vus.has(cle)) {
        return { erreur: `dans l'adresse « ${chemin} », le morceau « :${nom} » est écrit deux fois : chaque morceau variable doit avoir un nom différent.`, ligne };
      }
      vus.add(cle);
      parametres.push(nom);
      segments.push({ genre: 'parametre', nom });
    } else {
      if (!SEGMENT_FIXE.test(partie) || partie.includes('..')) {
        return { erreur: `dans l'adresse « ${chemin} », le morceau « ${partie} » contient un caractère non autorisé : écrivez des lettres, chiffres, tirets, points ou « :nom ».`, ligne };
      }
      segments.push({ genre: 'fixe', texte: partie });
    }
  }

  return { ok: { brut: chemin, segments, parametres } };
}

/** Renvoie une erreur si le chemin empiète sur une adresse réservée par le serveur. */
export function verifierAdresseReservee(
  analyse: CheminAnalyse,
  serveur: Pick<Serveur, 'fidelite'>,
  ligne: number,
): string | undefined {
  const premier = analyse.segments[0];
  if (!premier) return undefined;
  if (premier.genre === 'parametre') {
    return `l'adresse « ${analyse.brut} » commence par un morceau variable (« :${premier.nom} »), ce qui recouvre les adresses du serveur (/auth/…, /health, /sante) : commencez par un mot fixe.`;
  }
  const tete = premier.texte.toLowerCase();
  if (PREFIXES_RESERVES.includes(tete)) {
    return `l'adresse « ${analyse.brut} » est déjà prise par le serveur (/${tete}/…) : choisissez une autre adresse.`;
  }
  if (analyse.segments.length === 1 && EXACTES_RESERVEES.includes(tete)) {
    return `l'adresse « ${analyse.brut} » est déjà prise par le serveur : choisissez une autre adresse.`;
  }
  if (tete === 'api' && analyse.segments[1]?.genre === 'fixe') {
    const deuxieme = analyse.segments[1].texte.toLowerCase();
    if (deuxieme === 'passerelle') {
      return `l'adresse « ${analyse.brut} » est déjà prise par le serveur (/api/passerelle/…) : choisissez une autre adresse.`;
    }
    if (deuxieme === 'experiences') {
      return `l'adresse « ${analyse.brut} » est déjà prise par le serveur (/api/experiences/…) : choisissez une autre adresse.`;
    }
    if (serveur.fidelite && deuxieme === 'fidelite') {
      return `l'adresse « ${analyse.brut} » est déjà prise par le bloc « fidelite » (/api/fidelite) : choisissez une autre adresse.`;
    }
  }
  return undefined;
}

/** Deux motifs HTTP se recouvrent s'ils acceptent une même méthode et un même chemin. */
export function motifsSeRecouvrent(a: MotifRoute, b: MotifRoute): boolean {
  if (a.methode !== 'ALL' && b.methode !== 'ALL' && a.methode !== b.methode) return false;
  if (a.segments.length !== b.segments.length) return false;
  for (let i = 0; i < a.segments.length; i++) {
    const sa = a.segments[i]!;
    const sb = b.segments[i]!;
    if (sa.genre === 'fixe' && sb.genre === 'fixe' && sa.texte.toLowerCase() !== sb.texte.toLowerCase()) {
      return false;
    }
  }
  return true;
}

/** Retourne l'adresse HTTP effective d'une route (`chemin` si écrit, sinon `/api/<adresse>`). */
export function cheminEffectifRoute(route: Pick<Route, 'adresse' | 'chemin'>): string {
  return route.chemin ?? `/api/${route.adresse.replace(/^\/+/, '')}`;
}

/** Construit les motifs HTTP occupés par une route du serveur. */
export function motifsDeRoute(route: Route, serveur: Serveur): MotifRoute[] {
  const brut = cheminEffectifRoute(route);
  const analyse = analyserCheminServeur(brut, route.ligne);
  if ('erreur' in analyse) return [];
  const base = analyse.ok.segments;
  const libelle = route.chemin ? `route "${route.adresse}" (${route.chemin})` : `route "${route.adresse}" (${brut})`;
  const segId: SegmentChemin = { genre: 'parametre', nom: 'id' };
  const seg = (texte: string): SegmentChemin => ({ genre: 'fixe', texte });

  if (route.droitAgent) {
    return [
      { methode: 'POST', segments: base, libelle, ligne: route.ligne },
      { methode: 'GET', segments: [...base, seg('conversations')], libelle, ligne: route.ligne },
      { methode: 'GET', segments: [...base, seg('conversations'), segId], libelle, ligne: route.ligne },
      { methode: 'DELETE', segments: [...base, seg('conversations'), segId], libelle, ligne: route.ligne },
    ];
  }
  if (route.droitsMcp?.length) {
    return [{ methode: 'ALL', segments: base, libelle, ligne: route.ligne }];
  }

  const motifs: MotifRoute[] = [
    { methode: 'GET', segments: base, libelle, ligne: route.ligne },
    { methode: 'POST', segments: base, libelle, ligne: route.ligne },
    { methode: 'GET', segments: [...base, segId], libelle, ligne: route.ligne },
    { methode: 'PATCH', segments: [...base, segId], libelle, ligne: route.ligne },
    { methode: 'DELETE', segments: [...base, segId], libelle, ligne: route.ligne },
  ];

  for (const action of route.actions ?? []) {
    const nom = simplifier(action.nom).replace(/_/g, '-');
    motifs.push({ methode: 'PATCH', segments: [...base, seg('faire'), seg(nom), segId], libelle, ligne: route.ligne });
  }
  for (const resume of route.resumes ?? []) {
    const nom = simplifier(resume.nom).replace(/_/g, '-');
    motifs.push({ methode: 'GET', segments: [...base, seg('resumes'), seg(nom)], libelle, ligne: route.ligne });
  }

  const nomDonnee = route.regles[0]?.donnee;
  const donnee = nomDonnee ? serveur.donnees.find((d) => d.nom === nomDonnee) : undefined;
  const fichier = donnee?.champs.find((c) => c.type.genre === 'fichier');
  if (fichier) {
    motifs.push({ methode: 'GET', segments: [...base, segId, seg(fichier.nom)], libelle, ligne: route.ligne });
  }
  if (donnee?.champs.some((c) => c.sens)) {
    motifs.push({ methode: 'GET', segments: [...base, seg('proches')], libelle, ligne: route.ligne });
  }
  return motifs;
}

/** Construit le motif HTTP occupé par un bloc « quand on recoit ». */
export function motifDeRequeteLibre(rl: RequeteLibre): MotifRoute | null {
  const analyse = analyserCheminServeur(rl.chemin, rl.ligne);
  if ('erreur' in analyse) return null;
  return {
    methode: rl.methode,
    segments: analyse.ok.segments,
    libelle: `${rl.methode} "${rl.chemin}"`,
    ligne: rl.ligne,
  };
}

/** Retourne la liste des noms de paramètres (`:nom`) dans un chemin HTTP. */
export function parametresDuChemin(chemin: string | undefined): string[] {
  if (!chemin) return [];
  return chemin
    .split('/')
    .filter((p) => p.startsWith(':') && p.length > 1)
    .map((p) => p.slice(1));
}
