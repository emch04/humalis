/**
 * « pages gardees sur l'appareil » : ce que les pages ont lu reste sur l'appareil et s'affiche dès l'ouverture.
 *
 *   pages gardees sur l'appareil                         (seule : tout est gardé, rien n'est préparé d'avance)
 *
 *   pages gardees sur l'appareil :
 *       preparer "accueil", "problemes"                  (chargées d'avance, dans cet ordre, quand l'application est calme)
 *       jamais "cles"                                    (rien de ces pages ne reste sur l'appareil)
 */
import type { FluxTokens } from './fluxTokens.js';
import { ErreurSyntaxique } from './erreurs.js';
import { estLeMot } from './miseEnPage.js';
import type { PagesGardees } from './ast.js';

const EXEMPLE = 'pages gardees sur l’appareil : puis, décalé dessous, preparer "accueil", "commandes" ou jamais "codes"';

/** « pages gardees » en tête d'une ligne du haut du fichier. */
export const estPagesGardees = (flux: FluxTokens): boolean => estLeMot(flux.actuel(), 'pages') && estLeMot(flux.regarder(1), 'gardees');

/** « "accueil", "commandes" et "clients" » : au moins une page. */
function nomsDePages(flux: FluxTokens, mot: string): { nom: string; ligne: number }[] {
  const noms: { nom: string; ligne: number }[] = [];
  do {
    const { ligne } = flux.actuel();
    if (!flux.verifier('CHAINE')) throw new ErreurSyntaxique(`après « ${mot} », le nom des pages entre guillemets : ${mot} "accueil", "commandes".`, ligne);
    noms.push({ nom: flux.avancer().valeur, ligne });
  } while (flux.accepter('PONCTUATION', ',') || flux.accepter('MOT_CLE', 'et'));
  return noms;
}

export function analyserPagesGardees(flux: FluxTokens): PagesGardees {
  const { ligne } = flux.avancer();
  flux.avancer();
  // « l' » est une liaison : le flux la saute.
  if (!flux.accepter('MOT_CLE', 'sur') || !estLeMot(flux.actuel(), 'appareil')) {
    throw new ErreurSyntaxique(`« pages gardees » se lit en entier : ${EXEMPLE}.`, ligne);
  }
  flux.avancer();
  const pages: PagesGardees = { preparer: [], jamais: [], ligne };
  if (!flux.accepter('PONCTUATION', ':')) {
    if (!flux.verifier('FIN_LIGNE') && !flux.estFini()) throw new ErreurSyntaxique(`rien ne suit « pages gardees sur l’appareil », sauf deux-points : ${EXEMPLE}.`, ligne);
    return pages;
  }
  flux.sauterFinsDeLigne();
  if (!flux.accepter('INDENT')) throw new ErreurSyntaxique(`« pages gardees sur l’appareil : » attend une ligne en dessous, décalée ; sans rien à préciser, retirez les deux-points.`, ligne);
  while (!flux.accepter('DEDENT')) {
    const mot = flux.actuel();
    if (!estLeMot(mot, 'preparer') && !estLeMot(mot, 'jamais')) {
      throw new ErreurSyntaxique(`« ${mot.valeur} » ne se lit pas sous « pages gardees sur l’appareil » : seulement preparer "accueil" ou jamais "codes".`, mot.ligne);
    }
    flux.avancer();
    const liste = estLeMot(mot, 'preparer') ? pages.preparer : pages.jamais;
    liste.push(...nomsDePages(flux, estLeMot(mot, 'preparer') ? 'preparer' : 'jamais'));
    if (!flux.verifier('FIN_LIGNE') && !flux.verifier('DEDENT') && !flux.estFini()) {
      throw new ErreurSyntaxique('entre deux pages, on écrit une virgule ou « et » : preparer "accueil", "commandes" et "clients".', mot.ligne);
    }
    flux.sauterFinsDeLigne();
  }
  return pages;
}
