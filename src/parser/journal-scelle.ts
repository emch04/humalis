/**
 * « journal scelle action par boutique … : » : les actions importantes, chacune liée à la précédente (le journal chaîné
 * d'Astratra). On y écrit avec « creer action avec type = "…" » ; il se lit, et rien d'autre.
 *
 *   journal scelle action par boutique dans la table "audit" a l'adresse "/boutiques/:boutique/journal" :
 *       boutique dans la colonne "shop_id"
 *       "boutique.creation" donne "Boutique {nom} créée" en anglais "Shop {nom} created"
 *       seul gerant peut lire action
 */
import type { FluxTokens } from './fluxTokens.js';
import { ErreurSyntaxique } from './erreurs.js';
import { estLeMot } from './miseEnPage.js';
import type { JournalScelle, Regle } from './ast.js';

const EXEMPLE = 'journal scelle action par boutique :';

export function estJournalScelle(flux: FluxTokens): boolean {
  return estLeMot(flux.actuel(), 'journal') && estLeMot(flux.regarder(1), 'scelle') && flux.regarder(2).type !== 'CHAINE';
}

export function analyserJournalScelle(flux: FluxTokens, outils: { chaqueLigne: (flux: FluxTokens, lire: () => void) => void; regle: (flux: FluxTokens) => { type: string } }): JournalScelle {
  const { ligne } = flux.avancer();
  flux.avancer();
  const { nom } = flux.attendreNom(`le nom du journal : ${EXEMPLE}`);
  const journal: JournalScelle = { nom, textes: [], ligne };
  for (;;) {
    const mot = flux.actuel();
    if (estLeMot(mot, 'par') && journal.par === undefined) {
      flux.avancer();
      journal.par = flux.attendreNom(`à qui est chaque journal : ${EXEMPLE}`).nom;
    } else if (estLeMot(mot, 'dans') && estLeMot(flux.regarder(1), 'table') && !journal.table) {
      flux.avancer();
      flux.avancer();
      journal.table = { nom: flux.attendre('CHAINE', undefined, 'le nom de la table entre guillemets : journal scelle action dans la table "audit" :').valeur, ligne: mot.ligne };
    } else if (estLeMot(mot, 'adresse') && journal.chemin === undefined) {
      flux.avancer();
      journal.chemin = flux.attendre('CHAINE', undefined, 'l\'adresse entre guillemets : journal scelle action par boutique a l\'adresse "/boutiques/:boutique/journal" :').valeur;
    } else break;
  }
  flux.attendre('PONCTUATION', ':', `deux-points à la fin de la ligne : ${EXEMPLE}`);
  outils.chaqueLigne(flux, () => {
    const debut = flux.actuel();
    if (debut.type === 'CHAINE') {
      flux.avancer();
      const exemple = '"boutique.creation" donne "Boutique {nom} créée" en anglais "Shop {nom} created"';
      if (!estLeMot(flux.actuel(), 'donne')) throw new ErreurSyntaxique(`dans un journal scellé, on écrit ce que chaque type donne à lire : ${exemple}`, debut.ligne);
      flux.avancer();
      const fr = flux.attendre('CHAINE', undefined, `le texte entre guillemets : ${exemple}`).valeur;
      let en: string | undefined;
      if (estLeMot(flux.actuel(), 'en') && estLeMot(flux.regarder(1), 'anglais')) {
        flux.avancer();
        flux.avancer();
        en = flux.attendre('CHAINE', undefined, `le texte en anglais entre guillemets : ${exemple}`).valeur;
      }
      journal.textes.push({ type: debut.valeur, fr, ...(en !== undefined ? { en } : {}), ligne: debut.ligne });
      return;
    }
    if (estLeMot(flux.regarder(1), 'dans') && estLeMot(flux.regarder(2), 'colonne')) {
      const groupe = flux.attendreNom('le nom du groupe').nom;
      flux.avancer();
      flux.avancer();
      const colonne = flux.attendre('CHAINE', undefined, `le nom de la colonne entre guillemets : ${groupe} dans la colonne "shop_id"`).valeur;
      if (journal.colonne) throw new ErreurSyntaxique(`la colonne du groupe est déjà écrite ligne ${journal.colonne.ligne}.`, debut.ligne);
      journal.colonne = { groupe, nom: colonne, ligne: debut.ligne };
      return;
    }
    const regle = outils.regle(flux);
    if (regle.type !== 'Regle') throw new ErreurSyntaxique(`un journal scellé ne fait que se lire : seul admin peut lire ${nom}`, debut.ligne);
    if (journal.lecture) throw new ErreurSyntaxique(`qui lit ce journal est déjà écrit ligne ${journal.lecture.ligne} : réunis les rôles sur une ligne, seuls gerant et vendeur peuvent lire ${nom}.`, debut.ligne);
    journal.lecture = regle as Regle;
  });
  return journal;
}
