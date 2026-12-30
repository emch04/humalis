/**
 * « roles gerant et vendeur dans chaque boutique selon membre » : le serveur produit relit à chaque requête, dans la donnée
 * « membre », où est la personne et avec quel rôle. Il n'écrit rien de cela dans la session, et ne croit rien de ce que la
 * requête en dit. Une boutique où la personne n'est pas répond « introuvable », comme une boutique qui n'existe pas.
 */
import type { ServeurRI } from '../../ri/types.js';
import { enCommentaire } from '../commun/commentaire.js';
import { camel } from '../web/noms.js';

/** Dans creerServeur, après l'enveloppe des stockages : la donnée des membres garde ses propres règles, partout où elle s'écrit. */
export function codeGardeDesMembres(serveur: ServeurRI): string {
  const { groupe, selon } = serveur.rolesDans!;
  const nom = camel(selon);
  return `  // « ${enCommentaire(selon)} » : une place par personne et par ${enCommentaire(groupe)}, un rôle connu, et toujours au moins un « ${enCommentaire(serveur.roles![0]!)} ».
  const REGLES_MEMBRES = { groupe: ${JSON.stringify(camel(groupe))}, nomGroupe: ${JSON.stringify(groupe)}, roles: ${JSON.stringify(serveur.roles)} };
  const transactionSansGarde = transaction;
  transaction = (corps, cle) => transactionSansGarde((s) => corps({ ...s, ${nom}: garderLesMembres(s.${nom}, REGLES_MEMBRES) }), cle);
  const membresNus = stockages.${nom};
  stockages = { ...stockages, ${nom}: garderLesMembres(membresNus, REGLES_MEMBRES, (corps) => transaction((s) => corps(s.${nom}))) };
  const membreAvec = creerMembreAvec(membresNus, REGLES_MEMBRES);
`;
}

/** Après « creer boutique » : la personne en devient le premier rôle, dans la même transaction. */
export function codePremierMembre(serveur: ServeurRI, complete: boolean, pascal: (nom: string) => string): string {
  const { groupe, selon } = serveur.rolesDans!;
  const place = `{ compte: moiDe(req)!.id, ${JSON.stringify(camel(groupe))}: cree.id, role: ${JSON.stringify(serveur.roles![0])} }`;
  return `            // La personne qui crée une ${enCommentaire(groupe)} en est le premier « ${enCommentaire(serveur.roles![0]!)} ».
            ${complete ? `const place = await completer${pascal(selon)}(${place});
            if ('erreur' in place) throw new Refus(place.erreur);
            await s.${camel(selon)}.creer(place.valeur);` : `await s.${camel(selon)}.creer(${place});`}`;
}

/** src/humalis/membres.ts */
export const MEMBRES_TS = String.raw`import type { Request, RequestHandler } from 'express';
import type { Enregistrement, Filtres, Stockage } from './stockage.js';
import * as base from './separation.js';

/**
 * Produit par Humalis : un rôle dans chaque groupe. Où est la personne, et avec quel rôle : relu à chaque requête, jamais
 * pris dans la session ni dans la requête. Un groupe où elle n'est pas est « introuvable ».
 */
export { moiDe, REFUS_FICHES } from './separation.js';
export type { Moi, RegleAcces } from './separation.js';

type Fiche = Record<string, unknown>;
export interface Separation extends base.Separation {
  membres?: true;
}
export interface Portee extends base.Portee {
  /** Les seules fiches possibles, quand le groupe est la fiche elle-même. */
  ids?: string[];
  /** Les seuls groupes visibles (0 ou plusieurs), pour ne jamais mêler les autres groupes au journal de synchronisation. */
  groupes?: { champ: string; valeurs: string[] };
}
export interface ReglesMembres {
  groupe: string;
  nomGroupe: string;
  roles: string[];
}

interface Place {
  /** Le rôle de la personne, groupe par groupe. */
  roles: Map<string, string>;
  /** Les groupes où ce rôle permet ce qui est demandé. */
  groupes: string[];
  /** Le groupe que l'adresse nomme : une fiche d'un autre groupe y est introuvable, même si la personne y est aussi. */
  nomme?: string;
}
/** Une entrée par requête : le compte y est un objet neuf à chaque fois. */
const places = new WeakMap<object, Place>();

/** Avant une route : les groupes où cette personne a l'un de ces rôles. Ailleurs, 404 ; membre sans le bon rôle, 403. */
export function creerMembreAvec(membres: Stockage, regles: ReglesMembres): (permis: string[]) => RequestHandler {
  return (permis) => async (req, res, next) => {
    try {
      const moi = base.moiDe(req);
      if (!moi) {
        res.status(401).json({ erreur: 'connectez-vous' });
        return;
      }
      const roles = new Map<string, string>();
      for (const m of await membres.lister({ egal: { compte: moi.id } })) {
        const groupe = String(m[regles.groupe] ?? '');
        if (groupe !== '' && !roles.has(groupe) && regles.roles.includes(String(m.role))) roles.set(groupe, String(m.role));
      }
      let groupes = [...roles].filter(([, role]) => permis.includes(role)).map(([groupe]) => groupe);
      const morceau = Object.keys(req.params).find((cle) => cle.toLowerCase() === regles.groupe.toLowerCase());
      const nomme = morceau !== undefined ? req.params[morceau] : req.query[regles.groupe];
      if (nomme !== undefined) {
        if (typeof nomme !== 'string' || !roles.has(nomme)) {
          res.status(404).json({ erreur: regles.nomGroupe + ' introuvable' });
          return;
        }
        if (!groupes.includes(nomme)) {
          res.status(403).json({ erreur: base.REFUS_FICHES });
          return;
        }
        groupes = [nomme];
      }
      // Une fiche nommée : la suite dit si elle est à un autre groupe (404) ou au sien sans le bon rôle (403).
      if (groupes.length === 0 && req.params.id === undefined && (req.method !== 'GET' || roles.size > 0)) {
        res.status(403).json({ erreur: base.REFUS_FICHES });
        return;
      }
      places.set(moi, { roles, groupes, ...(typeof nomme === 'string' ? { nomme } : {}) });
      next();
    } catch (erreur) {
      next(erreur);
    }
  };
}

/** Ce que cette personne peut atteindre. Sans passage par « membreAvec », rien : pas même un admin du serveur. */
export function porteeDe(moi: base.Moi | undefined, separation: Separation | null, regles: base.RegleAcces[] | undefined): Portee | null {
  if (!separation?.membres) return base.porteeDe(moi, separation, regles);
  const place = moi && places.get(moi);
  if (!place) return null;
  const { groupes } = place;
  if (separation.champ === 'id') return { egal: {}, ids: groupes, groupes: { champ: 'id', valeurs: groupes }, test: (fiche) => groupes.includes(String(fiche.id)) };
  if (groupes.length === 1) return { egal: { [separation.champ]: groupes[0]! } };
  return { egal: {}, groupes: { champ: separation.champ, valeurs: groupes }, test: (fiche) => groupes.includes(String(fiche[separation.champ] ?? '')) };
}

/** La personne est bien dans le groupe de cette fiche, avec un rôle qui ne suffit pas. */
export function dansLeGroupe(req: Request, fiche: Fiche | null | undefined, separation: Separation | null): boolean {
  const moi = base.moiDe(req);
  const place = moi && places.get(moi);
  if (!fiche || !separation?.membres || !place) return false;
  const groupe = String(fiche[separation.champ] ?? '');
  return place.roles.has(groupe) && (place.nomme === undefined || place.nomme === groupe);
}

/** Le rôle relu à cette requête pour la fiche donnée ; jamais celui envoyé par le client. */
export function roleDansLeGroupe(req: Request, fiche: Fiche, separation: Separation | null): string | undefined {
  const moi = base.moiDe(req);
  const place = moi && places.get(moi);
  if (!separation?.membres || !place) return undefined;
  return place.roles.get(String(fiche[separation.champ] ?? ''));
}

export const dansPortee = (fiche: Fiche, portee: Portee) => base.dansPortee(fiche, portee);

export async function listerDans(stockage: Stockage, filtres: Filtres, portee: Portee, champCreation?: string): Promise<Enregistrement[]> {
  if (!portee.ids) return base.listerDans(stockage, filtres, portee);
  const fiches = (await Promise.all(portee.ids.map((id) => stockage.trouver(id)))).filter((f): f is Enregistrement => f !== null);
  if (champCreation) {
    fiches.sort((a, b) => String(a[champCreation] ?? '').localeCompare(String(b[champCreation] ?? '')) || String(a.id).localeCompare(String(b.id)));
  }
  const vues = fiches.filter((f) => Object.entries(filtres.egal).every(([champ, valeur]) => f[champ] === valeur));
  return vues.slice(filtres.depuis ?? 0, filtres.limite === undefined ? undefined : (filtres.depuis ?? 0) + filtres.limite);
}

/** Le groupe d'une fiche créée : celui de l'adresse, ou le seul possible ; sinon la requête le nomme, parmi les siens. */
export function groupeACreer(req: Request, portee: Portee, separation: Separation): { valeur: string } | { erreur: string } {
  if (!separation.membres) return base.groupeACreer(req, portee, separation);
  const corps = (req.body ?? {}) as Record<string, unknown>;
  const demande = corps[separation.champ];
  delete corps[separation.champ];
  const impose = portee.egal[separation.champ];
  if (impose !== undefined) return demande === undefined || demande === impose ? { valeur: impose } : { erreur: separation.champ + ' introuvable' };
  if (typeof demande !== 'string' || demande === '') return { erreur: 'précisez « ' + separation.champ + ' »' };
  return portee.test?.({ [separation.champ]: demande }) ? { valeur: demande } : { erreur: separation.champ + ' introuvable' };
}

const refus = (message: string, statusCode: number) => Object.assign(new Error(message), { statusCode });

/**
 * La donnée des membres : une seule place par personne et par groupe, un rôle que le programme connaît, et jamais un groupe
 * sans personne pour le tenir. Hors d'une transaction, l'écriture en ouvre une : deux départs en même temps ne vident pas le groupe.
 */
export function garderLesMembres(membres: Stockage, regles: ReglesMembres, enTransaction?: <T>(corps: (membres: Stockage) => Promise<T>) => Promise<T>): Stockage {
  const premier = regles.roles[0]!;
  const roleConnu = (valeurs: Record<string, unknown>) => {
    if (valeurs.role !== undefined && !regles.roles.includes(String(valeurs.role))) throw refus('ce rôle n\'existe pas : ' + regles.roles.join(', '), 400);
  };
  const resteQuelquun = async (id: string, apres?: Record<string, unknown>) => {
    const vue = await membres.trouver(id);
    if (!vue) return;
    // Toutes les places du groupe, retenues dans le même ordre par tous : deux départs simultanés se suivent.
    const place = (await membres.lister({ egal: { [regles.groupe]: String(vue[regles.groupe]) }, retenir: true }));
    // La fiche se reconnaît à l'identifiant que la base lui donne : la requête a pu l'écrire autrement (majuscules, « %61 »).
    const fiche = place.find((m) => m.id === vue.id);
    if (!fiche || fiche.role !== premier) return;
    const garde = apres && (apres.role === undefined || apres.role === premier) && (apres[regles.groupe] === undefined || apres[regles.groupe] === fiche[regles.groupe]);
    if (garde || place.some((m) => m.id !== vue.id && m.role === premier)) return;
    throw refus('il faut au moins un « ' + premier + ' » : nommez quelqu\'un d\'autre avant', 409);
  };
  if (enTransaction) {
    return {
      ...membres,
      lister: (f) => membres.lister(f),
      trouver: (id, pourEcrire) => membres.trouver(id, pourEcrire),
      creer: (valeurs) => enTransaction((m) => m.creer(valeurs)),
      modifier: (id, valeurs) => enTransaction((m) => m.modifier(id, valeurs)),
      supprimer: (id) => enTransaction((m) => m.supprimer(id)),
    };
  }
  return {
    ...membres,
    lister: (f) => membres.lister(f),
    trouver: (id, pourEcrire) => membres.trouver(id, pourEcrire),
    async creer(valeurs) {
      roleConnu(valeurs);
      const deja = await membres.lister({ egal: { compte: String(valeurs.compte ?? ''), [regles.groupe]: String(valeurs[regles.groupe] ?? '') }, limite: 1 });
      if (deja.length > 0) throw refus('cette personne y est déjà', 409);
      return membres.creer(valeurs);
    },
    async modifier(id, valeurs) {
      roleConnu(valeurs);
      await resteQuelquun(id, valeurs);
      return membres.modifier(id, valeurs);
    },
    async supprimer(id) {
      await resteQuelquun(id);
      return membres.supprimer(id);
    },
  };
}
`;
