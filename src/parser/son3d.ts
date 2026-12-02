/**
 * L'analyse syntaxique du son 3D (niveau 5G des jeux, phrases 51 et 52 validées) :
 * - 51 : « son "riviere.wav" a 12, 0, -20 en boucle avec portee 40 metres et volume 0,7 »
 *        « son "moteur.wav" sur vehicule en boucle avec portee 60 metres »
 * - 52 : « acoustique "exterieur" »
 *        « acoustique "grotte" avec reverberation 0,7 et murs qui etouffent le son »
 *
 * Un son ponctuel (un choc, un pas) reste « jouer le son "…" depuis … », dans un événement.
 */
import type { Token } from '../lexer/types.js';
import { normaliser } from '../lexer/motsCles.js';
import type { FluxTokens } from './fluxTokens.js';
import { ErreurSyntaxique } from './erreurs.js';
import type { Expression } from './ast.js';
import type { FormeScene } from './ast-jeux.js';
import type { Outils3d } from './jeux3d.js';
import { estLeMot } from './miseEnPage.js';
import { commenceUneValeur } from './elements.js';

const valeurSuit = (token: Token): boolean => commenceUneValeur(token) || (token.type === 'PONCTUATION' && (token.valeur === '(' || token.valeur === '-'));
const mot = (token: Token): string => normaliser(token.original ?? token.valeur);
const finDeLigne = (token: Token): boolean => token.type === 'FIN_LIGNE' || token.type === 'FIN_FICHIER' || token.type === 'DEDENT' || token.type === 'INDENT' || (token.type === 'PONCTUATION' && token.valeur === ':');
const METRES = ['metre', 'metres', 'm'];

export const EXEMPLES_SON3D = {
  place: 'son "riviere.wav" a 12, 0, -20 en boucle avec portee 40 metres et volume 0,7',
  suivi: 'son "moteur.wav" sur vehicule en boucle avec portee 60 metres',
  acoustique: 'acoustique "exterieur"',
  acoustiqueComplete: 'acoustique "grotte" avec reverberation 0,7 et murs qui etouffent le son',
} as const;

/** Une distance suivie ou non de « metres » : rend le nombre. */
function lireMetres(flux: FluxTokens, outils: Outils3d, ligne: number): Expression {
  if (!valeurSuit(flux.actuel())) throw new ErreurSyntaxique(`il manque la portée, en mètres : ${EXEMPLES_SON3D.place}`, ligne);
  const lue = outils.expression(flux);
  if (lue.type === 'Mesure') {
    if (!METRES.includes(normaliser(lue.unite))) throw new ErreurSyntaxique(`« ${lue.unite} » ne va pas ici : la portée se dit en mètres. ${EXEMPLES_SON3D.place}`, ligne);
    return { type: 'Nombre', valeur: lue.valeur, ligne: lue.ligne };
  }
  if (METRES.includes(mot(flux.actuel()))) flux.avancer();
  return lue;
}

/** « vehicule », « partie.vehicule » : la fiche que le son suit. */
function lireFiche(flux: FluxTokens, ligne: number): Expression {
  const t = flux.actuel();
  if (t.type !== 'IDENTIFIANT') throw new ErreurSyntaxique(`un son suit une fiche, par son nom : ${EXEMPLES_SON3D.suivi}`, ligne);
  flux.avancer();
  let valeur: Expression = { type: 'Reference', nom: t.original ?? t.valeur, ligne: t.ligne };
  while (flux.verifier('PONCTUATION', '.') && (flux.regarder(1).type === 'IDENTIFIANT' || flux.regarder(1).type === 'MOT_CLE')) {
    flux.avancer();
    const champ = flux.avancer();
    valeur = { type: 'AccesChamp', objet: valeur, champ: champ.original ?? champ.valeur, ligne: t.ligne };
  }
  return valeur;
}

/** Vrai pour « sur » (mot-clé ou nom). */
function accepterSur(flux: FluxTokens): boolean {
  if (flux.accepter('MOT_CLE', 'sur')) return true;
  if (!estLeMot(flux.actuel(), 'sur')) return false;
  flux.avancer();
  return true;
}

/** « avec » ou « et » devant un réglage. */
function accepterLien(flux: FluxTokens): boolean {
  return flux.accepter('MOT_CLE', 'avec') || flux.accepter('MOT_CLE', 'et');
}

/** Phrases 51 (« son "…" … en boucle ») et 52 (« acoustique "…" ») dans une scène, ou undefined. */
export function analyserFormeSon(flux: FluxTokens, outils: Outils3d): FormeScene | undefined {
  const token = flux.actuel();
  const zero: Expression = { type: 'Nombre', valeur: 0, ligne: token.ligne };
  const base = { type: 'FormeScene' as const, x: zero, y: zero, ligne: token.ligne };

  // « son.x » ou « son = … » : une variable nommée son, pas une source sonore.
  const suivant = flux.regarder(1);
  if (estLeMot(token, 'son') && !(suivant.type === 'PONCTUATION' && (suivant.valeur === '.' || suivant.valeur === '='))) {
    flux.avancer();
    if (flux.actuel().type !== 'CHAINE') throw new ErreurSyntaxique(`le fichier du son s’écrit entre guillemets, en toutes lettres : ${EXEMPLES_SON3D.place}`, token.ligne);
    const forme: FormeScene = { ...base, genre: 'son', fichier: flux.avancer().valeur };
    if (flux.liaisonAvant()?.valeur === 'a' && valeurSuit(flux.actuel())) {
      const valeurs: Expression[] = [];
      for (let i = 0; i < 3; i++) {
        if (i > 0 && !flux.accepter('PONCTUATION', ',')) throw new ErreurSyntaxique(`en 3d, une place a trois nombres séparés par une virgule et une espace (x, y, z) : ${EXEMPLES_SON3D.place}`, token.ligne);
        if (!valeurSuit(flux.actuel())) throw new ErreurSyntaxique(`il manque la place, trois nombres (x, y, z) : ${EXEMPLES_SON3D.place}`, token.ligne);
        valeurs.push(outils.expression(flux));
      }
      [forme.x, forme.y, forme.z] = valeurs as [Expression, Expression, Expression];
    } else if (accepterSur(flux)) {
      forme.suivi = lireFiche(flux, token.ligne);
    } else {
      throw new ErreurSyntaxique(`une source sonore a sa place (« a x, y, z ») ou suit une fiche (« sur vehicule ») : ${EXEMPLES_SON3D.place}, ou ${EXEMPLES_SON3D.suivi}`, token.ligne);
    }
    if (!(estLeMot(flux.actuel(), 'en') && estLeMot(flux.regarder(1), 'boucle'))) {
      throw new ErreurSyntaxique(`une source sonore de la scène joue en boucle : ${EXEMPLES_SON3D.place}. Un son ponctuel (un choc, un pas) se joue dans un événement : jouer le son "choc.wav" depuis caisse`, token.ligne);
    }
    flux.avancer();
    flux.avancer();
    while (!finDeLigne(flux.actuel())) {
      const lien = flux.actuel();
      if (!accepterLien(flux)) throw new ErreurSyntaxique(`« ${lien.original ?? lien.valeur} » ne va pas ici : ${EXEMPLES_SON3D.place}`, lien.ligne);
      const option = flux.actuel();
      const nom = mot(option);
      if (nom === 'portee') {
        if (forme.portee) throw new ErreurSyntaxique(`la portée est déjà écrite sur ce son : ${EXEMPLES_SON3D.place}`, option.ligne);
        flux.avancer();
        forme.portee = lireMetres(flux, outils, option.ligne);
      } else if (nom === 'volume') {
        if (forme.volume) throw new ErreurSyntaxique(`le volume est déjà écrit sur ce son : ${EXEMPLES_SON3D.place}`, option.ligne);
        flux.avancer();
        if (!valeurSuit(flux.actuel())) throw new ErreurSyntaxique(`il manque le volume, de 0 à 1 : ${EXEMPLES_SON3D.place}`, option.ligne);
        forme.volume = outils.expression(flux);
      } else {
        throw new ErreurSyntaxique(`« ${option.original ?? option.valeur} » ne se règle pas sur une source sonore. Réglages possibles : portee, volume. Par exemple : ${EXEMPLES_SON3D.place}`, option.ligne);
      }
    }
    return forme;
  }

  if (estLeMot(token, 'acoustique')) {
    flux.avancer();
    if (flux.actuel().type !== 'CHAINE') throw new ErreurSyntaxique(`l’ambiance s’écrit entre guillemets : ${EXEMPLES_SON3D.acoustique}, ou ${EXEMPLES_SON3D.acoustiqueComplete}`, token.ligne);
    const forme: FormeScene = { ...base, genre: 'acoustique', ambiance: normaliser(flux.avancer().valeur.trim()) };
    while (!finDeLigne(flux.actuel())) {
      const lien = flux.actuel();
      if (!accepterLien(flux)) throw new ErreurSyntaxique(`« ${lien.original ?? lien.valeur} » ne va pas ici : ${EXEMPLES_SON3D.acoustiqueComplete}`, lien.ligne);
      const option = flux.actuel();
      const nom = mot(option);
      if (nom === 'reverberation') {
        if (forme.reverberation) throw new ErreurSyntaxique(`la réverbération est déjà écrite : ${EXEMPLES_SON3D.acoustiqueComplete}`, option.ligne);
        flux.avancer();
        if (!valeurSuit(flux.actuel())) throw new ErreurSyntaxique(`il manque la force de la réverbération, de 0 à 1 : ${EXEMPLES_SON3D.acoustiqueComplete}`, option.ligne);
        forme.reverberation = outils.expression(flux);
      } else if (nom === 'murs' || nom === 'mur') {
        flux.avancer();
        for (const attendu of ['qui', 'etouffent', 'son']) {
          if (!estLeMot(flux.actuel(), attendu)) throw new ErreurSyntaxique(`on écrit « murs qui etouffent le son » : ${EXEMPLES_SON3D.acoustiqueComplete}`, option.ligne);
          flux.avancer();
        }
        forme.mursEtouffent = true;
      } else {
        throw new ErreurSyntaxique(`« ${option.original ?? option.valeur} » ne se règle pas sur l’acoustique. Réglages possibles : reverberation, murs qui etouffent le son. Par exemple : ${EXEMPLES_SON3D.acoustiqueComplete}`, option.ligne);
      }
    }
    return forme;
  }

  return undefined;
}
