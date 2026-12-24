/** « journal scelle action par boutique … : » : ce qui s'y écrit, qui le lit, et la table qui le garde. */
import type { Expression, InstructionServeur, JournalScelle, Serveur } from '../parser/ast.js';
import type { MotifRoute } from './adresses-serveur.js';
import { analyserCheminServeur, verifierAdresseReservee } from './adresses-serveur.js';
import { simplifier } from './elements.js';
import { nomDeColonneValable, nomDeTableValable } from './tables-existantes.js';

type Erreur = (message: string, ligne: number) => void;
export const NIVEAUX_SCELLES = ['info', 'avertissement', 'critique'] as const;
/** Ce que « creer action avec … » nomme pour l'inscription elle-même ; le reste est gardé comme détail. */
const PROPRES = ['type', 'cible', 'niveau'];

export const slugDuJournal = (nom: string): string => simplifier(nom).replace(/_/g, '-');
/** L'adresse où le journal se lit : celle qui est écrite, sinon /api/journaux/<nom>[/:groupe]. */
export const cheminDuJournal = (j: Pick<JournalScelle, 'nom' | 'par' | 'chemin'>): string => j.chemin ?? `/api/journaux/${slugDuJournal(j.nom)}${j.par !== undefined ? `/:${simplifier(j.par)}` : ''}`;
/** « {nom} » dans un texte : les détails qu'il attend. */
export const nomsDuTexte = (texte: string): string[] => [...texte.matchAll(/\{([^}]*)\}/g)].map((m) => m[1]!.trim());

export function verifierJournauxScelles(serveur: Serveur, erreur: Erreur, avertissement: Erreur): MotifRoute[] {
  const motifs: MotifRoute[] = [];
  const vus = new Map<string, number>();
  for (const j of serveur.journauxScelles ?? []) {
    const cle = simplifier(j.nom);
    const donnee = serveur.donnees.find((d) => simplifier(d.nom) === cle);
    if (donnee) erreur(`« ${j.nom} » est déjà une donnée (ligne ${donnee.ligne}) : donnez un autre nom à ce journal scellé.`, j.ligne);
    if (vus.has(cle)) erreur(`le journal scellé « ${j.nom} » est déjà déclaré ligne ${vus.get(cle)}.`, j.ligne);
    vus.set(cle, j.ligne);
    if (j.par !== undefined && serveur.rolesDans?.groupe !== j.par) {
      erreur(`« journal scelle ${j.nom} par ${j.par} » garde un journal par groupe : il demande des rôles par ${j.par}, roles … dans chaque ${j.par} selon ….`, j.ligne);
    }
    if (j.textes.length === 0) erreur(`le journal scellé « ${j.nom} » ne dit pas ce qu'il garde : écrivez au moins un type, "commande.creation" donne "Commande {numero} créée".`, j.ligne);
    const types = new Set<string>();
    for (const t of j.textes) {
      if (!/^[a-z0-9_]+(\.[a-z0-9_]+)*$/.test(t.type)) erreur(`« ${t.type} » ne peut pas nommer un type d'inscription : des minuscules sans accent, des chiffres, « _ » et des points, par exemple "commande.creation".`, t.ligne);
      if (types.has(t.type)) erreur(`le type « ${t.type} » est déjà écrit dans ce journal scellé.`, t.ligne);
      types.add(t.type);
    }
    if (j.table && !nomDeTableValable(j.table.nom)) erreur(`« ${j.table.nom} » ne peut pas nommer la table d'un journal scellé : des lettres sans accent, des chiffres et « _ ».`, j.table.ligne);
    if (j.colonne) {
      if (!j.table || j.colonne.groupe !== j.par) erreur(`« ${j.colonne.groupe} dans la colonne "${j.colonne.nom}" » dit où une table existante range le groupe du journal : écrivez journal scelle ${j.nom} par ${j.par ?? 'boutique'} dans la table "…".`, j.colonne.ligne);
      else if (!nomDeColonneValable(j.colonne.nom)) erreur(`« ${j.colonne.nom} » ne peut pas nommer la colonne d'un journal scellé : des lettres sans accent, des chiffres et « _ ».`, j.colonne.ligne);
    }
    if (!j.lecture) avertissement(`personne ne peut lire le journal scellé « ${j.nom} » : écrivez seul ${serveur.rolesDans ? serveur.roles?.[0] ?? 'admin' : 'admin'} peut lire ${j.nom}.`, j.ligne);
    else {
      const { qui, donnee: lue, actions, si, ligne } = j.lecture;
      if (lue !== j.nom || actions.some((a) => a !== 'lire') || si) erreur(`un journal scellé se lit, et rien d'autre : seul admin peut lire ${j.nom}.`, ligne);
      const roles = qui.startsWith('role:') ? qui.slice(5).split(',') : [];
      if (qui === 'tout_le_monde') erreur(`« ${j.nom} » dit qui a fait quoi : il ne s'ouvre pas à tout le monde.`, ligne);
      else if (j.par !== undefined && roles.length === 0) erreur(`ce journal scellé appartient à une ${j.par} : dites quel rôle de cette ${j.par} le lit, seul gerant peut lire ${j.nom}.`, ligne);
      else if (j.par === undefined && serveur.rolesDans !== undefined && roles.length > 0) {
        erreur(`« ${roles.join(', ')} » est un rôle dans une ${serveur.rolesDans!.groupe}, et ce journal scellé est commun à toutes : écrivez journal scelle ${j.nom} par ${serveur.rolesDans!.groupe}.`, ligne);
      }
    }
    const chemin = cheminDuJournal(j);
    const lu = analyserCheminServeur(chemin, j.ligne);
    if ('erreur' in lu) { erreur(lu.erreur, lu.ligne); continue; }
    const reservee = j.chemin !== undefined ? verifierAdresseReservee(lu.ok, serveur, j.ligne) : undefined;
    if (reservee) erreur(reservee, j.ligne);
    const attendus = j.par !== undefined ? [simplifier(j.par)] : [];
    if (lu.ok.parametres.map(simplifier).join() !== attendus.join()) {
      if (j.par !== undefined) erreur(`l'adresse de ce journal scellé nomme sa ${j.par}, et elle seule : a l'adresse "/journaux/:${simplifier(j.par)}".`, j.ligne);
      else erreur('l\'adresse d\'un journal scellé commun à tous n\'a pas de morceau variable : a l\'adresse "/journal".', j.ligne);
    }
    motifs.push({ methode: 'GET', segments: lu.ok.segments, libelle: `« journal scelle ${j.nom} »`, ligne: j.ligne });
  }
  return motifs;
}

/** « creer action avec type = "commande.creation" et numero = commande.numero » : ce que l'inscription porte. */
export function lireInscription(j: JournalScelle, creation: Extract<InstructionServeur, { type: 'CreerFiche' }>['creation'], ligne: number, erreur: Erreur): { type: string; niveau: string; cible?: Expression; details: { nom: string; valeur: Expression }[] } {
  const vide = { type: '', niveau: 'info', details: [] };
  const exemple = `creer ${j.nom} avec type = "${j.textes[0]?.type ?? 'commande.creation'}"`;
  if (!('expressions' in creation)) {
    erreur(`dans un journal scellé, chaque valeur suit un « = » : ${exemple}.`, ligne);
    return vide;
  }
  const noms = creation.expressions.map((e) => e.nom);
  const double = noms.find((n, i) => noms.indexOf(n) !== i);
  if (double !== undefined) erreur(`« ${double} » est écrit deux fois dans cette inscription du journal scellé.`, ligne);
  const de = (nom: string) => creation.expressions.find((e) => e.nom === nom)?.valeur;
  const fixe = (e: Expression | undefined): string | undefined => (e?.type === 'Chaine' && e.parties.every((p) => p.type === 'texte') ? e.parties.map((p) => (p as { valeur: string }).valeur).join('') : undefined);
  const type = fixe(de('type'));
  const texte = j.textes.find((t) => t.type === type);
  if (!texte) erreur(`cette inscription demande l'un des types du journal scellé « ${j.nom} », écrit entre guillemets : ${j.textes.map((t) => `"${t.type}"`).join(', ') || 'aucun'}. Par exemple : ${exemple}.`, ligne);
  const niveau = de('niveau') === undefined ? 'info' : fixe(de('niveau'));
  if (niveau === undefined || !NIVEAUX_SCELLES.includes(niveau as 'info')) erreur(`le niveau d'une inscription est ${NIVEAUX_SCELLES.map((n) => `"${n}"`).join(', ')}.`, ligne);
  const details = creation.expressions.filter((e) => !PROPRES.includes(e.nom)).map(({ nom, valeur }) => ({ nom, valeur }));
  const manquants = texte ? [...new Set([...nomsDuTexte(texte.fr), ...nomsDuTexte(texte.en ?? '')])].filter((n) => !details.some((d) => d.nom === n)) : [];
  if (manquants.length) erreur(`le texte de « ${type} » lit ${manquants.map((n) => `« {${n}} »`).join(', ')} : ajoutez ${manquants.map((n) => `et ${n} = …`).join(' ')} à cette inscription.`, ligne);
  return { type: type ?? '', niveau: niveau ?? 'info', ...(de('cible') !== undefined ? { cible: de('cible')! } : {}), details };
}
