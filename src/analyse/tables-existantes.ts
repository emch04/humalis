/**
 * « donnee commande dans la table "orders" : » : ce qu'une table qui existe déjà peut recevoir. Les noms de table et de
 * colonne sont écrits tels quels dans le SQL du serveur (entre guillemets) : seuls des noms simples passent.
 */
import type { Donnee, Serveur } from '../parser/ast.js';

const NOM_SQL = /^[A-Za-z_][A-Za-z0-9_]{0,62}$/;
const NOMS_PERMIS = 'des lettres sans accent, des chiffres et « _ »';

/** « public.orders » ou « orders ». */
export const nomDeTableValable = (nom: string): boolean => {
  const parties = nom.split('.');
  return parties.length <= 2 && parties.every((p) => NOM_SQL.test(p));
};

export const nomDeColonneValable = (nom: string): boolean => NOM_SQL.test(nom);

type Erreur = (message: string, ligne: number) => void;

export function verifierTableExistante(donnee: Donnee, serveur: Serveur, erreur: Erreur): void {
  const table = donnee.table!;
  if (!nomDeTableValable(table.nom)) {
    erreur(`« ${table.nom} » ne peut pas nommer une table : ${NOMS_PERMIS}, avec un schéma facultatif devant (« public.orders »).`, table.ligne);
  }
  const prises = new Map<string, string>();
  if (table.identifiants) {
    const vues = new Set<string>();
    const ligneId = table.ligneIdentifiant ?? table.ligne;
    for (const col of table.identifiants) {
      if (!nomDeColonneValable(col)) erreur(`« ${col} » ne peut pas nommer une colonne : ${NOMS_PERMIS}.`, ligneId);
      else if (vues.has(col)) erreur(`la colonne « ${col} » est citée deux fois dans l'identifiant composé de « ${donnee.nom} ».`, ligneId);
      vues.add(col);
    }
  } else {
    const identifiant = table.identifiant ?? 'id';
    if (!nomDeColonneValable(identifiant)) erreur(`« ${identifiant} » ne peut pas nommer une colonne : ${NOMS_PERMIS}.`, table.ligneIdentifiant ?? table.ligne);
    prises.set(identifiant, `l'identifiant de « ${donnee.nom} »`);
  }
  for (const champ of donnee.champs) {
    const colonne = champ.colonne ?? champ.nom;
    if (!nomDeColonneValable(colonne)) {
      erreur(
        champ.colonne === undefined
          ? `« ${champ.nom} » ne peut pas nommer une colonne de « ${table.nom} » : écrivez où il est rangé, ${champ.nom} : … dans la colonne "…".`
          : `« ${colonne} » ne peut pas nommer une colonne : ${NOMS_PERMIS}.`,
        champ.ligne,
      );
      continue;
    }
    const deja = prises.get(colonne);
    // Une fiche par boutique : « boutique : boutique dans la colonne "shop_id" », où « shop_id » est aussi l'identifiant de la table.
    const uneParFiche = !table.identifiants && colonne === (table.identifiant ?? 'id') && champ.type.genre === 'texte' && champ.type.reference !== undefined && deja === `l'identifiant de « ${donnee.nom} »`;
    if (deja && !uneParFiche) erreur(`la colonne « ${colonne} » de « ${table.nom} » range déjà ${deja} : chaque champ a sa colonne.`, champ.ligne);
    prises.set(colonne, `le champ « ${champ.nom} »`);
    const refus = refusDansUneTable(champ, donnee, serveur);
    if (refus) erreur(refus, champ.ligne);
  }
  for (const idx of donnee.index ?? []) {
    erreur(`« index sur » crée un index : Humalis ne change pas la table existante « ${table.nom} ». Ses lectures se servent des index déjà posés dans la base.`, idx.ligne);
  }
}

const TYPES_HORS_TABLE: Record<string, string> = { liste: 'une liste', fiche: 'une fiche', fichier: 'un fichier', octets: 'des octets', dictionnaire: 'un dictionnaire', donnee: 'une fiche' };

function refusDansUneTable(champ: Donnee['champs'][number], donnee: Donnee, serveur: Serveur): string | undefined {
  const { nom, type } = champ;
  const horsTable = TYPES_HORS_TABLE[type.genre];
  if (horsTable) return `« ${nom} » : une table existante range un texte, un nombre, un décimal, un booléen, une date ou l'identifiant d'une fiche ; ${horsTable} n'y a pas de colonne.`;
  if (type.genre === 'texte' && type.reference !== undefined && type.reference !== donnee.par && !serveur.donnees.some((d) => d.nom === type.reference)) {
    return `« ${type.reference} » n'est ni un type de champ ni une donnée de ce serveur. Types possibles : texte, nombre, decimal, booleen, date, ou le nom d'une donnée (${nom} : boutique).`;
  }
  if (champ.unique) return `« ${nom} » : « unique » ferait créer un index par Humalis ; dans une table existante, l'unicité est gardée par la base (un index unique y refuse le doublon).`;
  if (champ.enSecret) return `« ${nom} » : « en secret » chiffre la valeur avant de la ranger ; une table existante garde ses valeurs telles que les autres programmes les lisent.`;
  if (champ.avant !== undefined) return `« ${nom} » : « (avant "${champ.avant}") » fait réécrire les fiches déjà écrites ; Humalis ne change jamais d'un coup les lignes d'une table existante.`;
  if (champ.sens) return `« ${nom} » : « cherchable par le sens » range des plongements à part ; ce n'est pas encore possible dans une table existante.`;
  return undefined;
}
