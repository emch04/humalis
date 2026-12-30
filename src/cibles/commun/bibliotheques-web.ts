/**
 * « utiliser bibliotheque "compilateur" depuis web "/navigateur.js" : » puis « fonction … depuis "compilerEnDocument" » :
 * des fonctions d'une bibliothèque JavaScript, appelées depuis Humalis (web, site statique, bureau).
 *
 * La bibliothèque est chargée au premier appel, une seule fois (`import()`), jamais regroupée avec les pages quand elle
 * est un fichier du site (« /… ») : un gros fichier n'alourdit pas le site. Ce que la fonction rend est vérifié contre le
 * type écrit, champ par champ, et converti en valeur Humalis (une fiche a les noms de champs du programme) : un texte
 * reste un texte, jamais lu comme du code. Un échec (chargement, fonction absente, valeur d'une autre sorte, exception
 * de la bibliothèque) est une erreur qu'« essayer … si erreur » rattrape.
 */
import type { Application, FonctionRI } from '../../ri/types.js';
import type { TypeValeur } from '../../analyse/types.js';
import type { Diagnostic } from '../../analyse/erreurs.js';
import { enCommentaire } from './commentaire.js';
import { camel } from '../web/noms.js';

/** La forme attendue d'une valeur, écrite dans le code produit : `t` la sorte, `r` « ou rien », `n` ce qu'on dit d'elle. */
export type SchemaBibliotheque =
  | { t: 'texte' | 'booleen'; r?: 1; n: string }
  | { t: 'nombre'; e?: 1; r?: 1; n: string }
  | { t: 'liste'; de: SchemaBibliotheque; r?: 1; n: string }
  | { t: 'fiche'; c: [string, string, SchemaBibliotheque][]; r?: 1; n: string };

/** Pourquoi un type ne peut pas passer entre Humalis et une bibliothèque web ; rien s'il le peut. */
function typeRefuse(type: TypeValeur): string | undefined {
  switch (type.genre) {
    case 'texte':
    case 'booleen':
      return undefined;
    case 'nombre':
      return type.bornes || type.unite ? 'un nombre avec des bornes ou une unité' : undefined;
    case 'liste':
      return type.ensemble ? 'un ensemble' : typeRefuse(type.de);
    case 'fiche': {
      if (type.recursif) return `le type « ${type.modele ?? 'fiche'} », qui se contient lui-même`;
      if (type.formes?.length) return `le type à plusieurs formes « ${type.modele ?? 'fiche'} »`;
      for (const champ of type.champs) {
        if (champ.date) return `le champ « ${champ.nom} », une date`;
        const refus = typeRefuse(champ.type);
        if (refus) return refus;
      }
      return undefined;
    }
    default:
      return `une valeur de sorte « ${type.genre} »`;
  }
}

/** Ce qu'on dit d'une valeur attendue dans un message : « d'un texte », « d'une fiche « compilation » ». */
function decrire(type: TypeValeur): string {
  switch (type.genre) {
    case 'texte':
      return "d'un texte";
    case 'booleen':
      return "d'un vrai ou faux";
    case 'nombre':
      return type.entier ? "d'un nombre entier" : "d'un nombre";
    case 'liste':
      return "d'une liste";
    case 'fiche':
      return type.modele ? `d'une fiche « ${type.modele} »` : "d'une fiche";
    default:
      return "d'une valeur";
  }
}

/** Le schéma d'une valeur reçue d'une bibliothèque, à partir de son type Humalis. */
export function schemaBibliotheque(type: TypeValeur, ouRien = false): SchemaBibliotheque {
  const r = ouRien ? { r: 1 as const } : {};
  const n = decrire(type);
  switch (type.genre) {
    case 'nombre':
      return { t: 'nombre', ...(type.entier ? { e: 1 as const } : {}), ...r, n };
    case 'liste':
      return { t: 'liste', de: schemaBibliotheque(type.de), ...r, n };
    case 'fiche':
      return { t: 'fiche', c: type.champs.map((c) => [c.nom, camel(c.nom), schemaBibliotheque(c.type)]), ...r, n };
    case 'booleen':
      return { t: 'booleen', ...r, n };
    default:
      return { t: 'texte', ...r, n };
  }
}

/** Les cibles qui chargent une bibliothèque web. */
const CIBLES_WEB = new Set(['web', 'statique', 'desktop']);

/** Une adresse du site (« /navigateur.js »), un fichier voisin (« ./outils/x.js ») ou un paquet (« marked »). */
export const genreAdresse = (adresse: string): 'site' | 'voisin' | 'paquet' => (adresse.startsWith('/') ? 'site' : adresse.startsWith('./') ? 'voisin' : 'paquet');

/**
 * « utiliser bibliotheque … depuis web » sur une cible : une erreur par fonction, avec sa ligne, là où une bibliothèque
 * JavaScript ne se charge pas ; sur le web, le site statique et le bureau, les types qui ne passent pas.
 */
export function verifierBibliothequesWeb(application: Application, cible: string): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  for (const f of application.fonctions) {
    const web = f.externe?.web;
    if (web === undefined) continue;
    const nom = f.externe!.bibliotheque;
    if (!CIBLES_WEB.has(cible)) {
      const raison = cible === 'apple' || cible === 'android' || cible === 'windows'
        ? `une bibliothèque JavaScript ne s'exécute pas dans l'application ${cible === 'apple' ? 'Apple' : cible === 'android' ? 'Android' : 'Windows'} ; écrivez ce morceau dans une vue native (utiliser composant … sur ${cible} "…")`
        : cible === 'c' || cible === 'carte'
          ? 'une bibliothèque JavaScript ne se lie pas à un programme C'
          : 'une bibliothèque JavaScript se charge dans une page (cibles web, statique et desktop)';
      diagnostics.push({ gravite: 'erreur', ligne: f.ligne, message: `la fonction « ${f.nom} » vient de la bibliothèque web « ${nom} » : ${raison}.` });
      continue;
    }
    if (cible === 'statique' && genreAdresse(web) !== 'site') {
      diagnostics.push({ gravite: 'erreur', ligne: f.ligne, message: `la bibliothèque web « ${nom} » (${web}) : le site statique ne regroupe ni paquet ni fichier ; déposez la bibliothèque avec le site et écrivez son adresse, « /… » (ou compilez avec --cible web).` });
      continue;
    }
    for (const [type, ou] of [...f.parametres.map((p) => [p.type, `« ${p.nom} »`] as const), ...(!f.externe?.rendVide ? [[f.retour, `ce que rend « ${f.nom} »`] as const] : [])]) {
      const refus = typeRefuse(type);
      if (refus) diagnostics.push({ gravite: 'erreur', ligne: f.ligne, message: `${ou} : une fonction de bibliothèque web reçoit et rend du texte, des nombres, des booleens, des listes ou des fiches d'un type déclaré ; ${refus} ne passe pas.` });
    }
  }
  return diagnostics;
}

/** La fonction JavaScript qui appelle la bibliothèque : `charger` est le code qui la charge (un `import()`). */
export function fonctionBibliothequeJs(f: FonctionRI, nomJs: (nom: string) => string, charger: string): string {
  const externe = f.externe!;
  const parametres = f.parametres.map((p) => nomJs(p.nom));
  const schema = externe.rendVide ? 'null' : JSON.stringify(schemaBibliotheque(f.retour, Boolean(f.retourOuRien)));
  return `async function ${nomJs(f.nom)}(${parametres.join(', ')}) {
  // « ${enCommentaire(externe.symbole)} » de la bibliothèque web « ${enCommentaire(externe.bibliotheque ?? '')} » (${enCommentaire(externe.web ?? '')}), chargée au premier appel.
  return bibliothequeHumalis(${JSON.stringify(externe.bibliotheque)}, ${charger}, ${JSON.stringify(externe.symbole)}, ${JSON.stringify(f.nom)}, [${parametres.join(', ')}], ${schema});
}
`;
}

/**
 * Le chargement d'une adresse du site : jamais regroupé par l'assembleur (Vite), lu tel quel par le navigateur. L'adresse
 * est rendue complète (avec l'origine du site) : le serveur de développement laisse ainsi un fichier de public/ tel quel.
 */
export const chargerDuSiteJs = (adresse: string): string => `() => { const adresse = new URL(${JSON.stringify(adresse)}, location.href).href; return import(/* @vite-ignore */ adresse); }`;

/** L'outil des pages : charge une bibliothèque une fois, appelle sa fonction, vérifie ce qu'elle rend. */
export const BIBLIOTHEQUES_WEB_JS = `
  // ─── Les bibliothèques web (« utiliser bibliotheque … depuis web ») ─────

  const bibliothequesChargeesHumalis = new Map();

  function sorteLueHumalis(valeur) {
    if (valeur === null || valeur === undefined) return 'rien';
    if (typeof valeur === 'string') return 'un texte';
    if (typeof valeur === 'number') return 'un nombre';
    if (typeof valeur === 'boolean') return 'un vrai ou faux';
    if (Array.isArray(valeur)) return 'une liste';
    if (typeof valeur === 'function') return 'une fonction';
    return 'une fiche';
  }

  /** Une valeur reçue de la bibliothèque, vérifiée contre sa forme et rendue en valeur Humalis. */
  function valeurDeBibliothequeHumalis(valeur, schema, ou) {
    if (schema === null) return null;
    if (valeur === null || valeur === undefined) {
      if (schema.r) return null;
    } else if (schema.t === 'texte' && typeof valeur === 'string') {
      return valeur;
    } else if (schema.t === 'booleen' && typeof valeur === 'boolean') {
      return valeur;
    } else if (schema.t === 'nombre' && typeof valeur === 'number' && Number.isFinite(valeur) && (!schema.e || Number.isInteger(valeur))) {
      return valeur;
    } else if (schema.t === 'liste' && Array.isArray(valeur)) {
      return valeur.map((element, i) => valeurDeBibliothequeHumalis(element, schema.de, ou + ', élément ' + (i + 1)));
    } else if (schema.t === 'fiche' && typeof valeur === 'object' && !Array.isArray(valeur)) {
      const fiche = {};
      for (const [nom, cle, forme] of schema.c) {
        const lue = Object.hasOwn(valeur, nom) ? valeur[nom] : Object.hasOwn(valeur, cle) ? valeur[cle] : undefined;
        fiche[cle] = valeurDeBibliothequeHumalis(lue, forme, ou + ', champ « ' + nom + ' »');
      }
      return fiche;
    }
    throw new TypeError(ou + ' a rendu ' + sorteLueHumalis(valeur) + " au lieu " + schema.n + '.');
  }

  /**
   * Charge la bibliothèque « nom » au premier appel (un chargement raté se retente au suivant), appelle sa fonction
   * « symbole », et vérifie ce qu'elle rend.
   */
  async function bibliothequeHumalis(nom, charger, symbole, fonction, valeurs, schema) {
    let chargement = bibliothequesChargeesHumalis.get(nom);
    if (!chargement) {
      chargement = Promise.resolve().then(charger).catch(() => {
        bibliothequesChargeesHumalis.delete(nom);
        throw new Error('la bibliothèque « ' + nom + " » n'a pas pu être chargée. Vérifiez la connexion, puis réessayez.");
      });
      bibliothequesChargeesHumalis.set(nom, chargement);
    }
    const module = await chargement;
    const appeler = module && typeof module[symbole] === 'function' ? module[symbole] : module?.default && typeof module.default[symbole] === 'function' ? module.default[symbole].bind(module.default) : undefined;
    if (!appeler) throw new Error('la bibliothèque « ' + nom + " » n'a pas de fonction « " + symbole + ' ».');
    const rendu = await appeler(...valeurs);
    return valeurDeBibliothequeHumalis(rendu, schema, '« ' + fonction + ' » (bibliothèque « ' + nom + ' »)');
  }
`;
