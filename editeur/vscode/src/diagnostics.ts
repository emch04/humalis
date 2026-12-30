import { lstatSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import type { Diagnostic } from '../../../src/analyse/erreurs.js';
import { creerLecteurProjet } from '../../../src/fichier-au-dessus.js';
import { compilerProjet, type LecteurMorceau } from '../../../src/fichiers.js';
import { principalQuiUtilise, type Lister } from './langage/projet.js';

export { principalQuiUtilise, type Lister };

export interface DiagnosticHumalis {
  /** Numéro de ligne, à partir de 1, comme dans le compilateur. */
  ligne: number;
  /** Numéro de colonne, à partir de 1, quand le compilateur le donne. */
  colonne?: number;
  message: string;
  gravite: 'erreur' | 'avertissement';
}

/** Ce que l'extension demande au compilateur : la liste des diagnostics. */
export type Verification = (source: string, chemin?: string) => DiagnosticHumalis[];

/** Lit un fichier utilisé (« utiliser fichier "…" ») sur le disque, sans suivre un fichier feuille en lien symbolique. */
export const lireSurLeDisque = (chemin: string) => {
  try {
    if (lstatSync(chemin).isSymbolicLink()) return undefined;
    return statSync(chemin).isFile() ? readFileSync(chemin, 'utf8') : undefined;
  } catch {
    return undefined;
  }
};

/** Les fichiers d'un dossier ; aucun s'il est illisible. */
export const listerSurLeDisque: Lister = (dossier) => {
  try {
    return readdirSync(dossier);
  } catch {
    return [];
  }
};

function sousRacine(racine: string, cible: string): boolean {
  const rel = relative(racine, cible);
  return rel === '' || (rel !== '..' && !rel.startsWith('..' + sep) && !isAbsolute(rel));
}

export interface OptionsLecteurEditeur {
  lireDisque?: (chemin: string) => string | undefined;
  lister?: Lister;
  lireOuvert?: (chemin: string) => string | undefined;
  racinesEspace?: readonly string[];
}

/**
 * Construit pour un document de l'éditeur (VS Code ou LSP) un lecteur confiné au dossier racine de son projet
 * (et, si l'éditeur a ouvert un espace de travail précis, ne remontant pas au-dessus de cet espace).
 * Lorsqu'un lecteur simulé en mémoire (`lireDisque !== lireSurLeDisque`) est fourni par les tests unitaires, il est
 * conservé tel quel sans accès au disque.
 */
export function creerLecteurEditeur(
  cheminDocument: string | undefined,
  options: OptionsLecteurEditeur = {},
): { racineProjet?: string; lire: (chemin: string) => string | undefined; lireMorceau?: LecteurMorceau; lister: Lister } {
  const lireDisque = options.lireDisque ?? lireSurLeDisque;
  const listerBase = options.lister ?? listerSurLeDisque;
  const lireOuvert = options.lireOuvert;

  if (lireDisque !== lireSurLeDisque) {
    return {
      racineProjet: cheminDocument === undefined ? undefined : principalQuiUtilise(cheminDocument, (c) => lireOuvert?.(c) ?? lireDisque(c), listerBase),
      lire: (c) => lireOuvert?.(c) ?? lireDisque(c),
      lister: listerBase,
    };
  }

  if (cheminDocument === undefined) {
    return {
      lire: (c) => lireOuvert?.(c),
      lister: () => [],
    };
  }

  const docAbsolu = resolve(cheminDocument);
  const borneEspace = options.racinesEspace
    ?.map((r) => resolve(r))
    .find((r) => sousRacine(r, docAbsolu));
  let borneReelle: string | undefined;
  if (borneEspace) {
    try { borneReelle = realpathSync(borneEspace); } catch { borneReelle = undefined; }
  }

  const dansBorneEspace = (cible: string): boolean => {
    if (!borneEspace) return true;
    const abs = resolve(cible);
    if (!sousRacine(borneEspace, abs)) return false;
    if (!borneReelle) return true;
    try { return sousRacine(borneReelle, realpathSync(abs)); } catch { return true; }
  };

  const lirePourPrincipal = (c: string): string | undefined => {
    if (!dansBorneEspace(c)) return undefined;
    return lireOuvert?.(c) ?? lireSurLeDisque(c);
  };
  const listerConfine: Lister = (d) => (dansBorneEspace(d) ? listerBase(d) : []);

  const racineTrouvee = principalQuiUtilise(cheminDocument, lirePourPrincipal, listerConfine);
  const dossierProjet = dirname(resolve(racineTrouvee ?? cheminDocument));
  const lecteurProjet = creerLecteurProjet(dossierProjet);

  const lireConfine = (c: string): string | undefined => {
    const abs = resolve(c);
    if (abs === docAbsolu) {
      const ouvertDoc = lireOuvert?.(c) ?? lireOuvert?.(abs);
      if (ouvertDoc !== undefined) return ouvertDoc;
    }
    const reel = lecteurProjet.resoudreAutorise(c, dansBorneEspace(c));
    if (!reel) return undefined;
    const ouvert = lireOuvert?.(c) ?? lireOuvert?.(abs) ?? (reel !== abs ? lireOuvert?.(reel) : undefined);
    if (ouvert !== undefined) return ouvert;
    try { return readFileSync(reel, 'utf8'); } catch { return undefined; }
  };

  return {
    racineProjet: racineTrouvee,
    lire: lireConfine,
    lireMorceau: lecteurProjet.lireMorceau,
    lister: listerConfine,
  };
}

/**
 * Le dernier projet vérifié, avec tout ce qu'il a lu : passer d'une page à l'autre, ou en rouvrir une, ne refait rien tant
 * qu'aucun de ses fichiers n'a changé (un fichier absent compte aussi : il peut apparaître).
 */
let dernier: { racine: string; lectures: Map<string, string | undefined>; diagnostics: Diagnostic[] } | undefined;

function diagnosticsDuProjet(racine: string, lire: (chemin: string) => string | undefined, lireMorceau?: LecteurMorceau): Diagnostic[] {
  if (dernier?.racine === racine && [...dernier.lectures].every(([chemin, texte]) => lire(chemin) === texte)) return dernier.diagnostics;
  const lectures = new Map<string, string | undefined>();
  const { diagnostics } = compilerProjet(
    racine,
    (chemin) => {
      const texte = lire(chemin);
      lectures.set(chemin, texte);
      return texte;
    },
    undefined,
    lireMorceau ? { lireMorceau } : undefined,
  );
  dernier = { racine, lectures, diagnostics };
  return diagnostics;
}

/**
 * Le compilateur renvoie toutes les erreurs (lexer, parser, analyse) et les
 * avertissements, déjà sans le préfixe « Ligne n : ». Avec le chemin du
 * document, il lit aussi les fichiers que celui-ci utilise (par `lire`) ;
 * une faute dans l'un d'eux est montrée en haut du document, avec son
 * fichier et sa ligne.
 */
export const verifierAvec = (
  lire: (chemin: string) => string | undefined,
  lister: Lister = listerSurLeDisque,
  options?: { lireOuvert?: (chemin: string) => string | undefined; racinesEspace?: () => readonly string[] },
): Verification => (source, chemin) => {
  const contexte = creerLecteurEditeur(chemin, {
    lireDisque: lire,
    lister,
    lireOuvert: options?.lireOuvert,
    racinesEspace: options?.racinesEspace?.(),
  });
  const racine = contexte.racineProjet;
  if (racine !== undefined && chemin !== undefined) {
    const lireAvecLeDocument = (c: string) => (c === chemin ? source : contexte.lire(c));
    const ici = relative(dirname(racine), chemin).split(sep).join('/');
    return diagnosticsDuProjet(racine, lireAvecLeDocument, contexte.lireMorceau)
      .filter((d) => d.fichier === ici)
      .map(({ ligne, colonne, message, gravite }) => (colonne === undefined ? { ligne, message, gravite } : { ligne, colonne, message, gravite }));
  }
  // Le fichier principal lui-même : le même projet que pour ses pages, donc la même mémoire.
  const brutes =
    chemin === undefined
      ? compilerProjet(undefined, () => undefined, source).diagnostics
      : diagnosticsDuProjet(chemin, (c) => (c === chemin ? source : contexte.lire(c)), contexte.lireMorceau);
  return brutes.map(
    ({ ligne, colonne, message, gravite, fichier }) =>
      fichier !== undefined
        ? { ligne: 1, message: `dans ${fichier}, ligne ${ligne} : ${message}`, gravite }
        : colonne === undefined
          ? { ligne, message, gravite }
          : { ligne, colonne, message, gravite },
  );
};

/** La vérification de l'extension : les fichiers utilisés sont lus sur le disque. */
export const verifierSource: Verification = verifierAvec(lireSurLeDisque);

/**
 * Transforme une source Humalis en liste de diagnostics. Fonction pure,
 * sans VS Code : c'est elle que testent les tests unitaires.
 *
 * `compiler()` ne lève jamais d'exception pour une faute du programme.
 * Une exception est donc un bug du compilateur : elle est montrée, jamais
 * avalée.
 */
export function versDiagnostics(
  source: string,
  verifier: Verification = verifierSource,
  chemin?: string,
): DiagnosticHumalis[] {
  try {
    return verifier(source, chemin);
  } catch (erreur) {
    const detail = erreur instanceof Error ? erreur.message : String(erreur);
    return [
      {
        ligne: 1,
        message: `erreur interne du compilateur, merci de la signaler : ${detail}`,
        gravite: 'erreur',
      },
    ];
  }
}
