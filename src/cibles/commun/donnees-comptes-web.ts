/**
 * Ce que le web et le bureau (moteur Humalis) partagent :
 * la base de l'appareil (IndexedDB, chiffrée avec une clé WebCrypto non extractible), la file
 * hors ligne, la synchronisation, WebAuthn et l'écran du code à six chiffres.
 * Du JavaScript en clair, sans dépendance : il est écrit tel quel dans le projet produit.
 */
import type { DonneeLocaleOptions } from '../../parser/ast.js';
import type { Application } from '../../ri/types.js';
import { camel } from '../web/noms.js';

/** Les réglages d'une donnée locale, écrits dans le projet. */
export function reglagesLocale(application: Application, nom: string, locale: DonneeLocaleOptions, cle: string): string {
  const route = locale.synchronisee !== undefined ? `/api/${locale.synchronisee.replace(/^\/+/, '')}` : null;
  const lue = application.serveurs.flatMap((s) => s.routes).find((r) => r.adresse.replace(/^\/+/, '') === locale.synchronisee?.replace(/^\/+/, ''));
  return `{ cle: ${JSON.stringify(cle)}, nom: ${JSON.stringify(nom)}, chiffree: ${locale.chiffree}, champs: ${JSON.stringify(locale.champs.map((c) => camel(c.nom)))}, route: ${JSON.stringify(route)}, public: ${lue?.droits.lire === 'tout_le_monde'} }`;
}

/** Une API existante qui donne la session (« session astratra ») : ses clés d'accès et sa preuve récente sont celles des packs. */
export const sourceDeSession = (application: Application) => application.sources.find((s) => s.session);
/** Le programme propose une clé d'accès dans une de ses pages (« ajouter cle d'acces », « se connecter par cle d'acces »). */
const clesProposees = new WeakMap<Application, boolean>();
export const proposeUneCle = (application: Application): boolean => {
  let lu = clesProposees.get(application);
  if (lu === undefined) clesProposees.set(application, (lu = parleDUneCle(application)));
  return lu;
};
const parleDUneCle = (application: Application) => /"quoi":"(connexionCle|ajoutCle)"|"type":"signatureDefi"/.test(JSON.stringify([application.ecrans, application.composants]));
/** Une application native sait signer pour une API existante quand une page propose une clé : c'est elle qui la relie au domaine. */
export const avecClesDeLApi = (application: Application) => sourceDeSession(application) !== undefined && proposeUneCle(application);
/** « se connecter avec google par … » (ou apple) d'une API existante : elle peut répondre l'étape du code, comme à un mot de passe. */
export const avecEtapeDeLApi = (application: Application) => sourceDeSession(application) !== undefined && /"type":"connexion(Google|Apple)"/.test(JSON.stringify([application.ecrans, application.composants]));
export const avecSecuriteWeb = (application: Application) => sourceDeSession(application) !== undefined || application.serveurs.some((s) => s.doubleAuthentification || s.connexionCleAcces || s.codeMotDePasse);
/** La fenêtre de la double authentification peut s'ouvrir : celle du serveur du programme, ou celle d'une API existante qu'une page propose. */
export const avecDoubleWeb = (application: Application) => application.serveurs.some((s) => s.doubleAuthentification) ||
  /"quoi":"doubleAuthentification"/.test(JSON.stringify([application.ecrans, application.composants, application.disposition]));
export const avecLocalesSynchro = (application: Application) => application.partages.some((p) => p.locale?.synchronisee !== undefined);

/** src/humalis/donnees-locales.js */
export const DONNEES_LOCALES_JS = String.raw`// Produit par Humalis : une donnée locale, une vraie base sur l'appareil, et sa synchronisation.

const LOT = 100;
const ATTENTE = 400;
const REPRISE_MINIMUM = 2000;
const REPRISE_MAXIMUM = 300000;
const VEILLE = 60000;

/**
 * Le cœur, sans navigateur : la liste affichée d'un côté, la base de l'autre.
 * La liste reste la vérité de la page : chaque changement y est comparé à ce que la base connaît,
 * et devient une écriture, puis une ligne de la file d'envoi.
 *
 * o : { champs, route, base, transport, lire(), ecrire(liste), signaler(message), maintenant(), nouvelId() }
 * base : { lire() → { fiches, file, curseur }, appliquer({ fiches, retirees, file, envoyees, curseur, vider }) }
 */
export function creerCoeur(o) {
  const maintenant = o.maintenant ?? (() => Date.now());
  const nouvelId = o.nouvelId ?? (() => crypto.randomUUID());
  const nouvelleOperation = () => nouvelId().replaceAll('-', '');
  let base = null;
  let pret = false;
  let connus = new Map();
  let objets = new Map();
  let ordres = new Map();
  let file = new Map();
  let curseur = 0;
  let prochain = 1;
  const enVol = new Set();
  let suite = Promise.resolve();
  let enCours = null;
  let encoreUneFois = false;
  // Change avec le compte : ce qui a été demandé pour un compte n'arrive jamais chez un autre.
  let generation = 0;

  const enOrdre = (travail) => {
    const resultat = suite.then(travail, travail);
    suite = resultat.catch(() => undefined);
    return resultat;
  };
  const valeursDe = (fiche) => {
    const valeurs = {};
    for (const champ of o.champs) valeurs[champ] = fiche[champ] ?? null;
    return valeurs;
  };
  const publier = () => {
    const liste = [...ordres.entries()].sort((a, b) => a[1] - b[1]).map(([id]) => objets.get(id));
    o.ecrire(liste);
  };
  const adopter = (id, valeurs, ecritures) => {
    const propres = valeursDe(valeurs);
    const texte = JSON.stringify(propres);
    if (connus.get(id) === texte) return false;
    connus.set(id, texte);
    objets.set(id, { ...propres, id });
    if (!ordres.has(id)) ordres.set(id, prochain++);
    ecritures.fiches.push({ id, ordre: ordres.get(id), valeurs: propres });
    return true;
  };
  const oublier = (id, ecritures) => {
    if (!connus.has(id)) return false;
    connus.delete(id);
    objets.delete(id);
    ordres.delete(id);
    ecritures.retirees.push(id);
    return true;
  };
  const vide = () => ({ fiches: [], retirees: [], file: [], envoyees: [] });

  /** Compare la liste à la base : ce qui a changé part dans la base et dans la file. */
  function observer(liste) {
    if (!pret || !Array.isArray(liste)) return;
    const vus = new Set();
    let completee = false;
    const sortie = liste.map((fiche) => {
      if (fiche === null || typeof fiche !== 'object') return fiche;
      if (typeof fiche.id === 'string' && !vus.has(fiche.id)) {
        vus.add(fiche.id);
        return fiche;
      }
      completee = true;
      const id = nouvelId();
      vus.add(id);
      return { ...fiche, id };
    });
    const ecritures = vide();
    const moment = maintenant();
    let rang = 0;
    for (const fiche of sortie) {
      if (fiche === null || typeof fiche !== 'object') continue;
      rang++;
      const propres = valeursDe(fiche);
      const texte = JSON.stringify(propres);
      const connu = connus.get(fiche.id);
      const nouvelle = connu === undefined;
      const ordre = nouvelle ? prochain++ : ordres.get(fiche.id);
      if (connu !== texte) {
        connus.set(fiche.id, texte);
        objets.set(fiche.id, fiche);
        ordres.set(fiche.id, ordre);
        ecritures.fiches.push({ id: fiche.id, ordre, valeurs: propres });
        if (o.route) {
          const avant = file.get(fiche.id);
          const entree = { id: fiche.id, operation: nouvelleOperation(), modifieLe: moment, valeurs: propres, creation: nouvelle || avant?.creation === true };
          file.set(fiche.id, entree);
          ecritures.file.push(entree);
        }
      } else {
        objets.set(fiche.id, fiche);
      }
    }
    void rang;
    for (const id of [...connus.keys()]) {
      if (vus.has(id)) continue;
      oublier(id, ecritures);
      if (!o.route) continue;
      const avant = file.get(id);
      // Créée et supprimée sans avoir jamais quitté l'appareil : le serveur n'a pas à le savoir.
      if (avant?.creation && !enVol.has(id)) {
        file.delete(id);
        ecritures.envoyees.push(id);
      } else {
        const entree = { id, operation: nouvelleOperation(), modifieLe: moment, supprime: true, creation: false };
        file.set(id, entree);
        ecritures.file.push(entree);
      }
    }
    if (completee) o.ecrire(sortie);
    if (ecritures.fiches.length || ecritures.retirees.length || ecritures.file.length || ecritures.envoyees.length) {
      const cible = base;
      void enOrdre(() => cible.appliquer(ecritures)).then(() => o.apresEcriture?.(), (erreur) => o.signaler?.(erreur));
      if (o.route) o.planifier?.();
    }
  }

  /**
   * Le compte change : ce que la page vient d'écrire reste au compte quitté, ses fiches quittent l'écran tout de suite,
   * et plus rien n'est lu ni envoyé tant que la base suivante n'est pas ouverte.
   */
  function suspendre() {
    if (pret) observer(o.lire());
    pret = false;
    generation++;
    connus = new Map();
    objets = new Map();
    ordres = new Map();
    file = new Map();
    o.ecrire([]);
  }

  /** Ouvre la base d'un compte et publie ce qu'elle contient. */
  async function ouvrir(nouvelleBase) {
    const moment = generation;
    await enOrdre(async () => {
      // Le compte a encore changé pendant l'attente : cette base n'est plus celle qu'on montre.
      if (moment !== generation) return;
      const etaitPret = pret;
      pret = false;
      base = nouvelleBase;
      if (!(await charger())) return;
      // Ce qui a été ajouté avant l'ouverture n'a pas encore d'identifiant : on le garde.
      const enAttente = etaitPret ? [] : (o.lire() ?? []).filter((f) => f && typeof f === 'object' && typeof f.id !== 'string');
      if (enAttente.length) {
        const liste = [...ordres.entries()].sort((a, b) => a[1] - b[1]).map(([id]) => objets.get(id));
        pret = true;
        o.ecrire([...liste, ...enAttente]);
        return;
      }
      pret = true;
      publier();
    });
  }

  /** Faux si le compte a changé pendant la lecture : rien n'est retenu. */
  async function charger() {
    const moment = generation;
    const lu = await base.lire();
    if (moment !== generation) return false;
    connus = new Map();
    objets = new Map();
    ordres = new Map();
    file = new Map(lu.file.map((e) => [e.id, e]));
    curseur = lu.curseur ?? 0;
    prochain = 1;
    for (const fiche of lu.fiches) {
      const propres = valeursDe(fiche.valeurs);
      connus.set(fiche.id, JSON.stringify(propres));
      objets.set(fiche.id, { ...propres, id: fiche.id });
      ordres.set(fiche.id, fiche.ordre);
      prochain = Math.max(prochain, fiche.ordre + 1);
    }
    return true;
  }

  /** Un autre onglet a écrit : la base fait foi. */
  async function recharger() {
    if (!base) return;
    await enOrdre(async () => {
      if (!pret) return;
      if (await charger()) publier();
    });
  }

  async function envoyer(moment) {
    let taille = LOT;
    while (file.size > 0 && moment === generation) {
      const lot = [...file.values()].slice(0, taille);
      for (const entree of lot) enVol.add(entree.id);
      let reponse;
      try {
        reponse = await o.transport.envoyer(o.route + '/synchro', {
          heure: maintenant(),
          envois: lot.map(({ id, operation, modifieLe, valeurs, supprime }) => ({ id, operation, modifieLe, ...(supprime ? { supprime: true } : { valeurs }) })),
        });
      } finally {
        for (const entree of lot) enVol.delete(entree.id);
      }
      if (moment !== generation) return false;
      if (reponse.statut === 401 || reponse.statut === 403) return false;
      if (reponse.statut === 413) {
        // Trop lourd : on coupe le lot en deux. Une fiche seule trop lourde ne bloque pas les suivantes.
        if (lot.length > 1) {
          taille = Math.ceil(lot.length / 2);
          continue;
        }
        const ecritures = vide();
        file.delete(lot[0].id);
        ecritures.envoyees.push(lot[0].id);
        const retiree = lot[0].creation && oublier(lot[0].id, ecritures);
        const cible = base;
        await enOrdre(() => cible.appliquer(ecritures));
        if (moment !== generation) return false;
        if (retiree) publier();
        o.signaler?.('Cette fiche est trop lourde pour être envoyée au serveur.');
        continue;
      }
      if (!reponse.ok) throw new Error('envoi refusé (' + reponse.statut + ')');
      const ecritures = vide();
      let change = false;
      for (const resultat of reponse.corps.resultats) {
        const entree = file.get(resultat.id);
        const encoreLaMeme = entree?.operation === resultat.operation;
        if (encoreLaMeme) {
          file.delete(resultat.id);
          ecritures.envoyees.push(resultat.id);
        }
        // Le serveur a gardé autre chose : sa version remplace la nôtre, sauf si l'on a déjà rechangé cette fiche.
        if (resultat.etat !== 'applique' && encoreLaMeme) {
          if (resultat.actuelle) change = adopter(resultat.id, resultat.actuelle, ecritures) || change;
          else change = oublier(resultat.id, ecritures) || change;
          if (resultat.etat === 'refuse') o.signaler?.(resultat.raison ?? 'Le serveur a refusé une modification.');
        }
      }
      const cible = base;
      await enOrdre(() => cible.appliquer(ecritures));
      if (moment !== generation) return false;
      if (change) publier();
      // Un serveur qui ne répond rien sur un lot : on ne boucle pas.
      if (reponse.corps.resultats.length === 0) break;
    }
    return moment === generation;
  }

  async function recevoir(moment) {
    while (moment === generation) {
      const reponse = await o.transport.lire(o.route + '/synchro?depuis=' + encodeURIComponent(curseur));
      if (moment !== generation) return;
      if (reponse.statut === 401 || reponse.statut === 403) return;
      if (!reponse.ok) throw new Error('lecture refusée (' + reponse.statut + ')');
      const ecritures = vide();
      let change = false;
      const { changements, encore, reinitialiser } = reponse.corps;
      if (reinitialiser) {
        // Absent trop longtemps : seul ce qui attend encore d'être envoyé reste.
        for (const id of [...connus.keys()]) if (!file.has(id)) change = oublier(id, ecritures) || change;
      }
      for (const changement of changements) {
        // Une modification locale attend son tour : elle partira, et le serveur tranchera.
        if (file.has(changement.id)) continue;
        if (changement.supprime) change = oublier(changement.id, ecritures) || change;
        else change = adopter(changement.id, changement.valeurs, ecritures) || change;
      }
      curseur = reponse.corps.curseur;
      ecritures.curseur = curseur;
      const cible = base;
      await enOrdre(() => cible.appliquer(ecritures));
      if (moment !== generation) return;
      if (change) publier();
      if (!encore) return;
    }
  }

  /** Envoie ce qui attend, puis reçoit ce qui a changé. Une seule à la fois. */
  function synchroniser() {
    if (!o.route || !pret) return Promise.resolve(false);
    if (enCours) {
      encoreUneFois = true;
      return enCours;
    }
    const moment = generation;
    enCours = (async () => {
      try {
        do {
          encoreUneFois = false;
          observer(o.lire());
          await suite;
          if (await envoyer(moment)) await recevoir(moment);
        } while (encoreUneFois && moment === generation);
        return true;
      } finally {
        enCours = null;
        // Le compte a changé pendant l'échange : la nouvelle base attend son tour.
        if (moment !== generation) o.planifier?.();
      }
    })();
    return enCours;
  }

  return {
    observer,
    suspendre,
    ouvrir,
    recharger,
    synchroniser,
    fermer: () => {
      pret = false;
      base = null;
    },
    enAttente: () => file.size,
    fini: () => suite,
  };
}

// ─── Le navigateur ──────────────────────────────────────────────────

const demande = (requete) => new Promise((ok, echec) => {
  requete.onsuccess = () => ok(requete.result);
  requete.onerror = () => echec(requete.error);
});
const finie = (transaction) => new Promise((ok, echec) => {
  transaction.oncomplete = () => ok();
  transaction.onerror = () => echec(transaction.error);
  transaction.onabort = () => echec(transaction.error);
});

function ouvrirIndexee(nom) {
  return new Promise((ok, echec) => {
    const requete = indexedDB.open(nom, 1);
    requete.onupgradeneeded = () => {
      const base = requete.result;
      base.createObjectStore('fiches', { keyPath: 'id' });
      base.createObjectStore('file', { keyPath: 'id' });
      base.createObjectStore('meta');
    };
    requete.onsuccess = () => ok(requete.result);
    requete.onerror = () => echec(requete.error);
    requete.onblocked = () => echec(new Error('base bloquée'));
  });
}

/** La clé de cette base : créée une fois, non extractible, gardée dans la base elle-même : aucun script ne peut la lire. */
async function cleDe(db) {
  const lue = await demande(db.transaction('meta').objectStore('meta').get('cle'));
  if (lue) return lue;
  const cle = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  const transaction = db.transaction('meta', 'readwrite');
  // Un autre onglet a pu la créer pendant ce temps : la première écrite reste.
  const magasin = transaction.objectStore('meta');
  const deja = await demande(magasin.get('cle'));
  if (deja) return deja;
  magasin.put(cle, 'cle');
  await finie(transaction);
  return cle;
}

const encodeur = new TextEncoder();
const decodeur = new TextDecoder();
/** La version du contenu chiffré : en tête du contenu, et dans les données associées (la changer fait échouer l'ouverture). */
const VERSION_CONTENU = 1;

/** Les données associées : la version, puis l'identifiant de la fiche (un contenu ne peut pas changer de fiche). */
const associees = (id) => {
  const texte = encodeur.encode(id);
  const tout = new Uint8Array(1 + texte.length);
  tout[0] = VERSION_CONTENU;
  tout.set(texte, 1);
  return tout;
};

/**
 * AES-256-GCM : [version][iv, 12 octets][chiffré et étiquette]. L'ancien contenu ({ iv, donnees }, sans version, l'id
 * seul en données associées) reste lu ; il est réécrit au nouveau format à la prochaine écriture de la fiche.
 */
function scelleur(cle) {
  if (!cle) return { sceller: async (_id, v) => v, ouvrir: async (_id, v) => v };
  return {
    async sceller(id, valeur) {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const donnees = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: associees(id) }, cle, encodeur.encode(JSON.stringify(valeur))));
      const contenu = new Uint8Array(1 + 12 + donnees.length);
      contenu[0] = VERSION_CONTENU;
      contenu.set(iv, 1);
      contenu.set(donnees, 13);
      return contenu;
    },
    async ouvrir(id, contenu) {
      if (contenu instanceof Uint8Array) {
        if (contenu[0] !== VERSION_CONTENU || contenu.length < 1 + 12 + 16) throw new Error('contenu chiffré illisible');
        const clair = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: contenu.subarray(1, 13), additionalData: associees(id) }, cle, contenu.subarray(13));
        return JSON.parse(decodeur.decode(clair));
      }
      if (!contenu || !contenu.iv || !contenu.donnees) throw new Error('contenu chiffré illisible');
      const clair = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: contenu.iv, additionalData: encodeur.encode(id) }, cle, contenu.donnees);
      return JSON.parse(decodeur.decode(clair));
    },
  };
}

/** La base IndexedDB, chiffrée si demandé ; chiffrer se fait avant d'ouvrir la transaction, qui ne supporte pas l'attente. */
async function baseIndexee(nom, chiffree) {
  const db = await ouvrirIndexee(nom);
  const scelle = scelleur(chiffree ? await cleDe(db) : null);
  return {
    async lire() {
      const transaction = db.transaction(['fiches', 'file', 'meta']);
      const [fiches, file, curseur] = await Promise.all([
        demande(transaction.objectStore('fiches').getAll()),
        demande(transaction.objectStore('file').getAll()),
        demande(transaction.objectStore('meta').get('curseur')),
      ]);
      return {
        fiches: await Promise.all(fiches.map(async (f) => ({ id: f.id, ordre: f.ordre, valeurs: await scelle.ouvrir(f.id, f.contenu) }))),
        file: await Promise.all(file.map(async (e) => ({ id: e.id, operation: e.operation, modifieLe: e.modifieLe, supprime: e.supprime, creation: e.creation, ...(e.contenu ? { valeurs: await scelle.ouvrir(e.id, e.contenu) } : {}) }))),
        curseur: curseur ?? 0,
      };
    },
    async appliquer({ fiches, retirees, file, envoyees, curseur }) {
      const lignes = await Promise.all(fiches.map(async (f) => ({ id: f.id, ordre: f.ordre, contenu: await scelle.sceller(f.id, f.valeurs) })));
      const entrees = await Promise.all(file.map(async ({ valeurs, ...e }) => ({ ...e, ...(valeurs ? { contenu: await scelle.sceller(e.id, valeurs) } : {}) })));
      const transaction = db.transaction(['fiches', 'file', 'meta'], 'readwrite');
      const magasinFiches = transaction.objectStore('fiches');
      const magasinFile = transaction.objectStore('file');
      for (const ligne of lignes) magasinFiches.put(ligne);
      for (const id of retirees) magasinFiches.delete(id);
      for (const id of envoyees) magasinFile.delete(id);
      for (const entree of entrees) magasinFile.put(entree);
      if (curseur !== undefined) transaction.objectStore('meta').put(curseur, 'curseur');
      await finie(transaction);
    },
    fermer: () => db.close(),
  };
}

/** Une base en mémoire : ce navigateur refuse la sienne, la page marche quand même le temps de la visite. */
function baseEnMemoire() {
  const fiches = new Map(), file = new Map();
  let curseur = 0;
  return {
    lire: async () => ({ fiches: [...fiches.values()], file: [...file.values()], curseur }),
    appliquer: async (e) => {
      for (const f of e.fiches) fiches.set(f.id, f);
      for (const id of e.retirees) fiches.delete(id);
      for (const id of e.envoyees) file.delete(id);
      for (const l of e.file) file.set(l.id, l);
      if (e.curseur !== undefined) curseur = e.curseur;
    },
    fermer() {},
  };
}

/**
 * Une donnée locale dans le navigateur. Une base par compte : une session n'en voit jamais une autre,
 * et ce qui attend d'être envoyé reste au compte qui l'a écrit.
 * reglages : { cle, nom, chiffree, champs, route } ; lien : { lire, ecrire, transport, dire }.
 */
export function creerDonneeLocale(reglages, lien) {
  let minuteur = null;
  let reprise = REPRISE_MINIMUM;
  let veille = null;
  let baseOuverte = null;
  let compteOuvert;
  let canal = null;
  let misEnGarde = false;
  const moi = Math.random().toString(36).slice(2);

  const planifier = (delai = ATTENTE) => {
    clearTimeout(minuteur);
    minuteur = setTimeout(lancer, delai);
  };
  const coeur = creerCoeur({
    champs: reglages.champs,
    route: reglages.route,
    transport: lien.transport,
    lire: lien.lire,
    ecrire: lien.ecrire,
    planifier: () => planifier(),
    apresEcriture: () => canal?.postMessage(moi),
    signaler: (raison) => {
      if (typeof raison === 'string') lien.dire?.(raison, 'erreur');
      else console.error(raison);
    },
  });

  async function lancer() {
    if (!reglages.route || navigator.onLine === false) return;
    // Sans session, une route réservée n'a rien à dire : on attend la connexion.
    if (compteOuvert === null && !reglages.public) return;
    const travail = () => coeur.synchroniser().then(() => { reprise = REPRISE_MINIMUM; }, () => {
      // Pas de réseau, serveur en panne : on recommence de plus en plus lentement, sans rien dire.
      planifier(reprise);
      reprise = Math.min(reprise * 2, REPRISE_MAXIMUM);
    });
    // Plusieurs onglets ouverts : un seul synchronise à la fois.
    if (navigator.locks) await navigator.locks.request('humalis-synchro:' + reglages.cle + ':' + reglages.nom, async () => { await coeur.recharger(); await travail(); });
    else await travail();
    canal?.postMessage(moi);
  }

  const nomDe = (compte) => 'humalis:' + reglages.cle + ':locale:' + reglages.nom + ':' + (compte ?? 'visiteur');

  // « supprimer mon compte » : la base de ce compte quitte l'appareil (sa clé est dedans), ce qui attendait d'être envoyé aussi.
  globalThis.addEventListener?.('humalis:compte-supprime', (evenement) => {
    const compte = evenement.detail;
    if (!reglages.route || typeof compte !== 'string' || compte === '') return;
    if (compteOuvert === compte) {
      clearTimeout(minuteur);
      coeur.suspendre();
      baseOuverte?.fermer();
      baseOuverte = null;
      canal?.close();
      canal = null;
      compteOuvert = undefined;
    }
    try { globalThis.indexedDB?.deleteDatabase(nomDe(compte)); } catch (erreur) { console.error(erreur); }
  });

  let ouverture = Promise.resolve();

  async function ouvrirCompte(compte) {
    const nomBase = nomDe(compte);
    let base;
    try {
      if (reglages.chiffree && !globalThis.crypto?.subtle) throw new Error('chiffrement indisponible');
      base = await baseIndexee(nomBase, reglages.chiffree);
    } catch (erreur) {
      console.error(erreur);
      if (!misEnGarde) lien.dire?.("Ce navigateur ne garde pas les données sur l'appareil : elles seront perdues à la fermeture.", 'avertissement');
      misEnGarde = true;
      base = baseEnMemoire();
    }
    // Un autre compte est arrivé pendant l'ouverture : seul le dernier s'affiche.
    if (compte !== compteOuvert) return base.fermer();
    const ancienne = baseOuverte;
    baseOuverte = base;
    canal?.close();
    canal = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(nomBase);
    if (canal) canal.onmessage = (evenement) => { if (evenement.data !== moi) void coeur.recharger(); };
    try {
      await coeur.ouvrir(base);
    } finally {
      // Après l'ouverture : les dernières écritures du compte quitté sont passées, sa base peut se fermer.
      ancienne?.fermer();
    }
    planifier(0);
  }

  return {
    observer: coeur.observer,
    /** Appelé quand on connaît le compte (null : personne) ; sans route, une seule base pour l'appareil. */
    changerCompte(compte) {
      const voulu = reglages.route ? compte ?? null : 'appareil';
      if (voulu === compteOuvert) return;
      if (compteOuvert !== undefined) coeur.suspendre();
      compteOuvert = voulu;
      const suivre = () => (voulu === compteOuvert ? ouvrirCompte(voulu) : undefined);
      ouverture = ouverture.then(suivre, suivre);
      ouverture.catch((erreur) => console.error(erreur));
    },
    demarrer() {
      if (veille !== null || !reglages.route) return;
      addEventListener('online', () => planifier(0));
      document.addEventListener('visibilitychange', () => { if (!document.hidden) planifier(0); });
      veille = setInterval(() => { if (!document.hidden) void lancer(); }, VEILLE);
    },
  };
}
`;

/** src/humalis/compte-securise.js */
export const COMPTE_SECURISE_JS = String.raw`// Produit par Humalis : les clés d'accès (WebAuthn) et l'écran du code à six chiffres.

const enOctets = (texte) => Uint8Array.from(atob(texte.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(texte.length / 4) * 4, '=')), (c) => c.charCodeAt(0));
const enTexte = (octets) => btoa(String.fromCharCode(...new Uint8Array(octets))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const majuscule = (texte) => texte.charAt(0).toUpperCase() + texte.slice(1);

/** Une fenêtre du système de la page : un titre, du contenu, Échap ou la croix pour fermer. */
function ouvrirFenetre(titre, surFermeture) {
  const dialogue = document.createElement('dialog');
  dialogue.className = 'humalis-securite';
  const entete = document.createElement('div');
  entete.className = 'humalis-securite-entete';
  const h = document.createElement('h2');
  h.textContent = titre;
  const croix = document.createElement('button');
  croix.type = 'button';
  croix.textContent = '×';
  croix.setAttribute('aria-label', 'Fermer');
  croix.className = 'humalis-securite-fermer';
  entete.append(h, croix);
  const corps = document.createElement('div');
  corps.className = 'humalis-securite-corps';
  const alerte = document.createElement('p');
  alerte.setAttribute('role', 'alert');
  alerte.className = 'humalis-securite-alerte';
  alerte.hidden = true;
  dialogue.append(entete, corps, alerte);
  document.body.append(dialogue);
  const fermer = () => {
    if (dialogue.open) dialogue.close();
    dialogue.remove();
  };
  croix.onclick = () => { fermer(); surFermeture(); };
  dialogue.addEventListener('cancel', (e) => { e.preventDefault(); fermer(); surFermeture(); });
  dialogue.showModal();
  return {
    corps,
    fermer,
    dire(message) { alerte.textContent = message; alerte.hidden = !message; },
    vider() { corps.replaceChildren(); alerte.hidden = true; },
  };
}

function paragraphe(texte) {
  const p = document.createElement('p');
  p.textContent = texte;
  return p;
}
function bouton(texte, principal, action) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = texte;
  b.className = principal ? 'humalis-securite-bouton humalis-securite-principal' : 'humalis-securite-bouton';
  b.onclick = action;
  return b;
}
function saisie(etiquette, reglages) {
  const label = document.createElement('label');
  label.className = 'humalis-securite-champ';
  label.append(etiquette);
  const entree = document.createElement('input');
  Object.assign(entree, reglages);
  label.append(entree);
  return { label, entree };
}
const saisieCode = () => saisie('Code à six chiffres', { inputMode: 'numeric', autocomplete: 'one-time-code', maxLength: 9, required: true });

function dessinerQr(cadre, texte) {
  const dessiner = () => {
    const code = globalThis.qrcode(0, 'M');
    code.addData(texte);
    code.make();
    const taille = code.getModuleCount();
    const espace = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(espace, 'svg');
    svg.setAttribute('viewBox', '-2 -2 ' + (taille + 4) + ' ' + (taille + 4));
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', 'Code QR à scanner dans une application d\'authentification');
    let chemin = '';
    for (let y = 0; y < taille; y++) for (let x = 0; x < taille; x++) if (code.isDark(y, x)) chemin += 'M' + x + ' ' + y + 'h1v1h-1z';
    const trace = document.createElementNS(espace, 'path');
    trace.setAttribute('d', chemin);
    trace.setAttribute('fill', '#000');
    svg.append(trace);
    cadre.replaceChildren(svg);
    cadre.style.display = 'grid';
  };
  if (globalThis.qrcode) return dessiner();
  const script = document.createElement('script');
  script.src = '/humalis/qrcode.js';
  script.onload = dessiner;
  document.head.append(script);
}

/**
 * Les noms d'un défi WebAuthn, comme le navigateur les attend. Décrit par une donnée du programme, le défi arrive avec les noms du
 * programme (« rpid ») : inconnus du navigateur, le domaine, les clés permises et la vérification de la personne seraient ignorés.
 */
const NOMS_DU_DEFI = new Map(['challenge', 'rpId', 'allowCredentials', 'userVerification', 'timeout', 'extensions', 'hints', 'id', 'type', 'transports'].map((nom) => [nom.toLowerCase(), nom]));
function nomsDuDefi(valeur) {
  if (Array.isArray(valeur)) return valeur.map(nomsDuDefi);
  if (valeur === null || typeof valeur !== 'object') return valeur;
  return Object.fromEntries(Object.entries(valeur).filter(([, v]) => v !== null && v !== undefined).map(([nom, v]) => [NOMS_DU_DEFI.get(nom.toLowerCase()) ?? nom, nomsDuDefi(v)]));
}

/** o : { base, credentials, entetes(), relire(), dire(message, genre), existante, raison(corps) } ; « existante » : une API faite avec les packs, pas un serveur Humalis. */
export function creerCompteSecurise(o) {
  async function appeler(chemin, corps, methode = 'POST') {
    const reponse = await fetch(o.base + chemin, { method: methode, headers: o.entetes(), credentials: o.credentials, ...(methode === 'GET' ? {} : { body: JSON.stringify(corps ?? {}) }) });
    const donnees = await reponse.json().catch(() => ({}));
    return { ok: reponse.ok, statut: reponse.status, corps: donnees };
  }
  const raisonDe = (reponse, sinon) => {
    if (reponse.statut === 429) return 'Trop de tentatives. Réessayez dans quelques minutes.';
    const raison = o.raison ? o.raison(reponse.corps) : reponse.corps?.erreur;
    return typeof raison === 'string' && raison !== '' ? majuscule(raison).replace(/\.$/, '') + '.' : sinon;
  };
  /** Une coupure, ou la raison que l'appareil a donnée. */
  const raisonDuReseau = (erreur) => (erreur instanceof TypeError || !erreur?.message ? sansReseau() : erreur.message);
  const refuser = (message, dansUnEssai) => {
    if (dansUnEssai) throw new Error(message);
    o.dire(message, 'erreur');
    return false;
  };
  const sansReseau = () => "Le serveur n'a pas répondu. Réessayez dans un instant.";

  /** Ce que chaque moyen dit à la personne. */
  const PAR = {
    application: { phrase: () => 'Saisissez le code affiché par votre application d’authentification.', choix: () => 'Utiliser mon application d’authentification', nom: 'Application d’authentification' },
    email: { phrase: (indice) => 'Saisissez le code envoyé par e-mail à ' + indice + '. Regardez aussi dans les indésirables.', choix: (indice) => 'Recevoir un code par e-mail (' + indice + ')', nom: 'E-mail' },
    sms: { phrase: (indice) => 'Saisissez le code envoyé par SMS au ' + indice + '.', choix: (indice) => 'Recevoir un code par SMS (' + indice + ')', nom: 'SMS' },
  };

  /**
   * Après un mot de passe juste, quand le compte a une deuxième étape : vrai si la session est ouverte.
   * « etape » : les moyens de ce compte (moyens), et la durée d'un appareil de confiance en jours (confiance).
   */
  function demanderCode(jeton, etape = {}) {
    return new Promise((resoudre) => {
      const fenetre = ouvrirFenetre('Code de vérification', () => resoudre(false));
      const moyens = (etape.moyens?.length ? etape.moyens : [{ moyen: 'application' }]).filter((m) => PAR[m.moyen]);
      let courant = moyens[0];
      let secours = false;
      let garder = false;
      /** Un code repart, ou un autre moyen prend la suite. */
      const envoyer = async (moyen) => {
        try {
          const reponse = await appeler('/auth/double/envoyer', { jeton, moyen: moyen.moyen });
          if (reponse.ok) return true;
          fenetre.dire(raisonDe(reponse, 'Le code n’a pas pu partir.'));
        } catch {
          fenetre.dire(sansReseau());
        }
        return false;
      };
      const dessiner = () => {
        fenetre.vider();
        const { label, entree } = secours ? saisie('Code de secours', { autocomplete: 'off', maxLength: 9, required: true }) : saisieCode();
        const formulaire = document.createElement('form');
        formulaire.className = 'humalis-securite-formulaire';
        const envoi = bouton('Vérifier', true);
        envoi.type = 'submit';
        formulaire.append(label);
        if (etape.confiance > 0) {
          const { label: accord, entree: coche } = saisie('Ne plus demander de code sur cet appareil pendant ' + etape.confiance + ' jours', { type: 'checkbox', checked: garder });
          accord.className = 'humalis-securite-confiance';
          coche.onchange = () => { garder = coche.checked; };
          formulaire.append(accord);
        }
        formulaire.append(envoi);
        formulaire.onsubmit = async (e) => {
          e.preventDefault();
          envoi.disabled = true;
          try {
            const reponse = await appeler('/auth/double/verifier', { jeton, code: entree.value, ...(secours ? {} : { moyen: courant.moyen }), ...(garder ? { confiance: true, nomAppareil: nomDeCetAppareil() } : {}) });
            if (reponse.ok) {
              fenetre.fermer();
              await o.relire();
              return resoudre(true);
            }
            fenetre.dire(raisonDe(reponse, 'Ce code est incorrect.'));
            entree.value = '';
            entree.focus();
          } catch {
            fenetre.dire(sansReseau());
          }
          envoi.disabled = false;
        };
        fenetre.corps.append(paragraphe(secours ? 'Saisissez un de vos codes de secours : il ne servira qu’une fois.' : PAR[courant.moyen].phrase(courant.indice ?? '')), formulaire);
        const autre = (texte, faire) => fenetre.corps.append(bouton(texte, false, faire));
        if (!secours && courant.moyen !== 'application') {
          autre('Renvoyer le code', async (e) => {
            const renvoi = e?.currentTarget;
            if (renvoi) renvoi.disabled = true;
            if (await envoyer(courant)) fenetre.dire('Un nouveau code vient de partir.');
            entree.focus();
          });
        }
        for (const m of moyens) {
          if (!secours && m === courant) continue;
          autre(PAR[m.moyen].choix(m.indice ?? ''), async () => {
            // Le code de l'application est toujours là ; les autres partent à la demande.
            if (m.moyen !== 'application' && !(await envoyer(m))) return;
            courant = m;
            secours = false;
            dessiner();
          });
        }
        if (!secours) autre('Utiliser un code de secours', () => { secours = true; dessiner(); });
        entree.focus();
      };
      dessiner();
    });
  }
  /** « Safari sur Mac » : de quoi reconnaître l'appareil dans la liste, rien de plus. */
  function nomDeCetAppareil() {
    const agent = navigator.userAgent;
    const navigateur = /Electron/.test(agent) ? 'Application' : /Edg\//.test(agent) ? 'Edge' : /Firefox\//.test(agent) ? 'Firefox' : /Chrome\//.test(agent) ? 'Chrome' : /Safari\//.test(agent) ? 'Safari' : 'Navigateur';
    const systeme = /iPhone|iPad/.test(agent) ? 'iPhone ou iPad' : /Android/.test(agent) ? 'Android' : /Mac OS X/.test(agent) ? 'Mac' : /Windows/.test(agent) ? 'Windows' : /Linux/.test(agent) ? 'Linux' : '';
    return systeme ? navigateur + ' · ' + systeme : navigateur;
  }

  function motDePasse(titre) {
    return new Promise((resoudre) => {
      const fenetre = ouvrirFenetre(titre, () => resoudre(null));
      const { label, entree } = saisie('Votre mot de passe', { type: 'password', autocomplete: 'current-password', required: true });
      const formulaire = document.createElement('form');
      formulaire.className = 'humalis-securite-formulaire';
      const envoi = bouton('Continuer', true);
      envoi.type = 'submit';
      formulaire.append(label, envoi);
      formulaire.onsubmit = (e) => { e.preventDefault(); fenetre.fermer(); resoudre(entree.value); };
      fenetre.corps.append(formulaire);
      entree.focus();
    });
  }

  function montrerCodes(fenetre, codes, fin, explication = 'Gardez ces codes en lieu sûr : chacun remplace une fois le code à six chiffres. Ils ne seront plus affichés.') {
    fenetre.vider();
    const liste = document.createElement('pre');
    liste.textContent = codes.join('\n');
    liste.className = 'humalis-securite-codes';
    const copier = bouton('Copier', false, async () => {
      await navigator.clipboard?.writeText(codes.join('\n')).catch(() => undefined);
      copier.textContent = 'Copié';
    });
    fenetre.corps.append(paragraphe(explication), liste, copier, bouton('J’ai gardé ces codes', true, () => { fenetre.fermer(); fin(); }));
  }

  async function activer(dansUnEssai = false) {
    let etat;
    try { etat = await appeler('/auth/double', undefined, 'GET'); } catch { return refuser(sansReseau(), dansUnEssai); }
    if (etat.statut === 401) return refuser('Connectez-vous pour continuer.', dansUnEssai);
    if (o.existante && absente(etat)) return refuser('Cette API ne propose pas la double authentification.', dansUnEssai);
    if (!etat.ok) return refuser(raisonDe(etat, sansReseau()), dansUnEssai);
    // Plusieurs moyens sur ce serveur : la personne choisit.
    if (etat.corps.moyens?.some((m) => m.moyen !== 'application')) return reglerLesMoyens(etat.corps);
    if (etat.corps.actif) return gerer(etat.corps.codesRestants);
    return activerApplication(etat.corps.motDePasseRequis, dansUnEssai);
  }

  async function activerApplication(motDePasseRequis, dansUnEssai) {
    let reponse;
    let preuve = {};
    if (motDePasseRequis) {
      const saisi = await motDePasse('Confirmez votre mot de passe');
      if (saisi === null) return false;
      preuve = { motDePasse: saisi };
    }
    try { reponse = await appeler('/auth/double/activer', preuve); } catch { return refuser(sansReseau(), dansUnEssai); }
    if (!reponse.ok) return refuser(raisonDe(reponse, "La double authentification n'a pas pu commencer."), dansUnEssai);
    return new Promise((resoudre) => {
      const fenetre = ouvrirFenetre('Double authentification', () => resoudre(false));
      const qr = document.createElement('div');
      qr.className = 'humalis-securite-qr';
      dessinerQr(qr, reponse.corps.uri);
      const cle = paragraphe('Clé à saisir à la main : ' + reponse.corps.secret);
      cle.className = 'humalis-securite-cle';
      const { label, entree } = saisieCode();
      const formulaire = document.createElement('form');
      formulaire.className = 'humalis-securite-formulaire';
      const envoi = bouton('Activer', true);
      envoi.type = 'submit';
      formulaire.append(label, envoi);
      formulaire.onsubmit = async (e) => {
        e.preventDefault();
        envoi.disabled = true;
        try {
          const fin = await appeler('/auth/double/confirmer', { code: entree.value });
          if (fin.ok) return montrerCodes(fenetre, fin.corps.codesSecours, () => resoudre(true));
          fenetre.dire(raisonDe(fin, 'Ce code est incorrect.'));
          entree.value = '';
        } catch {
          fenetre.dire(sansReseau());
        }
        envoi.disabled = false;
      };
      fenetre.corps.append(paragraphe('Scannez ce code dans votre application d’authentification, puis saisissez le code qu’elle affiche.'), qr, cle, formulaire);
      entree.focus();
    });
  }

  /** Une valeur demandée dans une fenêtre, envoyée tant qu'elle est refusée ; null si la personne renonce. */
  function demanderJusquAuBout(titre, texte, champ, valider, action, sinon) {
    return new Promise((resoudre) => {
      const fenetre = ouvrirFenetre(titre, () => resoudre(null));
      const { label, entree } = champ;
      const formulaire = document.createElement('form');
      formulaire.className = 'humalis-securite-formulaire';
      const envoi = bouton(valider, true);
      envoi.type = 'submit';
      formulaire.append(label, envoi);
      formulaire.onsubmit = async (e) => {
        e.preventDefault();
        envoi.disabled = true;
        try {
          const reponse = await action(entree.value);
          if (reponse.ok) {
            fenetre.fermer();
            return resoudre(reponse.corps);
          }
          fenetre.dire(raisonDe(reponse, sinon));
        } catch {
          fenetre.dire(sansReseau());
        }
        envoi.disabled = false;
      };
      fenetre.corps.append(paragraphe(texte), formulaire);
      entree.focus();
    });
  }

  /** « activer double authentification » quand le serveur propose plusieurs moyens : la liste, et ce qu'on peut y faire. */
  function reglerLesMoyens(premier) {
    return new Promise((resoudre) => {
      let change = false;
      const fenetre = ouvrirFenetre('Double authentification', () => resoudre(change));
      const relire = async () => {
        const etat = await appeler('/auth/double', undefined, 'GET').catch(() => null);
        if (etat?.ok) dessiner(etat.corps);
        else fenetre.dire(sansReseau());
      };
      /** Un code pour confirmer un réglage : l'application si elle est active, sinon un code envoyé. */
      const confirmer = async (etat, titre, action) => {
        const par = etat.moyens.find((m) => m.actif && m.moyen === 'application') ?? etat.moyens.find((m) => m.actif);
        if (par.moyen !== 'application') {
          const envoi = await appeler('/auth/double/envoyer', { moyen: par.moyen }).catch(() => null);
          if (!envoi?.ok) return void fenetre.dire(envoi ? raisonDe(envoi, 'Le code n’a pas pu partir.') : sansReseau());
        }
        return demanderJusquAuBout(titre, PAR[par.moyen].phrase(par.indice) + ' Un code de secours convient aussi.', saisie('Code', { autocomplete: 'one-time-code', maxLength: 9, required: true }), 'Confirmer', (code) => action(code, par.moyen), 'Ce code est incorrect.');
      };
      const ajouter = async (etat, m) => {
        if (m.moyen === 'application') return void (change = (await activerApplication(etat.motDePasseRequis, false)) || change);
        let numero;
        if (m.moyen === 'sms') {
          const saisi = await demanderJusquAuBout('Votre numéro', 'Écrivez le numéro avec son pays, par exemple +33 6 12 34 56 78.', saisie('Numéro de téléphone', { type: 'tel', autocomplete: 'tel', required: true }), 'Continuer', async (valeur) => ({ ok: true, corps: { valeur } }), '');
          if (!saisi) return;
          numero = saisi.valeur;
        }
        let preuve = {};
        if (etat.motDePasseRequis) {
          const saisi = await motDePasse('Confirmez votre mot de passe');
          if (saisi === null) return;
          preuve = { motDePasse: saisi };
        }
        const parti = await appeler('/auth/double/moyen', { moyen: m.moyen, ...(numero ? { numero } : {}), ...preuve }).catch(() => null);
        if (!parti?.ok) return void fenetre.dire(parti ? raisonDe(parti, 'Le code n’a pas pu partir.') : sansReseau());
        const fin = await demanderJusquAuBout(PAR[m.moyen].nom, PAR[m.moyen].phrase(parti.corps.indice), saisieCode(), 'Activer', (code) => appeler('/auth/double/moyen/confirmer', { moyen: m.moyen, code }), 'Ce code est incorrect.');
        if (!fin) return;
        change = true;
        if (fin.codesSecours) await new Promise((suite) => montrerCodes(ouvrirFenetre('Codes de secours', suite), fin.codesSecours, suite));
      };
      const retirer = async (etat, m) => {
        if (await confirmer(etat, 'Désactiver : ' + PAR[m.moyen].nom, (code, par) => appeler('/auth/double/moyen/retirer', { moyen: m.moyen, code, par }))) change = true;
      };
      const dessiner = (etat) => {
        fenetre.vider();
        fenetre.corps.append(paragraphe(etat.actif ? 'Un code est demandé après votre mot de passe. Codes de secours restants : ' + etat.codesRestants + '.' : 'Choisissez comment prouver que c’est vous, après votre mot de passe.'));
        for (const m of etat.moyens) {
          const ligne = document.createElement('div');
          ligne.className = 'humalis-securite-moyen';
          const nom = document.createElement('div');
          const titre = document.createElement('strong');
          titre.textContent = PAR[m.moyen].nom;
          const detail = document.createElement('span');
          detail.textContent = m.actif ? (m.indice ? 'Actif : ' + m.indice : 'Actif') : m.indice || 'Pas encore activé';
          nom.append(titre, detail);
          const geste = bouton(m.actif ? 'Désactiver' : 'Activer', !m.actif, async () => {
            geste.disabled = true;
            await (m.actif ? retirer(etat, m) : ajouter(etat, m));
            await relire();
          });
          geste.setAttribute('aria-label', (m.actif ? 'Désactiver : ' : 'Activer : ') + PAR[m.moyen].nom);
          ligne.append(nom, geste);
          fenetre.corps.append(ligne);
        }
        if (etat.actif) {
          fenetre.corps.append(bouton('Nouveaux codes de secours', false, async () => {
            const fin = await confirmer(etat, 'Nouveaux codes de secours', (code, moyen) => appeler('/auth/double/codes', { code, moyen }));
            if (fin?.codesSecours) await new Promise((suite) => montrerCodes(ouvrirFenetre('Codes de secours', suite), fin.codesSecours, suite));
            await relire();
          }));
        }
      };
      dessiner(premier);
    });
  }

  function gerer(codesRestants) {
    return new Promise((resoudre) => {
      const fenetre = ouvrirFenetre('Double authentification', () => resoudre(false));
      const { label, entree } = saisieCode();
      const agir = async (chemin) => {
        try {
          const reponse = await appeler(chemin, { code: entree.value });
          if (!reponse.ok) return fenetre.dire(raisonDe(reponse, 'Ce code est incorrect.'));
          if (reponse.corps.codesSecours) return montrerCodes(fenetre, reponse.corps.codesSecours, () => resoudre(true));
          fenetre.fermer();
          o.dire('La double authentification est désactivée.', 'reussite');
          resoudre(true);
        } catch {
          fenetre.dire(sansReseau());
        }
      };
      fenetre.corps.append(paragraphe('La double authentification est active. Codes de secours restants : ' + codesRestants + '.'), label, bouton('Nouveaux codes de secours', true, () => agir('/auth/double/codes')), bouton('Désactiver', false, () => agir('/auth/double/desactiver')));
      entree.focus();
    });
  }

  const reponseClef = (identite) => ({
    id: identite.id,
    rawId: enTexte(identite.rawId),
    type: identite.type,
    clientExtensionResults: identite.getClientExtensionResults(),
    authenticatorAttachment: identite.authenticatorAttachment ?? undefined,
  });

  // L'application de bureau (Electron) : Touch ID ou Windows Hello par le processus principal, qui rend la réponse en JSON.
  const natif = () => globalThis.humalisCles;

  const SANS_CLE = () => "Cet appareil ne gère pas les clés d'accès.";
  const saitLesCles = () => Boolean(globalThis.PublicKeyCredential || natif());

  /** Une clé neuve, née sur l'appareil ; lève la raison si la personne annule. */
  async function creerSurAppareil(options) {
    if (natif()) {
      const resultat = await natif().creer(options);
      if (!resultat?.ok) throw new Error(resultat?.raison ?? "La création de la clé d'accès a été annulée.");
      return resultat.reponse;
    }
    let identite;
    try {
      identite = await navigator.credentials.create({ publicKey: { ...options, challenge: enOctets(options.challenge), user: { ...options.user, id: enOctets(options.user.id) }, excludeCredentials: (options.excludeCredentials ?? []).map((c) => ({ ...c, id: enOctets(c.id) })) } });
    } catch (erreur) {
      throw new Error(erreur?.name === 'InvalidStateError' ? "Cet appareil a déjà une clé d'accès pour ce compte." : "La création de la clé d'accès a été annulée.");
    }
    const r = identite.response;
    return { ...reponseClef(identite), response: { clientDataJSON: enTexte(r.clientDataJSON), attestationObject: enTexte(r.attestationObject), transports: r.getTransports?.() ?? [] } };
  }

  /** Le défi signé par une clé de l'appareil (« permises » : celles du compte, ou toutes) ; lève « annulee » si la personne renonce. */
  async function signerSurAppareil(options, permises, annulee) {
    if (natif()) {
      const resultat = await natif().signer({ ...options, allowCredentials: permises });
      if (!resultat?.ok) throw new Error(resultat?.raison ?? annulee);
      return resultat.reponse;
    }
    let identite;
    try {
      identite = await navigator.credentials.get({ publicKey: { ...options, challenge: enOctets(options.challenge), allowCredentials: permises.map((c) => ({ ...c, id: enOctets(c.id) })) } });
    } catch {
      throw new Error(annulee);
    }
    const r = identite.response;
    return { ...reponseClef(identite), response: { clientDataJSON: enTexte(r.clientDataJSON), authenticatorData: enTexte(r.authenticatorData), signature: enTexte(r.signature), ...(r.userHandle ? { userHandle: enTexte(r.userHandle) } : {}) } };
  }

  /**
   * « signer defi.options avec cle d'acces dans signature » : le défi d'un serveur (des options WebAuthn), signé par une clé de
   * l'appareil ; la réponse WebAuthn telle que le serveur la vérifie. Faux après un refus dit ; dans « essayer », l'erreur part.
   */
  async function signerDefi(recues, dansUnEssai) {
    const options = nomsDuDefi(recues);
    if (!options || typeof options.challenge !== 'string' || options.challenge === '') return refuser('Ce défi ne se signe pas : il lui manque « challenge ».', dansUnEssai);
    if (!natif() && !(globalThis.PublicKeyCredential && globalThis.navigator?.credentials)) return refuser("Cet appareil ne gère pas les clés d'accès.", dansUnEssai);
    try {
      return await signerSurAppareil(options, Array.isArray(options.allowCredentials) ? options.allowCredentials : [], 'La signature a été annulée.');
    } catch (erreur) {
      return refuser(raisonDuReseau(erreur), dansUnEssai);
    }
  }

  // ─── Une API existante (« session astratra » sur une source) ──────────────
  // Ses clés d'accès sont les routes du pack : /auth/webauthn/register et /auth/webauthn/authenticate, dont les réponses
  // rangent leur valeur sous « data ». Un serveur Humalis derrière une source, lui, répond sur /auth/cle-acces.

  /** Une réponse signée, en hexadécimal : en base64url, elle contient parfois « -- », qu'un pare-feu prend pour du SQL. */
  const enHexa = (valeur) => [...new TextEncoder().encode(JSON.stringify(valeur))].map((o) => o.toString(16).padStart(2, '0')).join('');
  const absente = (reponse) => [404, 405, 501].includes(reponse.statut);
  const SANS_CLE_DU_COMPTE = () => "Ce geste demande une clé d'accès, et ce compte n'en a pas : ajoutez-en une, puis recommencez.";

  /** Aucune clé de cet appareil n'a signé : annulée, ou perdue. */
  class SignatureAbsente extends Error {}
  /** Le compte a des clés, mais aucune ne signe à cette adresse : l'API le dit avec un code. */
  const neSignePasIci = (refus) => refus.statut === 409 && refus.corps?.code !== undefined;

  /** Le défi du pack, signé par une clé du compte. « sansCle » : le compte n'en a pas. */
  async function signerPourLeCompte(annulee) {
    const defi = await appeler('/auth/webauthn/authenticate/options', {});
    const sansCle = !defi.ok && (defi.statut === 400 || (defi.statut === 409 && defi.corps?.code === undefined));
    if (!defi.ok) return { refus: defi, sansCle };
    const options = defi.corps.data ?? defi.corps;
    try {
      return { reponse: await signerSurAppareil(options, options.allowCredentials ?? [], annulee) };
    } catch (erreur) {
      throw new SignatureAbsente(erreur?.message ?? annulee);
    }
  }

  /** La clé d'accès est perdue, ou ne signe pas ici : un code de secours la remplace une fois (POST /auth/preuve-secours). Faux si la personne renonce. */
  const demanderSecours = async () =>
    (await demanderJusquAuBout('Confirmez que c’est bien vous', "Vous n'avez plus votre clé d'accès ? Écrivez un de vos codes de secours. Chacun ne sert qu'une fois.", saisie('Code de secours', { autocomplete: 'off', autocapitalize: 'none', spellcheck: false, maxLength: 64, required: true }), 'Confirmer', (code) => appeler('/auth/preuve-secours', { code: code.trim() }), "Ce code de secours n'est pas accepté.")) !== null;

  /** Les options d'une clé neuve ; si l'API demande une preuve, une clé déjà là signe, sinon un code de secours, ou le mot de passe. Rien si la personne renonce. */
  async function optionsDeLApi() {
    const chemin = '/auth/webauthn/register/options';
    const reponse = await appeler(chemin, {});
    if (reponse.statut !== 403 || reponse.corps?.code !== undefined) return reponse;
    let signee;
    try {
      signee = await signerPourLeCompte("La création de la clé d'accès a été annulée.");
    } catch (erreur) {
      if (erreur instanceof SignatureAbsente && (await demanderSecours())) return appeler(chemin, {});
      throw erreur;
    }
    if (signee.reponse) return appeler(chemin, { assertionHex: enHexa(signee.reponse) });
    if (!signee.sansCle) return neSignePasIci(signee.refus) && (await demanderSecours()) ? appeler(chemin, {}) : signee.refus;
    const saisi = await motDePasse('Confirmez votre mot de passe');
    return saisi === null ? null : appeler(chemin, { password: saisi });
  }

  async function ajouterCleDeLApi(options, dansUnEssai) {
    const cle = await creerSurAppareil(options);
    const nom = navigator.userAgentData?.platform ?? navigator.platform ?? 'Appareil';
    let fin = await appeler('/auth/webauthn/register/verify', { response: cle, deviceName: nom });
    if (fin.statut === 403 && JSON.stringify(cle).includes('--')) {
      fin = await appeler('/auth/webauthn/register/verify', { responseHex: enHexa(cle), deviceName: nom });
      if (!fin.ok) return refuser("L'API a refusé cette clé d'accès avant de la lire. Recommencez : une autre clé sera créée.", dansUnEssai);
    }
    if (!fin.ok) return refuser(raisonDe(fin, "Cette clé d'accès n'a pas été acceptée."), dansUnEssai);
    const codes = (fin.corps.data ?? fin.corps).recoveryCodes;
    if (Array.isArray(codes) && codes.length) {
      await new Promise((gardes) => montrerCodes(ouvrirFenetre('Codes de secours', gardes), codes, gardes, "Gardez ces codes en lieu sûr : chacun remplace une fois votre clé d'accès. Ils ne seront plus affichés."));
    }
    o.dire("Clé d'accès ajoutée.", 'reussite');
    return true;
  }

  async function ajouterCle(dansUnEssai = false) {
    if (!saitLesCles()) return refuser(SANS_CLE(), dansUnEssai);
    let reponse;
    let pack = false;
    try {
      if (o.existante) {
        reponse = await optionsDeLApi();
        if (reponse === null) return false;
        pack = !absente(reponse);
      }
      if (!pack) reponse = await appeler('/auth/cle-acces/inscription/options', {});
      if (!pack && reponse.statut === 403 && reponse.corps?.motDePasseRequis) {
        const saisi = await motDePasse('Confirmez votre mot de passe');
        if (saisi === null) return false;
        reponse = await appeler('/auth/cle-acces/inscription/options', { motDePasse: saisi });
      }
    } catch (erreur) { return refuser(raisonDuReseau(erreur), dansUnEssai); }
    if (reponse.statut === 401) return refuser('Connectez-vous pour continuer.', dansUnEssai);
    if (o.existante && absente(reponse)) return refuser("Cette API ne propose pas les clés d'accès.", dansUnEssai);
    if (!reponse.ok) return refuser(raisonDe(reponse, "La clé d'accès n'a pas pu être préparée."), dansUnEssai);
    try {
      if (pack) return await ajouterCleDeLApi(reponse.corps.data ?? reponse.corps, dansUnEssai);
      const cle = await creerSurAppareil(reponse.corps);
      const fin = await appeler('/auth/cle-acces/inscription/verifier', {
        reponse: cle,
        nom: navigator.userAgentData?.platform ?? navigator.platform ?? 'Appareil',
      });
      if (!fin.ok) return refuser(raisonDe(fin, "Cette clé d'accès n'a pas été acceptée."), dansUnEssai);
    } catch (erreur) { return refuser(raisonDuReseau(erreur), dansUnEssai); }
    o.dire("Clé d'accès ajoutée.", 'reussite');
    return true;
  }

  async function seConnecterParCle(dansUnEssai = false) {
    if (!saitLesCles()) return refuser(SANS_CLE(), dansUnEssai);
    let debut;
    try { debut = await appeler('/auth/cle-acces/connexion/options', {}); } catch { return refuser(sansReseau(), dansUnEssai); }
    // Les routes du pack vérifient une clé d'une personne déjà connectée : elles n'ouvrent pas de session.
    if (o.existante && (absente(debut) || debut.statut === 401)) return refuser("Cette API ne propose pas la connexion par clé d'accès. Connectez-vous avec votre e-mail et votre mot de passe.", dansUnEssai);
    if (!debut.ok) return refuser(raisonDe(debut, "La connexion n'a pas pu commencer."), dansUnEssai);
    try {
      const cle = await signerSurAppareil(debut.corps.options, [], "La connexion par clé d'accès a été annulée.");
      const fin = await appeler('/auth/cle-acces/connexion/verifier', {
        ceremonie: debut.corps.ceremonie,
        reponse: cle,
      });
      if (!fin.ok) return refuser(raisonDe(fin, "Cette clé d'accès n'est pas reconnue."), dansUnEssai);
    } catch (erreur) { return refuser(raisonDuReseau(erreur), dansUnEssai); }
    await o.relire();
    return true;
  }

  // ─── La preuve récente ────────────────────────────────────────────────────
  // Avant une action sensible, l'API répond 403 { code: 'preuve_recente_requise' } : la personne confirme avec sa clé
  // d'accès (POST /auth/preuve-recente), puis la requête repart une fois. Le serveur reste seul juge de la durée.
  const SANS_PREUVE = () => "Vous n'avez pas confirmé : rien n'a été fait.";
  let preuves = 0;
  let preuveEnCours = null;

  function demanderPreuve() {
    return new Promise((reussir, echouer) => {
      const annuler = () => echouer(new Error(SANS_PREUVE()));
      const fenetre = ouvrirFenetre('Confirmez que c’est bien vous', annuler);
      const finir = (raison) => { fenetre.fermer(); if (raison === undefined) { preuves++; reussir(); } else echouer(new Error(raison)); };
      const confirmer = bouton('Confirmer', true, async () => {
        confirmer.disabled = true;
        try {
          // Sans clé ici, la fenêtre reste : le code de secours est sur le bouton d'à côté.
          if (!saitLesCles()) return fenetre.dire(SANS_CLE());
          const signee = await signerPourLeCompte(SANS_PREUVE());
          if (signee.sansCle) return finir(SANS_CLE_DU_COMPTE());
          const reponse = signee.reponse ? await appeler('/auth/preuve-recente', { assertionHex: enHexa(signee.reponse) }) : signee.refus;
          if (reponse.ok) return finir();
          fenetre.dire(raisonDe(reponse, "La confirmation n'a pas été acceptée. Réessayez."));
        } catch (erreur) {
          if (erreur?.message === SANS_PREUVE()) return finir(SANS_PREUVE());
          fenetre.dire(raisonDuReseau(erreur));
        }
        confirmer.disabled = false;
      });
      fenetre.corps.append(paragraphe("Cette action est sensible. Confirmez-la avec votre clé d'accès : Face ID, Touch ID ou Windows Hello."), confirmer, bouton('Utiliser un code de secours', false, async () => {
        fenetre.fermer();
        finir((await demanderSecours()) ? undefined : SANS_PREUVE());
      }), bouton('Annuler', false, () => finir(SANS_PREUVE())));
      confirmer.focus();
    });
  }

  const preuve = {
    /** Le nombre de preuves déjà données : une requête le note avant de partir. */
    combien: () => preuves,
    /** Attend une preuve donnée après « depuis » : une seule fenêtre pour toutes les requêtes refusées ensemble. */
    async assurer(depuis) {
      if (preuves > depuis) return;
      preuveEnCours ??= demanderPreuve().finally(() => { preuveEnCours = null; });
      await preuveEnCours;
    },
  };

  /** « code avant de changer le mot de passe » : le code vient de partir ; vrai si le mot de passe a changé. */
  const codeDuMotDePasse = async (indice, envoi) =>
    (await demanderJusquAuBout('Changer le mot de passe', 'Saisissez le code envoyé par e-mail à ' + indice + '. Regardez aussi dans les indésirables.', saisieCode(), 'Changer', (code) => appeler('/auth/mot-de-passe', { ...envoi, code }), 'Ce code est incorrect.')) !== null;

  return { demanderCode, codeDuMotDePasse, activer, ajouterCle, seConnecterParCle, signerDefi, preuve };
}
`;
