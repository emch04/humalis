/**
 * « … hors ligne » vers une source : ce que le compilateur sait d'avance, pour que la modification reste à l'écran et parte
 * au retour du serveur.
 *
 *  - `photoEcran` : au début de l'événement (ou de la fonction), les variables qu'il change avant l'envoi. À l'envoi, la
 *    différence avec ce qu'elles sont devenues est gardée avec lui, et se pose sur les réponses déjà lues.
 *  - `pose`, sur chaque lecture : la forme de sa réponse, et les variables qu'elle remplit.
 *  - `envoisGardes` : la forme des fiches, et la liste blanche des adresses qui peuvent partir de la file.
 */
import { decouperAdresse } from '../cibles/commun/adresses.js';
import { camel } from '../cibles/web/noms.js';
import type { TypeValeur } from '../analyse/types.js';
import { sousActions } from './actions.js';
import { rejouable } from './lectures-gardees.js';
import type { Action, Application, FormeGardee, Gestionnaire, NoeudVue, Valeur } from './types.js';

type Envoi = Extract<Action, { type: 'requete' | 'suppression' | 'modification' }>;
type Objet = Record<string, unknown>;

const estEnvoiGarde = (a: Action): a is Envoi => (a.type === 'requete' || a.type === 'suppression' || a.type === 'modification') && a.enAttente === true && a.source !== undefined;

const parcourir = (actions: Action[], voir: (a: Action) => void): void => {
  for (const a of actions) {
    voir(a);
    for (const corps of sousActions(a)) parcourir(corps, voir);
  }
};

/** « organisations/{organisation}/alertes/:id » → « organisations/*\/alertes/* » : une étoile est un morceau d'adresse. */
export function modeleDAdresse(a: Envoi): { methode: string; adresse: string } {
  const ecrite = (a.morceaux ? decouperAdresse(a.morceaux).textes.join('*') : a.adresse).replace(/^\/+/, '').replace(/\/+$/, '');
  const methode = a.type === 'requete' ? 'POST' : a.type === 'suppression' ? 'DELETE' : a.remplacement ? 'PUT' : 'PATCH';
  const avecId = a.type !== 'requete' && !a.seul && !/(^|\/):id(\/|$)/.test(ecrite) ? `${ecrite}/*` : ecrite;
  return { methode, adresse: avecId.replace(/(^|\/):[^/]+/g, '$1*') };
}

/** La variable d'où vient cette valeur (« lignes », « compte.profil », « lignes dont … », « [a] »), si elle vient d'une seule. */
function racine(v: Valeur | undefined): string | undefined {
  if (!v) return undefined;
  if (v.type === 'variable') return v.nom;
  const o = v as unknown as Objet;
  const dedans = o.objet ?? o.liste ?? (Array.isArray(o.elements) && o.elements.length === 1 ? o.elements[0] : undefined);
  return dedans && typeof dedans === 'object' ? racine(dedans as Valeur) : undefined;
}

/** La valeur se sert de cette variable (« filtrer lignes avec … »). */
function parleDe(v: unknown, nom: string): boolean {
  if (Array.isArray(v)) return v.some((x) => parleDe(x, nom));
  if (!v || typeof v !== 'object') return false;
  const o = v as Objet;
  return (typeof o.variable === 'string' && o.variable.split('.')[0] === nom) || (o.type === 'variable' && o.nom === nom) || Object.values(o).some((x) => parleDe(x, nom));
}

/** « lot.avis » : la variable et le chemin jusqu'à la valeur ; rien pour un calcul. */
function chemin(v: Valeur): { nom: string; champs: string[] } | undefined {
  if (v.type === 'variable') return { nom: v.nom, champs: [] };
  if (v.type !== 'champDonnee') return undefined;
  const debut = chemin(v.objet);
  return debut && { nom: debut.nom, champs: [...debut.champs, camel(v.champ)] };
}

export function garderLesEnvois(application: Application): Application {
  if (application.sources.length === 0) return application;
  const vues = [...application.ecrans, ...application.composants, application.disposition?.entete, application.disposition?.pied, application.disposition?.barre].filter((e) => e !== undefined) as { nom?: string; vue?: NoeudVue[]; etat?: { nom: string; type: TypeValeur }[] }[];

  // Tous les corps qui se jouent d'un bloc : un événement, une fonction, une minuterie, le bouton d'un message.
  type Corps = { actions: Action[]; ou: (typeof vues)[number] | undefined };
  const corps: Corps[] = application.fonctions.filter((f) => f.corps).map((f) => ({ actions: f.corps!, ou: undefined }));
  const chargements: Gestionnaire[] = [];
  const chercher = (v: unknown, ou: Corps['ou']): void => {
    if (Array.isArray(v)) for (const x of v) chercher(x, ou);
    else if (v && typeof v === 'object') {
      const o = v as Objet;
      if (typeof o.declencheur === 'string' && Array.isArray(o.actions)) {
        corps.push({ actions: o.actions as Action[], ou });
        if (o.declencheur === 'chargement') chargements.push(o as unknown as Gestionnaire);
      }
      for (const x of Object.values(o)) chercher(x, ou);
    }
  };
  for (const v of vues) chercher(v, v);
  const envois: Envoi[] = [];
  for (const c of corps) parcourir(c.actions, (a) => { if (estEnvoiGarde(a)) envois.push(a); });
  if (envois.length === 0) return application;
  for (const g of chargements) if (rejouable(g.actions)) g.relisible = true;

  const donnees = new Map(application.sources.flatMap((s) => s.donnees.map((d) => [d.nom, d] as const)));
  const forme = (t: TypeValeur | undefined): FormeGardee | undefined => {
    if (t?.genre === 'donnee') return donnees.has(t.nom) ? t.nom : undefined;
    const de = t?.genre === 'liste' ? forme(t.de) : undefined;
    return typeof de === 'string' ? [de] : undefined;
  };
  const formes: Record<string, Record<string, FormeGardee>> = {};
  for (const [nom, d] of donnees) formes[nom] = Object.fromEntries(d.champs.flatMap((c) => { const f = forme(c.type as TypeValeur); return f ? [[camel(c.nom), f]] : []; }));
  const suivre = (depart: FormeGardee | undefined, champs: string[]): FormeGardee | undefined => champs.reduce<FormeGardee | undefined>((f, c) => (typeof f === 'string' ? formes[f]?.[c] : undefined), depart);

  // ─── Les lectures : leur forme, et les variables qu'elles remplissent ───
  const remplies = new Map<string, FormeGardee>();
  const cle = (nom: string, ou: Corps['ou']): string => `${ou?.etat?.some((e) => e.nom === nom) ? vues.indexOf(ou) : ''} ${nom}`;
  const repere = (nom: string, ou: Corps['ou']): string => (ou?.etat?.some((e) => e.nom === nom) || !application.partages.some((p) => p.nom === nom) ? `${ou?.nom ?? ''}.${nom}` : nom);
  const typeDe = (nom: string, ou: Corps['ou']): TypeValeur | undefined => (ou?.etat?.find((e) => e.nom === nom) ?? application.partages.find((p) => p.nom === nom))?.type;
  for (const c of corps) parcourir(c.actions, (a) => {
    if (a.type !== 'requete' || a.source === undefined || a.mode === 'envoyer' || a.resultat === undefined || a.rend) return;
    const lue = forme(typeDe(a.resultat, c.ou)) ?? forme(typeLocal(c.actions, a.resultat));
    if (lue === undefined) return;
    const variables = [{ nom: a.resultat, repere: repere(a.resultat, c.ou), chemin: [] as string[] }];
    // « changer lignes par lot.avis » : la variable suit le champ de la réponse.
    parcourir(c.actions, (b) => {
      if (b.type !== 'affectation' || b.champs?.length || b.position || b.cle) return;
      const de = chemin(b.valeur);
      if (de && de.nom === a.resultat && de.champs.length > 0 && suivre(lue, de.champs) && !variables.some((v) => v.nom === b.nom)) variables.push({ nom: b.nom, repere: repere(b.nom, c.ou), chemin: de.champs });
    });
    a.pose = { forme: lue, variables };
    for (const v of variables) remplies.set(cle(v.nom, c.ou), suivre(lue, v.chemin) ?? lue);
  });

  // ─── Les photos ───
  let numero = 0;
  for (const c of corps) {
    // « pour chaque avis_lu dans lignes » : changer « avis_lu », c'est changer « lignes ».
    const boucles = new Map<string, string>();
    const noter = (v: unknown): void => {
      if (Array.isArray(v)) v.forEach(noter);
      else if (v && typeof v === 'object') {
        const o = v as Objet;
        if (o.type === 'repetition' && typeof o.variable === 'string') { const r = racine(o.liste as Valeur); if (r) boucles.set(o.variable, r); }
        Object.values(o).forEach(noter);
      }
    };
    if (c.ou) noter(c.ou.vue);
    noter(c.actions);
    const origine = (nom: string): string => { let n = nom; for (let i = 0; i < 8 && boucles.has(n); i++) n = boucles.get(n)!; return n; };
    const connue = (nom: string): FormeGardee | undefined => (typeDe(nom, c.ou) ? forme(typeDe(nom, c.ou)) ?? remplies.get(cle(nom, c.ou)) : undefined);
    // Une réponse neuve, ou une valeur venue d'ailleurs : ce n'est pas un geste de la personne, la photo se reprend après.
    const remplace = (a: Action): string | undefined =>
      (a.type === 'requete' || a.type === 'envoiFichier') && a.resultat !== undefined ? a.resultat
        : a.type === 'affectation' && !a.champs?.length && !a.position && !a.cle && !parleDe(a.valeur, a.nom) ? a.nom : undefined;
    const changees = new Map<string, FormeGardee>();
    const gardes: Envoi[] = [];
    let enSuspens = new Map<string, FormeGardee>();
    parcourir(c.actions, (a) => {
      const nom = a.type === 'affectation' ? a.nom : a.type === 'ajout' || a.type === 'retrait' ? a.liste : undefined;
      if (nom !== undefined && remplace(a) === undefined) {
        const r = origine(nom), f = connue(r);
        if (f) enSuspens.set(r, f);
      }
      if (!estEnvoiGarde(a)) return;
      for (const [r, f] of enSuspens) changees.set(r, f);
      enSuspens = new Map();
      if (changees.size > 0) gardes.push(a);
    });
    if (gardes.length === 0) continue;
    numero++;
    for (const a of gardes) a.photo = numero;
    const photo = (noms: string[]): Action => ({ type: 'photoEcran', numero, variables: noms.map((nom) => ({ nom, repere: repere(nom, c.ou), forme: changees.get(nom)! })) });
    // Après une réponse neuve, et après chaque envoi, l'écran d'avant n'est plus le même.
    const reprendre = (actions: Action[]): void => {
      for (let i = actions.length - 1; i >= 0; i--) {
        const a = actions[i]!, nom = remplace(a);
        for (const corps of sousActions(a)) reprendre(corps);
        const noms = estEnvoiGarde(a) && a !== gardes.at(-1) && a.photo !== undefined ? [...changees.keys()] : nom !== undefined && changees.has(nom) ? [nom] : [];
        if (noms.length > 0) actions.splice(i + 1, 0, { ...photo(noms), encore: true } as Action);
      }
    };
    reprendre(c.actions);
    c.actions.unshift(photo([...changees.keys()]));
  }

  const permis = new Map(envois.map((a) => { const p = { source: a.source!, ...modeleDAdresse(a) }; return [JSON.stringify(p), p] as const; }));
  return { ...application, envoisGardes: { formes, permis: [...permis.values()] } };
}

/** Une variable écrite dans l'événement ou la fonction (« variable bilan = rien »). */
function typeLocal(actions: Action[], nom: string): TypeValeur | undefined {
  let type: TypeValeur | undefined;
  parcourir(actions, (a) => { if (a.type === 'locale' && a.nom === nom) type = a.typeValeur; });
  return type;
}
