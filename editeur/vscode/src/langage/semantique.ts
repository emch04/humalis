/**
 * La coloration sémantique (plan `2026-10-29-outils-editeur.md`, D7) :
 * les noms que l'analyse des portées reconnaît. Une variable nommée
 * comme un mot du vocabulaire (« nom ») est coloriée comme une variable ;
 * le reste garde la coloration de la grammaire TextMate.
 */
import { indentation, jetonsDeLigne, texteJeton } from './document.js';
import { enteteRacine, genreBloc, premierMot } from './blocs.js';
import { principal } from './projet.js';
import { baseInterpolation, GENRES_VARIABLE, type Index, type Symbole } from './portees.js';

/** Les types de jetons, standard : tous les thèmes les connaissent. L'ordre compte (protocole). */
export const TYPES_JETONS = ['variable', 'parameter', 'class', 'type', 'property'] as const;
export const MODIFICATEURS_JETONS = ['declaration', 'readonly'] as const;

export type TypeJeton = (typeof TYPES_JETONS)[number];
export type ModificateurJeton = (typeof MODIFICATEURS_JETONS)[number];

export interface JetonSemantique {
  ligne: number;
  colonne: number;
  longueur: number;
  type: TypeJeton;
  modificateurs: ModificateurJeton[];
}

function typeDe(s: Symbole): { type: TypeJeton; readonly: boolean } | undefined {
  switch (s.genre) {
    case 'variable':
    case 'partagee':
    case 'boucle':
      return { type: 'variable', readonly: false };
    case 'calcul':
      return { type: 'variable', readonly: true };
    case 'parametrePage':
    case 'parametreComposant':
    case 'parametreFonction':
      return { type: 'parameter', readonly: false };
    case 'donnee':
      return { type: 'type', readonly: false };
    case 'champDonnee':
      return { type: 'property', readonly: false };
    default:
      return undefined;
  }
}

/** Les « {…} » d'un texte, comme `/\{([^}]*)\}/g`, mais sans revenir en arrière à chaque accolade ouverte. */
function* interpolations(valeur: string): Generator<{ index: number; contenu: string }> {
  for (let depart = 0; ;) {
    const ouverture = valeur.indexOf('{', depart);
    if (ouverture < 0) return;
    const fermeture = valeur.indexOf('}', ouverture + 1);
    // Pas de « } » après cette accolade : aucune des suivantes n'en a non plus.
    if (fermeture < 0) return;
    yield { index: ouverture, contenu: valeur.slice(ouverture + 1, fermeture) };
    depart = fermeture + 1;
  }
}

const estVide = (ligne: string) => ligne.trim() === '' || ligne.trim().startsWith('#');

/**
 * La coloration de tout le document, recalculée à chaque frappe. Tout se fait en un passage du haut vers le bas : les
 * blocs qui contiennent chaque ligne sont tenus dans une pile, et les symboles rangés d'avance par ligne, par bloc et par
 * nom. Avant, chaque ligne remontait le fichier jusqu'à ses blocs et chaque nom parcourait tous les symboles : un temps
 * quadratique, 23 s par frappe pour une page de 20 000 lignes, dans l'hôte des extensions (revue de sécurité 4.0.0,
 * R400-Z6-4). Les jetons rendus sont exactement les mêmes.
 */
export function jetonsSemantiques(index: Index): JetonSemantique[] {
  const { chemin, doc } = principal(index.projet);
  const lignes = doc.lignes;
  const resultat: JetonSemantique[] = [];
  const marquer = (ligne: number, colonne: number, longueur: number, s: Symbole | undefined, declaration: boolean) => {
    const t = s && typeDe(s);
    if (!t) return;
    const modificateurs: ModificateurJeton[] = [];
    if (declaration) modificateurs.push('declaration');
    if (t.readonly) modificateurs.push('readonly');
    resultat.push({ ligne, colonne, longueur, type: t.type, modificateurs });
  };

  // Les symboles rangés d'avance : déclarés à une place, variables par bloc puis par nom, partagées et données par nom.
  const declares = new Map<string, Symbole>();
  const parBloc = new Map<number | undefined, Map<string, Symbole[]>>();
  const partagees = new Map<string, Symbole>();
  const donnees = new Map<string, Symbole>();
  for (const s of index.symboles) {
    if (s.fichier === chemin) {
      const place = `${s.ligne}:${s.colonne}`;
      if (!declares.has(place)) declares.set(place, s);
      if (GENRES_VARIABLE.includes(s.genre)) {
        const noms = parBloc.get(s.entete) ?? parBloc.set(s.entete, new Map()).get(s.entete)!;
        (noms.get(s.nom) ?? noms.set(s.nom, []).get(s.nom)!).push(s);
      }
    }
    if (s.genre === 'partagee' && !partagees.has(s.nom)) partagees.set(s.nom, s);
    if (s.genre === 'donnee' && !donnees.has(s.nom)) donnees.set(s.nom, s);
  }
  /** Comme variableVisible (portees.ts), pour une ligne dont on connaît déjà les blocs. */
  const visible = (nom: string, ligne: number, chaine: readonly number[], racine: number | undefined): Symbole | undefined => {
    for (const entete of chaine) {
      const trouve = parBloc.get(entete)?.get(nom)?.find((s) => entete === racine || s.ligne <= ligne);
      if (trouve) return trouve;
    }
    return partagees.get(nom);
  };

  // Les blocs ouverts au-dessus de la ligne (comme entetes() de blocs.ts) et la dernière ligne sans marge (dansStyle()).
  const pile: { marge: number; ligne: number }[] = [];
  const mots = new Map<number, string>();
  const motDe = (k: number) => mots.get(k) ?? mots.set(k, premierMot(lignes[k - 1] ?? '')).get(k)!;
  let derniereSansMarge: string | undefined;
  for (let ligne = 1; ligne <= lignes.length; ligne++) {
    if (ligne > 1) {
      const precedente = lignes[ligne - 2];
      if (precedente.trim() !== '' && indentation(precedente) === 0) derniereSansMarge = precedente;
      if (!estVide(precedente)) {
        const marge = indentation(precedente);
        while (pile.length > 0 && pile[pile.length - 1].marge >= marge) pile.pop();
        pile.push({ marge, ligne: ligne - 1 });
      }
    }
    const texte = lignes[ligne - 1];
    if (texte.trim() === '') continue;
    const marge = indentation(texte);
    if (marge > 0 && derniereSansMarge !== undefined && /^style\s*:\s*$/i.test(derniereSansMarge)) continue;
    const chaine: number[] = [];
    for (let k = pile.length - 1, courante = marge; k >= 0 && courante > 0; k--) {
      if (pile[k].marge < courante) {
        chaine.push(pile[k].ligne);
        courante = pile[k].marge;
      }
    }
    const racine = enteteRacine(lignes, chaine, motDe);
    const references = index.references.get(ligne);
    const enRoute = genreBloc(lignes, chaine, motDe) === 'route';
    for (const j of jetonsDeLigne(texte, ligne)) {
      if (j.type === 'CHAINE') {
        // {nom} dans un texte : une variable lue.
        for (const m of interpolations(j.valeur)) {
          const base = baseInterpolation(m.contenu);
          if (base === '') continue;
          const decalage = m.contenu.indexOf(base);
          marquer(ligne, j.colonne + 1 + m.index + 1 + decalage, base.length, visible(base, ligne, chaine, racine), false);
        }
        continue;
      }
      if (j.type !== 'IDENTIFIANT' && j.type !== 'MOT_CLE') continue;
      const nom = texteJeton(j);
      const declare = declares.get(`${ligne}:${j.colonne}`);
      if (declare) {
        marquer(ligne, j.colonne, nom.length, declare, true);
      } else if (texte[j.colonne - 2] === '.') {
        resultat.push({ ligne, colonne: j.colonne, longueur: nom.length, type: 'property', modificateurs: [] });
      } else if (references?.has(nom) || references?.has(j.valeur)) {
        marquer(ligne, j.colonne, nom.length, visible(references.has(nom) ? nom : j.valeur, ligne, chaine, racine), false);
      } else if (index.composantsPlaces.get(ligne)?.has(nom)) {
        resultat.push({ ligne, colonne: j.colonne, longueur: nom.length, type: 'class', modificateurs: [] });
      } else if (enRoute) {
        marquer(ligne, j.colonne, nom.length, donnees.get(nom), false);
      }
    }
  }
  return resultat;
}

/**
 * Le format du protocole (LSP et VS Code) : cinq nombres par jeton, ligne
 * et colonne en écart depuis le jeton précédent, à partir de 0.
 */
export function encoderJetons(jetons: readonly JetonSemantique[]): number[] {
  const tries = [...jetons].sort((a, b) => a.ligne - b.ligne || a.colonne - b.colonne);
  const donnees: number[] = [];
  let lignePrecedente = 0;
  let colonnePrecedente = 0;
  for (const j of tries) {
    const ligne = j.ligne - 1;
    const colonne = j.colonne - 1;
    const ecartLigne = ligne - lignePrecedente;
    const ecartColonne = ecartLigne === 0 ? colonne - colonnePrecedente : colonne;
    const bits = j.modificateurs.reduce((b, m) => b | (1 << MODIFICATEURS_JETONS.indexOf(m)), 0);
    donnees.push(ecartLigne, ecartColonne, j.longueur, TYPES_JETONS.indexOf(j.type), bits);
    lignePrecedente = ligne;
    colonnePrecedente = colonne;
  }
  return donnees;
}
