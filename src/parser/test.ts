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
