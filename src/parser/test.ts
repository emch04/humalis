import type { Token } from '../lexer/types.js';
import { normaliser } from '../lexer/motsCles.js';
import { FluxTokens } from './fluxTokens.js';
import { ErreurSyntaxique } from './erreurs.js';
import type { CasTest, EtapeTest, Expression } from './ast.js';

/**
 * Les tests écrits en Humalis (décision O3) : « test "…" de page "…" : »,
 * puis une étape par ligne. Les mots (« cliquer », « verifier »…) ne sont
 * reconnus qu'ici : ailleurs, ce sont des noms ordinaires.
 */

const est = (token: Token, mot: string) =>
  (token.type === 'MOT_CLE' || token.type === 'IDENTIFIANT') && normaliser(token.original ?? token.valeur) === mot;

/** « test "…" de page "…" » commence un test ; « test » seul reste un nom. */
export function estUnTest(flux: FluxTokens): boolean {
  return est(flux.actuel(), 'test') && flux.regarder(1).type === 'CHAINE';
}

export function analyserTest(flux: FluxTokens, expression: (f: FluxTokens) => Expression): CasTest {
  const debut = flux.avancer();
  const nom = flux.attendre('CHAINE', undefined, 'le nom du test entre guillemets').valeur;
  // « test "double" : » sans page : un essai de fonctions, ses lignes vérifient des valeurs.
  if (flux.verifier('PONCTUATION', ':')) {
    flux.avancer();
    const etapes: EtapeTest[] = [];
    flux.sauterFinsDeLigne();
    if (flux.accepter('INDENT')) {
      flux.sauterFinsDeLigne();
      while (!flux.verifier('DEDENT') && !flux.estFini()) {
        etapes.push(analyserVerification(flux, expression));
        flux.sauterFinsDeLigne();
      }
      flux.accepter('DEDENT');
    }
    if (etapes.length === 0) throw new ErreurSyntaxique(`le test « ${nom} » ne vérifie rien : écrivez en dessous, décalé, verifier que double(2) vaut 4.`, debut.ligne);
    return { type: 'Test', nom, etapes, ligne: debut.ligne };
  }
  // « test "…" dans le monde "salle" avec base_mobile et cerveau : » : un essai en simulation (Zone 5, S4).
  if (flux.verifier('MOT_CLE', 'dans') && est(flux.regarder(1), 'monde')) return analyserTestMonde(flux, nom, debut.ligne);
  flux.attendre('MOT_CLE', 'page', '« de page » suivi du nom de la page testée, ou deux-points pour un essai de fonctions (test "double" :)');
  const page = flux.attendre('CHAINE', undefined, 'le nom de la page testée entre guillemets').valeur;
  flux.attendre('PONCTUATION', ':', 'deux-points après le nom de la page, puis les étapes du test en dessous, décalées');
  const etapes: EtapeTest[] = [];
  flux.sauterFinsDeLigne();
  if (flux.accepter('INDENT')) {
    flux.sauterFinsDeLigne();
    while (!flux.verifier('DEDENT') && !flux.estFini()) {
      etapes.push(analyserEtape(flux));
      flux.sauterFinsDeLigne();
    }
    flux.accepter('DEDENT');
  }
  return { type: 'Test', nom, page, etapes, ligne: debut.ligne };
}

const chaine = (flux: FluxTokens, description: string) => flux.attendre('CHAINE', undefined, description).valeur;

/** « verifier que double(2) vaut 4 », « verifier que retirer(10, 30) refuse "Solde insuffisant" ». */
function analyserVerification(flux: FluxTokens, expression: (f: FluxTokens) => Expression): EtapeTest {
  const debut = flux.actuel();
  if (estIaSimulee(flux)) throw new ErreurSyntaxique('l’IA simulée sert dans un essai de page (test "…" de page "…" :) : un essai de fonctions n’interroge pas l’IA.', debut.ligne);
  if (!est(debut, 'verifier') || !est(flux.regarder(1), 'que')) {
    throw new ErreurSyntaxique('un essai de fonctions vérifie une valeur : verifier que double(2) vaut 4, ou verifier que retirer(10, 30) refuse "Solde insuffisant".', debut.ligne);
  }
  flux.avancer();
  flux.avancer();
  const valeur = expression(flux);
  if (est(flux.actuel(), 'vaut')) {
    flux.avancer();
    return { type: 'VerifierValeur', valeur, attendu: expression(flux), ligne: debut.ligne };
  }
  if (est(flux.actuel(), 'refuse')) {
    flux.avancer();
    return { type: 'VerifierRefus', valeur, message: chaine(flux, 'le message attendu entre guillemets (refuse "Solde insuffisant")'), ligne: debut.ligne };
  }
  throw new ErreurSyntaxique('après la valeur, écrivez « vaut » et la valeur attendue (vaut 4), ou « refuse » et le message attendu.', flux.actuel().ligne);
}

/** « avec une ia simulee … » (« une » est sauté par le lexer). */
const estIaSimulee = (flux: FluxTokens) => est(flux.actuel(), 'avec') && est(flux.regarder(1), 'ia') && est(flux.regarder(2), 'simulee');

/**
 * « avec une ia simulee qui repond "…" » : l'IA répond ce texte pendant l'essai, sans service ni réseau.
 * « avec une ia simulee qui demande "rembourser" sur la commande 3 » : l'IA demande un outil (IA2, P17).
 */
function analyserIaSimulee(flux: FluxTokens): EtapeTest {
  const debut = flux.avancer();
  flux.avancer();
  flux.avancer();
  const forme = 'on écrit : avec une ia simulee qui repond "…"';
  const formeDemande = 'on écrit : avec une ia simulee qui demande "rembourser" sur la commande 3';
  if (!est(flux.actuel(), 'qui')) throw new ErreurSyntaxique(forme, debut.ligne);
  flux.avancer();
  if (est(flux.actuel(), 'demande')) {
    flux.avancer();
    if (flux.actuel().type !== 'CHAINE') throw new ErreurSyntaxique(formeDemande, debut.ligne);
    const outil = flux.avancer().valeur;
    // « qui demande "seances_de_la_semaine" » : la fonction-outil d'un agent de l'appareil, sans arguments (IA6).
    if (flux.verifier('FIN_LIGNE') || flux.estFini() || flux.verifier('DEDENT')) return { type: 'IaSimulee', geste: { genre: 'demande', outil }, ligne: debut.ligne };
    // « qui demande "ajouter_seance" avec sport "vélo" et minutes 30 » : avec ses arguments (IA6).
    if (est(flux.actuel(), 'avec')) {
      flux.avancer();
      return { type: 'IaSimulee', geste: { genre: 'demande', outil, arguments: argumentsSimules(flux, outil, debut.ligne) }, ligne: debut.ligne };
    }
    if (!est(flux.actuel(), 'sur')) throw new ErreurSyntaxique(formeDemande, debut.ligne);
    flux.avancer();
    const tDonnee = flux.actuel();
    if (tDonnee.type !== 'IDENTIFIANT' && tDonnee.type !== 'MOT_CLE') throw new ErreurSyntaxique(formeDemande, debut.ligne);
    const donnee = flux.avancer().valeur;
    let cible: string | undefined;
    if (flux.actuel().type === 'NOMBRE' || flux.actuel().type === 'CHAINE') {
      cible = flux.avancer().valeur;
    }
    if (!flux.verifier('FIN_LIGNE') && !flux.estFini() && !flux.verifier('DEDENT')) throw new ErreurSyntaxique(formeDemande, debut.ligne);
    return { type: 'IaSimulee', geste: { genre: 'demande', outil, donnee, ...(cible !== undefined ? { cible } : {}) }, ligne: debut.ligne };
  }
  if (!est(flux.actuel(), 'repond') || flux.regarder(1).type !== 'CHAINE') throw new ErreurSyntaxique(forme, debut.ligne);
  flux.avancer();
  const texte = flux.avancer().valeur;
  if (!flux.verifier('FIN_LIGNE') && !flux.estFini() && !flux.verifier('DEDENT')) throw new ErreurSyntaxique(forme, debut.ligne);
  return { type: 'IaSimulee', geste: { genre: 'repond', texte }, ligne: debut.ligne };
}

/** « sport "vélo" et minutes 30 » : des paires nom et valeur (texte, nombre, vrai ou faux), séparées par « et ». */
function argumentsSimules(flux: FluxTokens, outil: string, ligne: number): Record<string, string | number | boolean> {
  const forme = `on écrit : avec une ia simulee qui demande "${outil}" avec sport "vélo" et minutes 30`;
  const finDeLigne = () => flux.verifier('FIN_LIGNE') || flux.estFini() || flux.verifier('DEDENT');
  const resultat: Record<string, string | number | boolean> = {};
  for (;;) {
    const tNom = flux.actuel();
    if (tNom.type !== 'IDENTIFIANT' && tNom.type !== 'MOT_CLE') throw new ErreurSyntaxique(forme, ligne);
    const nom = flux.avancer().valeur;
    if (Object.hasOwn(resultat, nom)) throw new ErreurSyntaxique(`« ${nom} » est donné deux fois à l’outil « ${outil} » : gardez une seule valeur.`, ligne);
    const t = flux.actuel();
    let valeur: string | number | boolean;
    if (t.type === 'CHAINE') valeur = flux.avancer().valeur;
    else if (t.type === 'NOMBRE') valeur = Number(flux.avancer().valeur);
    else if (t.valeur === '-' && flux.regarder(1).type === 'NOMBRE') { flux.avancer(); valeur = -Number(flux.avancer().valeur); }
    else if (est(t, 'vrai') || est(t, 'faux')) valeur = flux.avancer().valeur === 'vrai';
    else throw new ErreurSyntaxique(forme, ligne);
    resultat[nom] = valeur;
    if (finDeLigne()) return resultat;
    if (!est(flux.actuel(), 'et')) throw new ErreurSyntaxique(forme, ligne);
    flux.avancer();
  }
}

function analyserEtape(flux: FluxTokens): EtapeTest {
  const debut = flux.actuel();
  const ligne = debut.ligne;
  if (estIaSimulee(flux)) return analyserIaSimulee(flux);
  if (est(debut, 'cliquer')) {
    flux.avancer();
    flux.attendre('MOT_CLE', 'sur', '« sur » suivi du libellé ou du nom de l\'élément');
    return { type: 'Cliquer', cible: chaine(flux, 'le libellé de l\'élément entre guillemets'), ligne };
  }
  if (est(debut, 'remplir')) {
    flux.avancer();
    flux.attendre('MOT_CLE', 'champ', '« champ » suivi du libellé du champ');
    const cible = chaine(flux, 'le libellé du champ entre guillemets');
    flux.attendre('MOT_CLE', 'avec', '« avec » suivi du texte à écrire');
    return { type: 'RemplirChamp', cible, valeur: chaine(flux, 'le texte à écrire entre guillemets'), ligne };
  }
  if (est(debut, 'aller')) {
    flux.avancer();
    flux.attendre('MOT_CLE', 'vers', '« vers » suivi du nom de la page');
    return { type: 'AllerVers', cible: chaine(flux, 'le nom de la page entre guillemets'), ligne };
  }
  if (est(debut, 'verifier')) {
    flux.avancer();
    if (est(flux.actuel(), 'que')) flux.avancer();
    if (flux.accepter('MOT_CLE', 'texte')) {
      const cible = chaine(flux, 'le texte attendu entre guillemets');
      flux.attendre('MOT_CLE', 'est', '« est visible » ou « est absent »');
      const etat = flux.actuel();
      if (est(etat, 'visible')) {
        flux.avancer();
        return { type: 'VerifierTexteVisible', cible, ligne };
      }
      if (est(etat, 'absent')) {
        flux.avancer();
        return { type: 'VerifierTexteAbsent', cible, ligne };
      }
      throw new ErreurSyntaxique('après « est », écrivez « visible » ou « absent ».', etat.ligne);
    }
    if (flux.accepter('MOT_CLE', 'page')) {
      flux.attendre('MOT_CLE', 'est', '« est » suivi du nom de la page attendue');
      return { type: 'VerifierPage', cible: chaine(flux, 'le nom de la page attendue entre guillemets'), ligne };
    }
    if (flux.accepter('MOT_CLE', 'champ')) {
      const cible = chaine(flux, 'le libellé du champ entre guillemets');
      if (!est(flux.actuel(), 'vaut')) {
        throw new ErreurSyntaxique('il manque « vaut » suivi du texte attendu dans le champ.', flux.actuel().ligne);
      }
      flux.avancer();
      return { type: 'VerifierChamp', cible, valeur: chaine(flux, 'le texte attendu entre guillemets'), ligne };
    }
    throw new ErreurSyntaxique(
      'après « verifier que », écrivez texte "…" est visible, texte "…" est absent, page est "…" ou champ "…" vaut "…".',
      ligne,
    );
  }
  throw new ErreurSyntaxique(
    `étape de test inconnue : « ${debut.original ?? debut.valeur} ». Étapes possibles : cliquer sur, remplir champ … avec, aller vers, verifier que …, avec une ia simulee qui repond "…"`,
    ligne,
  );
}

/* ─── Les essais en simulation (Zone 5, S4) ──────────────────────────── */

const EXEMPLE_MONDE = 'test "la base évite le mur" dans le monde "salle" avec base_mobile et cerveau :';
const DUREES: Record<string, number> = { milliseconde: 1e3, millisecondes: 1e3, seconde: 1e6, secondes: 1e6, minute: 6e7, minutes: 6e7 };
const LONGUEURS: Record<string, number> = { metre: 1, metres: 1, centimetre: 0.01, centimetres: 0.01, millimetre: 0.001, millimetres: 0.001 };
const ANGLES: Record<string, number> = { degre: Math.PI / 180, degres: Math.PI / 180, radian: 1, radians: 1 };
const finDeLigneTest = (flux: FluxTokens) => flux.verifier('FIN_LIGNE') || flux.estFini() || flux.verifier('DEDENT');

function analyserTestMonde(flux: FluxTokens, nom: string, ligne: number): CasTest {
  flux.avancer();
  flux.avancer();
  const monde = flux.attendre('CHAINE', undefined, `le nom du monde entre guillemets : ${EXEMPLE_MONDE}`).valeur;
  const avec: string[] = [];
  if (flux.accepter('MOT_CLE', 'avec')) {
    do {
      const t = flux.actuel();
      if (t.type !== 'IDENTIFIANT' && t.type !== 'MOT_CLE') throw new ErreurSyntaxique(`après « avec », les nœuds lancés dans le monde, par leur nom : ${EXEMPLE_MONDE}`, t.ligne);
      avec.push(flux.avancer().valeur);
    } while (flux.accepter('MOT_CLE', 'et'));
  }
  flux.attendre('PONCTUATION', ':', `deux-points à la fin de la ligne : ${EXEMPLE_MONDE}`);
  const etapes: EtapeTest[] = [];
  flux.sauterFinsDeLigne();
  if (flux.accepter('INDENT')) {
    flux.sauterFinsDeLigne();
    while (!flux.verifier('DEDENT') && !flux.estFini()) {
      etapes.push(analyserEtapeMonde(flux, etapes.some((e) => e.type === 'Simuler')));
      flux.sauterFinsDeLigne();
    }
    flux.accepter('DEDENT');
  }
  if (!etapes.some((e) => e.type === 'Simuler')) throw new ErreurSyntaxique(`le test « ${nom} » ne simule rien : écrivez en dessous, décalé, simuler pendant 10 secondes, puis ce qu'il vérifie.`, ligne);
  return { type: 'Test', nom, monde: { nom: monde, avec }, etapes, ligne };
}

/** « 10 secondes » : en microsecondes. */
function lireDureeTest(flux: FluxTokens, ligne: number): number {
  const forme = 'simuler pendant 10 secondes (ou millisecondes, minutes)';
  const t = flux.actuel();
  if (t.type !== 'NOMBRE') throw new ErreurSyntaxique(`la durée est un nombre et son unité : ${forme}`, ligne);
  flux.avancer();
  const u = flux.actuel();
  const facteur = DUREES[normaliser(u.original ?? u.valeur)];
  if (facteur === undefined) throw new ErreurSyntaxique(`la durée demande son unité : ${forme}`, ligne);
  flux.avancer();
  const duree = Math.round(Number(String(t.valeur).replace(',', '.')) * facteur / 1000) * 1000;
  if (!(duree > 0 && duree <= 6e8)) throw new ErreurSyntaxique('une simulation dure de 1 milliseconde à 10 minutes.', ligne);
  return duree;
}

function analyserEtapeMonde(flux: FluxTokens, dejaSimule: boolean): EtapeTest {
  const debut = flux.actuel();
  const ligne = debut.ligne;
  if (est(debut, 'simuler')) {
    flux.avancer();
    if (!est(flux.actuel(), 'pendant')) throw new ErreurSyntaxique('on écrit : simuler pendant 10 secondes', ligne);
    flux.avancer();
    return { type: 'Simuler', duree: lireDureeTest(flux, ligne), ligne };
  }
  const formes = 'verifier que la position de "base" en x est inferieure a 2,8 metres, verifier que l\'etat de base_mobile est egal a "normal", ou verifier qu\'aucun contact n\'a eu lieu entre "base" et "mur"';
  if (!est(debut, 'verifier')) throw new ErreurSyntaxique(`un essai en simulation simule (simuler pendant 10 secondes) puis vérifie : ${formes}`, ligne);
  if (!dejaSimule) throw new ErreurSyntaxique('rien n\'a encore été simulé : écrivez d\'abord simuler pendant 10 secondes.', ligne);
  flux.avancer();
  // « qu'aucun contact n'a eu lieu entre "base" et "mur" » (le « mur » peut s'écrire sans guillemets).
  if (est(flux.actuel(), 'qu') && flux.regarder(1).valeur === '\'' && est(flux.regarder(2), 'aucun')) {
    flux.avancer(); flux.avancer(); flux.avancer();
    const forme = 'verifier qu\'aucun contact n\'a eu lieu entre "base" et "mur"';
    for (const m of ['contact', 'eu', 'lieu', 'entre']) {
      if (!est(flux.actuel(), m)) throw new ErreurSyntaxique(`on écrit : ${forme}`, ligne);
      flux.avancer();
    }
    const nomContact = () => {
      const t = flux.actuel();
      if (t.type === 'CHAINE' || t.type === 'IDENTIFIANT') return flux.avancer().valeur;
      throw new ErreurSyntaxique(`on écrit : ${forme}`, ligne);
    };
    const a = nomContact();
    if (!flux.accepter('MOT_CLE', 'et')) throw new ErreurSyntaxique(`on écrit : ${forme}`, ligne);
    const b = nomContact();
    if (!finDeLigneTest(flux)) throw new ErreurSyntaxique(`on écrit : ${forme}`, ligne);
    return { type: 'AucunContact', a, b, ligne };
  }
  if (!est(flux.actuel(), 'que')) throw new ErreurSyntaxique(`on écrit : ${formes}`, ligne);
  flux.avancer();
  const grandeur = normaliser(flux.actuel().original ?? flux.actuel().valeur);
  if (!['position', 'vitesse', 'cap', 'etat'].includes(grandeur)) throw new ErreurSyntaxique(`un essai en simulation lit la position, la vitesse ou le cap d'un robot ou d'une forme, ou l'état d'un nœud : ${formes}`, ligne);
  flux.avancer();
  let objet: string;
  let axe: 'x' | 'y' | 'z' | undefined;
  if (grandeur === 'etat') {
    const t = flux.actuel();
    if (t.type !== 'IDENTIFIANT' && t.type !== 'MOT_CLE') throw new ErreurSyntaxique('l\'état se lit par le nom du nœud : verifier que l\'etat de base_mobile est egal a "normal"', ligne);
    objet = flux.avancer().valeur;
  } else {
    objet = flux.attendre('CHAINE', undefined, `le nom du robot ou de la forme entre guillemets : ${formes}`).valeur;
    if (grandeur === 'position') {
      if (!est(flux.actuel(), 'en') || !['x', 'y', 'z'].includes(flux.regarder(1).valeur)) throw new ErreurSyntaxique('la position se lit sur un axe : verifier que la position de "base" en x est inferieure a 2,8 metres', ligne);
      flux.avancer();
      axe = flux.avancer().valeur as 'x' | 'y' | 'z';
    }
  }
  if (!flux.accepter('MOT_CLE', 'est')) throw new ErreurSyntaxique(`il manque « est » : ${formes}`, ligne);
  const c = normaliser(flux.actuel().original ?? flux.actuel().valeur).replace(/e$/, '');
  if (!['inferieur', 'superieur', 'egal'].includes(c)) throw new ErreurSyntaxique('on compare avec « est inferieur a », « est superieur a » ou « est egal a ».', ligne);
  flux.avancer();
  const comparaison = c as 'inferieur' | 'superieur' | 'egal';
  if (grandeur === 'etat') {
    if (comparaison !== 'egal') throw new ErreurSyntaxique('un état se compare avec « est egal a » : verifier que l\'etat de base_mobile est egal a "normal"', ligne);
    const attendu = flux.attendre('CHAINE', undefined, 'l\'état attendu entre guillemets : verifier que l\'etat de base_mobile est egal a "normal"').valeur;
    return { type: 'VerifierMonde', grandeur: 'etat', objet, comparaison, attendu, ligne };
  }
  if (comparaison === 'egal') throw new ErreurSyntaxique('une position, une vitesse ou un cap se compare avec « est inferieur a » ou « est superieur a » (une simulation ne tombe jamais pile sur un nombre).', ligne);
  const negatif = flux.accepter('PONCTUATION', '-');
  const t = flux.actuel();
  if (t.type !== 'NOMBRE') throw new ErreurSyntaxique(`il manque le nombre attendu, avec son unité : ${formes}`, ligne);
  flux.avancer();
  const n = (negatif ? -1 : 1) * Number(String(t.valeur).replace(',', '.'));
  const u = normaliser(flux.actuel().original ?? flux.actuel().valeur);
  let facteur: number | undefined;
  if (grandeur === 'cap') facteur = ANGLES[u];
  else facteur = LONGUEURS[u];
  const unites = grandeur === 'cap' ? 'degres ou radians' : grandeur === 'vitesse' ? 'metres par seconde' : 'metres, centimetres ou millimetres';
  if (facteur === undefined) throw new ErreurSyntaxique(`le nombre attendu demande son unité (${unites}).`, ligne);
  flux.avancer();
  if (grandeur === 'vitesse') {
    if (!flux.accepter('MOT_CLE', 'par') || !est(flux.actuel(), 'seconde')) throw new ErreurSyntaxique(`une vitesse s'écrit en ${unites} : verifier que la vitesse de "base" est inferieure a 0,05 metres par seconde`, ligne);
    flux.avancer();
  }
  if (!finDeLigneTest(flux)) throw new ErreurSyntaxique(`la ligne est finie après l'unité : ${formes}`, ligne);
  return { type: 'VerifierMonde', grandeur: grandeur as 'position' | 'vitesse' | 'cap', objet, ...(axe ? { axe } : {}), comparaison, attendu: n * facteur, ligne };
}
