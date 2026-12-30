import { nomsDeLaRequete } from './api-externe.js';
import { expressionJs, nomJs } from '../statique/valeurs.js';
import { repereLigne, repereNom } from '../lignes-humalis.js';
import { lieuNote } from '../commun/noter.js';
import { enCommentaire } from '../commun/commentaire.js';
/**
 * « seul gerant peut faire … » et « tous les jours a 7 h : » : le code produit.
 * Une action tourne dans une transaction : un « refuser » ou une panne annule tout ce
 * qu'elle a écrit. Les e-mails et notifications partent seulement après la validation.
 */
import type { FiltreServeurRI, InstructionServeurRI, ServeurRI, TestServeurRI, ValeurServeurRI } from '../../ri/types.js';
import { porteDesLimites } from './bornes.js';
import { simplifier } from '../../analyse/elements.js';
import { schemaChamp as schemaDe } from './schema-champ.js';
import { camel, pascal } from '../web/noms.js';
import { aCompleter, codeCercles, codeCerclesDuGroupe, codeParDefaut } from './regles.js';
import { gardeAction, type ParamGroupe } from './separation.js';
import { parametresDuChemin } from '../../analyse/adresses-serveur.js';
import { codeValeursServeur } from './valeurs-serveur.js';
import { outilGeneraliste } from '../web/generaliste.js';

type Route = ServeurRI['routes'][number];
const chaine = (t: string) => JSON.stringify(t);
const fiche = (nom: string) => `f_${camel(nom)}`;

export const avecPaiements = (serveur: ServeurRI) => serveur.routes.some((r) => r.apresPaiement !== undefined);
/** Vrai si le serveur écrit tout ou rien quelque part (actions, paiements, tâches, documents, ou des calculs à tenir justes). */
// « connecte peut supprimer son compte » : les fiches de la personne changent toutes ensemble, dans une transaction.
/** Le serveur ouvre des connexions WebSocket : ses websockets, ou les salons du multijoueur. */
export const avecWebsockets = (serveur: ServeurRI) => Boolean(serveur.websockets?.length) || Boolean(serveur.salons?.length);
export const avecLogique = (serveur: ServeurRI) => avecWebsockets(serveur) || Boolean(serveur.projet) || Boolean(serveur.routeMonCompte?.supprimer) || Boolean(serveur.avantRequetes?.length) || Boolean(serveur.requetesLibres?.length) || Boolean(serveur.journauxScelles?.length) || Boolean(serveur.rolesDans) || serveur.routes.some((r) => r.apresPaiement !== undefined || r.apresCreation !== undefined || r.apresModification !== undefined || r.resumes?.length) || Boolean(serveur.taches?.length) || Boolean(serveur.documents?.length) || serveur.routes.some((r) => r.actions?.length) || serveur.donnees.some((d) => d.champs.some((c) => c.regle?.genre === 'somme' || c.regle?.genre === 'nombreDe'));
const parcourir = (liste: InstructionServeurRI[], voir: (i: InstructionServeurRI) => void): void => {
  for (const i of liste) {
    voir(i);
    if (i.type === 'si') { parcourir(i.alors, voir); parcourir(i.sinon, voir); }
    if (i.type === 'pourChaque') parcourir(i.corps, voir);
    if (i.type === 'fileAttente') parcourir(i.corps, voir);
  }
};
export function employe(serveur: ServeurRI, voir: (i: InstructionServeurRI) => boolean): boolean {
  let trouve = false;
  const blocs = [...(serveur.taches ?? []).map((t) => t.corps), ...serveur.routes.flatMap((r) => [...(r.actions ?? []).map((a) => a.corps), r.apresCreation ?? [], r.apresModification ?? [], r.apresPaiement ?? []]), ...(serveur.projet?.receveurs ?? []).map((r) => r.corps), ...(serveur.websockets ?? []).flatMap((w) => [w.arrivee, w.message, w.depart]), ...(serveur.salons ?? []).flatMap((x) => [x.rejoint, x.quitte, x.pas, ...x.evenementsServeur.map((e) => e.corps)])];
  for (const bloc of blocs) parcourir(bloc, (i) => { trouve ||= voir(i); });
  return trouve;
}

/**
 * Un tableau de données ou sa lecture (src/analyse/tableaux-serveur.ts) : les valeurs du serveur qu'il lit, puis la
 * suite de valeurs du petit programme, calculée par attendreTableauHumalis (humalis/tableaux.mjs), sans bloquer le
 * serveur. Un tableau rendu tel quel est lu en liste de fiches.
 */
function tableauDuServeur(v: Extract<ValeurServeurRI, { genre: 'tableau' }>): string {
  const contexte = { types: new Map(), champs: new Map(), calculs: new Set<string>() };
  const libres = v.libres.map((l) => `const ${nomJs(l.nom)} = ${valeur(l.valeur)}; `).join('');
  // Les fermetures des descripteurs (« (l, v) => … ») : typées « any » pour le TypeScript strict du serveur.
  const etapes = v.chaine.map((e) => `const ${nomJs(e.nom)} = ${expressionJs(e.valeur, contexte)}; `).join('')
    .replace(/\((\w+(?:, \w+)*)\) =>/g, (_, noms: string) => `(${noms.split(', ').map((n) => `${n}: any`).join(', ')}) =>`);
  const rendu = nomJs(v.chaine.at(-1)!.nom);
  return `(await (async () => { ${libres}return attendreTableauHumalis(() => { ${etapes}return ${rendu}${v.estTableau ? '.enListe()' : ''}; }); })())`;
}

/** Vrai si le serveur lit un tableau de données : humalis/tableaux.mjs est alors écrit. */
export const lisDesTableaux = (serveur: unknown): boolean => {
  const s = JSON.stringify(serveur);
  return s.includes('"estTableau":') || s.includes('"lectureTableau"');
};

/**
 * Une opération d'optimisation sur le serveur (src/analyse/optim-serveur.ts) : évalue les valeurs libres du serveur,
 * les éventuels tableaux nommés, puis appelle `optimiserHumalis` / `planifierTourneesHumalis` / … de `humalis/optim.mjs`
 * (exécutés de manière asynchrone dans la file bornée de `worker_threads` / processus enfant).
 */
function optimDuServeur(v: Extract<ValeurServeurRI, { genre: 'optim' }>): string {
  const contexte = { types: new Map(), champs: new Map(), calculs: new Set<string>(), optimAsync: true, optimDelaiDefaut: 10 };
  const typerLambdas = (code: string) =>
    code.replace(/\((\w+(?:, \w+)*)\) =>/g, (_, noms: string) => `(${noms.split(', ').map((n) => `${n}: any`).join(', ')}) =>`);
  const libres = v.libres.map((l) => `const ${nomJs(l.nom)}: any = ${valeur(l.valeur)}; `).join('');
  const appel = typerLambdas(expressionJs(v.valeur, contexte));
  if (v.chaine.length === 0) {
    return `(await (async () => { ${libres}return ${appel}; })())`;
  }
  const etapes = typerLambdas(v.chaine.map((e) => `const ${nomJs(e.nom)}: any = ${expressionJs(e.valeur, contexte)}; `).join(''));
  const nomsChaine = v.chaine.map((e) => nomJs(e.nom));
  return `(await (async () => { ${libres}const [${nomsChaine.join(', ')}] = await attendreTableauHumalis(() => { ${etapes}return [${nomsChaine.join(', ')}]; }); return ${appel}; })())`;
}

function symboliqueDuServeur(v: Extract<ValeurServeurRI, { genre: 'symbolique' }>): string {
  const contexte = { types: new Map(), champs: new Map(), calculs: new Set<string>(), symboliqueAsync: true };
  const libres = v.libres.map((l) => `const ${nomJs(l.nom)}: any = ${valeur(l.valeur)}; `).join('');
  const appel = expressionJs(v.valeur, contexte);
  if (v.libres.length === 0) return appel;
  return `(await (async () => { ${libres}return ${appel}; })())`;
}

function valeur(v: ValeurServeurRI): string {
  switch (v.genre) {
    case 'tableau': return tableauDuServeur(v);
    case 'optim': return optimDuServeur(v);
    case 'symbolique': return symboliqueDuServeur(v);
    case 'valeur': return JSON.stringify(v.valeur);
    case 'maintenant': return 'new Date().toISOString()';
    case 'aujourdhui': return 'new Date().toISOString().slice(0, 10)';
    case 'dateDecalee': return `decalerDateHumalis(${valeur(v.date)}, ${v.signe < 0 ? `-Number(${valeur(v.nombre)})` : valeur(v.nombre)}, '${v.unite}', Refus)`;
    case 'joursEntre': return `joursEntreHumalis(${valeur(v.debut)}, ${valeur(v.fin)})`;
    case 'champ': return `${fiche(v.fiche)}?.[${chaine(v.champ === 'id' ? 'id' : camel(v.champ))}]`;
    case 'libre': return `json_${v.identifiant}`;
    case 'acces': return `champApiExterne(${valeur(v.objet)}, ${chaine(v.champ)})`;
    case 'liste': return `[${v.elements.map(valeur).join(', ')}]`;
    case 'local': return `l_${camel(v.nom)}`;
    case 'utilisateur': return `moi[${chaine(camel(v.champ))}]`;
    case 'texte': return v.parties.map((p) => ('texte' in p ? chaine(p.texte) : `enTexte(${valeur(p.valeur)})`)).join(' + ') || "''";
    case 'appelCalculNatif': return `(await calculsNatifs.${nomJs(v.nom)}(${v.arguments.map(valeur).join(', ')}))`;
    case 'calcul': return `(Number(${valeur(v.gauche)}) ${v.operateur} Number(${valeur(v.droite)}))`;
    case 'fiche': return fiche(v.fiche);
    case 'objet': return `{ ${v.champs.map((c) => `${chaine(c.nom)}: ${valeur(c.valeur)}`).join(', ')} }`;
    case 'texteOp': return `operationTexteHumalis(${chaine(v.operation)}, ${valeur(v.valeur)})`;
    case 'remplacer': return `remplacerHumalis(${valeur(v.cherche)}, ${valeur(v.par)}, ${valeur(v.dans)})`;
    case 'choix': return `(${test(v.test)} ? ${valeur(v.alors)} : ${valeur(v.sinon)})`;
    case 'secours': return `secoursHumalis(${valeur(v.valeur)}, ${valeur(v.secours)})`;
    case 'table': return `tableHumalis(${JSON.stringify(v.lignes)}, ${valeur(v.cle)})`;
    case 'horodatage': return `horodatageHumalis(${chaine(v.partie)}, ${valeur(v.valeur)})`;
    case 'coupe': return `coupeHumalis(${valeur(v.valeur)}, ${v.longueur})`;
    case 'premier': return `premierHumalis(${valeur(v.liste)})`;
    case 'premiers': return `premiersHumalis(${v.nombre}, ${valeur(v.liste)})`;
    case 'compte': return `compteHumalis(${valeur(v.liste)})`;
    case 'filtre': return `listeApiExterne(Refus, ${valeur(v.liste)}).filter((json_${v.identifiant}) => ${test(v.test)})`;
    case 'filtreDonnee': return `(await s.${camel(v.donnee)}.lister({ egal: {} })).filter((${fiche(v.fiche)}) => ${test(v.test)})`;
    case 'intervalle': return `intervalleHumalis(${valeur(v.debut)}, ${valeur(v.fin)})`;
    case 'texteAvant': return `avantHumalis(${valeur(v.valeur)}, ${valeur(v.repere)})`;
    case 'element': return `elementHumalis(${valeur(v.position)}, ${valeur(v.liste)})`;
    case 'generaliste': return `${outilGeneraliste(v.operation)}(${v.arguments.map(valeur).join(', ')})`;
    case 'operationNombre': return `nombreHumalis(${chaine(v.operation)}, ${valeur(v.valeur)}${v.diviseur ? `, ${valeur(v.diviseur)}` : ''})`;
    case 'fonctionAnonyme': return `((${v.identifiants.map((i) => `json_${i}: any`).join(', ')}) => ${valeur(v.corps)})`;
    case 'listeFonction': {
      const liste = valeur(v.liste);
      const f = valeur(v.fonction);
      if (v.operation === 'cumuler') return `cumulerHumalis(${liste}, ${f}, ${valeur(v.depart!)})`;
      if (v.operation === 'trier') return `trierAvecHumalis(${liste}, ${f}${v.decroissant ? ', true' : ''})`;
      return `${v.operation}Humalis(${liste}, ${f})`;
    }
    case 'condition': return `(${test(v.test)})`;
    case 'requete': return v.champ === 'adresse' ? 'String(req.path)' : 'String(req.method)';
    case 'requeteEntete': return `String(req.get(enTexte(${valeur(v.nom)})) ?? '')`;
  }
}

const COMPARAISONS = { superieur: '>', inferieur: '<' } as const;

/** Vrai si la valeur est un nombre, quoi qu'il arrive : la comparaison s'écrit alors avec les opérateurs de JavaScript. */
const toujoursNombre = (v: ValeurServeurRI): boolean =>
  (v.genre === 'valeur' && typeof v.valeur === 'number') || v.genre === 'calcul' || v.genre === 'joursEntre' || v.genre === 'compte' || v.genre === 'operationNombre';

/** « a est superieur a b » : des nombres, des dates ou des textes (ordreHumalis). */
function ordonner(a: string, signe: string, b: string, dates: boolean, nombres: boolean): string {
  if (nombres && !dates) return `Number(${a}) ${signe} Number(${b})`;
  return `ordreHumalis(${a}, ${b}${dates ? ', true' : ''}) ${signe} 0`;
}

/** Les instructions changent ou suppriment la fiche nommée, à n'importe quelle profondeur. */
function ecritSur(liste: InstructionServeurRI[], variable: string): boolean {
  return liste.some((i) =>
    ((i.type === 'changer' || i.type === 'supprimer') && i.fiche === variable) ||
    (i.type === 'si' && (ecritSur(i.alors, variable) || ecritSur(i.sinon, variable))) ||
    (i.type === 'pourChaque' && ('liste' in i || i.variable !== variable) && ecritSur(i.corps, variable)),
  );
}

/** Les données rangées dans une table existante, pendant l'écriture d'un serveur : leurs filtres et leurs calculs se font dans la base. */
let enTable: ReadonlySet<string> = new Set();
export function pourLesTables<T>(serveur: ServeurRI, ecrire: () => T): T {
  const avant = enTable;
  enTable = new Set(serveur.donnees.filter((d) => d.table).map((d) => d.nom));
  try { return ecrire(); } finally { enTable = avant; }
}
/** Les filtres que la base fait aussi : le serveur les refait sur ce qu'elle rend, la réponse est donc la même partout. */
const conditionsDeLaBase = (filtres: FiltreServeurRI[]): string =>
  `[${filtres.map((f) => `{ champ: ${chaine(f.champ === 'id' ? 'id' : camel(f.champ))}, operateur: ${chaine(f.operateur)}, valeur: ${valeur(f.valeur)} }`).join(', ')}]`;

/** La lecture filtrée : les égalités sont faites par la base, le reste ensuite. L'identifiant n'est pas dans le JSON de la base. */
function lecture(source: string, donnee: string, filtres: FiltreServeurRI[], egalEnPlus: string[], retenir = false): string {
  const parBase = filtres.filter((f) => f.operateur === 'egal' && f.champ !== 'id');
  const apres = filtres.filter((f) => !parBase.includes(f));
  const egal = [...parBase.map((f) => `${chaine(camel(f.champ))}: ${valeur(f.valeur)}`), ...egalEnPlus];
  const base = `(await ${source}.${camel(donnee)}.lister({ egal: { ${egal.join(', ')} } as Record<string, string | number | boolean>${retenir ? ', retenir: true' : ''}${enTable.has(donnee) && apres.length ? `, conditions: ${conditionsDeLaBase(apres)}` : ''} }${enTable.has(donnee) && apres.length ? ' as Filtres' : ''}))`;
  if (apres.length === 0) return base;
  const conditions = apres.map((f) => {
    const a = `ligne[${chaine(f.champ === 'id' ? 'id' : camel(f.champ))}]`;
    const b = valeur(f.valeur);
    if (f.decimal && (f.operateur === 'different' || f.operateur === 'inferieur' || f.operateur === 'superieur')) {
      const signe = f.operateur === 'different' ? '!==' : COMPARAISONS[f.operateur];
      return `comparerDecimauxHumalis(decimalDuServeurHumalis(${a}), ${b}) ${signe} 0`;
    }
    switch (f.operateur) {
      case 'egal': return `egalHumalis(${a}, ${b})`;
      case 'different': return `!egalHumalis(${a}, ${b})`;
      case 'contient': return `contient(${a}, ${b})`;
      case 'commencePar': return `enTexte(${a}).startsWith(enTexte(${b}))`;
      case 'finitPar': return `enTexte(${a}).endsWith(enTexte(${b}))`;
      default: return ordonner(a, COMPARAISONS[f.operateur], b, f.dates === true, toujoursNombre(f.valeur));
    }
  });
  return `${base}.filter((ligne) => ${conditions.join(' && ')})`;
}


function test(t: TestServeurRI): string {
  if (t.genre === 'combinaison') return `(${test(t.gauche)} ${t.operateur === 'et' ? '&&' : '||'} ${test(t.droite)})`;
  const a = valeur(t.gauche);
  const b = t.droite ? valeur(t.droite) : 'undefined';
  const ordre = (signe: string) => ordonner(a, signe, b, t.dates === true, toujoursNombre(t.gauche) || (t.droite !== undefined && toujoursNombre(t.droite)));
  const brut: Record<string, string> = {
    egal: `egalHumalis(${a}, ${b})`,
    different: `!egalHumalis(${a}, ${b})`,
    inferieur: ordre('<'),
    superieur: ordre('>'),
    inferieurOuEgal: ordre('<='),
    superieurOuEgal: ordre('>='),
    vide: `estVide(${a})`,
    vrai: `${a} === true`,
    faux: `${a} === false`,
    rien: `(${a} === undefined || ${a} === null)`,
    contient: `contient(${a}, ${b})`,
    commencePar: `enTexte(${a}).startsWith(enTexte(${b}))`,
    finitPar: `enTexte(${a}).endsWith(enTexte(${b}))`,
    dans: `contient(${b}, ${a})`,
  };
  return t.negation ? `!(${brut[t.operateur]})` : `(${brut[t.operateur]})`;
}

/** La ligne qui prépare l'envoi : les textes sont lus tout de suite, l'envoi part après la transaction. */
function destinataires(i: Pick<Extract<InstructionServeurRI, { type: 'notification' }>, 'a'>): string {
  if (i.a.genre === 'compte') return `const compte = enTexte(${valeur(i.a.valeur)}); const notifier = (n: typeof envoi) => notifications.aUnCompte(compte, n);`;
  const groupe = i.a.groupe ? `{ champ: ${chaine(camel(i.a.groupe.champ))}, valeur: ${fiche(i.a.groupe.fiche)}[${chaine(camel(i.a.groupe.champ))}] }` : 'undefined';
  return `const groupe = ${groupe}; const notifier = (n: typeof envoi) => notifications.aDesRoles(${JSON.stringify(i.a.roles)}, n, groupe);`;
}

/** L'adresse de chaque page du projet (« /probleme/:id »), le temps d'écrire son serveur. */
let chemins = new Map<string, string>();
export function avecChemins<T>(lus: Map<string, string> | undefined, faire: () => T): T {
  const avant = chemins;
  chemins = lus ?? new Map();
  try { return faire(); } finally { chemins = avant; }
}

/** « et lien vers "probleme" avec id … » : une valeur que l'adresse attend y prend sa place, les autres sont des filtres. */
function lienDeNotification({ page, valeurs }: NonNullable<Extract<InstructionServeurRI, { type: 'notification' }>['lien']>): string {
  const reste = new Map(valeurs.map((v) => [camel(v.nom), v]));
  const encode = (v: ValeurServeurRI) => `encodeURIComponent(enTexte(${valeur(v)}))`;
  const morceaux: string[] = [];
  let fixe = '';
  const poser = (code: string) => { if (fixe) morceaux.push(chaine(fixe)); fixe = ''; morceaux.push(code); };
  for (const m of (chemins.get(page) ?? `/${page}`).split('/').filter(Boolean)) {
    fixe += '/';
    const donnee = m.startsWith(':') ? reste.get(m.slice(1)) : undefined;
    if (donnee) { reste.delete(m.slice(1)); poser(encode(donnee.valeur)); } else fixe += m;
  }
  [...reste.values()].forEach((v, i) => { fixe += `${i ? '&' : '?'}${encodeURIComponent(v.nom)}=`; poser(encode(v.valeur)); });
  if (fixe || !morceaux.length) morceaux.push(chaine(fixe || '/'));
  return morceaux.join(' + ');
}

/** Les textes d'une notification, ses boutons (« et boutons "Accepter" et "Refuser" ») et son lien. */
const contenuNotification = (n: Extract<InstructionServeurRI, { type: 'notification' }>): string =>
  `{ titre: ${valeur(n.titre)}, texte: ${valeur(n.texte)}${n.boutons?.length ? `, boutons: ${JSON.stringify(n.boutons)}` : ''}${n.lien ? `, lien: ${lienDeNotification(n.lien)}` : ''} }`;

/** Après une création : la fiche créée, puis les notifications ; un échec n'annule pas la création. */
export function codeNotificationsCreation(route: Route): string {
  const nom = fiche(route.donnee);
  return (route.notifications ?? [])
    .map((n) => `          {
            const ${nom} = cree as Record<string, unknown>;
            const envoi = ${contenuNotification(n)};
            ${destinataires(n)}
            void notifier(envoi).catch((erreur: unknown) => console.error('Une notification n\\'est pas partie :', erreur instanceof Error ? erreur.message : erreur));
          }`)
    .join('\n');
}

export const avecNotifications = (serveur: ServeurRI) => Boolean(serveur.activeNotifications) || Boolean(serveur.projet?.notifiePar?.length) || serveur.routes.some((r) => r.notifications?.length) || employe(serveur, (i) => (i.type === 'notification' && i.relais === undefined) || i.type === 'activite');

/** Les routes des appareils, dans extendRoutes. */
export const ROUTES_APPAREILS = `      const routeAppareils = express.Router();
      routeAppareils.get('/cle', (_req, res) => {
        res.json({ cle: process.env.HUMALIS_VAPID_PUBLIQUE ?? null });
      });
      routeAppareils.post('/', ...acces.connecte, csrfMiddleware, notifications.inscrire);
      app.use('/auth/appareils', routeAppareils);
      // Le jeton d'une activité en direct de l'iPhone : « mettre a jour activite » la fait changer, application fermée.
      const routeActivites = express.Router();
      routeActivites.post('/', ...acces.connecte, csrfMiddleware, notifications.inscrireActivite);
      app.use('/auth/activites', routeActivites);
`;

/** src/humalis/notifications.ts */
export const NOTIFICATIONS = String.raw`import { createPrivateKey, sign } from 'node:crypto';
import { connect } from 'node:http2';
import type { UsersStore } from '@astratra/saas-kit';
import type { RequestHandler } from 'express';
import { sendWebPush, type WebPushSubscription } from '@astratra/notify';
import type { MagasinRenouvellements } from './renouvellements.js';
import type { Enregistrement, Stockage } from './stockage.js';

/**
 * Un appareil part avec la session qui l'a inscrit, par toutes les portes : sortie, « se déconnecter partout », mot de passe changé, jeton
 * volé rejoué, compte retiré. Sans cela, le téléphone d'une personne partie recevait encore ses notifications.
 */
export function sessionsAvecAppareils(magasin: MagasinRenouvellements, appareils: Stockage): MagasinRenouvellements {
  const oublier = async (egal: Record<string, string>): Promise<void> => {
    for (const appareil of await appareils.lister({ egal })) await appareils.supprimer(appareil.id);
  };
  return {
    ...magasin,
    async revokeFamily(famille, quand) {
      await magasin.revokeFamily(famille, quand);
      await oublier({ session: famille });
    },
    async revokeAllForUser(compte, quand) {
      await magasin.revokeAllForUser(compte, quand);
      await oublier({ compte });
    },
  };
}

/** La session d'un jeton d'accès que ce serveur vient de signer (sa famille de renouvellement). */
const sessionDuJeton = (jeton: unknown): string | undefined => {
  try {
    const lue = (JSON.parse(Buffer.from(String(jeton).split('.')[1] ?? '', 'base64url').toString()) as { rfid?: unknown }).rfid;
    return typeof lue === 'string' ? lue : undefined;
  } catch {
    return undefined;
  }
};
const sessionDe = (req: unknown): string | undefined => {
  const lue = (req as { user?: { rfid?: unknown } }).user?.rfid;
  return typeof lue === 'string' ? lue : undefined;
};

/**
 * Produit par Humalis : les notifications web (VAPID), Apple (APNs) et Android (Firebase). Les clés viennent de
 * l'environnement ; sans elles, rien ne part et le serveur le dit dans son journal.
 */
export interface Notification {
  titre: string;
  texte: string;
  /** « et boutons "Accepter" et "Refuser" » : la personne répond sans ouvrir l'application (trois au plus). */
  boutons?: string[];
  /** « et lien vers "probleme" avec id … » : l'adresse de la page que son toucher ouvre. */
  lien?: string;
}

/** La catégorie Apple d'une notification à boutons : l'application déclare la même, avec un bouton par texte. */
const categorie = (boutons: string[]) => 'humalis.boutons.' + boutons.join('|');

/** Une adresse d'abonnement ne peut viser que les services de notification connus : sinon, n'importe qui ferait appeler n'importe quelle adresse au serveur. */
const HOTES_CONNUS = ['fcm.googleapis.com', 'web.push.apple.com', 'push.services.mozilla.com', 'notify.windows.com'];
const permis = (adresse: string) => {
  try {
    const url = new URL(adresse);
    const hotes = [...HOTES_CONNUS, ...(process.env.HUMALIS_PUSH_HOTES ?? '').split(',').filter(Boolean)];
    return url.protocol === 'https:' && hotes.some((h) => url.hostname === h || url.hostname.endsWith('.' + h));
  } catch {
    return false;
  }
};

const JETON = /^[0-9a-fA-F]{32,200}$/;

let jetonApple: { valeur: string; depuis: number } | undefined;
function jetonAPNs(): string | null {
  const { HUMALIS_APNS_CLE: cle, HUMALIS_APNS_CLE_ID: id, HUMALIS_APNS_EQUIPE: equipe } = process.env;
  if (!cle || !id || !equipe) return null;
  const maintenant = Math.floor(Date.now() / 1000);
  // Apple refuse un jeton renouvelé trop souvent : il sert cinquante minutes.
  if (jetonApple && maintenant - jetonApple.depuis < 3000) return jetonApple.valeur;
  const base = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const corps = base({ alg: 'ES256', kid: id }) + '.' + base({ iss: equipe, iat: maintenant });
  const signature = sign('sha256', Buffer.from(corps), { key: createPrivateKey(cle.replace(/\\n/g, '\n')), dsaEncoding: 'ieee-p1363' }).toString('base64url');
  jetonApple = { valeur: corps + '.' + signature, depuis: maintenant };
  return jetonApple.valeur;
}

function envoyerApple(jeton: string, n: Notification, compte: string): Promise<number> {
  const boutons = n.boutons?.slice(0, 3);
  const aps = { alert: { title: n.titre, body: n.texte }, ...(boutons?.length ? { category: categorie(boutons) } : {}) };
  // Le compte, toujours : une autre personne, sur le même appareil, ne la voit pas dans l'application et n'ouvre pas son lien.
  return envoyerAPNs(jeton, 'alert', { aps, ...(boutons?.length ? { boutons } : {}), compte, ...(n.lien ? { lien: n.lien } : {}) });
}

/**
 * La mise à jour d'une activité en direct (Live Activity) : son jeton à elle, le type « liveactivity » et le sujet
 * « <identifiant>.push-type.liveactivity ». L'application relit l'activité à la réception (content-state.maj).
 */
function envoyerActiviteApple(jeton: string, nom: string): Promise<number> {
  const maintenant = Math.floor(Date.now() / 1000);
  return envoyerAPNs(jeton, 'liveactivity', { aps: { timestamp: maintenant, event: 'update', 'content-state': { maj: maintenant } }, activite: nom });
}

/** Le service dit que cet appareil-là ne recevra plus rien (application retirée, autre projet) : on l'oublie. */
const APPAREIL_PERDU = 410;

function envoyerAPNs(jeton: string, genre: 'alert' | 'liveactivity', corps: object): Promise<number> {
  return new Promise((ok, echec) => {
    const autorisation = jetonAPNs();
    const sujet = process.env.HUMALIS_APNS_SUJET;
    if (!autorisation || !sujet) {
      console.warn('Notification Apple non envoyée : HUMALIS_APNS_CLE, HUMALIS_APNS_CLE_ID, HUMALIS_APNS_EQUIPE et HUMALIS_APNS_SUJET ne sont pas réglées.');
      ok(0);
      return;
    }
    const client = connect('https://' + (process.env.HUMALIS_APNS_HOTE || 'api.push.apple.com'));
    client.on('error', echec);
    const requete = client.request({ ':method': 'POST', ':path': '/3/device/' + jeton, authorization: 'bearer ' + autorisation, 'apns-topic': genre === 'liveactivity' ? sujet + '.push-type.liveactivity' : sujet, 'apns-push-type': genre, 'apns-priority': '10', 'content-type': 'application/json' });
    let statut = 0;
    requete.on('response', (entetes) => { statut = Number(entetes[':status']); });
    requete.on('error', echec);
    let recu = '';
    requete.setEncoding('utf8');
    requete.on('data', (morceau: string) => { if (recu.length < 4096) recu += morceau; });
    // Seul 410 dit que CET appareil est perdu. BadDeviceToken (mauvais hôte : essai ou production) et DeviceTokenNotForTopic
    // (mauvais sujet) viennent aussi d'un mauvais réglage, pour tous les appareils à la fois : aucun n'est effacé.
    requete.on('end', () => {
      client.close();
      const raison = /"reason"\s*:\s*"([A-Za-z]{1,60})"/.exec(recu)?.[1];
      if (statut !== 200 && statut !== APPAREIL_PERDU) console.error('Apple a refusé une notification (' + statut + (raison ? ', ' + raison : '') + ') : vérifiez les réglages HUMALIS_APNS_*.');
      ok(statut);
    });
    requete.end(JSON.stringify(corps));
  });
}

/** Un téléphone Android chez Firebase : l'identifiant de l'installation (22 signes), ou l'ancien jeton d'une application pas encore mise à jour. */
const JETON_ANDROID = /^[A-Za-z0-9_:-]{20,4096}$/;
const INSTALLATION_ANDROID = /^[A-Za-z0-9_-]{22}$/;

let jetonFirebase: { valeur: string; jusqua: number } | undefined;
/** Le compte de service de Firebase (HUMALIS_FCM_COMPTE : son fichier JSON, tel quel ou en base 64). */
function compteFirebase(): { client_email: string; private_key: string; project_id: string; token_uri?: string } | null {
  const brut = process.env.HUMALIS_FCM_COMPTE;
  if (!brut) return null;
  try {
    const texte = brut.trim().startsWith('{') ? brut : Buffer.from(brut, 'base64').toString('utf8');
    const lu = JSON.parse(texte) as { client_email?: unknown; private_key?: unknown; project_id?: unknown; token_uri?: unknown };
    if (typeof lu.client_email !== 'string' || typeof lu.private_key !== 'string' || typeof lu.project_id !== 'string') return null;
    return { client_email: lu.client_email, private_key: lu.private_key, project_id: lu.project_id, ...(typeof lu.token_uri === 'string' ? { token_uri: lu.token_uri } : {}) };
  } catch {
    return null;
  }
}

/** Un jeton d'accès de Google, signé avec la clé du compte de service ; il sert cinquante minutes. */
async function accesFirebase(compte: NonNullable<ReturnType<typeof compteFirebase>>): Promise<string> {
  const maintenant = Math.floor(Date.now() / 1000);
  if (jetonFirebase && jetonFirebase.jusqua > maintenant + 60) return jetonFirebase.valeur;
  const adresse = compte.token_uri ?? 'https://oauth2.googleapis.com/token';
  const base = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const corps = base({ alg: 'RS256', typ: 'JWT' }) + '.' + base({ iss: compte.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud: adresse, iat: maintenant, exp: maintenant + 3600 });
  const signature = sign('sha256', Buffer.from(corps), createPrivateKey(compte.private_key.replace(/\\n/g, '\n'))).toString('base64url');
  const reponse = await fetch(adresse, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: corps + '.' + signature }) });
  const lu = (await reponse.json()) as { access_token?: string; expires_in?: number };
  if (!reponse.ok || !lu.access_token) throw new Error('Firebase a refusé le compte de service (' + reponse.status + ')');
  jetonFirebase = { valeur: lu.access_token, jusqua: maintenant + (lu.expires_in ?? 3600) };
  return lu.access_token;
}

/**
 * Un message à un téléphone Android. Une notification simple est montrée par le système ; une notification à
 * boutons, ou la mise à jour d'une activité, part en message de données : l'application la construit elle-même.
 */
async function envoyerAndroid(jeton: string, n: Notification, compte: string): Promise<number> {
  const boutons = n.boutons?.slice(0, 3);
  const pour = { compte, ...(n.lien ? { lien: n.lien } : {}) };
  const message = boutons?.length
    ? { data: { humalis: 'notification', titre: n.titre, texte: n.texte, boutons: JSON.stringify(boutons), ...pour } }
    : { notification: { title: n.titre, body: n.texte }, data: pour };
  return envoyerFCM(jeton, message);
}

const envoyerActiviteAndroid = (jeton: string, nom: string) => envoyerFCM(jeton, { data: { humalis: 'activite', nom } });

async function envoyerFCM(jeton: string, contenu: object): Promise<number> {
  const compte = compteFirebase();
  if (!compte) {
    console.warn('Notification Android non envoyée : HUMALIS_FCM_COMPTE (le compte de service de Firebase) n\'est pas réglée.');
    return 0;
  }
  const hote = process.env.HUMALIS_FCM_ADRESSE ?? 'https://fcm.googleapis.com';
  const reponse = await fetch(hote + '/v1/projects/' + encodeURIComponent(compte.project_id) + '/messages:send', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + (await accesFirebase(compte)), 'content-type': 'application/json' },
    body: JSON.stringify({ message: { ...(INSTALLATION_ANDROID.test(jeton) ? { fid: jeton } : { token: jeton }), ...contenu, android: { priority: 'high' } } }),
  });
  if (reponse.ok) return reponse.status;
  // Un 404 ou un 400 sans ce code, ou SENDER_ID_MISMATCH, est un mauvais réglage ou un message refusé : il ne doit pas effacer les téléphones de tout le monde.
  const recu = (await reponse.json().catch(() => null)) as { error?: { details?: { errorCode?: unknown }[] } } | null;
  const code = Array.isArray(recu?.error?.details) ? recu.error.details.map((d) => d?.errorCode).find((c) => typeof c === 'string') : undefined;
  if (code === 'UNREGISTERED') return APPAREIL_PERDU;
  console.error('Firebase a refusé une notification : ' + reponse.status + (code ? ' ' + String(code) : ''));
  return reponse.status;
}

/** Un champ de fiche écrit dans le texte d'une notification (« {alerte.texte} ») : rien plutôt que « undefined », une liste en « a, b » (comme dans humalis/logique.ts). */
export const enTexte = (valeur: unknown): string => (valeur === null || valeur === undefined ? '' : Array.isArray(valeur) ? valeur.map((v) => (v === null || v === undefined ? '' : String(v))).filter(Boolean).join(', ') : String(valeur));

/**
 * Un compte garde au plus ce nombre d'appareils (HUMALIS_APPAREILS_MAX, vingt par défaut) : au-delà, le plus ancien cède
 * sa place. Sans plafond, un seul compte en inscrivait des milliers, et chaque notification ouvrait autant de connexions
 * sortantes, toutes en même temps.
 */
const APPAREILS_MAX = ((n) => (Number.isSafeInteger(n) && n >= 1 ? n : 20))(Number(process.env.HUMALIS_APPAREILS_MAX));
/** Les envois vers les services de notification partent par petits lots, quel que soit le nombre de destinataires. */
const ENVOIS_ENSEMBLE = 8;
let envoisEnCours = 0;
const envoisEnAttente: (() => void)[] = [];
async function aSonTour<T>(envoyer: () => Promise<T>): Promise<T> {
  // Une place libérée passe directement au suivant de la file : jamais plus de ENVOIS_ENSEMBLE envois à la fois.
  if (envoisEnCours >= ENVOIS_ENSEMBLE) await new Promise<void>((place) => envoisEnAttente.push(place));
  else envoisEnCours++;
  try {
    return await envoyer();
  } finally {
    const suivant = envoisEnAttente.shift();
    if (suivant) suivant();
    else envoisEnCours--;
  }
}

export function creerNotifications({ usersStore, appareils }: { usersStore: UsersStore; appareils: Stockage }) {
  /** Les appareils d'un compte, du plus ancien au plus récent ; ceux d'avant le plafond n'ont pas de date : les plus anciens. */
  const appareilsDe = async (compte: string): Promise<Enregistrement[]> =>
    (await appareils.lister({ egal: { compte } })).map((appareil, rang) => ({ appareil, rang })).sort((a, b) => Number(a.appareil.le ?? 0) - Number(b.appareil.le ?? 0) || a.rang - b.rang).map(({ appareil }) => appareil);
  /** Après une inscription : au-delà du plafond, les plus anciens appareils du compte sont oubliés. */
  const garderLesDerniers = async (compte: string): Promise<void> => {
    const tous = await appareilsDe(compte);
    for (const ancien of tous.slice(0, Math.max(0, tous.length - APPAREILS_MAX))) await appareils.supprimer(ancien.id);
  };

  const envoyerA = (appareil: Enregistrement, n: Notification): Promise<void> => aSonTour(async () => {
    try {
      if (appareil.genre === 'apple') {
        const statut = await envoyerApple(String(appareil.cle), n, String(appareil.compte));
        if (statut === APPAREIL_PERDU) await appareils.supprimer(appareil.id);
        return;
      }
      if (appareil.genre === 'android') {
        const statut = await envoyerAndroid(String(appareil.cle), n, String(appareil.compte));
        if (statut === APPAREIL_PERDU) await appareils.supprimer(appareil.id);
        return;
      }
      const { HUMALIS_VAPID_PUBLIQUE: publique, HUMALIS_VAPID_PRIVEE: privee, HUMALIS_VAPID_SUJET: sujet } = process.env;
      if (!publique || !privee || !sujet) {
        console.warn('Notification web non envoyée : HUMALIS_VAPID_PUBLIQUE, HUMALIS_VAPID_PRIVEE et HUMALIS_VAPID_SUJET ne sont pas réglées.');
        return;
      }
      // Web Push de @astratra/notify : délai de 30 s, réponse plafonnée, aucune redirection suivie, et seulement vers un
      // service de notification connu (plus HUMALIS_PUSH_HOTES).
      await sendWebPush(appareil.abonnement as WebPushSubscription, JSON.stringify(n), { vapid: { subject: sujet, publicKey: publique, privateKey: privee }, ttl: 86400, extraHosts: (process.env.HUMALIS_PUSH_HOTES ?? '').split(',').filter(Boolean) });
    } catch (erreur) {
      // L'appareil s'est désabonné : on l'oublie.
      const statut = (erreur as { statusCode?: number }).statusCode;
      if (statut === 404 || statut === 410) await appareils.supprimer(appareil.id);
      else console.error('Une notification n\'est pas partie :', erreur instanceof Error ? erreur.message : erreur);
    }
  });

  const aUnCompte = async (compte: string, n: Notification): Promise<void> => {
    await Promise.all((await appareilsDe(compte)).slice(-APPAREILS_MAX).map((a) => envoyerA(a, n)));
  };

  /** Les comptes de ces rôles ; avec un groupe, seulement ceux de ce groupe. */
  const comptesDesRoles = async (roles: string[], groupe?: { champ: string; valeur: unknown }): Promise<string[]> => {
    const ids: string[] = [];
    for (const role of roles) {
      const comptes = await usersStore.list({ role, limit: 1000 });
      for (const c of groupe ? comptes.filter((c) => (c as Record<string, unknown>)[groupe.champ] === groupe.valeur) : comptes) ids.push(String(c.id));
    }
    return ids;
  };

  /** « mettre a jour activite » : le jeton de l'activité sur l'iPhone, un message de données sur Android. */
  const activiteAUnCompte = async (compte: string, nom: string): Promise<void> => {
    await Promise.all((await appareilsDe(compte)).slice(-APPAREILS_MAX).map((a) => aSonTour(async () => {
      try {
        if (a.genre === 'activite' && a.nom === nom) {
          const statut = await envoyerActiviteApple(String(a.cle), nom);
          // L'activité est terminée sur l'iPhone : son jeton ne sert plus.
          if (statut === APPAREIL_PERDU) await appareils.supprimer(a.id);
        } else if (a.genre === 'android') {
          const statut = await envoyerActiviteAndroid(String(a.cle), nom);
          if (statut === APPAREIL_PERDU) await appareils.supprimer(a.id);
        }
      } catch (erreur) {
        console.error('Une activité en direct n\'a pas été mise à jour :', erreur instanceof Error ? erreur.message : erreur);
      }
    })));
  };

  return {
    aUnCompte,
    activiteAUnCompte,
    async activiteADesRoles(roles: string[], nom: string, groupe?: { champ: string; valeur: unknown }): Promise<void> {
      await Promise.all((await comptesDesRoles(roles, groupe)).map((c) => activiteAUnCompte(c, nom)));
    },

    /** POST /auth/activites : { nom, apple: jeton } ; avec « fin: true », le jeton est oublié. */
    inscrireActivite: (async (req, res, next) => {
      try {
        const compte = String((req as unknown as { user: { id: unknown } }).user.id);
        const corps = (req.body ?? {}) as { nom?: unknown; apple?: unknown; fin?: unknown };
        if (typeof corps.nom !== 'string' || corps.nom.length > 200 || typeof corps.apple !== 'string' || !JETON.test(corps.apple)) {
          res.status(400).json({ erreur: "cette activité n'est pas valable" });
          return;
        }
        for (const ancien of await appareils.lister({ egal: { cle: corps.apple } })) await appareils.supprimer(ancien.id);
        if (corps.fin !== true) {
          await appareils.creer({ genre: 'activite', cle: corps.apple, nom: corps.nom, compte, le: Date.now(), ...(sessionDe(req) ? { session: sessionDe(req) } : {}) });
          await garderLesDerniers(compte);
        }
        res.status(corps.fin === true ? 200 : 201).json({ inscrit: corps.fin !== true });
      } catch (erreur) {
        next(erreur);
      }
    }) as RequestHandler,
    /** Tous les comptes de ces rôles ; avec un groupe, seulement ceux de ce groupe. */
    async aDesRoles(roles: string[], n: Notification, groupe?: { champ: string; valeur: unknown }): Promise<void> {
      await Promise.all((await comptesDesRoles(roles, groupe)).map((c) => aUnCompte(c, n)));
    },

    /**
     * Le mot de passe change : toutes les sessions se ferment, et leurs appareils avec elles, sauf celui d'où la personne le change.
     * Rend ce qui l'inscrit de nouveau, avec sa nouvelle session.
     */
    async garderCetAppareil(req: unknown, compte: string): Promise<(reponse: object) => Promise<void>> {
      const session = sessionDe(req);
      const miens = session ? await appareils.lister({ egal: { compte, session } }) : [];
      return async (reponse) => {
        const neuve = sessionDuJeton((reponse as { token?: unknown }).token);
        for (const { id: _ancien, ...appareil } of miens) await appareils.creer({ ...appareil, ...(neuve ? { session: neuve } : {}) });
      };
    },

    /** POST /auth/appareils : { web: abonnement }, { apple: jeton } ou { android: jeton }. Un appareil n'appartient qu'à un compte. */
    inscrire: (async (req, res, next) => {
      try {
        const compte = String((req as unknown as { user: { id: unknown } }).user.id);
        const corps = (req.body ?? {}) as { web?: { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } }; apple?: unknown; android?: unknown };
        let fiche: Record<string, unknown>;
        if (typeof corps.apple === 'string' && JETON.test(corps.apple)) {
          fiche = { genre: 'apple', cle: corps.apple };
        } else if (typeof corps.android === 'string' && JETON_ANDROID.test(corps.android)) {
          fiche = { genre: 'android', cle: corps.android };
        } else if (corps.web && typeof corps.web.endpoint === 'string' && permis(corps.web.endpoint) && typeof corps.web.keys?.p256dh === 'string' && typeof corps.web.keys?.auth === 'string') {
          fiche = { genre: 'web', cle: corps.web.endpoint, abonnement: { endpoint: corps.web.endpoint, keys: { p256dh: corps.web.keys.p256dh, auth: corps.web.keys.auth } } };
        } else {
          res.status(400).json({ erreur: "cet appareil n'est pas valable" });
          return;
        }
        for (const ancien of await appareils.lister({ egal: { cle: fiche.cle as string } })) await appareils.supprimer(ancien.id);
        await appareils.creer({ ...fiche, compte, le: Date.now(), ...(sessionDe(req) ? { session: sessionDe(req) } : {}) });
        await garderLesDerniers(compte);
        res.status(201).json({ inscrit: true });
      } catch (erreur) {
        next(erreur);
      }
    }) as RequestHandler,
  };
}
`;

class Ecriture {
  /**
   * personne : vrai dans une action lancée par quelqu'un (« req » existe) ; ses calculs ne lisent alors que ce
   * qu'elle pourrait lire. Sans personne (paiement, tâche), ils restent dans le groupe de la fiche créée.
   */
  constructor(private readonly serveur: ServeurRI, private readonly groupeImpose?: { champ: string; variable: string; cle?: string }, private readonly personne = false, private readonly annonce?: string, private readonly avecRequete = personne) {}

  private groupeDe(donnee: string, variable: string): string {
    const par = this.serveur.donnees.find((d) => d.nom === donnee)?.par;
    return par ? `, ${variable}[${chaine(camel(par))}]` : '';
  }

  /** Une action sur une fiche séparée ne parcourt que son groupe. */
  private egalDuGroupe(donnee: string): string[] {
    const par = this.serveur.donnees.find((d) => d.nom === donnee)?.par;
    return par && this.groupeImpose?.champ === par ? [`${chaine(camel(par))}: ${this.groupeImpose.variable}[${chaine(this.groupeImpose.cle ?? camel(par))}]`] : [] as string[];
  }

  /**
   * Ce que le serveur écrit lui-même (« changer », « creer » dans une action, une tâche, un message reçu) garde les
   * limites du champ, comme une écriture venue d'une page : « entre 0 et 500 », « entier », « de 1 a 10 caracteres »,
   * « parmi … », et les limites par défaut. Sans cela, un montant négatif envoyé à une action faisait monter un champ
   * au-dessus de son plafond. Un refus annule toute l'action.
   */
  private limites(donnee: string, champ: string, valeur: string): string {
    const cible = this.serveur.donnees.find((d) => d.nom === donnee)?.champs.find((c) => c.nom === champ);
    if (!cible || !porteDesLimites(cible.type)) return '';
    return `garderLimites(${chaine(cible.nom)}, ${valeur}${cible.bornes ? `, ${JSON.stringify(cible.bornes)}` : ''});`;
  }

  lignes(liste: InstructionServeurRI[], retrait: string): string {
    return liste.map((i) => this.instruction(i, retrait)).join('\n');
  }

  /** Le repère de la ligne Humalis devant le code de l'instruction (voir lignes-humalis.ts). */
  private instruction(i: InstructionServeurRI, r: string): string {
    const code = this.instructionSansLigne(i, r);
    const repere = repereLigne(i.ligne);
    if (!repere) return code;
    // Chaque ligne de l'instruction écrite à son retrait (pas celles des instructions qu'elle contient, qui ont les leurs).
    return code.split('\n').map((ligne) => (ligne.startsWith(r) && ligne[r.length] !== ' ' && !ligne.slice(r.length).startsWith('/*@') ? r + repere + ligne.slice(r.length) : ligne)).join('\n');
  }

  /** Les morceaux d'une question : le texte du programme ({ t }), chaque valeur insérée lue comme une donnée ({ d }). */
  private morceauxQuestion(v: ValeurServeurRI): string {
    if (v.genre === 'texte') return `[${v.parties.map((p) => ('texte' in p ? `{ t: ${chaine(p.texte)} }` : `{ d: enTexte(${valeur(p.valeur)}) }`)).join(', ')}]`;
    return `[{ t: enTexte(${valeur(v)}) }]`;
  }

  /** La requête de la personne quand il y en a une (son plafond de questions), sinon rien (le serveur). */
  private requete(): string {
    return this.avecRequete ? 'req' : 'undefined';
  }

  private instructionSansLigne(i: InstructionServeurRI, r: string): string {
    switch (i.type) {
      // Les outils IA : la réponse entière, vérifiée par le module IA ; un échec est un refus (rien n'est rangé).
      case 'demandeIa': {
        const demande = `{ ${i.ia !== undefined ? `ia: ${chaine(i.ia)}, ` : ''}question: ${this.morceauxQuestion(i.question)}${i.comme !== undefined ? `, comme: ${chaine(i.comme)}` : ''}${i.image ? `, image: enTexte(${valeur(i.image)})` : ''} }`;
        const appel = `await demanderIaHumalis(${demande}, ${this.requete()})`;
        if (i.sortie === 'fiche') return `${r}const ${repereNom(i.variable)}${fiche(i.variable)} = (${appel}) as Record<string, unknown>;`;
        if (i.sortie === 'libre') return `${r}const ${repereNom(i.variable)}json_${i.identifiant} = ${appel};`;
        return `${r}const ${repereNom(i.variable)}l_${camel(i.variable)}: unknown = ${appel};`;
      }
      case 'demandeAgent':
        return `${r}const ${repereNom(i.variable)}l_${camel(i.variable)}: unknown = await demanderAgentHumalis(${chaine(i.agent)}, ${this.morceauxQuestion(i.question)});`;
      case 'classerIa':
        return `${r}const ${repereNom(i.variable)}l_${camel(i.variable)}: unknown = await classerIaHumalis(enTexte(${valeur(i.valeur)}), ${JSON.stringify(i.etiquettes)}, ${this.requete()});`;
      // « transcrire memo.audio dans dit » : le service réglé dans le .env ; un échec est un refus, rien n'est rangé.
      case 'transcription':
        return `${r}const ${repereNom(i.variable)}l_${camel(i.variable)}: unknown = await transcrireHumalis(${valeur(i.audio)});`;
      case 'enregistrerImage':
        return `${r}await visionEnregistrerHumalis(${valeur(i.image)}, enTexte(${valeur(i.chemin)}));`;
      case 'etalonnerCamera':
        return `${r}const ${repereNom(i.variable)}l_${camel(i.variable)}: unknown = visionEtalonnerHumalis(${valeur(i.images)}, ${valeur(i.colonnes)}, ${valeur(i.lignes)}, ${valeur(i.tailleCase)});`;
      case 'proches':
        return `${r}const ${repereNom(i.nom)}l_${camel(i.nom)}: unknown = await prochesHumalis(${chaine(i.donnee)}, enTexte(${valeur(i.texte)}), ${i.nombre}, ${lecture('s', i.donnee, [], this.egalDuGroupe(i.donnee))});`;
      case 'requeteExterne': {
        // « vuLe : texte depuis "le" » : l'action lit « vuLe », l'API envoie et reçoit « le ».
        const noms = nomsDeLaRequete(i.depuis);
        const envoyee = (v: string) => (noms ? `nommerApiExterne(${v}, ${JSON.stringify(noms.envoyes)})` : v);
        const champs = i.champs.length ? `{ ${i.champs.map((c) => `[${chaine(noms?.dansLApi(c.nom) ?? c.nom)}]: ${envoyee(valeur(c.valeur))}`).join(', ')} }` : i.envoiVide ? '{}' : 'undefined';
        const adresse = i.morceaux ? `adresseHumalis([${i.morceaux.map((m) => ('texte' in m ? `{ texte: ${chaine(m.texte)} }` : `{ valeur: ${valeur(m.valeur)} }`)).join(', ')}], Refus)` : chaine(i.adresse);
        const cle = i.cle || i.entetes?.length ? `, ${JSON.stringify({ ...(i.cle ? { variable: i.cle.variable, place: i.cle.place } : {}), entetes: Object.fromEntries((i.entetes ?? []).map((e) => [e.nom, e.valeur])) })}` : '';
        const environnement = i.adresseEnvironnement === undefined ? (cle ? ', undefined' : '') : `, ${chaine(i.adresseEnvironnement)}`;
        return `${r}const ${repereNom(i.variable)}json_${i.identifiant} = ${noms ? 'nommerApiExterne(' : ''}await lireApiExterne(Refus, ${adresse}, ${champs}${environnement}${cle})${noms ? `, ${JSON.stringify(noms.recus)})` : ''};`;
      }
      case 'si': {
        const sinon = i.sinon.length ? ` else {\n${this.lignes(i.sinon, r + '  ')}\n${r}}` : '';
        return `${r}if (${test(i.test)}) {\n${this.lignes(i.alors, r + '  ')}\n${r}}${sinon}`;
      }
      // Un « pour chaque » qui change ou supprime ses fiches les retient en les lisant (FOR UPDATE) : deux requêtes en
      // même temps ne calculent jamais sur la même valeur, aucune mise à jour n'est perdue.
      case 'pourChaque':
        if ('liste' in i) return `${r}for (const ${repereNom(i.variable)}json_${i.identifiant} of listeApiExterne(Refus, ${valeur(i.liste)})) {\n${this.lignes(i.corps, r + '  ')}\n${r}}`;
        // « , une par une » : la liste est lue à part, puis chaque tour a sa transaction ; un tour fini reste écrit.
        if (i.uneParUne) {
          const annonce = this.annonce ? `, ${this.annonce}` : '';
          return `${r}for (const ${repereNom(i.variable)}${fiche(i.variable)} of await enTransaction(async (s) => ${lecture('s', i.donnee, i.filtres, [], false)})) {\n${r}  const travail = nouveauTravail();\n${r}  await enTransaction(async (s) => {\n${r}    recommencer(travail);\n${this.lignes(i.corps, r + '    ')}\n${r}  });\n${r}  terminer(travail${annonce});\n${r}}`;
        }
        return `${r}for (const ${repereNom(i.variable)}${fiche(i.variable)} of ${lecture('s', i.donnee, i.filtres, this.egalDuGroupe(i.donnee), ecritSur(i.corps, i.variable))}) {\n${this.lignes(i.corps, r + '  ')}\n${r}}`;
      case 'calcul':
        if (enTable.has(i.donnee)) {
          const egal = this.egalDuGroupe(i.donnee);
          return `${r}const ${repereNom(i.nom)}l_${camel(i.nom)} = await calculerDansLaBase(s.${camel(i.donnee)}, ${chaine(i.operation)}, ${i.champ !== undefined ? chaine(camel(i.champ)) : 'undefined'}, { egal: { ${egal.join(', ')} } as Record<string, string | number | boolean>, conditions: ${conditionsDeLaBase(i.filtres)} }, async () => agreger(${chaine(i.operation)}, ${lecture('s', i.donnee, i.filtres, egal)}${i.champ !== undefined ? `, ${chaine(camel(i.champ))}` : ''}));`;
        }
        return `${r}const ${repereNom(i.nom)}l_${camel(i.nom)} = agreger(${chaine(i.operation)}, ${lecture('s', i.donnee, i.filtres, this.egalDuGroupe(i.donnee))}${i.champ !== undefined ? `, ${chaine(camel(i.champ))}` : ''});`;
      case 'premiere': {
        const choisies = i.test && i.element ? `.filter((${fiche(i.element)}) => ${test(i.test)})` : '';
        return `${r}const ${repereNom(i.fiche)}${fiche(i.fiche)} = (${lecture('s', i.donnee, i.filtres, this.egalDuGroupe(i.donnee), true)})${choisies}[0]!;`;
      }
      case 'xml':
        return `${r}${valeur(i.valeur)};`;
      case 'archive': {
        const archive = valeur(i.archive);
        const ligne = valeur({ genre: 'valeur', valeur: i.ligne ?? 1 });
        const appel = i.membre ? `lireFichierArchiveHumalis(${valeur(i.membre)}, ${archive}, ${Boolean(i.binaire)}, ${ligne})` : `lireArchiveHumalis(${archive}, ${ligne})`;
        return `${r}const ${repereNom(i.variable)}l_${camel(i.variable)}: unknown = ${appel};`;
      }
      case 'valeurLocale':
        return `${r}const ${repereNom(i.nom)}l_${camel(i.nom)}: unknown = ${valeur(i.valeur)};`;
      // Une valeur déjà là ne s'écrit pas : une tâche qui repasse chaque heure n'écrit que ce qui change.
      case 'changer': {
        const nouvelle = `nouvelle_${camel(i.champ)}`;
        return `${r}{\n${r}  if (!${fiche(i.fiche)}) throw new Refus(${chaine(`« ${i.fiche} » n'existe pas : rien à changer (vérifiez d'abord « si ${i.fiche} est rien »).`)});\n${r}  const ${nouvelle} = ${valeur(i.valeur)};\n${r}  ${this.limites(i.donnee, i.champ, nouvelle)}\n${r}  if (${fiche(i.fiche)}[${chaine(camel(i.champ))}] !== ${nouvelle}) {\n${r}    Object.assign(${fiche(i.fiche)}, await s.${camel(i.donnee)}.modifier(${fiche(i.fiche)}.id, { ${chaine(camel(i.champ))}: ${nouvelle} }));\n${r}    noter(travail, ${chaine(i.donnee)}${this.groupeDe(i.donnee, fiche(i.fiche))});\n${r}  }\n${r}}`;
      }
      case 'supprimer':
        return `${r}await s.${camel(i.donnee)}.supprimer(${fiche(i.fiche)}.id);\n${r}noter(travail, ${chaine(i.donnee)}${this.groupeDe(i.donnee, fiche(i.fiche))});`;
      case 'refuser':
        return `${r}throw new Refus(enTexte(${valeur(i.message)})${i.statut !== undefined ? `, ${i.statut}` : ''});`;
      case 'repondre':
        return `${r}return { statut: ${i.statut}${i.valeur ? `, corps: ${valeur(i.valeur)}` : ''} };`;
      // « noter … » : le terminal du serveur, sauf en production (lignes.ts).
      case 'noter':
        // « journal … » : écrit aussi en production, au-dessus du seuil (journal.ts).
        if (i.niveau) return `${r}journalHumalis(${chaine(i.niveau)}, ${chaine(lieuNote(i.ligne))}, [${i.valeurs.map((v) => `[${chaine(v.libelle)}, ${valeur(v.valeur)}${v.titre ? ', true' : ''}]`).join(', ')}]);`;
        return `${r}noterHumalis(${chaine(lieuNote(i.ligne))}, [${i.valeurs.map((v) => `[${chaine(v.libelle)}, ${valeur(v.valeur)}${v.titre ? ', true' : ''}]`).join(', ')}]);`;
      case 'creer': {
        const liee = this.serveur.donnees.find((d) => d.nom === i.donnee)!;
        const groupe = liee.par && i.groupeDe ? [`${chaine(camel(liee.par))}: ${fiche(i.groupeDe)}[${chaine(i.groupeCle ?? camel(liee.par))}]`] : [];
        const envoyees = i.valeurs.map((v) => `[${chaine(camel(v.champ))}]: ${valeur(v.valeur)}`);
        if (!i.verifier && !aCompleter(liee)) {
          const valeurs = `{ ${[...envoyees, ...groupe].join(', ')} }`;
          const cree = `cree_${camel(i.donnee)}`;
          return `${r}{\n${r}  const ${cree}: Record<string, unknown> = ${valeurs};\n${i.valeurs.map((v) => `${r}  ${this.limites(i.donnee, v.champ, `${cree}[${chaine(camel(v.champ))}]`)}\n`).join('')}${r}  await s.${camel(i.donnee)}.creer(${cree});\n${r}  noter(travail, ${chaine(i.donnee)}${liee.par ? `, ${cree}[${chaine(camel(liee.par))}]` : ''});\n${r}}`;
        }

        const lignes = [`${r}{`];
        if (i.verifier) {
          // Les champs « par defaut » que la ligne ne donne pas sont vérifiés aussi : ils prennent leur valeur.
          const champs = liee.champs.filter((c) => i.valeurs.some((v) => v.champ === c.nom) || c.regle?.genre === 'defaut');
          const schema = champs.map((c) => `[${chaine(camel(c.nom))}]: ${schemaDe(c.type)}`).join(', ');
          const nonVides = champs.filter((c) => c.nonVide).map((c) => camel(c.nom));
          const duSite = champs.filter((c) => c.regle?.genre === 'site').map((c) => camel(c.nom));
          const bornes = Object.fromEntries(champs.filter((c) => c.bornes).map((c) => [camel(c.nom), c.bornes]));
          const defauts = codeParDefaut(liee);
          const regles = JSON.stringify({ nonVides, duSite, bornes });
          lignes.push(
            `${r}  const verifie = verifierEnvoi({ ${schema} }, { ${envoyees.join(', ')} }, true, ${defauts ? `{ ...${regles}, parDefaut: ${defauts} }` : regles});`,
            `${r}  if ('erreur' in verifie) throw new Refus(verifie.erreur);`,
          );
        }
        lignes.push(`${r}  const valeurs: Record<string, unknown> = { ${[...(i.verifier ? ['...verifie.valeur'] : envoyees), ...groupe].join(', ')} };`);
        if (!i.verifier) for (const v of i.valeurs) lignes.push(`${r}  ${this.limites(i.donnee, v.champ, `valeurs[${chaine(camel(v.champ))}]`)}`);
        // Les calculs ne citent que les fiches que la personne peut lire, dans le groupe de la fiche créée.
        if (aCompleter(liee)) {
          const groupeCree = liee.par !== undefined && liee.par !== 'compte' ? `valeurs[${chaine(camel(liee.par))}] as string | undefined` : undefined;
          const cercles = this.personne ? codeCercles(this.serveur, liee, groupeCree) : codeCerclesDuGroupe(this.serveur, liee, groupeCree);
          lignes.push(
            `${r}  const complete = await completer${pascal(i.donnee)}(valeurs, ${cercles});`,
            `${r}  if ('erreur' in complete) throw new Refus(complete.erreur);`,
          );
        }
        const finale = aCompleter(liee) ? 'complete.valeur' : 'valeurs';
        lignes.push(
          `${r}  await s.${camel(i.donnee)}.creer(${finale});`,
          `${r}  noter(travail, ${chaine(i.donnee)}${liee.par ? `, valeurs[${chaine(camel(liee.par))}]` : ''});`,
          `${r}}`,
        );
        return lignes.join('\n');
      }
      // Une inscription au journal scellé : dans la même transaction, elle reste ou part avec le reste.
      case 'sceller': {
        const details = i.details.map((d) => `${chaine(d.nom)}: ${valeur(d.valeur)} ?? null`).join(', ');
        return `${r}await inscrire(s.${camel(i.journal)}!, SCELLES.${camel(i.journal)}!, ${i.groupe ? `enTexte(${valeur({ genre: 'champ', fiche: i.groupe.fiche, champ: i.groupe.champ })})` : "''"}, { type: ${chaine(i.inscription)}, acteur: enTexte(${valeur(i.acteur)}), cible: enTexte(${valeur(i.cible)}), niveau: ${chaine(i.niveau)}, details: { ${details} } });`;
      }
      // « envoyer … au client », « envoyer … a tous » : parti après la transaction, seulement si tout a réussi.
      case 'websocket':
        return `${r}{\n${r}  const texte = enTexte(${valeur(i.valeur)});\n${r}  travail.apres.push(async () => envoisWs.${i.a}(texte));\n${r}}`;
      // « envoyer evenement "…" avec … au salon » : à tous les joueurs du salon, après la transaction (salons.ts).
      case 'evenementSalon':
        return `${r}{\n${r}  const donnees = ${i.valeur ? valeur(i.valeur) : '{}'};\n${r}  travail.apres.push(async () => envoisSalon(${chaine(i.nom)}, donnees));\n${r}}`;
      case 'email': {
        const a = i.a.genre === 'admins' ? 'await adressesDesAdmins()' : `enTexte(${valeur(i.a.valeur)})`;
        return `${r}{\n${r}  const envoi = { sujet: ${valeur(i.sujet)}, texte: ${valeur(i.texte)} };\n${r}  travail.apres.push(async () => { await emails.envoyer({ a: ${a}, ...envoi }); });\n${r}}`;
      }
      // « mettre a jour activite "livraison" pour commande.client » : après la transaction, comme une notification.
      case 'activite': {
        const groupe = i.a.genre === 'roles' && i.a.groupe ? `{ champ: ${chaine(camel(i.a.groupe.champ))}, valeur: ${fiche(i.a.groupe.fiche)}[${chaine(camel(i.a.groupe.champ))}] }` : 'undefined';
        const envoi = i.a.genre === 'compte'
          ? `const compte = enTexte(${valeur(i.a.valeur)});\n${r}  travail.apres.push(() => notifications.activiteAUnCompte(compte, ${chaine(i.nom)}));`
          : `const groupe = ${groupe};\n${r}  travail.apres.push(() => notifications.activiteADesRoles(${JSON.stringify(i.a.roles)}, ${chaine(i.nom)}, groupe));`;
        return `${r}{\n${r}  ${envoi}\n${r}}`;
      }
      case 'notification': {
        // Hors du service des comptes : la notification lui est confiée par la boîte d'envoi, et ne part que si tout a réussi.
        if (i.relais !== undefined && i.a.genre === 'compte') {
          return `${r}await s.humalisBoite!.creer({ vers: ${chaine(i.relais)}, message: 'humalis:notification', corps: { compte: enTexte(${valeur(i.a.valeur)}), ...${contenuNotification(i)} }, essais: 0, prochain: 0, cree: Date.now() });\n${r}travail.apres.push(async () => services?.reveiller());`;
        }
        return `${r}{\n${r}  const envoi = ${contenuNotification(i)};\n${r}  ${destinataires(i)}\n${r}  travail.apres.push(() => notifier(envoi));\n${r}}`;
      }
      // Un autre service du projet : au nom de la personne quand il y en a une, sinon au nom de ce service.
      case 'appelService':
        return `${r}const ${repereNom(i.variable)}${fiche(i.variable)}: Record<string, unknown> = await services!.lire(${chaine(i.serveur)}, ${chaine('/api/' + i.route)}, enTexte(${valeur(i.id)}), ${this.appel()}).catch(refusDistant);`;
      case 'faireService':
        return `${r}Object.assign(${fiche(i.fiche)}, await services!.faire(${chaine(i.serveur)}, ${chaine('/api/' + i.route + '/faire/' + i.action + '/')} + encodeURIComponent(enTexte(${fiche(i.fiche)}.id)), { ${i.valeurs.map((v) => `${chaine(camel(v.nom))}: ${valeur(v.valeur)}`).join(', ')} }, ${this.appel()}).catch(refusDistant));`;
      // Le message s'écrit dans la boîte d'envoi, dans la transaction : il part seulement si tout a réussi.
      case 'signaler':
        return i.vers.length === 0
          ? `${r}// « ${enCommentaire(i.message)} » : personne ne l'écoute dans le projet.`
          : `${r}for (const vers of ${JSON.stringify(i.vers)}) await s.humalisBoite!.creer({ vers, message: ${chaine(i.message)}, corps: JSON.parse(JSON.stringify(${fiche(i.fiche)})), essais: 0, prochain: 0, cree: Date.now() });\n${r}travail.apres.push(async () => services?.reveiller());`;
      // « vider le cache de "livres" » : après la transaction, sur tous les exemplaires.
      case 'viderCache':
        return `${r}travail.apres.push(async () => cacheHumalis.viderPartout(${chaine(i.espace)}));`;
      case 'fileAttente': {
        const fiches = i.fiches.map((f) => `${chaine(f)}: ${fiche(f)}`).join(', ');
        const locaux = i.locaux.map((l) => `${chaine(l)}: l_${camel(l)}`).join(', ');
        return `${r}await fileAttente.ajouter({ nom: ${chaine(i.nom)}, donnees: { fiches: { ${fiches} }, locaux: { ${locaux} } }, maxEssais: ${i.essais} });\n${r}travail.apres.push(async () => reveillerFileAttente());`;
      }
    }
  }

  /** Qui appelle : la personne de la requête, ou personne (une tâche, un message reçu, un paiement). */
  private appel(): string {
    return this.personne ? '(req ? services!.appelDe(req as express.Request) : {})' : '{}';
  }
}

/** Les messages reçus d'autres services : chacun dans une transaction, avec son identifiant pour ne jamais le traiter deux fois. */
export function codeReceveurs(serveur: ServeurRI): string {
  // Au service des comptes : les notifications confiées par les autres services, envoyées aux appareils du compte.
  const confiees = (serveur.projet?.notifiePar ?? []).map((de) => `    ${chaine(de + '|humalis:notification')}: async (corps, id) => {
      await transaction(async (s) => {
        await noterRecu(s.humalisRecus!, id, ${chaine(de)}, 'humalis:notification');
      });
      const boutons = Array.isArray(corps.boutons) ? corps.boutons.map((b) => enTexte(b)).slice(0, 3) : [];
      await notifications.aUnCompte(enTexte(corps.compte), { titre: enTexte(corps.titre), texte: enTexte(corps.texte), ...(boutons.length ? { boutons } : {}), ...(typeof corps.lien === 'string' ? { lien: corps.lien } : {}) });
    },
`).join('');
  return confiees + (serveur.projet?.receveurs ?? [])
    .map((r) => `    ${chaine(r.serveur + '|' + r.message)}: async (corps, id) => {
      const travail = nouveauTravail();
      await transaction(async (s) => {
        recommencer(travail);
        await noterRecu(s.humalisRecus!, id, ${chaine(r.serveur)}, ${chaine(r.message)});
        const ${repereNom(r.variable, r.ligne)}${fiche(r.variable)} = corps;
${new Ecriture(serveur).lignes(r.corps, '        ')}
      });
      terminer(travail${avecAnnonces(serveur) ? ', direct.annonce' : ''});
    },
`)
    .join('');
}

const slug = (nom: string) => simplifier(nom).replace(/_/g, '-');

/** Les routes des actions d'une route : PATCH /faire/<action>/:id, le même chemin qu'une modification côté page. */
/** Vrai si le bloc lit « utilisateur ». */
function employeUtilisateur(noeud: unknown): boolean {
  if (!noeud || typeof noeud !== 'object') return false;
  if (!Array.isArray(noeud) && (noeud as { genre?: unknown }).genre === 'utilisateur') return true;
  return Object.values(noeud).some(employeUtilisateur);
}

/** Les lectures d'autres fiches, à n'importe quelle profondeur : leurs filtres, ou null quand on ne les connaît pas. */
function lecturesDe(noeud: unknown, trouvees: (FiltreServeurRI[] | null)[] = []): (FiltreServeurRI[] | null)[] {
  if (!noeud || typeof noeud !== 'object') return trouvees;
  if (!Array.isArray(noeud)) {
    const n = noeud as { filtres?: FiltreServeurRI[]; genre?: string };
    if (Array.isArray(n.filtres)) trouvees.push(n.filtres);
    else if (n.genre === 'filtreDonnee') trouvees.push(null);
  }
  for (const v of Object.values(noeud)) lecturesDe(v, trouvees);
  return trouvees;
}

/**
 * Une écriture qui peut être refusée d'après d'autres fiches (« au plus trois par personne », « ces dates sont déjà prises ») attend la
 * fin de la précédente : sans cela, deux créations en même temps se liraient avant de s'écrire et passeraient toutes les deux. Quand
 * toutes ses lectures sont celles de la personne, seules ses propres créations s'attendent.
 */
export function cleDEcriture(route: Route, corps: InstructionServeurRI[] | undefined): string | undefined {
  if (!corps) return undefined;
  let refuse = false;
  parcourir(corps, (i) => { if (i.type === 'refuser') refuse = true; });
  const lectures = refuse ? lecturesDe(corps) : [];
  if (lectures.length === 0) return undefined;
  const aLaPersonne = lectures.every((l) => l?.some((f) => f.operateur === 'egal' && f.valeur.genre === 'utilisateur' && f.valeur.champ === 'id'));
  return aLaPersonne ? `${chaine(`ecrire ${route.donnee} par `)} + String((req as unknown as { user?: { id?: unknown } }).user?.id)` : chaine(`ecrire ${route.donnee}`);
}

export function codeApresEcriture(serveur: ServeurRI, route: Route, corps: InstructionServeurRI[] | undefined, ecrite: 'cree' | 'modifiee', par?: string): string {
  if (!corps) return '';
  const nom = fiche(route.donnee);
  const groupe = par ? { champ: par, variable: nom } : undefined;
  // « utilisateur » : la personne de la session vérifiée, jamais une valeur envoyée.
  const moi = employeUtilisateur(corps) ? `            const moi = (req as unknown as { user: Record<string, unknown> }).user;\n` : '';
  return `            const ${nom} = ${ecrite};
${moi}${new Ecriture(serveur, groupe, false, undefined, true).lignes(corps, '            ')}`;
}

/** Vrai si un nœud RI serveur exécute un calcul d'optimisation (qui peut durer et sort de la transaction). */
function contientOptimDans(noeud: unknown): boolean {
  if (!noeud || typeof noeud !== 'object') return false;
  if (Array.isArray(noeud)) return noeud.some(contientOptimDans);
  const obj = noeud as Record<string, unknown>;
  if (obj.genre === 'optim') return true;
  return Object.values(obj).some(contientOptimDans);
}

function contientOptim(liste: InstructionServeurRI[]): boolean {
  return contientOptimDans(liste);
}

/** Vrai si un nœud RI serveur exécute un calcul symbolique (qui tourne dans worker_threads et sort de la transaction). */
function contientSymboliqueDans(noeud: unknown): boolean {
  if (!noeud || typeof noeud !== 'object') return false;
  if (Array.isArray(noeud)) return noeud.some(contientSymboliqueDans);
  const obj = noeud as Record<string, unknown>;
  if (obj.genre === 'symbolique') return true;
  return Object.values(obj).some(contientSymboliqueDans);
}

function contientSymbolique(liste: InstructionServeurRI[]): boolean {
  return contientSymboliqueDans(liste);
}

/**
 * Vrai si le bloc appelle une IA, un agent, la transcription, l'optimisation ou le calcul symbolique (règle 6 : ces appels, qui
 * peuvent durer, sortent de la transaction pour ne jamais retenir la base ni bloquer d'autres requêtes).
 */
function contientAppelIa(liste: InstructionServeurRI[]): boolean {
  let trouve = false;
  parcourir(liste, (i) => {
    if (i.type === 'demandeIa' || i.type === 'classerIa' || i.type === 'proches' || i.type === 'demandeAgent' || i.type === 'transcription') trouve = true;
  });
  return trouve || contientOptim(liste) || contientSymbolique(liste);
}

/** Vrai si le bloc modifie des données ou envoie un effet de bord. */
function contientEcriture(liste: InstructionServeurRI[]): boolean {
  let trouve = false;
  parcourir(liste, (i) => {
    if (i.type === 'changer' || i.type === 'creer' || i.type === 'sceller' || i.type === 'supprimer' || i.type === 'email' || i.type === 'notification' || i.type === 'activite' || i.type === 'fileAttente' || i.type === 'signaler' || i.type === 'faireService' || i.type === 'viderCache') trouve = true;
  });
  return trouve;
}

export function codeActions(serveur: ServeurRI, route: Route, variable: string, paramGroupe?: ParamGroupe): string {
  const donnee = serveur.donnees.find((d) => d.nom === route.donnee)!;
  const nomFiche = fiche(route.donnee);
  const groupe = donnee.membres === 'groupe' ? { champ: serveur.rolesDans!.groupe, variable: nomFiche, cle: 'id' } : donnee.par ? { champ: donnee.par, variable: nomFiche } : undefined;
  return (route.actions ?? [])
    .map((action) => {
      const fn = `executerAction_${variable}_${simplifier(action.nom)}`;
      // L'appel à l'IA, la transcription ou l'optimisation sort de la transaction de l'action.
      // Le calcul long tourne hors transaction, puis l'action revérifie la fiche et écrit tout ou rien.
      let dernierIa = -1;
      action.corps.forEach((instr, idx) => {
        if (contientAppelIa([instr])) dernierIa = idx;
      });
      const sortirIa = dernierIa >= 0 && !contientEcriture(action.corps.slice(0, dernierIa + 1));
      const corpsAvantTx = sortirIa ? action.corps.slice(0, dernierIa + 1) : [];
      const corpsDansTx = sortirIa ? action.corps.slice(dernierIa + 1) : action.corps;
      const ecriture = new Ecriture(serveur, groupe, true);

      const raisonConflit =
        corpsAvantTx.some((x) => x.type === 'transcription') && !corpsAvantTx.some((x) => x.type !== 'transcription' && contientAppelIa([x]))
          ? 'la fiche a été modifiée pendant la transcription : réessayez.'
          : contientOptim(corpsAvantTx) && !corpsAvantTx.some((x) => x.type === 'demandeIa' || x.type === 'classerIa' || x.type === 'proches' || x.type === 'demandeAgent' || x.type === 'transcription')
            ? "la fiche a été modifiée pendant le calcul d'optimisation : réessayez."
            : contientSymbolique(corpsAvantTx) && !corpsAvantTx.some((x) => x.type === 'demandeIa' || x.type === 'classerIa' || x.type === 'proches' || x.type === 'demandeAgent' || x.type === 'transcription')
              ? 'la fiche a été modifiée pendant le calcul symbolique : réessayez.'
              : "la fiche a été modifiée pendant que l'IA répondait : réessayez.";

      const blocExecution = sortirIa
        ? `        // Le calcul long (IA, transcription, optimisation) tourne hors transaction, puis l'action verrouille la fiche, vérifie qu'elle n'a pas changé et écrit tout ou rien.
        const s = stockages;
        const ${repereNom(route.donnee, action.ligne)}${nomFiche} = await s.${camel(route.donnee)}.trouver(idCible);
        if (!${nomFiche}${donnee.par || donnee.membres ? ` || (portee && !dansPortee(${nomFiche}, portee))` : ''}) ${donnee.membres ? `{
            if (req && dansLeGroupe(req as never, ${nomFiche}, separation${variable})) throw Object.assign(new Error(REFUS_FICHES), { statut: 403 });
            return null;
          }` : 'return null;'}
        const empreinteAvant = JSON.stringify(${nomFiche});
        const travail = nouveauTravail();
${ecriture.lignes(corpsAvantTx, '        ')}
        const resultat = await transaction(async (s) => {
          recommencer(travail);
          const ${nomFiche} = await s.${camel(route.donnee)}.trouver(idCible, true);
          if (!${nomFiche}${donnee.par || donnee.membres ? ` || (portee && !dansPortee(${nomFiche}, portee))` : ''}) ${donnee.membres ? `{
            if (req && dansLeGroupe(req as never, ${nomFiche}, separation${variable})) throw Object.assign(new Error(REFUS_FICHES), { statut: 403 });
            return null;
          }` : 'return null;'}
          if (JSON.stringify(${nomFiche}) !== empreinteAvant) throw Object.assign(new Refus(${chaine(raisonConflit)}), { statut: 409 });
${ecriture.lignes(corpsDansTx, '          ')}
          return ${nomFiche};
        });`
        : `        const travail = nouveauTravail();
        const resultat = await transaction(async (s) => {
          recommencer(travail);
          const ${repereNom(route.donnee, action.ligne)}${nomFiche} = await s.${camel(route.donnee)}.trouver(idCible, true);
          if (!${nomFiche}${donnee.par || donnee.membres ? ` || (portee && !dansPortee(${nomFiche}, portee))` : ''}) ${donnee.membres ? `{
            if (req && dansLeGroupe(req as never, ${nomFiche}, separation${variable})) throw Object.assign(new Error(REFUS_FICHES), { statut: 403 });
            return null;
          }` : 'return null;'}
${ecriture.lignes(corpsDansTx, '          ')}
          return ${nomFiche};
        });`;

      return `      // « ${enCommentaire(action.nom)} » : fonction partagée par la route HTTP et les outils d'agents (mêmes droits, séparation et transaction).
      const ${fn} = async (idCible: string, corpsBrut: unknown, moiRecu: Record<string, unknown> | undefined, req?: unknown): Promise<Record<string, unknown> | null> => {
        const moi: Record<string, unknown> = moiRecu ?? {};
        void moi;
        void req;
${donnee.par || donnee.membres ? `        const portee = moiRecu ? porteeDe(moiRecu as never, separation${variable}, undefined) : null;
        if (moiRecu && !portee) throw Object.assign(new Error(REFUS_FICHES), { statut: 403 });
${paramGroupe ? `        if (portee && req && typeof req === 'object' && 'params' in req) {
          const groupeAdresse = String((req as { params?: Record<string, unknown> }).params?.[${chaine(paramGroupe.param)}] ?? '');
          if (portee.egal[${chaine(paramGroupe.champ)}] !== undefined && portee.egal[${chaine(paramGroupe.champ)}] !== groupeAdresse) return null;
          portee.egal[${chaine(paramGroupe.champ)}] = groupeAdresse;
        }
` : ''}` : ''}${action.parametres?.length ? `        const entrees = verifierEnvoi({ ${action.parametres.map((p) => `${chaine(camel(p.nom))}: ${schemaDe(p.type)}`).join(', ')} } as const, corpsBrut, true);
        if ('erreur' in entrees) throw new Refus(entrees.erreur);
${action.parametres.map((p) => `        const ${repereNom(p.nom, action.ligne)}l_${camel(p.nom)} = entrees.valeur[${chaine(camel(p.nom))}];`).join('\n')}
` : '        void corpsBrut;\n'}${blocExecution}
        if (!resultat) return null;
        terminer(travail${avecAnnonces(serveur) ? ', direct.annonce' : ''});
        return resultat;
      };
      ${variable}.patch('/faire/${slug(action.nom)}/:id', ${gardeAction(action.qui)}, csrfMiddleware, async (req, res, next) => {
        try {
          const moi = (req as unknown as { user: Record<string, unknown> }).user;
          const resultat = await ${fn}(String(req.params.id), req.body, moi, req);
          if (!resultat) {
            res.status(404).json({ erreur: introuvable('${route.donnee}') });
            return;
          }
          res.json(${route.enveloppe?.fiche ? `{ ${chaine(route.enveloppe.fiche)}: resultat }` : 'resultat'});
        } catch (erreur) {
          const codeHttp = (erreur as { statut?: number })?.statut;
          // Les erreurs du calcul d'optimisation (file saturée : 503, entrée fausse : 400) gardent leur statut ;
          // un refus de l'action (IA, transcription…) répond 400 avec son message, 409 si la fiche a changé entre-temps.
          const refusDeLAction = erreur instanceof Refus;
          if (codeHttp === 403 || (!refusDeLAction && (codeHttp === 503 || codeHttp === 429 || codeHttp === 400))) res.status(codeHttp).json({ erreur: (erreur as Error).message });
          // 409 : la fiche a changé pendant que l'IA ou le calcul répondait (modification concurrente) ; sinon, un refus ordinaire.
          else if (refusDeLAction) res.status(codeHttp === 409 ? 409 : 400).json({ erreur: (erreur as Error).message });
          else next(erreur);
        }
      });
`;
    })
    .join('');
}

/** Les résumés d'une route : GET /<nom>, avant « /:id ». */
/** Une page lit « en direct », ou une route est « en cache » : les écritures s'annoncent (et vident le cache partout). */
export const avecAnnonces = (serveur: ServeurRI): boolean => serveur.routes.some((r) => r.direct || r.cache !== undefined) || (serveur.passerelles ?? []).some((p) => p.cache !== undefined);

export function codeResumes(route: Route, variable: string, separee: boolean, enCache = '', paramGroupe?: ParamGroupe, enMembres?: string): string {
  return (route.resumes ?? [])
    .map((resume) => `      ${variable}.get('/${slug(resume.nom)}', lecturePrivee, ${gardeAction(resume.qui)}${enCache}, async (req, res, next) => {
        try {
${separee ? `          const portee = porteeDe(moiDe(req), separation${variable}, undefined);
          if (!portee) {
            res.status(403).json({ erreur: REFUS_FICHES });
            return;
          }
${enMembres ? `          if (portee.test) {
            res.status(400).json({ erreur: ${chaine(`précisez « ${enMembres} »`)} });
            return;
          }
` : ''}${paramGroupe ? `          const groupeAdresse = String(req.params[${chaine(paramGroupe.param)}] ?? '');
          if (portee.egal[${chaine(paramGroupe.champ)}] !== undefined && portee.egal[${chaine(paramGroupe.champ)}] !== groupeAdresse) {
            sansCache(res).status(404).json({ erreur: introuvable(${chaine(paramGroupe.donnee)}) });
            return;
          }
          portee.egal[${chaine(paramGroupe.champ)}] = groupeAdresse;
` : ''}` : ''}          const lignes = ${lecture('stockages', route.donnee, resume.filtres, separee ? ['...portee.egal'] : [])};
          res.json(resumer(lignes, ${JSON.stringify(resume.calculs.map((c) => ({ nom: camel(c.nom), operation: c.operation, ...(c.champ !== undefined ? { champ: camel(c.champ) } : {}) })))}${resume.regroupePar !== undefined ? `, ${chaine(camel(resume.regroupePar))}` : ''}));
        } catch (erreur) {
          next(erreur);
        }
      });
`)
    .join('');
}

const libelleColonne = (nom: string) => (nom.charAt(0).toUpperCase() + nom.slice(1)).replace(/_/g, ' ');

/** Les documents d'une route : GET /documents/<nom>/:id/bon, avec les droits de la lecture d'une fiche. */
export function codeDocuments(serveur: ServeurRI, route: Route, variable: string, garde: string, separee: boolean, voir: string, verifChemin?: (nomFiche: string) => string): string {
  const nomFiche = fiche(route.donnee);
  const controleChemin = verifChemin ? verifChemin(nomFiche) : '';
  return (serveur.documents ?? [])
    .filter((d) => d.donnee === route.donnee)
    .map((document) => `      ${variable}.get('/documents/${slug(document.nom)}/:id/bon', lecturePrivee, ${garde}, async (req, res, next) => {
        try {
${voir}          const ${nomFiche} = ${separee ? 'visible' : `await stockages.${camel(route.donnee)}.trouver(String(req.params.id))`};
          if (!${nomFiche}) {
            res.status(404).json({ erreur: introuvable('${route.donnee}') });
            return;
          }
${controleChemin}          const fichier = await creerDocument(${chaine(document.nom)}, [${document.lignes.map((l) => {
            if (l.genre !== 'tableau') return `{ genre: '${l.genre}' as const, texte: ${valeur(l.valeur)} }`;
            const par = serveur.donnees.find((d) => d.nom === l.donnee)?.par;
            const groupe = l.groupeDe !== undefined && par !== undefined ? [`${chaine(camel(par))}: ${fiche(l.groupeDe)}[${chaine(camel(par))}]`] : [];
            const cellules = l.colonnes.map((c) => `ligne[${chaine(c === 'id' ? 'id' : camel(c))}]`).join(', ');
            return `{ genre: 'tableau' as const, colonnes: ${JSON.stringify(l.colonnes.map(libelleColonne))}, rangees: ${lecture('stockages', l.donnee, l.filtres, groupe)}.map((ligne) => [${cellules}]) }`;
          }).join(', ')}]);
          res.set('Content-Type', 'application/pdf');
          res.set('Content-Disposition', 'attachment; filename="${slug(document.nom)}.pdf"');
          res.send(fichier);
        } catch (erreur) {
          next(erreur);
        }
      });
`)
    .join('');
}

/** src/humalis/document.ts */
export const DOCUMENT = String.raw`import PDFDocument from 'pdfkit';
import { enTexte } from './logique.js';

/** Produit par Humalis : un document PDF écrit dans le programme. Les valeurs ne sont jamais interprétées. */
const espaces = (texte: string) => texte.replace(/[  ]/g, ' ');

type LigneDocument = { genre: 'titre' | 'texte'; texte: string } | { genre: 'tableau'; colonnes: string[]; rangees: unknown[][] };

const enClair = (valeur: unknown) => (typeof valeur === 'number' ? espaces(valeur.toLocaleString('fr-FR')) : espaces(enTexte(valeur)));

/** Un tableau simple : colonnes égales, une nouvelle page si la rangée ne tient plus. */
function dessinerTableau(doc: PDFKit.PDFDocument, colonnes: string[], rangees: unknown[][]): void {
  const gauche = doc.page.margins.left;
  const largeur = (doc.page.width - gauche - doc.page.margins.right) / Math.max(colonnes.length, 1);
  const dessiner = (cellules: string[], gras: boolean) => {
    doc.font(gras ? 'Helvetica-Bold' : 'Helvetica').fontSize(10);
    const hauteur = Math.max(...cellules.map((c) => doc.heightOfString(c, { width: largeur - 8 }))) + 8;
    if (doc.y + hauteur > doc.page.height - doc.page.margins.bottom) doc.addPage();
    const haut = doc.y;
    cellules.forEach((c, i) => doc.text(c, gauche + i * largeur + 4, haut + 4, { width: largeur - 8 }));
    doc.moveTo(gauche, haut + hauteur).lineTo(gauche + largeur * colonnes.length, haut + hauteur).strokeColor('#cccccc').stroke();
    doc.x = gauche;
    doc.y = haut + hauteur;
  };
  dessiner(colonnes, true);
  for (const rangee of rangees) dessiner(rangee.map(enClair), false);
  doc.moveDown(0.5);
}

export function creerDocument(nom: string, lignes: LigneDocument[]): Promise<Buffer> {
  return new Promise((resoudre, rejeter) => {
    const doc = new PDFDocument({ size: 'A4', margin: 50, info: { Title: espaces(enTexte(nom)) } });
    const morceaux: Buffer[] = [];
    doc.on('data', (morceau: Buffer) => morceaux.push(morceau));
    doc.on('end', () => resoudre(Buffer.concat(morceaux)));
    doc.on('error', rejeter);
    for (const ligne of lignes) {
      if (ligne.genre === 'tableau') {
        dessinerTableau(doc, ligne.colonnes, ligne.rangees);
        continue;
      }
      doc.font(ligne.genre === 'titre' ? 'Helvetica-Bold' : 'Helvetica').fontSize(ligne.genre === 'titre' ? 20 : 12).text(espaces(ligne.texte));
      doc.moveDown(ligne.genre === 'titre' ? 1 : 0.5);
    }
    doc.end();
  });
}
`;

const CENTS = (champ: string) => `Math.round(Number(fiche[${chaine(camel(champ))}]) * 100)`;

/** POST /payer/<champ>/:id : le montant vient de la fiche, jamais de la page. */
export function codePaiements(route: Route, variable: string, garde: string, voir: string, separee: boolean, donnee: string, verifChemin = ''): string {
  return (route.payables ?? [])
    .map((champ) => `      ${variable}.post('/payer/${slug(champ)}/:id', ${garde}, csrfMiddleware, async (req, res, next) => {
        try {
${voir}          const fiche = ${separee ? 'visible' : `await stockages.${donnee}.trouver(String(req.params.id))`};
          if (!fiche) {
            res.status(404).json({ erreur: introuvable('${route.donnee}') });
            return;
          }
${verifChemin}          if (fiche.paye === true) {
            res.status(409).json({ erreur: 'déjà payé' });
            return;
          }
          const resultat = await paiements.creer({ donnee: ${chaine(route.donnee)}, champ: ${chaine(champ)}, id: fiche.id, centimes: ${CENTS(champ)}, retour: (req.body as { retour?: unknown } | undefined)?.retour });
          if ('erreur' in resultat) res.status(resultat.statut).json({ erreur: resultat.erreur });
          else res.json(resultat);
        } catch (erreur) {
          next(erreur);
        }
      });
`)
    .join('');
}

/** Ce que fait un paiement confirmé, donnée par donnée. Le webhook rejoué ne refait rien : « paye » est lu sous verrou. */
export function codeSurPaiement(serveur: ServeurRI): string {
  const lignes = serveur.routes.filter((r) => r.apresPaiement).map((route) => {
    const nom = fiche(route.donnee);
    const donnee = serveur.donnees.find((d) => d.nom === route.donnee)!;
    return `        ${chaine(route.donnee)}: async (travail, s, id, champ, montant) => {
          const ${repereNom(route.donnee, route.ligneApresPaiement)}${nom} = await s.${camel(route.donnee)}.trouver(id, true);
          // De l'argent est arrivé mais la fiche ne peut pas être marquée payée : ce n'est jamais passé sous silence.
          // L'erreur annule tout, le webhook répond 500, et le relais de paiement doit rappeler (et le garder dans son
          // journal) : corriger la fiche suffit pour que le prochain essai l'enregistre.
          if (!${nom}) throw new Error('paiement de ' + montant / 100 + ' reçu pour « ${route.donnee} » ' + id + ', mais cette fiche a disparu : à rembourser ou à traiter à la main');
          if (${nom}.paye === true) return;
          const attendu = Math.round(Number(${nom}[champ]) * 100);
          if (attendu !== montant) throw new Error('paiement de ' + montant / 100 + ' reçu pour « ${route.donnee} » ' + id + ', mais la fiche demande ' + attendu / 100 + ' : corrige « ' + champ + ' » ou rembourse');
          Object.assign(${nom}, await s.${camel(route.donnee)}.modifier(id, { paye: true }));
          noter(travail, ${chaine(route.donnee)}${donnee.par ? `, ${nom}[${chaine(camel(donnee.par))}]` : ''});
${new Ecriture(serveur, donnee.par ? { champ: donnee.par, variable: nom } : undefined).lignes(route.apresPaiement!, '          ')}
        },`;
  });
  return `      surPaiement = {
${lignes.join('\n')}
      };
`;
}

/** .env.exemple : le relais de paiement. */
export const ENV_PAIEMENTS = `# Les paiements (« paiements ») : un relais de paiement, le vôtre, qui parle à votre service de paiement.
# Rien par défaut. Le serveur lui demande une page de paiement (POST, JSON signé) et attend sa confirmation,
# signée de la même façon, sur /paiements/webhook. Le contrat est décrit dans le guide (« Les paiements »).
HUMALIS_PAIEMENT_ADRESSE=
# Le secret partagé avec le relais, 32 caractères au moins : il signe les deux sens.
HUMALIS_PAIEMENT_SECRET=
# La devise des montants, en trois lettres (eur par défaut).
HUMALIS_PAIEMENT_DEVISE=
`;

/** src/humalis/paiements.ts */
export const PAIEMENTS = String.raw`import { createHmac, timingSafeEqual } from 'node:crypto';
import express, { type RequestHandler } from 'express';

/**
 * Produit par Humalis : les paiements, par un relais choisi dans le .env. La page ne donne jamais de montant, et
 * rien n'est marqué payé sans une confirmation dont la signature est vérifiée.
 *
 * Le contrat, dans les deux sens : un corps JSON et l'en-tête « X-Humalis-Signature: t=<secondes>,v1=<signature> »,
 * où la signature est le HMAC-SHA256, en hexadécimal, de « <secondes>.<corps> » avec HUMALIS_PAIEMENT_SECRET.
 *   - le serveur demande : POST HUMALIS_PAIEMENT_ADRESSE { reference, montant, devise, libelle, retour } ;
 *     le relais répond { url } : la page de paiement, en https ;
 *   - le relais confirme : POST /paiements/webhook { evenement: "paye" | "echoue", reference, montant, devise }.
 * Le montant est en centimes ; la référence est à rendre telle quelle.
 */
export type SurPaiement<T, S> = Record<string, (travail: T, s: S, id: string, champ: string, montant: number) => Promise<void>>;

const TOLERANCE_SECONDES = 5 * 60;
const REPONSE_PAIEMENT_MAX = 256 * 1024;

async function lireReponsePaiement(reponse: Response): Promise<string> {
  if (Number(reponse.headers.get('content-length')) > REPONSE_PAIEMENT_MAX) {
    await reponse.body?.cancel().catch(() => undefined);
    throw new Error('la réponse du relais de paiement dépasse 256 Ko');
  }
  const lecteur = reponse.body?.getReader();
  if (!lecteur) return '';
  const morceaux: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await lecteur.read();
    if (done) break;
    total += value.byteLength;
    if (total > REPONSE_PAIEMENT_MAX) {
      await lecteur.cancel().catch(() => undefined);
      throw new Error('la réponse du relais de paiement dépasse 256 Ko');
    }
    morceaux.push(value);
  }
  return Buffer.concat(morceaux).toString('utf8');
}

const reglages = (env: Record<string, string | undefined>) => {
  const adresse = (env.HUMALIS_PAIEMENT_ADRESSE ?? '').trim();
  const secret = (env.HUMALIS_PAIEMENT_SECRET ?? '').trim();
  const manque = [!/^https:\/\/[^/\s]|^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/.test(adresse) && 'HUMALIS_PAIEMENT_ADRESSE', secret.length < 32 && 'HUMALIS_PAIEMENT_SECRET (32 caractères au moins)'].filter(Boolean);
  return { adresse, secret, devise: (env.HUMALIS_PAIEMENT_DEVISE ?? 'eur').trim().toLowerCase(), manque };
};

export const signer = (secret: string, corps: string, secondes = Math.floor(Date.now() / 1000)) =>
  't=' + secondes + ',v1=' + createHmac('sha256', secret).update(secondes + '.' + corps).digest('hex');

/** Vrai si l'en-tête signe ce corps, avec ce secret, il y a moins de cinq minutes. */
export function signatureValable(secret: string, corps: string, entete: unknown, maintenant = Math.floor(Date.now() / 1000)): boolean {
  if (typeof entete !== 'string') return false;
  const parties = new Map(entete.split(',').map((p) => [p.slice(0, p.indexOf('=')).trim(), p.slice(p.indexOf('=') + 1).trim()] as const));
  const secondes = Number(parties.get('t'));
  const recue = parties.get('v1') ?? '';
  if (!Number.isInteger(secondes) || Math.abs(maintenant - secondes) > TOLERANCE_SECONDES || !/^[0-9a-f]{64}$/.test(recue)) return false;
  const attendue = createHmac('sha256', secret).update(secondes + '.' + corps).digest();
  return timingSafeEqual(attendue, Buffer.from(recue, 'hex'));
}

const adresseDuSite = () => {
  const adresse = (process.env.HUMALIS_ADRESSE_SITE ?? '').trim().replace(/\/+$/, '');
  return /^https:\/\/[^/]|^http:\/\/localhost(:\d+)?$/.test(adresse) ? adresse : null;
};

/** La référence rendue par le relais : opaque pour lui, relue seulement après une signature vérifiée. */
const enReference = (donnee: string, id: string, champ: string) => Buffer.from(JSON.stringify([donnee, id, champ])).toString('base64url');
const deReference = (reference: unknown): { donnee: string; id: string; champ: string } | null => {
  if (typeof reference !== 'string') return null;
  try {
    const [donnee, id, champ] = JSON.parse(Buffer.from(reference, 'base64url').toString()) as unknown[];
    return typeof donnee === 'string' && typeof id === 'string' && typeof champ === 'string' ? { donnee, id, champ } : null;
  } catch {
    return null;
  }
};

export function creerPaiements<T, S>({ surConfirme, surErreur, env = process.env, transport = globalThis.fetch }: { surConfirme: (donnee: string, id: string, champ: string, montant: number) => Promise<void>; surErreur?: (erreur: unknown) => void; env?: Record<string, string | undefined>; transport?: typeof globalThis.fetch }) {
  return {
    async creer({ donnee, champ, id, centimes, retour }: { donnee: string; champ: string; id: string; centimes: number; retour: unknown }): Promise<{ url: string } | { erreur: string; statut: number }> {
      const r = reglages(env);
      const site = adresseDuSite();
      if (r.manque.length || !site) return { erreur: 'les paiements ne sont pas réglés sur ce serveur : renseignez ' + [...r.manque, ...(site ? [] : ['HUMALIS_ADRESSE_SITE'])].join(', ') + ' dans le .env', statut: 503 };
      if (!Number.isInteger(centimes) || centimes <= 0) return { erreur: 'ce montant ne peut pas être payé', statut: 400 };
      // Seulement un chemin de ce site : un lien de retour ne doit jamais mener ailleurs.
      const chemin = typeof retour === 'string' && /^\/(?!\/)/.test(retour) ? retour : '/';
      const corps = JSON.stringify({ reference: enReference(donnee, String(id), champ), montant: centimes, devise: r.devise, libelle: donnee, retour: site + chemin });
      // Un refus du relais (secret faux, service fermé) n'est pas un refus de la personne : il reste dans le journal,
      // et la page reçoit 502, jamais un 401 qui lui ferait croire sa session finie.
      try {
        const reponse = await transport(r.adresse, {
          method: 'POST',
          headers: { 'content-type': 'application/json', accept: 'application/json', 'x-humalis-signature': signer(r.secret, corps) },
          body: corps,
          signal: AbortSignal.timeout(15_000),
        });
        if (!reponse.ok) {
          await reponse.body?.cancel().catch(() => undefined);
          throw new Error('le relais a répondu ' + reponse.status);
        }
        const { url } = JSON.parse(await lireReponsePaiement(reponse)) as { url?: unknown };
        if (typeof url !== 'string' || !/^https:\/\/[^/\s]|^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(url)) throw new Error("le relais n'a pas rendu d'adresse https");
        return { url };
      } catch (erreur) {
        console.error('Le relais de paiement a refusé de commencer un paiement :', erreur instanceof Error ? erreur.message : erreur);
        return { erreur: "le paiement n'a pas pu commencer : le service de paiement a refusé la demande", statut: 502 };
      }
    },

    /** Le relais confirme ici. Le corps brut est nécessaire pour vérifier la signature. */
    webhook: [
      express.raw({ type: '*/*', limit: '1mb' }),
      (async (req, res) => {
        const r = reglages(env);
        if (r.manque.length) {
          res.status(503).json({ erreur: 'les paiements ne sont pas réglés sur ce serveur' });
          return;
        }
        const brut = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : '';
        if (!signatureValable(r.secret, brut, req.headers['x-humalis-signature'])) {
          res.status(400).json({ erreur: 'signature invalide' });
          return;
        }
        let evenement: { evenement?: unknown; reference?: unknown; montant?: unknown; devise?: unknown };
        try {
          evenement = JSON.parse(brut) as typeof evenement;
        } catch {
          res.status(400).json({ erreur: 'corps illisible' });
          return;
        }
        const cible = deReference(evenement.reference);
        if (!cible) {
          res.status(400).json({ erreur: 'référence inconnue' });
          return;
        }
        // Un moyen de paiement différé (virement, prélèvement) peut échouer après coup : la fiche reste impayée.
        if (evenement.evenement === 'echoue') {
          console.error('Un paiement a échoué pour « ' + cible.donnee + ' » ' + cible.id + ' : la fiche reste impayée.');
        } else if (evenement.evenement === 'paye') {
          if (typeof evenement.montant !== 'number' || !Number.isInteger(evenement.montant) || String(evenement.devise ?? '').toLowerCase() !== r.devise) {
            res.status(400).json({ erreur: 'montant ou devise illisible' });
            return;
          }
          try {
            await surConfirme(cible.donnee, cible.id, cible.champ, evenement.montant);
          } catch (erreur) {
            // Une erreur ici : rien n'a été écrit, et le relais doit rappeler.
            console.error('Un paiement n\'a pas été enregistré :', erreur instanceof Error ? erreur.message : erreur);
            // « quand une erreur arrive », s'il est écrit dans le serveur : le journal seul ne prévient personne.
            try {
              surErreur?.(erreur);
            } catch { /* Ce rapport ne doit jamais empêcher de répondre au relais. */ }
            res.status(500).end();
            return;
          }
        } else {
          res.status(400).json({ erreur: 'événement inconnu' });
          return;
        }
        res.json({ recu: true });
      }) as RequestHandler,
    ] as RequestHandler[],
  };
}
`;

/** Les gestionnaires de « en file d'attente avec N essais : » dans creerServeur. */
export function codeGestionnairesFileAttente(serveur: ServeurRI): string {
  const tachesFile: Extract<InstructionServeurRI, { type: 'fileAttente' }>[] = [];
  const blocs = [
    ...(serveur.taches ?? []).map((t) => t.corps),
    ...serveur.routes.flatMap((r) => [...(r.actions ?? []).map((a) => a.corps), r.apresCreation ?? [], r.apresModification ?? [], r.apresPaiement ?? []]),
    ...(serveur.projet?.receveurs ?? []).map((r) => r.corps),
    ...(serveur.websockets ?? []).flatMap((w) => [w.arrivee, w.message, w.depart]),
    ...(serveur.salons ?? []).flatMap((x) => [x.rejoint, x.quitte, x.pas, ...x.evenementsServeur.map((e) => e.corps)]),
  ];
  for (const bloc of blocs) {
    parcourir(bloc, (i) => {
      if (i.type === 'fileAttente') tachesFile.push(i);
    });
  }
  if (tachesFile.length === 0) return '';
  const ecriture = new Ecriture(serveur);
  const entrees = tachesFile.map((t) => {
    const varsFiches = t.fiches.map((f) => `      const ${fiche(f)} = (donnees.fiches[${chaine(f)}] ?? {}) as Record<string, unknown>;`).join('\n');
    const varsLocaux = t.locaux.map((l) => `      const l_${camel(l)}: unknown = donnees.locaux[${chaine(l)}];`).join('\n');
    const corps = ecriture.lignes(t.corps, '      ');
    return `    ${chaine(t.nom)}: async (donnees) => {
      const s = stockages;
      const travail = nouveauTravail();
${varsFiches ? varsFiches + '\n' : ''}${varsLocaux ? varsLocaux + '\n' : ''}${corps}
      for (const apres of travail.apres) await apres();
    },`;
  });
  return `  const gestionnairesFileAttente: Record<string, (donnees: { fiches: Record<string, Record<string, unknown>>; locaux: Record<string, unknown> }) => Promise<void>> = {\n${entrees.join('\n')}\n  };\n  const { reveiller: reveillerFileAttente } = demarrerFileAttente({ magasin: fileAttente, gestionnaires: gestionnairesFileAttente, baseDelaiMs: baseDelaiFileAttenteMs, journal: (m) => console.error(m) });\n`;
}

/** « avant chaque requete : » et « avant chaque requete vers "…" : » (après la sécurité d'Astratra). */
export function codeAvantRequetes(serveur: ServeurRI, adresseApi: (adresse: string) => string): string {
  const liste = serveur.avantRequetes ?? [];
  if (liste.length === 0) return '';
  const ecriture = new Ecriture(serveur, undefined, true);
  return liste
    .map((avant) => {
      const corps = ecriture.lignes(avant.corps, '          ');
      const montage = avant.route ? `${chaine(adresseApi(avant.route))}, ` : '';
      // Une écriture passe d'abord le contrôle CSRF du pack, le même que celui des routes : ce traitement vient après la
      // sécurité, jamais à sa place (il ne peut que refuser).
      return `      app.use(${montage}(req: express.Request, res: express.Response, next: express.NextFunction) => (['GET', 'HEAD', 'OPTIONS'].includes(req.method) ? next() : csrfMiddleware(req, res, next)), async (req: express.Request, res: express.Response, next: express.NextFunction) => {
        try {
          const s = stockages;
          const travail = nouveauTravail();
          const dejaEnvoyees: unknown[] = [];
          const envoyer = async (cible: string, donnees: Record<string, unknown>) => { dejaEnvoyees.push({ cible, donnees }); };
${corps}
          next();
        } catch (erreur) {
          if (erreur instanceof Refus) {
            res.status(erreur.statut).json({ erreur: erreur.message });
            return;
          }
          next(erreur);
        }
      });\n`;
    })
    .join('');
}

/** « quand on recoit GET|POST|PUT|PATCH|DELETE "/…" [avec …] : » : adresses libres sur le serveur. */
export function codeRequetesLibres(serveur: ServeurRI): string {
  const liste = serveur.requetesLibres ?? [];
  if (liste.length === 0) return '';
  const ordonnees = [...liste].sort((a, b) => {
    const segA = a.chemin.split('/').filter(Boolean);
    const segB = b.chemin.split('/').filter(Boolean);
    if (segB.length !== segA.length) return segB.length - segA.length;
    return segB.filter((s) => !s.startsWith(':')).length - segA.filter((s) => !s.startsWith(':')).length;
  });
  const lignes = ordonnees
    .map((rl) => {
      const methode = rl.methode.toLowerCase();
      const paramsChemin = parametresDuChemin(rl.chemin);
      const ecriture = new Ecriture(serveur, undefined, true);
      const corps = ecriture.lignes(rl.corps, '            ');
      const ecrit = contientEcriture(rl.corps);
      const garde = rl.qui ? gardeAction(rl.qui) : 'refuse';
      const csrf = rl.qui && rl.methode !== 'GET' ? ', csrfMiddleware' : '';
      const cache = rl.methode === 'GET' ? (rl.qui === 'tout_le_monde' ? 'lecturePublique, ' : 'lecturePrivee, ') : '';
      const paramsEntree = rl.parametres ?? [];
      const depuisQuery = rl.methode === 'GET' || rl.methode === 'DELETE';
      const lectureEntrees = paramsEntree.length
        ? depuisQuery
          ? `          const brutEntrees: Record<string, unknown> = {};
          const q = (req.query ?? {}) as Record<string, unknown>;
${paramsEntree
  .map((p) => {
    const cle = chaine(camel(p.nom));
    if (p.type.genre === 'nombre') {
      return `          if (q[${cle}] !== undefined) { const n = Number(q[${cle}]); brutEntrees[${cle}] = Number.isFinite(n) && String(q[${cle}]).trim() !== '' ? n : q[${cle}]; }`;
    }
    if (p.type.genre === 'booleen') {
      return `          if (q[${cle}] !== undefined) brutEntrees[${cle}] = q[${cle}] === 'true' ? true : q[${cle}] === 'false' ? false : q[${cle}];`;
    }
    return `          if (q[${cle}] !== undefined) brutEntrees[${cle}] = q[${cle}];`;
  })
  .join('\n')}
          const entrees = verifierEnvoi({ ${paramsEntree.map((p) => `${chaine(camel(p.nom))}: ${schemaDe(p.type)}`).join(', ')} } as const, brutEntrees, true);
          if ('erreur' in entrees) { res.status(400).json({ erreur: entrees.erreur }); return; }
${paramsEntree.map((p) => `          const ${repereNom(p.nom, rl.ligne)}l_${camel(p.nom)} = entrees.valeur[${chaine(camel(p.nom))}];`).join('\n')}`
          : `          const entrees = verifierEnvoi({ ${paramsEntree.map((p) => `${chaine(camel(p.nom))}: ${schemaDe(p.type)}`).join(', ')} } as const, req.body, true);
          if ('erreur' in entrees) { res.status(400).json({ erreur: entrees.erreur }); return; }
${paramsEntree.map((p) => `          const ${repereNom(p.nom, rl.ligne)}l_${camel(p.nom)} = entrees.valeur[${chaine(camel(p.nom))}];`).join('\n')}`
        : '';
      const lectureChemin = paramsChemin
        .map((p) => `          const ${repereNom(p, rl.ligne)}l_${camel(p)} = String(req.params[${chaine(p)}] ?? '');`)
        .join('\n');
      const blocExec = ecrit
        ? `          const sortie = await transaction(async (s): Promise<{ statut: number; corps?: unknown } | undefined> => {
            recommencer(travail);
${corps}
            return undefined;
          });
          terminer(travail${avecAnnonces(serveur) ? ', direct.annonce' : ''});`
        : `          const sortie = await (async (): Promise<{ statut: number; corps?: unknown } | undefined> => {
            const s = stockages;
            void s;
${corps}
            return undefined;
          })();
          terminer(travail${avecAnnonces(serveur) ? ', direct.annonce' : ''});`;

      return `      // « quand on recoit ${rl.methode} "${enCommentaire(rl.chemin)}" » (ligne ${rl.ligne}).
      routeRequetesLibres.${methode}(${chaine(rl.chemin)}, verifierMorceauxAdresse, ${cache}${garde}${csrf}, async (req, res, next) => {
        try {
          const moi: Record<string, unknown> = ((req as unknown as { user?: Record<string, unknown> }).user) ?? {};
          void moi;
          const travail = nouveauTravail();
${lectureChemin ? lectureChemin + '\n' : ''}${lectureEntrees ? lectureEntrees + '\n' : ''}${blocExec}
          if (!sortie) { res.status(204).end(); return; }
          if (sortie.corps === undefined || sortie.statut === 204) res.status(sortie.statut).end();
          else res.status(sortie.statut).json(sortie.corps);
        } catch (erreur) {
          if (erreur instanceof Refus) {
            res.status(erreur.statut).json({ erreur: erreur.message });
            return;
          }
          next(erreur);
        }
      });
`;
    })
    .join('');
  return `      const routeRequetesLibres = express.Router();\n${lignes}      app.use(routeRequetesLibres);\n`;
}

/** Les tâches : lancées seulement par demarrer.ts, jamais dans les tests. */
export function codeTaches(serveur: ServeurRI): string {
  if (!serveur.taches?.length) return '';
  const taches = serveur.taches.map((t) => {
    // Une tâche « une par une » ouvre elle-même une transaction par tour ; une tâche qui appelle l'IA ou un agent sort de la transaction globale.
    const parTour = t.corps.some((i) => i.type === 'pourChaque' && 'donnee' in i && i.uneParUne);
    const horsTransaction = !parTour && contientAppelIa(t.corps);
    const annonce = avecAnnonces(serveur) ? 'direct.annonce' : undefined;
    return `        {
          nom: ${chaine(t.nom)},
          frequence: ${JSON.stringify(t.frequence)},${parTour ? '\n          parTour: true,' : ''}${horsTransaction ? '\n          horsTransaction: true,' : ''}
          travail: async (${parTour ? '_travail, _s, enTransaction' : horsTransaction ? 'travail, _s, _enTransaction' : 'travail, s'}) => {
${horsTransaction ? '            const s = stockages;\n            void s;\n            void _enTransaction;\n' : ''}${new Ecriture(serveur, undefined, false, annonce).lignes(t.corps, '            ')}
          },
        },`;
  });
  return `      if (reclamerTache) {
        lancerTaches<typeof stockages>([
${taches.join('\n')}
        ], reclamerTache, transaction${avecAnnonces(serveur) ? ', direct.annonce' : ''});
      }
`;
}

/**
 * « websocket "partie" pour joueur : » : /ws/partie. La demande de connexion passe par Express et par les mêmes gardes
 * qu'une route (session, rôle, limites) ; une page d'un autre site ne l'ouvre pas avec les cookies de la personne.
 * Chaque événement se joue dans une transaction, comme une tâche ; ce qu'il envoie part ensuite.
 */
export function codeWebsockets(serveur: ServeurRI): string {
  if (!avecWebsockets(serveur)) return '';
  const annonce = avecAnnonces(serveur) ? 'direct.annonce' : undefined;
  const websockets = serveur.websockets ?? [];
  const evenements = websockets.map((w) => {
    const branches = (['arrivee', 'message', 'depart'] as const).filter((q) => w[q].length > 0).map((q) => `          if (quand === '${q}') {\n${new Ecriture(serveur, undefined, false, annonce).lignes(w[q], '            ')}\n          }`);
    return `        ${chaine(w.nom)}: async (quand, s, travail, l_client, l_message, envoisWs) => {\n${branches.join('\n')}\n        },`;
  });
  const garde = (pour: string[]) => (pour.includes('tous') ? '' : pour.includes('connecte') ? '...acces.connecte, ' : `...acces.roles(${JSON.stringify(pour)}), `);
  const gardes = websockets.map((w) => `      routeWebsockets.get(${chaine(`/ws/${w.nom}`)}, ${garde(w.pour)}(req, res) => ouvrirOuRefuser(req, res, ${w.pour.includes('tous') ? 'false' : 'true'}));`);
  const gardesSalons = (serveur.salons ?? []).map((x) => `      routeWebsockets.get(${chaine(`/humalis/salons/${x.nom}`)}, ${garde(x.pour)}(req, res) => ouvrirOuRefuser(req, res, ${x.pour.includes('tous') ? 'false' : 'true'}));`);
  return `      // Les websockets : « websocket "…" pour … »${serveur.salons?.length ? ' et les salons du multijoueur' : ''}. HUMALIS_WEBSOCKET_ORIGINES : les sites d'une autre
      // adresse qui peuvent les ouvrir (un client hors navigateur n'envoie pas d'origine). HUMALIS_WEBSOCKET_MAX : connexions par websocket.
      type StockagesWs = Parameters<Parameters<typeof transaction>[0]>[0];
      type EnvoisWs = Record<'client' | 'tous', (texte: string) => void>;
      const evenementsWebsocket: Record<string, (quand: 'arrivee' | 'message' | 'depart', s: StockagesWs, travail: ReturnType<typeof nouveauTravail>, l_client: Record<string, unknown>, l_message: Record<string, unknown>, envoisWs: EnvoisWs) => Promise<void>> = {
${evenements.join('\n')}
      };
      const clientsWebsocket = new Map<string, Set<ClientWebsocket>>(Object.keys(evenementsWebsocket).map((nom) => [nom, new Set()]));
      const originesWebsocket = (process.env.HUMALIS_WEBSOCKET_ORIGINES ?? '').split(',').map((o) => o.trim()).filter(Boolean);
      const maximumWebsocket = Number(process.env.HUMALIS_WEBSOCKET_MAX ?? 10000);
      /** Une demande passée par les gardes : la connexion s'ouvre ; une lecture ordinaire de l'adresse reçoit 426. */
      const ouvrirOuRefuser = (req: express.Request, res: express.Response, avecCompte: boolean) => {
        const ouvrir = (req as unknown as { humalisWebsocket?: (compte: string | null) => void }).humalisWebsocket;
        if (!ouvrir) {
          res.status(426).json({ erreur: 'cette adresse attend une connexion WebSocket' });
          return;
        }
        const id = (req as unknown as { user?: { id?: unknown } }).user?.id;
        ouvrir(avecCompte && id !== undefined ? String(id) : null);
      };
      const routeWebsockets = express.Router();
${[...gardes, ...gardesSalons].join('\n')}
      app.use(routeWebsockets);
      const ouvrirWebsocket = (nom: string, req: DemandeWs, socket: Duplex, tete: Buffer, compte: string | null) => {
        const clients = clientsWebsocket.get(nom)!;
        const evenement = evenementsWebsocket[nom]!;
        let suite: Promise<void> = Promise.resolve();
        let enAttente = 0;
        let coupe = false;
        const envoisWs: EnvoisWs = {
          client: (texte) => client.envoyer(texte),
          tous: (texte) => { for (const autre of clients) autre.envoyer(texte); },
        };
        // Les événements d'un même client se jouent dans l'ordre ; un client qui en envoie plus que le serveur n'en
        // traite (cent en attente) est fermé (1008).
        const jouer = (quand: 'arrivee' | 'message' | 'depart', texte?: string) => {
          if (quand === 'message' && coupe) return;
          if (enAttente >= 100 && quand === 'message') {
            coupe = true;
            client.fermer(1008, 'trop de messages');
            return;
          }
          enAttente++;
          suite = suite.then(async () => {
            const travail = nouveauTravail();
            await transaction((s) => {
              recommencer(travail);
              return evenement(quand, s, travail, { id: client.id, compte }, { texte: texte ?? '' }, envoisWs);
            });
            terminer(travail${annonce ? `, ${annonce}` : ''});
          }).catch((erreur: unknown) => journaliserErreur(erreur, \`websocket \${nom}\`)).finally(() => { enAttente--; });
        };
        const client = accepterWebsocket(req, socket, tete, {
          message: (texte) => jouer('message', texte),
          fin: () => {
            coupe = true;
            clients.delete(client);
            jouer('depart');
          },
        });
        clients.add(client);
        jouer('arrivee');
      };
${codeSalons(serveur, annonce)}      /** Le serveur HTTP reçoit les demandes de websocket (« Upgrade ») : chacune traverse l'application et ses gardes. */
      brancherWebsockets = (serveurHttp: ServeurHttpWs, application: unknown) => {
        serveurHttp.on('upgrade', (req: DemandeWs, socket: Duplex, tete: Buffer) => {
          socket.on('error', () => socket.destroy());
          const nom = /^\\/ws\\/([a-z0-9][a-z0-9-]*)\\/?(?:\\?.*)?$/.exec(req.url ?? '')?.[1];
          const salon = /^\\/humalis\\/salons\\/([a-z0-9][a-z0-9-]*)\\/?(?:\\?.*)?$/.exec(req.url ?? '')?.[1];
          const clients = nom === undefined ? undefined : clientsWebsocket.get(nom);
          const salonConnu = salon !== undefined && nomsDesSalons.has(salon);
          if (!clients && !salonConnu) return refuserWebsocket(socket, 404, "ce websocket n'existe pas");
          if (!estDemandeWebsocket(req)) return refuserWebsocket(socket, 400, 'une demande WebSocket (version 13) est attendue');
          if (!origineAcceptee(req, originesWebsocket, Number(process.env.HUMALIS_RELAIS) > 0)) return refuserWebsocket(socket, 403, "une page d'un autre site ne peut pas ouvrir ce websocket");
          const actives = salonConnu ? (connexionsSalons.get(salon) ?? 0) : clients!.size;
          if (actives >= maximumWebsocket) return refuserWebsocket(socket, 503, 'trop de connexions : réessayez plus tard');
          const res = new ReponseHttpWs(req);
          res.assignSocket(socket as Socket);
          // Un refus ferme la connexion : elle ne resservira pas pour une autre demande.
          res.shouldKeepAlive = false;
          res.setHeader('Connection', 'close');
          let ouvert = false;
          (req as unknown as { humalisWebsocket?: (compte: string | null) => void }).humalisWebsocket = (compte) => {
            ouvert = true;
            res.detachSocket(socket as Socket);
            if (salonConnu) ouvrirSalon(salon, req, socket, tete, compte);
            else ouvrirWebsocket(nom!, req, socket, tete, compte);
          };
          // Refusée par une garde (401, 403, 429…) : la réponse est écrite, puis la connexion se ferme.
          res.on('finish', () => { if (!ouvert) socket.end(); });
          (application as (req: DemandeWs, res: ReponseHttpWs) => void)(req, res);
        });
      };
`;
}

/**
 * Les salons du multijoueur (« salon "circuit" jusqu'a 8 joueurs … ») : le noyau src/humalis/salons.ts, et ses
 * protections venues de @astratra/security : les jetons de reprise sont signés et vérifiés par signJwt et verifyJwt
 * (HS256, une clé tirée au démarrage : un salon vit dans la mémoire de ce processus, son jeton n'a pas à lui survivre),
 * les messages sont comptés par createMemoryRateLimitStore (une fenêtre d'une seconde). Chaque bloc se joue dans une
 * transaction, comme un websocket ; un pas qui ne touche pas aux données n'en ouvre pas.
 */
export function codeSalons(serveur: ServeurRI, annonce: string | undefined): string {
  const salons = serveur.salons ?? [];
  if (!salons.length) return '      const nomsDesSalons = new Set<string>();\n      const connexionsSalons = new Map<string, number>();\n      const ouvrirSalon = (_nom: string, _req: DemandeWs, socket: Duplex, _tete: Buffer, _compte: string | null) => { socket.destroy(); };\n';
  const blocs = salons.map((x) => {
    const ecrire = (corps: InstructionServeurRI[]) => new Ecriture(serveur, undefined, false, annonce).lignes(corps, '            ');
    const branches = [
      ...(['rejoint', 'quitte', 'pas'] as const).filter((q) => x[q].length > 0).map((q) => `          if (quand === '${q}') {\n${ecrire(x[q])}\n          }`),
      ...x.evenementsServeur.map((e) => `          if (quand === 'evenement' && evenement === ${chaine(e.nom)}) {\n${ecrire(e.corps)}\n          }`),
    ];
    return `        ${chaine(x.nom)}: async (quand, s, travail, l_joueur, l_evenement, l_ecart, l_joueurs_du_salon, envoisSalon, evenement) => {\n${branches.join('\n')}\n        },`;
  });
  const regles = salons.map((x) => `        { nom: ${chaine(x.nom)}, max: ${x.max}, cadence: ${x.cadence}, evenementsClients: ${JSON.stringify(x.evenementsClients)}, evenementsServeur: ${JSON.stringify(x.evenementsServeur.map((e) => e.nom))}, avecPas: ${x.pas.length > 0} },`);
  const pasEcrits = salons.filter((x) => x.pasEcrit).map((x) => x.nom);
  return `      // Les salons du multijoueur : « salon "…" jusqu'a … joueurs ». HUMALIS_SALONS_MAX : salons ouverts en même temps.
      type BlocSalon = (quand: QuandSalon, s: StockagesWs, travail: ReturnType<typeof nouveauTravail>, l_joueur: Record<string, unknown>, l_evenement: Record<string, unknown>, l_ecart: number, l_joueurs_du_salon: Record<string, unknown>[], envoisSalon: (nom: string, valeur: unknown) => void, evenement?: string) => Promise<void>;
      const blocsSalon: Record<string, BlocSalon> = {
${blocs.join('\n')}
      };
      const nomsDesSalons = new Set<string>(${JSON.stringify(salons.map((x) => x.nom))});
      const pasEcrits = new Set<string>(${JSON.stringify(pasEcrits)});
      const cleSalons = randomBytes(32);
      const compteursSalons = createMemoryRateLimitStore();
      compteursSalons.init?.({ windowMs: 1000 });
      const sallesDuJeu = creerSalons([
${regles.join('\n')}
      ], {
        jouer: async (nom, quand, contexte, evenement) => {
          const bloc = blocsSalon[nom]!;
          const travail = nouveauTravail();
          const jouerBloc = (s: StockagesWs) => {
            recommencer(travail);
            return bloc(quand, s, travail, contexte.joueur ?? {}, contexte.evenement ?? {}, contexte.ecart ?? 0, contexte.joueurs, contexte.envoyer, evenement);
          };
          if (quand === 'pas' && !pasEcrits.has(nom)) await jouerBloc(undefined as unknown as StockagesWs);
          else await transaction(jouerBloc);
          terminer(travail${annonce ? `, ${annonce}` : ''});
        },
        signer: (charge: ChargeJeton) => signJwt({ ...charge }, cleSalons, { algorithm: 'HS256', expiresIn: '1h', audience: 'humalis-salon' }),
        verifier: (jeton: string) => {
          try {
            const lue = verifyJwt<Record<string, unknown>>(jeton, cleSalons, { algorithms: ['HS256'], audience: 'humalis-salon' });
            return typeof lue.s === 'string' && typeof lue.i === 'string' && typeof lue.j === 'string' && (lue.c === null || typeof lue.c === 'string') ? { s: lue.s, i: lue.i, j: lue.j, c: lue.c } : null;
          } catch {
            return null;
          }
        },
        compter: async (cle: string) => (await compteursSalons.increment(cle)).totalHits,
        journal: (message: string) => journaliserErreur(new Error(message), 'salons'),
        salonsMax: Number(process.env.HUMALIS_SALONS_MAX ?? 1000),
        relais: {
          publier: (message: string) => { if (cacheHumalis.pret()) void cacheHumalis.publier('salons', message).catch(() => undefined); },
          abonner: (faire: (message: string) => void) => cacheHumalis.abonner('salons', faire),
          garderCode: (code: string, info: { id: string; nom: string; prive: boolean }) => cacheHumalis.garderBrut('salon:' + code, JSON.stringify(info), 86400),
          lireCode: async (code: string) => {
            const lu = await cacheHumalis.lireBrut('salon:' + code);
            if (!lu) return null;
            try { return JSON.parse(lu) as { id: string; nom: string; prive: boolean }; } catch { return null; }
          },
        },
      });
      const connexionsSalons = new Map<string, number>();
      const ouvrirSalon = (nom: string, req: DemandeWs, socket: Duplex, tete: Buffer, compte: string | null) => {
        connexionsSalons.set(nom, (connexionsSalons.get(nom) ?? 0) + 1);
        let ecoute: EcouteSalon | undefined;
        let compteDefait = false;
        const connexion = accepterWebsocket(req, socket, tete, {
          message: (texte) => ecoute?.message(texte),
          fin: () => {
            if (!compteDefait) {
              compteDefait = true;
              const reste = (connexionsSalons.get(nom) ?? 1) - 1;
              if (reste <= 0) connexionsSalons.delete(nom);
              else connexionsSalons.set(nom, reste);
            }
            ecoute?.fin();
          },
        });
        ecoute = sallesDuJeu.accueillir(nom, connexion, compte);
      };
`;
}

/** Partout où le serveur écoute (demarrer.ts, les essais), ses websockets sont branchés sur l'application entière. */
export const BRANCHER_WEBSOCKETS = `  const ecouterHttp = application.listen.bind(application) as (...args: unknown[]) => ServeurHttpWs;
  (application as unknown as { listen: (...args: unknown[]) => ServeurHttpWs }).listen = (...args: unknown[]) => {
    const serveurHttp = ecouterHttp(...args);
    brancherWebsockets?.(serveurHttp, application);
    return serveurHttp;
  };
  // Un serveur HTTP créé à part (demarrer.ts : createServer(app)) se branche par là.
  (application as unknown as { brancherWebsockets: (serveurHttp: ServeurHttpWs) => void }).brancherWebsockets = (serveurHttp) => brancherWebsockets?.(serveurHttp, application);
`;

export const IMPORT_WEBSOCKETS = `import { ServerResponse as ReponseHttpWs, type IncomingMessage as DemandeWs, type Server as ServeurHttpWs } from 'node:http';
import type { Socket } from 'node:net';
import type { Duplex } from 'node:stream';
import { accepterWebsocket, estDemandeWebsocket, origineAcceptee, refuserWebsocket, type ClientWebsocket } from './humalis/websocket.js';
`;

/** Les salons du multijoueur : le noyau, et les outils d'Astratra qui le protègent. */
export const IMPORT_SALONS = `import { randomBytes } from 'node:crypto';
import { createMemoryRateLimitStore, signJwt, verifyJwt } from '@astratra/security';
import { creerSalons, type ChargeJeton, type EcouteSalon, type QuandSalon } from './humalis/salons.js';
`;

export const ENV_SALONS = `# Les salons du multijoueur (« salon "…" jusqu'a … joueurs ») : le nombre de salons ouverts en même temps (1000 par
# défaut). Un salon vit dans la mémoire d'un exemplaire du serveur : avec plusieurs exemplaires, gardez chaque joueur
# sur le même (affinité de connexion), ou servez les salons depuis un seul exemplaire.
HUMALIS_SALONS_MAX=
`;

export const ENV_WEBSOCKETS = `# Les websockets (« websocket "…" pour … ») : les sites d'une autre adresse que ce serveur qui peuvent les ouvrir,
# séparés par des virgules (https://app.exemple.fr). Une application native n'en a pas besoin. Et le nombre de
# connexions par websocket (10000 par défaut). Avec plusieurs exemplaires, « envoyer … a tous » joint les clients
# de l'exemplaire qui envoie.
HUMALIS_WEBSOCKET_ORIGINES=
HUMALIS_WEBSOCKET_MAX=
`;


/** src/humalis/logique.ts */
export const LOGIQUE = String.raw`import type pg from 'pg';
import { journalMemoire, type Stockage } from './stockage.js';
import { horsBornes, type Bornes } from './verifier.js';

/** Produit par Humalis : ce qui s'exécute sur le serveur, en transaction, et les tâches planifiées. */
export class Refus extends Error {
  constructor(message: string, public readonly statut = 400) {
    super(message);
  }
}

/**
 * Ce que le serveur écrit lui-même (« changer », « creer ») garde les limites du champ, comme une écriture venue d'une
 * page : un nombre fini, dans ses bornes, entier s'il doit l'être ; un texte et une liste de la bonne taille.
 */
export function garderLimites(champ: string, valeur: unknown, bornes?: Bornes): void {
  if (typeof valeur === 'number' && !Number.isFinite(valeur)) throw new Refus('le champ « ' + champ + ' » doit être un nombre');
  const faute = horsBornes(valeur, bornes);
  if (faute) throw new Refus('le champ « ' + champ + ' » ' + faute);
}

export interface Travail {
  ecrites: Map<string, Set<string>>;
  apres: (() => Promise<unknown>)[];
}
export const nouveauTravail = (): Travail => ({ ecrites: new Map(), apres: [] });

/**
 * Au début de chaque essai d'une transaction : la base en rejoue une sur un conflit (base de documents, interblocage
 * MySQL), et rien de ce que l'essai abandonné avait prévu (e-mails, notifications, annonces) ne doit partir.
 */
export function recommencer(travail: Travail): void {
  travail.ecrites.clear();
  travail.apres.length = 0;
}

export function noter(travail: Travail, donnee: string, groupe?: unknown): void {
  const groupes = travail.ecrites.get(donnee) ?? new Set<string>();
  if (typeof groupe === 'string') groupes.add(groupe);
  travail.ecrites.set(donnee, groupes);
}

/** Une fois tout validé : on annonce, et ce qui part vers l'extérieur ne fait plus rien échouer. */
export function terminer(travail: Travail, annoncer?: (cle: string) => void): void {
  if (annoncer) {
    for (const [donnee, groupes] of travail.ecrites) {
      annoncer(donnee);
      for (const groupe of groupes) annoncer(donnee + '|' + groupe);
    }
  }
  for (const envoi of travail.apres) envoi().catch((erreur: unknown) => console.error('Un envoi du serveur a échoué :', erreur instanceof Error ? erreur.message : erreur));
}

export const enTexte = (valeur: unknown): string => (valeur === null || valeur === undefined ? '' : Array.isArray(valeur) ? valeur.map((v) => (v === null || v === undefined ? '' : String(v))).filter(Boolean).join(', ') : String(valeur));
export const estVide = (valeur: unknown) => valeur === null || valeur === undefined || valeur === '' || (Array.isArray(valeur) && valeur.length === 0);
/** « somme de … », « nombre de … » : une liste vide donne 0. */
export function agreger(operation: string, lignes: Record<string, unknown>[], champ?: string): number {
  if (operation === 'nombre') return lignes.length;
  const valeurs = lignes.map((l) => Number(l[champ as string])).filter(Number.isFinite);
  if (valeurs.length === 0) return 0;
  if (operation === 'minimum') return Math.min(...valeurs);
  if (operation === 'maximum') return Math.max(...valeurs);
  const somme = valeurs.reduce((a, b) => a + b, 0);
  return operation === 'moyenne' ? somme / valeurs.length : somme;
}

/** Un résumé : une fiche de calculs, ou une par valeur du champ « regroupe par ». */
export function resumer(lignes: Record<string, unknown>[], calculs: { nom: string; operation: string; champ?: string }[], regroupePar?: string): unknown {
  const calculer = (groupe: Record<string, unknown>[]) => Object.fromEntries(calculs.map((c) => [c.nom, agreger(c.operation, groupe, c.champ)]));
  if (regroupePar === undefined) return calculer(lignes);
  const groupes = new Map<unknown, Record<string, unknown>[]>();
  for (const ligne of lignes) groupes.set(ligne[regroupePar], [...(groupes.get(ligne[regroupePar]) ?? []), ligne]);
  return [...groupes].map(([valeur, groupe]) => ({ [regroupePar]: valeur, ...calculer(groupe) }));
}

/** Une fiche ou une liste se compare par son contenu ; un nombre ou un texte, tel quel. */
export const contient = (liste: unknown, valeur: unknown) => (Array.isArray(liste)
  ? (typeof valeur === 'object' && valeur !== null ? liste.some((v) => egalHumalis(v, valeur)) : liste.includes(valeur))
  : typeof liste === 'string' && liste.includes(enTexte(valeur)));

/**
 * Tout ou rien. Avec une clé, les transactions qui la partagent passent l'une après l'autre, même entre exemplaires du serveur : une
 * limite (« au plus trois par personne ») se compte alors sur ce que la précédente a vraiment gardé.
 */
export type Transaction<S> = <T>(corps: (s: S) => Promise<T>, cle?: string) => Promise<T>;

/**
 * Sans base : une transaction à la fois. Annulée, elle défait seulement ses propres écritures (journalMemoire),
 * jamais celles qu'une autre requête a faites pendant ce temps.
 */
export function transactionMemoire<S>(stockages: S): Transaction<S> {
  let file: Promise<unknown> = Promise.resolve();
  return <T>(corps: (s: S) => Promise<T>) => {
    const suite = file.then(async () => {
      const annulations: (() => void)[] = [];
      try {
        return await journalMemoire.run(annulations, () => corps(stockages));
      } catch (erreur) {
        for (const annuler of annulations.reverse()) annuler();
        throw erreur;
      }
    });
    file = suite.catch(() => undefined);
    return suite;
  };
}

export function transactionPostgres<S>(pool: pg.Pool, fabriquer: (client: pg.PoolClient) => S): Transaction<S> {
  return async <T>(corps: (s: S) => Promise<T>, cle?: string) => {
    for (let essai = 1; ; essai++) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        // Rendu par la base à la fin de la transaction, réussie ou non.
        if (cle !== undefined) await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [cle]);
        const resultat = await corps(fabriquer(client));
        await client.query('COMMIT');
        return resultat;
      } catch (erreur) {
        await client.query('ROLLBACK').catch(() => undefined);
        // Un autre programme a écrit au même moment à la même place (journal scellé d'une table existante) : tout recommence, cinq fois au plus.
        if (essai < 5 && (erreur as { rejouable?: unknown } | null)?.rejouable === true) continue;
        throw erreur;
      } finally {
        client.release();
      }
    }
  };
}

export type Frequence = { genre: 'heure' } | { genre: 'jour'; heure: number; minute: number } | { genre: 'semaine'; jour: number; heure: number; minute: number };
/** rendre : une tâche qui a échoué rend sa période, et le tour suivant (une minute plus tard) la retente. */
export type Reclamer = ((nom: string, periode: string) => Promise<boolean>) & { rendre?: (nom: string, periode: string) => Promise<void> };

const deux = (n: number) => String(n).padStart(2, '0');

/** La période en cours, ou null hors de l'heure qui suit le moment prévu : un serveur qui redémarre rattrape, sans excès. */
export function periodeDe(frequence: Frequence, maintenant: Date): string | null {
  const jour = maintenant.getFullYear() + '-' + deux(maintenant.getMonth() + 1) + '-' + deux(maintenant.getDate());
  if (frequence.genre === 'heure') return jour + 'T' + deux(maintenant.getHours());
  if (frequence.genre === 'semaine' && maintenant.getDay() !== frequence.jour) return null;
  const minutes = maintenant.getHours() * 60 + maintenant.getMinutes();
  const prevu = frequence.heure * 60 + frequence.minute;
  return minutes >= prevu && minutes < prevu + 60 ? jour : null;
}

/**
 * Une période ne se prend que si elle est plus récente que celle gardée (les périodes s'écrivent année, mois, jour,
 * heure : leur ordre de texte est celui du temps). « Différente » ne suffisait pas : deux exemplaires qui ne sont pas
 * d'accord sur l'heure (deux fuseaux, deux horloges) se reprenaient la tâche à tour de rôle, et elle tournait à chaque
 * minute. Une période rendue après un échec vaut « » : toute autre la reprend.
 */
export function reclamerMemoire(): Reclamer {
  const faites = new Map<string, string>();
  const prendre = async (nom: string, periode: string) => {
    if ((faites.get(nom) ?? '') >= periode) return false;
    faites.set(nom, periode);
    return true;
  };
  return Object.assign(prendre, {
    rendre: async (nom: string, periode: string) => {
      if (faites.get(nom) === periode) faites.delete(nom);
    },
  });
}

/** Plusieurs serveurs : la base donne chaque période à un seul d'entre eux. */
export function reclamerPostgres(pool: pg.Pool): Reclamer {
  let prete: Promise<unknown> | undefined;
  const prendre = async (nom: string, periode: string) => {
    await (prete ??= pool.query('CREATE TABLE IF NOT EXISTS humalis_taches (nom TEXT PRIMARY KEY, periode TEXT NOT NULL)'));
    const { rowCount } = await pool.query('INSERT INTO humalis_taches (nom, periode) VALUES ($1, $2) ON CONFLICT (nom) DO UPDATE SET periode = EXCLUDED.periode WHERE humalis_taches.periode < EXCLUDED.periode', [nom, periode]);
    return (rowCount ?? 0) > 0;
  };
  return Object.assign(prendre, {
    rendre: async (nom: string, periode: string) => {
      await pool.query("UPDATE humalis_taches SET periode = '' WHERE nom = $1 AND periode = $2", [nom, periode]);
    },
  });
}

export interface Tache<S> {
  nom: string;
  frequence: Frequence;
  /** « , une par une » : la tâche ouvre une transaction par tour (enTransaction), au lieu d'une seule pour tout. */
  parTour?: true;
  /** Tâche contenant un appel IA ou agent : tourne hors transaction globale (ne retient jamais de connexion en base). */
  horsTransaction?: true;
  travail: (travail: Travail, s: S, enTransaction: <T>(corps: (s: S) => Promise<T>) => Promise<T>) => Promise<void>;
}

export function lancerTaches<S>(taches: Tache<S>[], reclamer: Reclamer, transaction: Transaction<S>, annoncer?: (cle: string) => void): void {
  const tourner = async () => {
    for (const tache of taches) {
      let prise: string | null = null;
      try {
        const periode = periodeDe(tache.frequence, new Date());
        if (periode === null || !(await reclamer(tache.nom, periode))) continue;
        prise = periode;
        const travail = nouveauTravail();
        if (tache.parTour || tache.horsTransaction) await tache.travail(travail, undefined as S, transaction);
        else {
          await transaction((s) => {
            recommencer(travail);
            return tache.travail(travail, s, transaction);
          });
        }
        terminer(travail, annoncer);
      } catch (erreur) {
        // Un réglage qui manque (« réglez « DEEPL_CLE » dans l'environnement ») ne se règle pas en une minute : la tâche
        // attend sa prochaine période, au lieu d'écrire la même erreur chaque minute.
        // Une tâche « une par une » a déjà écrit ses tours réussis : elle reprend à sa prochaine période.
        const reglage = tache.parTour === true || (erreur instanceof Error && erreur.message.includes('réglez « '));
        console.error('La tâche « ' + tache.nom + ' » a échoué' + (prise !== null ? (reglage ? ' : elle reprendra à sa prochaine période' : ' : elle sera retentée dans une minute') : '') + ' :', erreur instanceof Error ? erreur.message : erreur);
        // Rien n'a été fait (la transaction est annulée) : la période revient, pour un nouvel essai tant qu'elle dure.
        if (prise !== null && !reglage) await reclamer.rendre?.(tache.nom, prise).catch(() => undefined);
      }
    }
  };
  void tourner();
  setInterval(() => void tourner(), 60_000).unref();
}
` + codeValeursServeur();
