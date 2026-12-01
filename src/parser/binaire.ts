/**
 * Les nombres du matériel (niveau 2 de l'embarqué, validé par le responsable le 1er décembre 2026), sur des entiers de 32 bits
 * sans signe (de 0 à 4294967295) :
 *
 *     statut et binaire 0x08          statut ou binaire 0x01          statut ou exclusif 0xFF
 *     non binaire masque              1 decale de 4 a gauche          brut decale de 4 a droite
 *     bit 3 de statut                 (un booléen)
 *     entier de brut 1 a 2, poids fort d'abord       entier de brut 3 a 4, poids faible d'abord, signe
 *
 * Les opérations binaires passent après le calcul : « a + 1 et binaire 0xFF » vaut « (a + 1) et binaire 0xFF ». Dans
 * une condition, on écrit « bit 3 de statut », ou le calcul entre parenthèses.
 *
 * « a », « de » et « d' » sont des petits mots, déjà écartés par le lexer.
 */
import { ErreurSyntaxique } from './erreurs.js';
import type { FluxTokens } from './fluxTokens.js';
import type { Expression } from './ast.js';
import { analyserOperande, estLeMot } from './parser.js';

type Operation = 'etBinaire' | 'ouBinaire' | 'ouExclusif' | 'decalageGauche' | 'decalageDroite';

const generale = (operation: string, arguments_: Expression[], ligne: number): Expression =>
  ({ type: 'OperationGeneraliste', operation, arguments: arguments_, ligne }) as Expression;

/** Après une valeur : « et binaire … », « ou binaire … », « ou exclusif … », « decale de … a gauche » ; sinon undefined. */
export function operationBinaire(flux: FluxTokens, gauche: Expression, lire: (f: FluxTokens) => Expression): Expression | undefined {
  const t = flux.actuel();
  const suivant = flux.regarder(1);
  let operation: Operation | undefined;
  if (estLeMot(t, 'et') && estLeMot(suivant, 'binaire')) operation = 'etBinaire';
  else if (estLeMot(t, 'ou') && estLeMot(suivant, 'binaire')) operation = 'ouBinaire';
  else if (estLeMot(t, 'ou') && estLeMot(suivant, 'exclusif')) operation = 'ouExclusif';
  if (operation) {
    flux.avancer();
    flux.avancer();
    return generale(operation, [gauche, lire(flux)], gauche.ligne);
  }
  if (estLeMot(t, 'decale') && t.ligne === gauche.ligne) {
    flux.avancer();
    const de = analyserOperande(flux);
    const sens = estLeMot(flux.actuel(), 'gauche') ? 'decalageGauche' : estLeMot(flux.actuel(), 'droite') ? 'decalageDroite' : undefined;
    if (!sens) throw new ErreurSyntaxique('un décalage va « a gauche » ou « a droite » : 1 decale de 4 a gauche', t.ligne);
    flux.avancer();
    return generale(sens, [gauche, de], gauche.ligne);
  }
  return undefined;
}

/** « non binaire x », « bit 3 de x », « entier de brut 1 a 2, poids fort d'abord » ; sinon undefined. */
export function lireValeurBinaire(flux: FluxTokens): Expression | undefined {
  const t = flux.actuel();
  if (estLeMot(t, 'non') && estLeMot(flux.regarder(1), 'binaire')) {
    flux.avancer();
    flux.avancer();
    return generale('nonBinaire', [analyserOperande(flux)], t.ligne);
  }
  if (estLeMot(t, 'bit') && flux.regarder(1).ligne === t.ligne && (flux.regarder(1).type === 'NOMBRE' || flux.regarder(1).type === 'IDENTIFIANT') && flux.liaisonA(2)?.valeur === 'de') {
    flux.avancer();
    const rang = analyserOperande(flux);
    return generale('bit', [analyserOperande(flux), rang], t.ligne);
  }
  // « entier de brut 1 a 2, poids fort d'abord » : « de » est écarté ; un nom, puis deux positions.
  if (estLeMot(t, 'entier') && flux.liaisonA(1)?.valeur === 'de' && (flux.regarder(1).type === 'IDENTIFIANT' || flux.regarder(1).valeur === '(') && flux.regarder(1).ligne === t.ligne) {
    flux.avancer();
    const liste = analyserOperande(flux);
    const debut = analyserOperande(flux);
    const fin = analyserOperande(flux);
    const exemple = 'entier de brut 1 a 2, poids fort d\'abord';
    if (!(flux.actuel().type === 'PONCTUATION' && flux.actuel().valeur === ',' && estLeMot(flux.regarder(1), 'poids'))) {
      throw new ErreurSyntaxique(`« entier de » dit l'ordre des octets : « poids fort d'abord » (le premier octet est le plus fort) ou « poids faible d'abord » : ${exemple}`, t.ligne);
    }
    flux.avancer();
    flux.avancer();
    const fort = estLeMot(flux.actuel(), 'fort') ? true : estLeMot(flux.actuel(), 'faible') ? false : undefined;
    if (fort === undefined || !estLeMot(flux.regarder(1), 'abord')) throw new ErreurSyntaxique(`l'ordre des octets est « poids fort d'abord » ou « poids faible d'abord » : ${exemple}`, t.ligne);
    flux.avancer();
    flux.avancer();
    let signe = false;
    if (flux.actuel().type === 'PONCTUATION' && flux.actuel().valeur === ',' && estLeMot(flux.regarder(1), 'signe')) {
      flux.avancer();
      flux.avancer();
      signe = true;
    }
    const booleen = (valeur: boolean): Expression => ({ type: 'Booleen', valeur, ligne: t.ligne }) as Expression;
    return generale('entierDeOctets', [liste, debut, fin, booleen(fort), booleen(signe)], t.ligne);
  }
  return undefined;
}
