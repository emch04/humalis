/**
 * La simulation dans une page (Zone 5, S6 ; phrases du plan § 5.6, validées le 10 décembre 2026) :
 *
 *     simulation "salle" avec base_mobile et cerveau de 800 par 450
 *     recommencer la simulation "salle"
 *
 * Le monde et les nœuds sont cherchés dans les fichiers du projet par la commande (`humalis compile --cible web`).
 */
import type { Token } from '../lexer/types.js';
import { normaliser } from '../lexer/motsCles.js';
import type { FluxTokens } from './fluxTokens.js';
import { ErreurSyntaxique } from './erreurs.js';
import type { RecommencerSimulation, SimulationPage } from './ast-robots.js';

const EXEMPLE = 'simulation "salle" avec base_mobile et cerveau de 800 par 450';
const EXEMPLE_RECOMMENCER = 'recommencer la simulation "salle"';
const mot = (t: Token): string => normaliser(t.original ?? t.valeur);
const estMot = (t: Token, m: string): boolean => (t.type === 'IDENTIFIANT' || t.type === 'MOT_CLE') && mot(t) === m;
const finDeLigne = (t: Token): boolean => t.type === 'FIN_LIGNE' || t.type === 'FIN_FICHIER' || t.type === 'DEDENT' || t.type === 'INDENT';
const forme = (detail: string, exemple: string, ligne: number) => new ErreurSyntaxique(`${detail} ; on écrit : ${exemple}`, ligne);

/** Une phrase de la simulation en tête de ligne, ou undefined. */
export function analyserInstructionSimulation(flux: FluxTokens): SimulationPage | RecommencerSimulation | undefined {
  const t = flux.actuel();
  if (estMot(t, 'recommencer') && estMot(flux.regarder(1), 'simulation') && flux.regarder(2).type === 'CHAINE') {
    flux.avancer();
    flux.avancer();
    const monde = flux.avancer().valeur;
    if (!finDeLigne(flux.actuel())) throw forme(`« ${flux.actuel().original ?? flux.actuel().valeur} » est de trop`, EXEMPLE_RECOMMENCER, t.ligne);
    return { type: 'RecommencerSimulation', monde, ligne: t.ligne };
  }
  if (!estMot(t, 'simulation') || flux.regarder(1).type !== 'CHAINE') return undefined;
  flux.avancer();
  const monde = flux.avancer().valeur;
  const avec: string[] = [];
  if (flux.accepter('MOT_CLE', 'avec') || (estMot(flux.actuel(), 'avec') && flux.avancer())) {
    do {
      const n = flux.actuel();
      if (n.type !== 'IDENTIFIANT' && n.type !== 'MOT_CLE') throw forme('après « avec », les nœuds lancés dans le monde, par leur nom', EXEMPLE, t.ligne);
      avec.push(flux.avancer().valeur);
    } while (flux.accepter('MOT_CLE', 'et'));
  }
  const l = flux.actuel();
  if (l.type !== 'NOMBRE') throw forme('il manque la taille de la simulation dans la page, en pixels', EXEMPLE, t.ligne);
  flux.avancer();
  if (!flux.accepter('MOT_CLE', 'par') && !(estMot(flux.actuel(), 'par') && flux.avancer())) throw forme('la taille a une largeur et une hauteur', EXEMPLE, t.ligne);
  const h = flux.actuel();
  if (h.type !== 'NOMBRE') throw forme('la taille a une largeur et une hauteur', EXEMPLE, t.ligne);
  flux.avancer();
  const largeur = Number(String(l.valeur).replace(',', '.'));
  const hauteur = Number(String(h.valeur).replace(',', '.'));
  if (!Number.isInteger(largeur) || !Number.isInteger(hauteur) || largeur < 16 || hauteur < 16 || largeur > 8192 || hauteur > 8192) {
    throw forme('la largeur et la hauteur sont des nombres entiers de pixels, de 16 à 8192', EXEMPLE, t.ligne);
  }
  if (!finDeLigne(flux.actuel())) throw forme(`« ${flux.actuel().original ?? flux.actuel().valeur} » est de trop`, EXEMPLE, t.ligne);
  return { type: 'SimulationPage', monde, avec, largeur, hauteur, ligne: t.ligne };
}
