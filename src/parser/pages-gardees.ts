/**
 * « pages gardees sur l'appareil » : ce que les pages ont lu reste sur l'appareil et s'affiche dès l'ouverture.
 *
 *   pages gardees sur l'appareil                         (seule : tout est gardé, rien n'est préparé d'avance)
 *
 *   pages gardees sur l'appareil :
 *       preparer "accueil", "problemes"                  (chargées d'avance, dans cet ordre, quand l'application est calme)
 *       jamais "cles"                                    (rien de ces pages ne reste sur l'appareil)
 *       relire apres 1 minute                            (revue dans la minute, une page ne redemande rien au serveur)
 */
import type { FluxTokens } from './fluxTokens.js';
import { ErreurSyntaxique } from './erreurs.js';
import { MILLISECONDES, uniteDe } from './interactions.js';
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

/** « relire apres 30 secondes », « 5 minutes », « 1 heure » : d'une seconde à vingt-quatre heures. */
function lireRelecture(flux: FluxTokens, pages: PagesGardees): void {
  const { ligne } = flux.avancer(), exemple = 'relire apres 30 secondes';
  if (!estLeMot(flux.actuel(), 'apres')) throw new ErreurSyntaxique(`sous « pages gardees sur l’appareil », « relire » attend une durée : ${exemple}.`, ligne);
  flux.avancer();
  const nombre = flux.actuel(), unite = uniteDe(flux.regarder(1));
  if (nombre.type !== 'NOMBRE' || !unite) throw new ErreurSyntaxique(`« relire apres » attend un nombre et son unité : ${exemple}, relire apres 5 minutes.`, ligne);
  flux.avancer();
  flux.avancer();
  const ms = Number(nombre.valeur.replace(',', '.')) * MILLISECONDES[unite];
  if (ms < 1000 || ms > 86_400_000) throw new ErreurSyntaxique(`« relire apres » va d’une seconde à 24 heures : ${exemple}.`, ligne);
  if (pages.relireApres) throw new ErreurSyntaxique(`« relire apres » est déjà écrit (ligne ${pages.relireApres.ligne}) : une seule durée pour toutes les pages.`, ligne);
  pages.relireApres = { ms, ligne };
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
    if (estLeMot(mot, 'relire')) {
      lireRelecture(flux, pages);
      if (!flux.verifier('FIN_LIGNE') && !flux.verifier('DEDENT') && !flux.estFini()) throw new ErreurSyntaxique('rien ne suit la durée : relire apres 30 secondes.', mot.ligne);
      flux.sauterFinsDeLigne();
      continue;
    }
    if (!estLeMot(mot, 'preparer') && !estLeMot(mot, 'jamais')) {
      throw new ErreurSyntaxique(`« ${mot.valeur} » ne se lit pas sous « pages gardees sur l’appareil » : seulement preparer "accueil", jamais "codes" ou relire apres 1 minute.`, mot.ligne);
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
