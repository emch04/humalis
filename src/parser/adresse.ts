/**
 * L'adresse d'une requête, et ses valeurs : « vers "organisations/{organisation}/problemes" ». Chaque « {…} » est une
 * valeur, lue comme dans un texte ; elle part brute (« 1000 », jamais « 1 000 »), en un seul morceau d'adresse.
 */
import type { MorceauAdresse } from './ast.js';
import { ErreurSyntaxique } from './erreurs.js';
import type { FluxTokens } from './fluxTokens.js';
import { lireExpressionDuTexte } from './parser.js';

export function lireAdresse(flux: FluxTokens, attendu: string): { adresse: string; morceaux?: MorceauAdresse[] } {
  const jeton = flux.attendre('CHAINE', undefined, attendu);
  if (!jeton.parties?.some((p) => p.type !== 'texte')) return { adresse: jeton.valeur };
  const morceaux = jeton.parties.map((p): MorceauAdresse => {
    if (p.type === 'texte') return { texte: p.valeur };
    if (p.type !== 'variable') throw new ErreurSyntaxique(`l'adresse « ${jeton.valeur} » s'écrit sans {accent …} ni {code …} : seulement du texte et des valeurs, comme "organisations/{organisation}/problemes".`, jeton.ligne);
    if (p.valeur === '') throw new ErreurSyntaxique(`l'adresse « ${jeton.valeur} » a des accolades vides : écrivez la valeur à envoyer, comme "organisations/{organisation}/problemes".`, jeton.ligne);
    try {
      return { valeur: lireExpressionDuTexte(p.valeur, jeton.ligne), ecrit: p.valeur };
    } catch (erreur) {
      if (!(erreur instanceof ErreurSyntaxique)) throw erreur;
      throw new ErreurSyntaxique(`l'adresse « ${jeton.valeur} » utilise {${p.valeur}}, que Humalis ne sait pas lire : dans une adresse, une valeur s'écrit seule, sans mise en forme (${erreur.message}).`, jeton.ligne);
    }
  });
  return { adresse: jeton.valeur, morceaux };
}
