/**
 * Le journal par niveau : « journal "Commande validée" avec commande.id »,
 * « journal avertissement "Stock bas" avec produit.stock », « journal erreur … »,
 * « journal detail … » ; et ses réglages : « journal a partir de avertissement »,
 * « journal en json ».
 *
 * Contrairement à « noter » (le développement seulement), le journal écrit aussi
 * en production. Aucun de ces mots n'est un mot-clé du lexer : ils ne comptent
 * qu'à leur place (estLeMot).
 */
import type { Token } from '../lexer/types.js';
import type { FluxTokens } from './fluxTokens.js';
import { ErreurSyntaxique } from './erreurs.js';
import { estLeMot } from './miseEnPage.js';
import type { Expression, NiveauJournal } from './ast.js';

export const NIVEAUX_JOURNAL: readonly NiveauJournal[] = ['detail', 'information', 'avertissement', 'erreur'];

const LISTE_NIVEAUX = '« avertissement », « erreur » ou « detail » (sans mot : information)';

const estMotSimple = (t: Token) => t.type === 'IDENTIFIANT' || t.type === 'MOT_CLE';
const finDeLigne = (t: Token) => t.type === 'FIN_LIGNE' || t.type === 'FIN_FICHIER' || t.type === 'DEDENT' || t.type === 'INDENT';

/** Vrai si la ligne commence « journal … » (pas « journal.ajouter(…) » ni « journal = … »). */
export function estJournal(flux: FluxTokens): boolean {
  if (!estLeMot(flux.actuel(), 'journal')) return false;
  const suivant = flux.regarder(1);
  if (suivant.type === 'PONCTUATION') return ['(', '[', '-'].includes(suivant.valeur);
  return true;
}

export type LectureJournal =
  | { type: 'ecrire'; niveau: NiveauJournal; valeurs: { expression: Expression; libelle: string }[]; ligne: number }
  | { type: 'regler'; seuil?: NiveauJournal; json?: true; ligne: number };

/** Lit « journal … » (estJournal est vrai) : une écriture ou un réglage. */
export function analyserJournal(flux: FluxTokens, expression: (flux: FluxTokens) => Expression): LectureJournal {
  const debut = flux.avancer();
  const ligne = debut.ligne;
  // « journal a partir de avertissement » : « a » est un petit mot, sauté par le flux.
  if (estLeMot(flux.actuel(), 'partir')) {
    flux.avancer();
    if (estLeMot(flux.actuel(), 'de')) flux.avancer();
    const mot = flux.actuel();
    const niveau = estMotSimple(mot) ? niveauDe(mot) : undefined;
    if (!niveau) {
      throw new ErreurSyntaxique(
        `${estMotSimple(mot) ? `« ${mot.original ?? mot.valeur} » n’est pas un niveau du journal` : 'il manque le niveau du journal'} : écris « journal a partir de avertissement » ; les niveaux, du plus fin au plus grave : detail, information, avertissement, erreur.`,
        ligne,
      );
    }
    flux.avancer();
    return { type: 'regler', seuil: niveau, ligne };
  }
  if (estLeMot(flux.actuel(), 'en') && estLeMot(flux.regarder(1), 'json')) {
    flux.avancer();
    flux.avancer();
    return { type: 'regler', json: true, ligne };
  }

  let niveau: NiveauJournal = 'information';
  const mot = flux.actuel();
  if (estMotSimple(mot)) {
    const connu = niveauDe(mot);
    const apres = flux.regarder(1);
    if (connu && connu !== 'information') {
      flux.avancer();
      niveau = connu;
    } else if (!connu && apres.type === 'CHAINE') {
      throw new ErreurSyntaxique(`« ${mot.original ?? mot.valeur} » n’est pas un niveau du journal : écris ${LISTE_NIVEAUX}, puis le message entre guillemets (journal avertissement "Stock bas").`, ligne);
    }
  }
  if (finDeLigne(flux.actuel())) {
    throw new ErreurSyntaxique('il manque le message du journal, entre guillemets : journal "Commande validée", ou journal avertissement "Stock bas" avec stock.', ligne);
  }
  const valeurs: { expression: Expression; libelle: string }[] = [];
  const marque = flux.marque();
  const message = expression(flux);
  valeurs.push({ expression: message, libelle: flux.texteDepuis(marque) });
  if (estLeMot(flux.actuel(), 'avec')) {
    flux.avancer();
    do {
      const m = flux.marque();
      const valeur = expression(flux);
      valeurs.push({ expression: valeur, libelle: flux.texteDepuis(m) });
    } while (flux.accepter('MOT_CLE', 'et'));
  }
  return { type: 'ecrire', niveau, valeurs, ligne };
}

function niveauDe(mot: Token): NiveauJournal | undefined {
  return NIVEAUX_JOURNAL.find((n) => estLeMot(mot, n));
}
