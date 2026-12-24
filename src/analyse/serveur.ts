import { horsBornes } from '../cibles/serveur/bornes.js';
import type { Regle, Serveur, ActionDonnee, Route, Qui, Page, EnvoiEmail, CreationLiee, Donnee, TypeChamp, ValeurFixe } from '../parser/ast.js';
import type { Diagnostic } from './erreurs.js';
import { simplifier } from './elements.js';
import { proposerNom } from './suggestions.js';
import { nomIaValide, variableIa } from './noms-ia.js';
import { refusChampSens } from './ia-outils.js';
import { champsDeLaPersonne } from './suppression-compte.js';
import { ecrireTaille, verifierAccepte } from './fichiers.js';
import { lireCapture } from './capture-erreurs.js';
import { lireInscription, verifierJournauxScelles } from './journal-scelle.js';
import { avecPages, traduireAction, traduireApresCreation, traduireApresPaiement, traduireAvantRequete, traduireDocument, traduireNotification, traduireReceveur, traduireRequeteLibre, traduireResume, traduireTache, traduireWebsocket, traduireBlocSalon } from './logique.js';
import { analyserSalonsDuServeur } from './salons.js';
import { verifierTableExistante } from './tables-existantes.js';
import { verifierRolesParGroupe } from './roles-par-groupe.js';
import { analyserCheminServeur, motifDeRequeteLibre, motifsDeRoute, motifsSeRecouvrent, verifierAdresseReservee, type MotifRoute } from './adresses-serveur.js';

const ACTIONS: ActionDonnee[] = ['lire', 'creer', 'modifier', 'supprimer'];

/**
 * Vérifie un bloc « serveur » : données et champs uniques, règles qui
 * visent une donnée existante, une seule donnée par route, et les
 * actions que personne ne pourra faire (la porte est fermée par défaut).
 */
export function analyserServeur(serveur: Serveur, diagnostics: Diagnostic[], pages: Page[] = []): void {
  avecPages(pages, () => analyserUnServeur(serveur, diagnostics, pages));
}

function analyserUnServeur(serveur: Serveur, diagnostics: Diagnostic[], pages: Page[]): void {
  const erreur = (message: string, ligne: number) => diagnostics.push({ gravite: 'erreur', message, ligne });
  const avertissement = (message: string, ligne: number) => diagnostics.push({ gravite: 'avertissement', message, ligne });

  // Le nom du serveur est écrit dans le code produit (commentaires, messages du journal) : pas de signe qui le casserait.
  if (!/^[\p{L}\p{N}][\p{L}\p{N} _.'’-]*$/u.test(serveur.nom)) {
    erreur(`« ${serveur.nom} » ne peut pas nommer un serveur : écris des lettres, des chiffres, des espaces ou des tirets, par exemple serveur "boutique".`, serveur.ligne);
  }

  const donnees = new Map<string, number>();
  for (const donnee of serveur.donnees) {
    if (donnees.has(donnee.nom)) {
      erreur(`la donnée « ${donnee.nom} » est déjà déclarée (ligne ${donnees.get(donnee.nom)}).`, donnee.ligne);
    }
    donnees.set(donnee.nom, donnee.ligne);
    const champs = new Map<string, number>();
    for (const champ of donnee.champs) {
      // « id » est donné par le serveur ; les autres noms sont ceux des objets JavaScript, qui tromperaient le serveur.
      if (['id', '__proto__', 'constructor', 'prototype'].includes(champ.nom)) erreur(`« ${champ.nom} » ne peut pas nommer un champ de la donnée « ${donnee.nom} » : ce nom est réservé par le serveur. Choisis-en un autre.`, champ.ligne);
      if (champs.has(champ.nom)) erreur(`le champ « ${champ.nom} » est déjà déclaré (ligne ${champs.get(champ.nom)}).`, champ.ligne);
      champs.set(champ.nom, champ.ligne);
    }
    if (donnee.table) verifierTableExistante(donnee, serveur, erreur);
  }
  verifierRolesParGroupe(serveur, erreur);

  for (const donnee of serveur.donnees) {
    for (const champ of donnee.champs) {
      verifierRegleChamp(champ, donnee, serveur, erreur);
      if (champ.unique && (champ.type.genre === 'fichier' || champ.type.genre === 'liste' || champ.type.genre === 'fiche')) {
        erreur(`le champ « ${champ.nom} » ne peut pas être « unique » (type ${champ.type.genre}).`, champ.ligne);
      }
      // « cherchable par le sens » : un texte seulement ; jamais un champ chiffré (son plongement, rangé en
      // clair, en dirait le sens).
      const refusSens = refusChampSens(champ);
      if (refusSens) erreur(refusSens, champ.ligne);
      else if (champ.sens && champ.enSecret) erreur(`« ${champ.nom} » est « en secret » : son plongement, rangé en clair pour chercher par le sens, en dirait le contenu. Retirez « cherchable par le sens » ou « en secret ».`, champ.ligne);
      if (champ.enSecret && champ.unique) {
        erreur(`le champ « ${champ.nom} » est « en secret » : un champ chiffré ne peut pas être « unique ».`, champ.ligne);
      }
      if (champ.enSecret && champ.type.genre === 'fichier') {
        erreur(`le champ « ${champ.nom} » est un fichier : « en secret » chiffre les valeurs en base.`, champ.ligne);
      }
    }
    for (const idx of donnee.index ?? []) {
      const vus = new Set<string>();
      for (const c of idx.champs) {
        const trouve = donnee.champs.find((x) => simplifier(x.nom) === simplifier(c));
        if (!trouve) {
          erreur(`l'index de « ${donnee.nom} » nomme le champ inconnu « ${c} ». Champs : ${donnee.champs.map((x) => x.nom).join(', ')}.`, idx.ligne);
        } else if (vus.has(trouve.nom)) {
          erreur(`le champ « ${trouve.nom} » est écrit deux fois dans le même « index sur ».`, idx.ligne);
        } else if (trouve.enSecret) {
          erreur(`le champ « ${trouve.nom} » est « en secret » : un champ chiffré ne peut pas être indexé.`, idx.ligne);
        } else {
          vus.add(trouve.nom);
        }
      }
    }
  }

  // « fichier : fichier accepte … avec maximum … » : ce qu'il accepte, sa limite, un seul par donnée, jamais dans une liste.
  for (const donnee of serveur.donnees) {
    let premier: Donnee['champs'][number] | undefined;
    for (const champ of donnee.champs) {
      if (champ.type.genre !== 'fichier' && contientUnFichier(champ.type)) {
        erreur(`« ${champ.nom} » : une ${champ.type.genre === 'liste' ? 'liste de fichiers' : 'fiche contenant des fichiers'} n’existe pas encore. Une donnée a un seul champ fichier : fichier : fichier accepte pdf avec maximum 20 Mo.`, champ.ligne);
      }
      const type = champ.type;
      if (type.genre !== 'fichier') continue;
      if (premier) erreur(`la donnée « ${donnee.nom} » a déjà un champ fichier, « ${premier.nom} » (ligne ${premier.ligne}) : une donnée n’en a qu’un pour l’instant.`, champ.ligne);
      premier ??= champ;
      const limite = ecrireTaille(type.octets ?? 20 * 1024 * 1024);
      if (type.accepte.length === 0 && type.extensions.length === 0) {
        erreur(`le champ « ${champ.nom} » de « ${donnee.nom} » ne dit pas ce qu’il accepte : le serveur ne range que ce qui est écrit. Écrivez par exemple ${champ.nom} : fichier accepte pdf avec maximum ${limite}.`, champ.ligne);
      } else verifierAccepte(type, champ.ligne, { erreur });
      if (type.octets === undefined) {
        erreur(`le champ « ${champ.nom} » de « ${donnee.nom} » n’a pas de taille maximale : le serveur ne range pas un fichier sans limite. Écrivez par exemple ${champ.nom} : fichier ${accepteEcrit(type)} avec maximum 500 Mo.`, champ.ligne);
      }
    }
  }

  // « a la suppression du compte : … » ne vaut que pour une donnée qui retient qui a écrit chaque fiche.
  for (const donnee of serveur.donnees) {
    if (donnee.suppressionCompte && champsDeLaPersonne(donnee, serveur).length === 0) {
      avertissement(`la donnée « ${donnee.nom} » ne garde pas qui l’a écrite : « a la suppression du compte » n’y change rien. Elle le garde avec « par compte » ou « seul son auteur peut … ».`, donnee.suppressionCompte.ligne);
    }
  }

  // « seul son auteur peut … » : le champ « auteur » est rempli par le serveur avec le compte connecté. Déclaré à la
  // main, la requête pourrait le choisir et se faire passer pour un autre compte.
  const auteursVus = new Set<string>();
  for (const regle of serveur.routes.flatMap((r) => r.regles)) {
    if (!regle.auteur || auteursVus.has(regle.donnee)) continue;
    auteursVus.add(regle.donnee);
    const champ = serveur.donnees.find((d) => d.nom === regle.donnee)?.champs.find((c) => c.nom === 'auteur');
    if (champ && champ.regle?.genre !== 'auteur') {
      erreur(`le champ « auteur » de la donnée « ${regle.donnee} » est rempli par le serveur avec le compte qui crée la fiche (« seul son auteur peut … ») : retire-le de la donnée, ou donne-lui un autre nom.`, champ.ligne);
    }
  }

  // « donnees de depart pour produit : » : la donnée existe, chaque champ aussi, avec une valeur de son type.
  for (const depart of serveur.departs ?? []) {
    const donnee = serveur.donnees.find((d) => d.nom === depart.donnee);
    if (donnee?.table) {
      erreur(`la donnée « ${depart.donnee} » est rangée dans la table « ${donnee.table.nom} », qui existe déjà : Humalis n'y écrit jamais de fiches de départ.`, depart.ligne);
      continue;
    }
    if (!donnee) {
      erreur(`la donnée « ${depart.donnee} » n'existe pas dans ce serveur. Données : ${serveur.donnees.map((d) => d.nom).join(', ') || 'aucune'}.`, depart.ligne);
      continue;
    }
    for (const fiche of depart.fiches) {
      for (const { champ, valeur, ligne } of fiche.champs) {
        const lu = donnee.champs.find((c) => simplifier(c.nom) === simplifier(champ));
        if (!lu) {
          erreur(`la donnée « ${donnee.nom} » n'a pas de champ « ${champ} ». Champs : ${donnee.champs.map((c) => c.nom).join(', ')}.`, ligne);
          continue;
        }
        if (lu.type.genre === 'fichier') {
          erreur(`« ${champ} » de « ${donnee.nom} » est un fichier : il arrive par envoyer fichier … vers une route, pas dans les données de départ. Retirez-le de cette fiche.`, ligne);
          continue;
        }
        const attendu = lu.type.genre === 'nombre' ? 'number' : lu.type.genre === 'booleen' ? 'boolean' : lu.type.genre === 'texte' ? 'string' : undefined;
        if (attendu !== undefined && typeof valeur !== attendu) erreur(`« ${champ} » de « ${donnee.nom} » attend ${attendu === 'number' ? 'un nombre' : attendu === 'boolean' ? 'vrai ou faux' : 'un texte entre guillemets'}.`, ligne);
        else {
          // Une fiche de départ est écrite sans passer par la route : ses limites sont vérifiées ici.
          const faute = horsBornes(valeur, lu.bornes);
          if (faute) erreur(`donnees de depart pour ${donnee.nom} : « ${champ} » ${faute} (${JSON.stringify(valeur)}).`, ligne);
        }
      }
      const manquants = donnee.champs.filter((c) => !c.regle && c.type.genre !== 'fichier' && !fiche.champs.some((f) => simplifier(f.champ) === simplifier(c.nom)));
      if (manquants.length) erreur(`cette fiche de départ n'a pas ${manquants.map((c) => `« ${c.nom} »`).join(', ')} : chaque champ demandé à la création doit avoir une valeur.`, fiche.ligne);
    }
  }

  for (const tache of serveur.taches ?? []) traduireTache(tache, serveur, erreur);
  // « websocket "partie" pour joueur : » : un nom par websocket, « pour » vérifié, « envoyer … au client » à sa place.
  const websockets = new Set<string>();
  for (const ws of serveur.websockets ?? []) {
    if (!/^[a-z0-9][a-z0-9-]*$/.test(ws.nom)) erreur(`le websocket « ${ws.nom} » : son nom forme l'adresse /ws/${ws.nom} ; écrivez-le en minuscules, chiffres et tirets (« partie », « salon-1 »).`, ws.ligne);
    if (websockets.has(ws.nom)) erreur(`le websocket « ${ws.nom} » existe déjà dans ce serveur.`, ws.ligne);
    websockets.add(ws.nom);
    traduireWebsocket(ws, serveur, erreur);
  }
  // Le multijoueur (salons.ts) : les salons, leurs bornes et leurs blocs.
  analyserSalonsDuServeur(serveur, erreur, (bloc) => traduireBlocSalon(bloc, serveur, erreur));
  // « quand le serveur "x" signale "m" avec c : » : la fiche reçue a la donnée que l'autre service signale.
  for (const receveur of serveur.receveurs ?? []) traduireReceveur(receveur, serveur, erreur);
  if (serveur.captureErreurs) lireCapture('serveur', serveur.captureErreurs, erreur);
  for (const avant of serveur.avantRequetes ?? []) traduireAvantRequete(avant, serveur, erreur);
  // Les anciennes formes (« ia par … ») compilent encore, pour ne casser aucun projet ; le service se choisit maintenant dans le .env.
  const besoins = [
    { mot: 'ia', besoin: serveur.ia, reglages: 'le service se choisit dans le .env (HUMALIS_IA_ADRESSE, HUMALIS_IA_MODELE)' },
    { mot: 'emails', besoin: serveur.emails, reglages: "le serveur d'envoi (SMTP) se choisit dans le .env (HUMALIS_EMAILS_HOTE, HUMALIS_EMAILS_PORT, HUMALIS_EMAILS_EXPEDITEUR)" },
    { mot: 'paiements', besoin: serveur.paiements, reglages: 'le service de paiement se branche dans le .env (HUMALIS_PAIEMENT_ADRESSE, HUMALIS_PAIEMENT_SECRET)' },
  ];
  for (const { mot, besoin, reglages } of besoins) {
    if (besoin?.ancien) avertissement(`« ${besoin.ancien} » s'écrit maintenant « ${mot} » : ${reglages}.`, besoin.ligne);
  }
  // « ia "rapide" » : chaque nom nomme ses réglages dans le .env (HUMALIS_IA_RAPIDE_…) ; deux IA ne partagent jamais les leurs.
  const reglagesIa = new Map<string, { nom: string; ligne: number }>();
  for (const nommee of serveur.iasNommees ?? []) {
    if (!nomIaValide(nommee.nom)) {
      erreur(`« ia "${nommee.nom}" » : un nom d’IA commence par une lettre, puis des lettres, des chiffres, des espaces, - ou _ (30 caractères au plus), car il nomme ses réglages dans le .env (HUMALIS_IA_RAPIDE_ADRESSE pour « ia "rapide" »).`, nommee.ligne);
      continue;
    }
    const deja = reglagesIa.get(variableIa(nommee.nom));
    if (deja?.nom === nommee.nom) erreur(`l’IA « ${nommee.nom} » est déjà déclarée dans ce serveur (ligne ${deja.ligne}).`, nommee.ligne);
    else if (deja) erreur(`« ia "${nommee.nom}" » et « ia "${deja.nom}" » se règleraient par les mêmes variables (HUMALIS_IA_${variableIa(nommee.nom)}_…) : donnez-leur des noms différents.`, nommee.ligne);
    else reglagesIa.set(variableIa(nommee.nom), nommee);
  }
  const premiereIa = serveur.ia ?? serveur.iasNommees?.[0];
  // Un serveur qui se sert lui-même de l'IA (actions, tâches, agents) n'ouvre pas la route des pages : le droit n'y est pas obligatoire.
  const seSertDeLIa = Boolean(serveur.agents?.length) || /"type":"(DemandeIa|ClassementIa|DemandeAgent)"/.test(JSON.stringify([serveur.routes, serveur.taches ?? [], serveur.receveurs ?? []]));
  if (premiereIa && !serveur.droitIa && !seSertDeLIa) erreur(`chaque question à l'IA coûte : dites qui peut la poser, par exemple « connecte peut demander a ia ».`, premiereIa.ligne);
  if (serveur.droitIa && !premiereIa) erreur(`« peut demander a ia » demande la ligne « ia » dans le serveur "${serveur.nom}".`, serveur.droitIa.ligne);
  if (serveur.droitIa?.qui === 'tout_le_monde') erreur(`chaque question à l'IA coûte : réservez-la à des comptes connectés, par exemple « connecte peut demander a ia ».`, serveur.droitIa.ligne);
  // Comparés une fois écrits comme dans le serveur produit (« password_hash » devient passwordHash) : jamais un nom interne du compte.
  const interne = (nom: string) => simplifier(nom).replace(/_/g, '');
  const RESERVES_COMPTE = new Set(['id', 'email', 'role', 'statut', 'password', 'passwordhash', 'invitation', 'googlesubject', 'applesubject', 'tokenversion', 'createdat', 'updatedat', ...serveur.donnees.flatMap((d) => (d.par ? [interne(d.par)] : []))]);
  for (const champ of serveur.champsCompte ?? []) {
    if (RESERVES_COMPTE.has(interne(champ.nom))) erreur(`« ${champ.nom} » existe déjà sur un compte : donnez un autre nom à ce champ.`, champ.ligne);
    else if (contientUnFichier(champ.type)) erreur(`« ${champ.nom} » : un compte n’a pas de champ fichier. Rangez le fichier dans une donnée « par compte », avec sa route.`, champ.ligne);
  }
  const nomsDocuments = new Map<string, number>();
  for (const document of serveur.documents ?? []) {
    traduireDocument(document, serveur, erreur);
    if (nomsDocuments.has(document.nom)) erreur(`le document « ${document.nom} » est déjà écrit (ligne ${nomsDocuments.get(document.nom)}) : donnez-lui un autre nom.`, document.ligne);
    nomsDocuments.set(document.nom, document.ligne);
    if (document.lignes.length === 0) erreur(`le document « ${document.nom} » est vide : écrivez au moins un titre "…" ou un texte "…".`, document.ligne);
  }

  // « agent "conseiller" avec ia "rapide" : » : noms, IA, consignes, outils, cycles et bornes.
  const agentsDeclares = new Map<string, { nom: string; ligne: number }>();
  const agentsParNom = new Map<string, NonNullable<Serveur['agents']>[number]>();
  const nomsIas = [...(serveur.ia ? [''] : []), ...(serveur.iasNommees ?? []).map((n) => n.nom)];
  const rolesConnus = new Set<string>(['admin', ...(serveur.roles ?? [])]);
  for (const agent of serveur.agents ?? []) {
    if (!nomIaValide(agent.nom)) {
      erreur(`« agent "${agent.nom}" » : un nom d’agent commence par une lettre, puis des lettres, des chiffres, des espaces, - ou _ (30 caractères au plus).`, agent.ligne);
      continue;
    }
    const cle = simplifier(agent.nom);
    const deja = agentsDeclares.get(cle);
    if (deja) {
      erreur(`l’agent « ${agent.nom} » est déjà déclaré dans ce serveur (ligne ${deja.ligne}).`, agent.ligne);
      continue;
    }
    agentsDeclares.set(cle, { nom: agent.nom, ligne: agent.ligne });
    agentsParNom.set(agent.nom, agent);
    if (!nomsIas.length) {
      erreur(`l’agent « ${agent.nom} » demande la ligne « ia » dans le serveur "${serveur.nom}".`, agent.ligne);
    } else if (agent.ia === undefined && !nomsIas.includes('')) {
      erreur(`l’agent « ${agent.nom} » sans nom d’IA demande la ligne « ia » dans le serveur "${serveur.nom}", ou précisez une de ses IA : agent "${agent.nom}" avec ia "${nomsIas[0]}" :.`, agent.ligne);
    } else if (agent.ia !== undefined && !nomsIas.includes(agent.ia)) {
      const nommees = nomsIas.filter((n) => n !== '');
      erreur(`l’IA « ${agent.ia} » de l’agent « ${agent.nom} » n’existe pas dans le serveur "${serveur.nom}". IA du serveur : ${nomsIas.map((n) => (n ? `ia "${n}"` : 'ia')).join(', ')}.${proposerNom(agent.ia, nommees)}`, agent.ligne);
    }
    if (!agent.consignes || agent.consignes.texte.trim() === '') {
      erreur(`l’agent « ${agent.nom} » doit avoir des consignes non vides : consignes "…".`, agent.consignes?.ligne ?? agent.ligne);
    }
    if (agent.maxEtapes && (!Number.isInteger(agent.maxEtapes.valeur) || agent.maxEtapes.valeur < 1 || agent.maxEtapes.valeur > 50)) {
      erreur(`« au plus ${agent.maxEtapes.valeur} etapes » : le nombre d’étapes d’un agent doit être un entier entre 1 et 50.`, agent.maxEtapes.ligne);
    }
    if (agent.maxEuros && (!Number.isFinite(agent.maxEuros.valeur) || agent.maxEuros.valeur <= 0 || agent.maxEuros.valeur > 1000)) {
      erreur(`« au plus ${agent.maxEuros.valeur} euros par conversation » : la limite en euros doit être un nombre supérieur à 0 et au plus 1 000.`, agent.maxEuros.ligne);
    }
  }
  const donneesLisibles = new Set<string>();
  const donneesRefuseesAgent = new Set<string>();
  const actionsDesRoutes = new Map<string, Set<string>>();
  for (const r of serveur.routes) {
    if (r.droitAgent || r.droitsMcp?.length) continue;
    for (const reg of r.regles) if (reg.actions.includes('lire')) donneesLisibles.add(reg.donnee);
    for (const a of r.actions ?? []) {
      const s = actionsDesRoutes.get(a.donnee) ?? new Set<string>();
      s.add(a.nom);
      actionsDesRoutes.set(a.donnee, s);
    }
  }
  const sourcesMcpParVar = new Map<string, { nom: string; ligne: number }>();
  for (const agent of agentsParNom.values()) {
    const outilsVus = new Set<string>();
    for (const outil of agent.outils) {
      // « peut utiliser ajouter_seance » : une fonction du programme n'est un outil que pour un agent de l'appareil.
      if (outil.genre === 'fonction') {
        erreur(`l’agent « ${agent.nom} » du serveur ne peut pas utiliser la fonction « ${outil.fonction} » : ses outils sont les lectures et les actions du serveur (peut lire …, peut faire "…" sur …). Une fonction du programme sert d’outil à un agent de l’appareil, écrit en haut du fichier.`, outil.ligne);
        continue;
      }
      const cleOutil = outil.genre === 'lire' ? `lire:${outil.donnee}` : outil.genre === 'faire' ? `faire:${outil.action}:${outil.donnee}` : outil.genre === 'mcp' ? `mcp:${outil.source}` : `confier:${outil.agent}`;
      if (outilsVus.has(cleOutil)) {
        erreur(`cet outil est déjà déclaré dans l’agent « ${agent.nom} » : retirez la ligne en trop.`, outil.ligne);
        continue;
      }
      outilsVus.add(cleOutil);
      if (outil.genre === 'lire') {
        const cible = serveur.donnees.find((d) => d.nom === outil.donnee && !d.comptes && !d.reponseSeule);
        if (!cible) {
          const dispo = serveur.donnees.filter((d) => !d.comptes && !d.reponseSeule).map((d) => d.nom);
          erreur(`l’agent « ${agent.nom} » ne peut pas lire « ${outil.donnee} » : cette donnée n’existe pas dans le serveur "${serveur.nom}". Données : ${dispo.join(', ') || 'aucune'}.${proposerNom(outil.donnee, dispo)}`, outil.ligne);
        } else if (!donneesLisibles.has(outil.donnee)) {
          donneesRefuseesAgent.add(outil.donnee);
          erreur(`l’agent « ${agent.nom} » ne peut pas lire « ${outil.donnee} » : aucune route ne permet de lire cette donnée (ses droits viennent des routes du serveur).`, outil.ligne);
        }
      } else if (outil.genre === 'faire') {
        const cible = serveur.donnees.find((d) => d.nom === outil.donnee && !d.comptes && !d.reponseSeule);
        if (!cible) {
          const dispo = serveur.donnees.filter((d) => !d.comptes && !d.reponseSeule).map((d) => d.nom);
          erreur(`l’agent « ${agent.nom} » : la donnée « ${outil.donnee} » n’existe pas dans le serveur "${serveur.nom}". Données : ${dispo.join(', ') || 'aucune'}.${proposerNom(outil.donnee, dispo)}`, outil.ligne);
        } else if (!actionsDesRoutes.get(outil.donnee)?.has(outil.action)) {
          const connues = [...(actionsDesRoutes.get(outil.donnee) ?? [])];
          erreur(`l’agent « ${agent.nom} » : l’action « ${outil.action} » n’existe sur aucune route de « ${outil.donnee} ». Actions : ${connues.join(', ') || 'aucune'}.${proposerNom(outil.action, connues)}`, outil.ligne);
        }
        if (outil.accord && outil.accord !== 'personne' && !rolesConnus.has(outil.accord)) {
          erreur(`« avec accord de ${outil.accord} » : le rôle « ${outil.accord} » n’est pas déclaré dans le serveur "${serveur.nom}". Rôles : ${[...rolesConnus].join(', ')}.${proposerNom(outil.accord, rolesConnus)}`, outil.ligne);
        }
      } else if (outil.genre === 'mcp') {
        // Même message que pour une action : le même code, la même correction.
        if (outil.accord && outil.accord !== 'personne' && !rolesConnus.has(outil.accord)) {
          erreur(`« avec accord de ${outil.accord} » : le rôle « ${outil.accord} » n’est pas déclaré dans le serveur "${serveur.nom}". Rôles : ${[...rolesConnus].join(', ')}.${proposerNom(outil.accord, rolesConnus)}`, outil.ligne);
        }
        if (!nomIaValide(outil.source)) {
          erreur(`« peut utiliser les outils de "${outil.source}" » : un nom de serveur MCP commence par une lettre, puis des lettres, des chiffres, des espaces, - ou _ (30 caractères au plus). L’adresse se règle dans le .env, jamais dans le programme.`, outil.ligne);
        } else {
          const varNom = variableIa(outil.source);
          const deja = sourcesMcpParVar.get(varNom);
          if (deja && deja.nom !== outil.source) {
            erreur(`les serveurs MCP « ${deja.nom} » et « ${outil.source} » ont les mêmes réglages (HUMALIS_MCP_${varNom}_ADRESSE) : choisissez un autre nom.`, outil.ligne);
          } else if (!deja) {
            sourcesMcpParVar.set(varNom, { nom: outil.source, ligne: outil.ligne });
          }
        }
      } else if (outil.genre === 'confier') {
        if (outil.agent === agent.nom) {
          erreur(`l’agent « ${agent.nom} » ne peut pas confier du travail à lui-même.`, outil.ligne);
        } else if (!agentsParNom.has(outil.agent)) {
          const autres = [...agentsParNom.keys()].filter((n) => n !== agent.nom);
          erreur(`l’agent « ${outil.agent} » n’existe pas dans le serveur "${serveur.nom}". Agents : ${autres.join(', ') || 'aucun'}.${proposerNom(outil.agent, autres)}`, outil.ligne);
        }
      }
    }
  }
  // Détection des cycles de délégation (« peut confier a agent » : A → B → A).
  const etatCycle = new Map<string, 'visite' | 'fini'>();
  const verifierCycle = (nom: string, ligneDepart: number): void => {
    etatCycle.set(nom, 'visite');
    const a = agentsParNom.get(nom);
    for (const o of a?.outils ?? []) {
      if (o.genre !== 'confier' || o.agent === nom || !agentsParNom.has(o.agent)) continue;
      if (etatCycle.get(o.agent) === 'visite') {
        erreur(`les agents forment une boucle de délégation (« ${nom} » confie à « ${o.agent} ») : retirez l’un des « peut confier a agent ».`, o.ligne || ligneDepart);
      } else if (!etatCycle.has(o.agent)) {
        verifierCycle(o.agent, o.ligne);
      }
    }
    etatCycle.set(nom, 'fini');
  };
  for (const agent of agentsParNom.values()) {
    if (!etatCycle.has(agent.nom)) verifierCycle(agent.nom, agent.ligne);
  }

  const adresses = new Map<string, number>();
  const motifsVus: { clef: string; route?: string; motif: MotifRoute }[] = [];
  const servies = new Set<string>();
  const nomsActions = new Map<string, number>();
  for (const route of serveur.routes) {
    if (adresses.has(route.adresse)) {
      erreur(`la route « ${route.adresse} » est déjà déclarée (ligne ${adresses.get(route.adresse)}).`, route.ligne);
    }
    adresses.set(route.adresse, route.ligne);
    // L'adresse est écrite telle quelle dans le serveur produit (/api/<adresse>).
    if (!route.interne && !/^[a-z0-9]+(?:[_-][a-z0-9]+)*$/i.test(route.adresse)) {
      erreur(`« ${route.adresse} » ne peut pas servir d’adresse à une route : écris des lettres sans accent, des chiffres et des tirets, par exemple route "commandes".`, route.ligne);
    }
    const estDonnee = !route.droitAgent && !route.droitsMcp?.length;
    let parametresChemin: string[] = [];
    if (route.chemin !== undefined) {
      const lu = analyserCheminServeur(route.chemin, route.ligne, { pourRouteDonnee: estDonnee });
      if ('erreur' in lu) {
        erreur(lu.erreur, lu.ligne);
      } else {
        parametresChemin = lu.ok.parametres;
        const reservee = verifierAdresseReservee(lu.ok, serveur, route.ligne);
        if (reservee) erreur(reservee, route.ligne);
      }
    }

    if (route.droitAgent) {
      const da = route.droitAgent;
      if (route.regles.length || route.actions?.length || route.resumes?.length || route.apresCreation || route.apresModification || route.apresPaiement || route.droitsServices?.length || route.cache || route.enveloppe || route.droitsMcp?.length) {
        erreur(`la route « ${route.adresse} » ne peut pas mêler un agent (« peut parler a agent ») et des règles sur une donnée : écrivez deux routes séparées.`, da.ligne);
      }
      if (da.qui === 'tout_le_monde') {
        erreur(`parler à l’agent « ${da.agent} » coûte et agit pour une personne : réservez cette route à des comptes connectés, par exemple « connecte peut parler a agent "${da.agent}" ».`, da.ligne);
      } else if (!agentsParNom.has(da.agent)) {
        const noms = [...agentsParNom.keys()];
        erreur(`l’agent « ${da.agent} » n’existe pas dans le serveur "${serveur.nom}". Agents : ${noms.join(', ') || 'aucun'}.${proposerNom(da.agent, noms)}`, da.ligne);
      }
      continue;
    }

    if (route.droitsMcp?.length) {
      if (route.regles.length || route.actions?.length || route.resumes?.length || route.apresCreation || route.apresModification || route.apresPaiement || route.droitsServices?.length || route.cache || route.enveloppe) {
        erreur(`la route « ${route.adresse} » ne peut pas mêler « agent externe » et d’autres règles : écrivez une route dédiée pour les outils MCP.`, route.droitsMcp[0]!.ligne);
      }
      const mcpVus = new Set<string>();
      // Les rôles de « agent externe <role> » sont vérifiés avec tous les autres (analyse/roles.ts).
      for (const dm of route.droitsMcp) {
        const cleMcp = dm.genre === 'lire' ? `lire:${dm.donnee}` : `faire:${dm.action}:${dm.donnee}`;
        if (mcpVus.has(cleMcp)) {
          erreur(`cet outil MCP est déjà déclaré dans la route « ${route.adresse} » : retirez la ligne en trop.`, dm.ligne);
          continue;
        }
        mcpVus.add(cleMcp);
        const cible = serveur.donnees.find((d) => d.nom === dm.donnee && !d.comptes && !d.reponseSeule);
        if (!cible) {
          const dispo = serveur.donnees.filter((d) => !d.comptes && !d.reponseSeule).map((d) => d.nom);
          erreur(`la route MCP « ${route.adresse} » : la donnée « ${dm.donnee} » n’existe pas dans le serveur "${serveur.nom}". Données : ${dispo.join(', ') || 'aucune'}.${proposerNom(dm.donnee, dispo)}`, dm.ligne);
          continue;
        }
        if (dm.genre === 'lire') {
          if (!donneesLisibles.has(dm.donnee)) {
            donneesRefuseesAgent.add(dm.donnee);
            erreur(`la route MCP « ${route.adresse} » ne peut pas lire « ${dm.donnee} » : aucune route ne permet de lire cette donnée (ses droits viennent des routes du serveur).`, dm.ligne);
          }
        } else {
          if (!actionsDesRoutes.get(dm.donnee)?.has(dm.action)) {
            const connues = [...(actionsDesRoutes.get(dm.donnee) ?? [])];
            erreur(`la route MCP « ${route.adresse} » : l’action « ${dm.action} » n’existe sur aucune route de « ${dm.donnee} ». Actions : ${connues.join(', ') || 'aucune'}.${proposerNom(dm.action, connues)}`, dm.ligne);
          }
          if (dm.accord && dm.accord !== 'personne' && !rolesConnus.has(dm.accord)) {
            erreur(`la route MCP « ${route.adresse} » : dans « avec accord de ${dm.accord} », le rôle « ${dm.accord} » n’est pas déclaré dans le serveur "${serveur.nom}". Rôles : ${[...rolesConnus].join(', ')}.${proposerNom(dm.accord, rolesConnus)}`, dm.ligne);
          }
        }
      }
      continue;
    }

    let servie: string | undefined;
    const permises = new Set<ActionDonnee>();
    for (const regle of route.regles) {
      if (!donnees.has(regle.donnee)) {
        erreur(
          `la donnée « ${regle.donnee} » n'existe pas dans le serveur « ${serveur.nom} ». Données : ${[...donnees.keys()].join(', ') || 'aucune'}.${proposerNom(regle.donnee, donnees.keys())}`,
          regle.ligne,
        );
        continue;
      }
      if (servie !== undefined && servie !== regle.donnee) {
        erreur(
          `une route ne sert qu'une donnée : la route « ${route.adresse} » sert déjà « ${servie} ». Écrivez une autre route pour « ${regle.donnee} ».`,
          regle.ligne,
        );
        continue;
      }
      servie = regle.donnee;
      servies.add(regle.donnee);
      const lue = serveur.donnees.find((d) => d.nom === regle.donnee);
      if (lue?.par !== undefined && regle.qui === 'tout_le_monde' && regle.actions.some((a) => a !== 'lire')) {
        erreur(`« ${lue.nom} » est séparée par ${lue.par} : un visiteur n'y appartient pas. Réservez ${regle.actions.join(' et ')} aux comptes connectés.`, regle.ligne);
      } else if (lue?.par !== undefined && regle.qui === 'tout_le_monde') {
        avertissement(`tout le monde peut lire « ${lue.nom} » : les fiches de chaque ${lue.par} sont publiques. Seules les écritures restent séparées.`, regle.ligne);
      }
      if (regle.si) verifierConditionRegle(regle, lue, [...serveur.donnees.flatMap((d) => (d.par ? [simplifier(d.par)] : [])), ...(serveur.champsCompte ?? []).map((c) => simplifier(c.nom))], erreur, avertissement);
      for (const action of regle.actions) permises.add(action);
      if (serveur.donnees.find((d) => d.nom === regle.donnee)?.comptes) {
        // Les comptes de la connexion : qui s'y trouve ne regarde que l'administration, et ils naissent d'une invitation.
        if (regle.soi) {
          const exemple = regle.actions.includes('supprimer') ? 'connecte peut supprimer son compte' : 'connecte peut lire son compte';
          if (regle.qui === 'tout_le_monde') erreur(`un visiteur n’a pas de compte : écrivez « ${exemple} ».`, regle.ligne);
          else if (regle.qui !== 'connecte' && regle.actions.includes('supprimer')) erreur(`chaque personne connectée peut supprimer son propre compte : écrivez « ${exemple} ».`, regle.ligne);
        } else if (regle.qui === 'tout_le_monde' || regle.qui === 'connecte') erreur(`les comptes se réservent à un rôle : écrivez par exemple « seul gerant peut ${regle.actions.join(' et ')} comptes ».`, regle.ligne);
      }
    }

    if (!route.interne) {
      // Une règle simple (sans « si », « par identifiant », « son auteur » ni « son compte ») remplace la précédente sur la même action.
      const dernieres = new Map<ActionDonnee, Regle>();
      for (const regle of route.regles) {
        if (regle.si || regle.parIdentifiant || regle.auteur || regle.soi || !donnees.has(regle.donnee)) continue;
        for (const action of regle.actions) {
          const avant = dernieres.get(action);
          if (avant && avant.ligne !== regle.ligne && JSON.stringify(avant.qui) !== JSON.stringify(regle.qui)) {
            avertissement(`la route « ${route.adresse} » a deux règles pour ${action} « ${regle.donnee} » (lignes ${avant.ligne} et ${regle.ligne}) : seule la dernière compte. Retire celle que tu ne veux pas.`, regle.ligne);
          }
          dernieres.set(action, regle);
        }
      }
      // Ce qu'un visiteur sans compte peut détruire : la règle qui compte, pas une règle remplacée.
      for (const action of ['modifier', 'supprimer'] as const) {
        const regle = dernieres.get(action);
        if (regle?.qui !== 'tout_le_monde' || serveur.donnees.find((d) => d.nom === regle.donnee)?.par !== undefined) continue;
        const effet = action === 'modifier' ? 'changer, créer et effacer' : 'effacer';
        avertissement(`tout le monde peut ${action} « ${regle.donnee} » : un visiteur sans compte peut ${effet} chaque fiche. Réserve cette action, par exemple « seul admin peut ${action} ${regle.donnee} ».`, regle.ligne);
      }
    }

    if (route.apresPaiement) {
      const { donnee, ligne } = route.apresPaiement;
      const payee = serveur.donnees.find((d) => d.nom === donnee);
      if (!serveur.paiements) erreur(`« quand ${donnee} est payee » demande la ligne « paiements » dans le serveur "${serveur.nom}".`, ligne);
      if (donnee !== (servie ?? route.regles[0]?.donnee) || !payee) erreur(`la route « ${route.adresse} » sert « ${servie ?? 'aucune donnée'} » : elle ne voit pas le paiement de « ${donnee} ».`, ligne);
      else traduireApresPaiement(route.apresPaiement, payee, serveur, erreur);
    }

    for (const resume of route.resumes ?? []) {
      traduireResume(resume, serveur, erreur);
      if (resume.donnee !== (servie ?? route.regles[0]?.donnee)) erreur(`la route « ${route.adresse} » sert « ${servie ?? 'aucune donnée'} » : le résumé « ${resume.nom} » ne peut pas lire « ${resume.donnee} ».`, resume.ligne);
      if (resume.qui === 'tout_le_monde' && serveur.donnees.find((d) => d.nom === resume.donnee)?.par) erreur(`« ${resume.donnee} » est séparée par groupe : réservez ce résumé à des comptes connectés.`, resume.ligne);
    }

    for (const action of route.actions ?? []) {
      traduireAction(action, serveur, erreur);
      if (nomsActions.has(action.nom)) erreur(`l'action « ${action.nom} » est déjà écrite (ligne ${nomsActions.get(action.nom)}) : donnez-lui un autre nom.`, action.ligne);
      nomsActions.set(action.nom, action.ligne);
      const donneeRoute = servie ?? route.regles[0]?.donnee;
      if (action.donnee !== donneeRoute) erreur(`la route « ${route.adresse} » sert « ${donneeRoute ?? 'aucune donnée'} » : l'action « ${action.nom} » ne peut pas agir sur « ${action.donnee} ».`, action.ligne);
      if (action.qui === 'tout_le_monde') erreur(`« ${action.nom} » écrit sur le serveur : réservez-la à des comptes connectés.`, action.ligne);
    }

    if (route.apresCreation) {
      const { donnee, envois, creations, ligne } = route.apresCreation;
      if (!serveur.emails && envois.length > 0) erreur(`« envoyer email » demande la ligne « emails » dans le serveur "${serveur.nom}".`, ligne);
      if (donnee !== servie) erreur(`la route « ${route.adresse} » sert « ${servie ?? 'aucune donnée'} » : elle ne voit pas la création de « ${donnee} ».`, ligne);
      else {
        for (const envoi of envois) verifierEnvoiEmail(envoi, donnee, serveur, droitsDeRoute(route).creer ?? droitsDeRoute(route).modifier, erreur, avertissement);
        for (const creation of creations) verifierCreationLiee(creation, donnee, serveur, erreur);
        const cible = serveur.donnees.find((d) => d.nom === donnee);
        if (cible) {
          for (const envoi of route.apresCreation.notifications ?? []) traduireNotification(envoi, cible, serveur, erreur);
          if (route.apresCreation.corps) traduireApresCreation(route.apresCreation.corps, cible, serveur, erreur, route);
        }
      }
    }

    if (route.apresModification) {
      const { donnee, corps, ligne } = route.apresModification;
      const cible = serveur.donnees.find((d) => d.nom === donnee);
      if (donnee !== servie || !cible) erreur(`la route « ${route.adresse} » sert « ${servie ?? 'aucune donnée'} » : elle ne voit pas la modification de « ${donnee} ».`, ligne);
      else traduireApresCreation(corps, cible, serveur, erreur, route, 'modifier');
    }

    if (servie !== undefined && !serveur.donnees.find((d) => d.nom === servie)?.comptes) {
      // « modifier » couvre aussi créer et supprimer.
      const couvertes = new Set(permises);
      if (permises.has('modifier')) {
        couvertes.add('creer');
        couvertes.add('supprimer');
      }
      for (const f of route.fermees ?? []) {
        if (f.donnee !== servie) erreur(`« personne ne peut ${f.action} ${f.donnee} » : cette route sert « ${servie} ».`, f.ligne);
        const ouverte = route.regles.find((r) => r.actions.includes(f.action));
        if (ouverte) erreur(`« personne ne peut ${f.action} ${f.donnee} » contredit la règle de la ligne ${ouverte.ligne}, qui l'ouvre.`, f.ligne);
        couvertes.add(f.action);
      }
      // Une route « en cache » que personne ne lit a déjà son erreur, plus bas : la lecture n'est pas redite ici.
      const refusees = ACTIONS.filter((a) => !couvertes.has(a) && !(a === 'lire' && route.cache));
      if (refusees.length > 0 && !route.interne) {
        avertissement(`personne ne peut ${refusees.join(', ')} « ${servie} » : ces actions seront refusées.`, route.ligne);
      }
    }
    // « en cache pendant … » garde des lectures : il en faut une.
    const lisible = permises.has('lire') || (route.resumes ?? []).length > 0 || (route.droitsServices ?? []).some((d) => d.actions.includes('lire'));
    if (route.cache && !lisible) {
      erreur(`« en cache pendant » garde les lectures de la route « ${route.adresse} », mais personne ne peut la lire : ajoutez une règle comme « tout le monde peut lire ${servie ?? 'livre'} ».`, route.cache.ligne);
    }
    if (route.cache && (serveur.donnees.find((d) => d.nom === servie)?.comptes)) {
      erreur(`les comptes ne se gardent pas en cache : retirez « en cache pendant » de la route « ${route.adresse} ».`, route.cache.ligne);
    }
    if (route.enveloppe) {
      const INTERDITES = new Set(['__proto__', 'constructor', 'prototype']);
      for (const cle of [route.enveloppe.liste, ...(route.enveloppe.fiche !== undefined ? [route.enveloppe.fiche] : [])]) {
        if (cle.trim() === '') {
          erreur(`« repondre dans » demande un nom de clé non vide (par exemple repondre dans "orders").`, route.enveloppe.ligne);
        } else if (INTERDITES.has(cle)) {
          erreur(`« ${cle} » ne peut pas servir de clé dans « repondre dans » : choisissez un autre nom.`, route.enveloppe.ligne);
        }
      }
      const donneeEnv = servie !== undefined ? serveur.donnees.find((d) => d.nom === servie) : undefined;
      if (route.enveloppe.avecRole) {
        const dans = serveur.rolesDans;
        const okGroupe = Boolean(dans && donneeEnv && (donneeEnv.nom === dans.groupe || donneeEnv.par === dans.groupe));
        if (!okGroupe) {
          erreur(`« avec le role » demande « roles … dans chaque … selon … » et une route sur ce groupe ou une donnée rangée par ce groupe.`, route.enveloppe.ligne);
        } else if (donneeEnv!.champs.some((c) => simplifier(c.nom) === 'role')) {
          erreur(`« ${donneeEnv!.nom} » a déjà un champ « role » : « avec le role » ferait doublon.`, route.enveloppe.ligne);
        }
      }
      const messages = [route.enveloppe.message, route.enveloppe.messageCreation, route.enveloppe.messageModification].filter((m): m is NonNullable<typeof m> => m !== undefined);
      if (messages.length > 0 && route.enveloppe.fiche === undefined) {
        erreur(`un message à côté de la fiche demande d'envelopper aussi la fiche : repondre dans "${route.enveloppe.liste}" et "fiche" …`, messages[0]!.ligne);
      }
      const champsPermis = new Set([
        'id',
        ...(route.enveloppe.avecRole ? ['role'] : []),
        ...(donneeEnv ? donneeEnv.champs.map((c) => simplifier(c.nom)) : []),
      ]);
      for (const msg of messages) {
        for (const [langue, texte] of [['français', msg.fr], ...(msg.en !== undefined ? [['anglais', msg.en]] : [])] as const) {
          if (texte.trim() === '') erreur(`le message de réponse (${langue}) ne doit pas être vide.`, msg.ligne);
          for (const m of texte.matchAll(/\{([^}]+)\}/g)) {
            const nom = m[1]!;
            if (!champsPermis.has(simplifier(nom))) {
              erreur(`dans le message de réponse, « {${nom}} » n'est pas un champ de « ${donneeEnv?.nom ?? route.adresse} ».`, msg.ligne);
            }
          }
        }
      }
    }
    if (route.messageCreation || route.messageModification) {
      const m = route.messageCreation ?? route.messageModification!;
      erreur(`un message de réponse demande « repondre dans "…" et "…" » sur la même route.`, m.ligne);
    }
    if (parametresChemin.length > 0 && servie !== undefined) {
      const donneeServie = serveur.donnees.find((d) => d.nom === servie);
      if (donneeServie) {
        const connus = [
          ...(donneeServie.par && donneeServie.par !== 'compte' ? [donneeServie.par] : []),
          ...donneeServie.champs.map((c) => c.nom),
        ];
        const clesConnues = new Set(connus.map((n) => simplifier(n)));
        for (const param of parametresChemin) {
          if (!clesConnues.has(simplifier(param))) {
            erreur(
              `dans l'adresse « ${route.chemin} » de la route « ${route.adresse} », le morceau « :${param} » ne correspond ni au groupe ni à un champ de « ${donneeServie.nom} ». Connus : ${connus.join(', ') || 'aucun'}.${proposerNom(param, connus)}`,
              route.ligne,
            );
          }
        }
      }
    }
  }

  // Détection des adresses qui se recouvrent entre routes du serveur.
  if (serveur.refusDans) {
    const INTERDITES = new Set(['__proto__', 'constructor', 'prototype']);
    if (serveur.refusDans.cle.trim() === '') {
      erreur('« refus dans » demande un nom de clé non vide (par exemple refus dans "message").', serveur.refusDans.ligne);
    } else if (INTERDITES.has(serveur.refusDans.cle)) {
      erreur(`« ${serveur.refusDans.cle} » ne peut pas servir de clé dans « refus dans » : choisissez un autre nom.`, serveur.refusDans.ligne);
    }
  }
  if (serveur.textesRefus) {
    for (const [sorte, entree] of Object.entries(serveur.textesRefus)) {
      if (!entree) continue;
      for (const [langue, texte] of [['français', entree.fr], ...(entree.en !== undefined ? [['anglais', entree.en]] : [])] as const) {
        if (texte.trim() === '') erreur(`« texte du refus ${sorte} » (${langue}) ne doit pas être vide.`, entree.ligne);
        for (const m of texte.matchAll(/\{([^}]+)\}/g)) {
          const nom = m[1]!;
          if (sorte !== 'donnees' || nom !== 'champs') {
            erreur(
              sorte === 'donnees'
                ? `dans « texte du refus donnees », seul « {champs} » est remplacé : « {${nom}} » n'est pas connu.`
                : `« texte du refus ${sorte} » ne remplace aucun marqueur : retirez « {${nom}} ».`,
              entree.ligne,
            );
          }
        }
      }
    }
  }
  for (const route of serveur.routes) {
    if (route.interne) continue;
    const clef = `route:${route.adresse}:${route.ligne}`;
    const motifs = motifsDeRoute(route, serveur);
    let dejaSignale = false;
    for (const motif of motifs) {
      for (const autre of motifsVus) {
        // La même route écrite deux fois est déjà dite plus haut (« est déjà déclarée ») : une faute, un message.
        if (autre.clef === clef || autre.route === route.adresse) continue;
        if (motifsSeRecouvrent(motif, autre.motif)) {
          if (!dejaSignale) {
            erreur(
              `l'adresse de ${motif.libelle} recouvre celle de ${autre.motif.libelle} (ligne ${autre.motif.ligne}) : choisissez des adresses qui ne se recouvrent pas.`,
              motif.ligne,
            );
            dejaSignale = true;
          }
          break;
        }
      }
      if (dejaSignale) break;
    }
    for (const motif of motifs) motifsVus.push({ clef, route: route.adresse, motif });
  }

  // « journal scelle action … : » : sa propre adresse de lecture, qui ne recouvre celle d'aucune route.
  for (const motif of verifierJournauxScelles(serveur, erreur, avertissement)) {
    const autre = motifsVus.find((a) => motifsSeRecouvrent(motif, a.motif));
    if (autre) erreur(`l'adresse de ${motif.libelle} recouvre celle de ${autre.motif.libelle} (ligne ${autre.motif.ligne}) : choisissez des adresses qui ne se recouvrent pas.`, motif.ligne);
    motifsVus.push({ clef: `scelle:${motif.ligne}`, motif });
  }

  // « quand on recoit GET|POST|PUT|PATCH|DELETE "/…" [avec …] : » : validation, droits et conflits.
  for (const rl of serveur.requetesLibres ?? []) {
    let paramsChemin: string[] = [];
    const lu = analyserCheminServeur(rl.chemin, rl.ligne);
    if ('erreur' in lu) {
      erreur(lu.erreur, lu.ligne);
    } else {
      paramsChemin = lu.ok.parametres;
      const reservee = verifierAdresseReservee(lu.ok, serveur, rl.ligne);
      if (reservee) erreur(reservee, rl.ligne);
    }
    const vusParams = new Set(paramsChemin.map((p) => simplifier(p)));
    for (const p of rl.parametres ?? []) {
      const cle = simplifier(p.nom);
      if (vusParams.has(cle)) {
        erreur(`le paramètre « ${p.nom} » est déjà déclaré dans « quand on recoit ${rl.methode} "${rl.chemin}" ».`, p.ligne);
      }
      vusParams.add(cle);
    }
    if (!rl.qui) {
      avertissement(`personne ne peut appeler « ${rl.methode} ${rl.chemin} » : cette adresse sera refusée à tout le monde. Ajoutez « tout le monde peut l'appeler », « connecte peut l'appeler » ou « seul … peut l'appeler ».`, rl.ligne);
    }
    traduireRequeteLibre(rl, paramsChemin, serveur, erreur);

    const motif = motifDeRequeteLibre(rl);
    if (motif) {
      const clef = `libre:${rl.methode}:${rl.chemin}:${rl.ligne}`;
      for (const autre of motifsVus) {
        if (autre.clef === clef) continue;
        if (motifsSeRecouvrent(motif, autre.motif)) {
          erreur(
            `l'adresse de ${motif.libelle} recouvre celle de ${autre.motif.libelle} (ligne ${autre.motif.ligne}) : choisissez des adresses qui ne se recouvrent pas.`,
            motif.ligne,
          );
          break;
        }
      }
      motifsVus.push({ clef, motif });
    }
  }

  // La protection des comptes : un code envoyé demande de quoi l'envoyer.
  if (!serveur.emails) {
    if (serveur.moyensDouble?.includes('email')) erreur(`« double authentification par email » envoie un code par e-mail : ajoutez la ligne « emails » dans le serveur "${serveur.nom}".`, serveur.doubleAuthentification!);
    if (serveur.codeMotDePasse !== undefined) erreur(`« code avant de changer le mot de passe » envoie un code par e-mail : ajoutez la ligne « emails » dans le serveur "${serveur.nom}".`, serveur.codeMotDePasse);
  }
  if (serveur.appareilsConfiance && serveur.doubleAuthentification === undefined) {
    erreur(`« appareils de confiance » évite la deuxième étape sur un appareil déjà connu : ajoutez « double authentification » dans le serveur "${serveur.nom}".`, serveur.appareilsConfiance.ligne);
  }
  for (const lien of [
    { nom: 'invitations', ...serveur.invitations },
    { nom: 'mot de passe oublie', ...serveur.motDePasseOublie },
    { nom: 'inscription libre', ...serveur.inscriptionLibre },
  ]) {
    if (lien.page === undefined || lien.ligne === undefined) continue;
    if (lien.nom === 'inscription libre') {
      if (serveur.inscriptionLibre?.role === 'admin') erreur(`l’inscription libre ne donne jamais le rôle admin : écrivez un rôle déclaré dans « roles », par exemple « inscription libre comme client vers "${lien.page}" ».`, lien.ligne);
      if (!serveur.emails) erreur(`l’inscription libre envoie un lien de confirmation : ajoutez « emails » dans le serveur "${serveur.nom}".`, lien.ligne);
    } else if (!serveur.emails) erreur(`« ${lien.nom} » envoie un lien par e-mail : ajoutez la ligne « emails » dans le serveur "${serveur.nom}".`, lien.ligne);
    // Une adresse complète : un serveur partagé entre plusieurs applications envoie ses liens vers un seul site.
    if (/^[a-z][a-z0-9+.-]*:/i.test(lien.page)) {
      const refus = adresseDeLienRefusee(lien.nom, lien.page);
      if (refus) erreur(refus, lien.ligne);
      continue;
    }
    const page = pages.find((p) => p.nom === lien.page);
    if (!page) {
      erreur(`« ${lien.nom} vers "${lien.page}" » : cette page n'existe pas.${proposerNom(lien.page, pages.map((p) => p.nom))}`, lien.ligne);
    } else if (page.parametres.length > 0) {
      erreur(`« ${lien.nom} vers "${lien.page}" » : un lien d'e-mail ne peut pas ouvrir une page qui attend une valeur dans son adresse.`, lien.ligne);
    }
  }

  if (serveur.fidelite) {
    const fidelite = serveur.fidelite;
    const { gain, objectif } = fidelite;
    if (adresses.has('fidelite') || adresses.has('/fidelite') || adresses.has('api/fidelite') || adresses.has('/api/fidelite')) {
      erreur(`le bloc « fidelite » sert déjà l'adresse /api/fidelite : donnez un autre nom à la route « fidelite ».`, fidelite.ligne);
    }
    const donnee = serveur.donnees.find((d) => d.nom === fidelite.donnee);
    const champDe = (nom: string) => donnee?.champs.find((c) => simplifier(c.nom) === simplifier(nom));
    const estUnTexte = (nom: string) => { const type = champDe(nom)?.type; return type?.genre === 'texte' && !type.image; };
    if (!donnee) {
      erreur(`la donnée « ${fidelite.donnee} » n'existe pas dans le serveur « ${serveur.nom} ». Données : ${[...donnees.keys()].join(', ') || 'aucune'}.${proposerNom(fidelite.donnee, donnees.keys())}`, fidelite.ligne);
    } else if (!estUnTexte(fidelite.champ)) {
      erreur(`« fidelite par ${fidelite.champ} » : la donnée « ${donnee.nom} » doit avoir un champ « ${fidelite.champ} » de type texte. Champs : ${donnee.champs.map((c) => c.nom).join(', ')}.${proposerNom(fidelite.champ, donnee.champs.map((c) => c.nom))}`, fidelite.ligne);
    }
    if (!gain) {
      erreur(`il manque la ligne qui donne les tampons, par exemple : 1 tampon par ${fidelite.donnee} livree`, fidelite.ligne);
    } else {
      if (!Number.isInteger(gain.tampons) || gain.tampons < 1) {
        erreur(`« ${gain.tampons} tampon par ${gain.donnee} … » : le nombre de tampons doit être un entier positif.`, gain.ligne);
      }
      if (gain.donnee !== fidelite.donnee) {
        erreur(`les tampons se comptent sur la donnée de l'en-tête : écrivez « par ${fidelite.donnee} ${gain.statut} », pas « par ${gain.donnee} ${gain.statut} ».`, gain.ligne);
      } else if (donnee && !estUnTexte('statut')) {
        erreur(`« par ${gain.donnee} ${gain.statut} » compare le champ « statut » : la donnée « ${donnee.nom} » doit avoir un champ « statut » de type texte.`, gain.ligne);
      }
    }
    if (!objectif) {
      erreur(`il manque la ligne de la récompense, par exemple : apres 5 tampons, recompense "Un cadeau"`, fidelite.ligne);
    } else if (!Number.isInteger(objectif.tampons) || objectif.tampons < 1) {
      erreur(`« apres ${objectif.tampons} tampons » : le nombre de tampons doit être un entier positif.`, objectif.ligne);
    }
  }

  for (const donnee of serveur.donnees) {
    if (!servies.has(donnee.nom) && !donnee.comptes && !donnee.reponseSeule && !donneesRefuseesAgent.has(donnee.nom)) avertissement(`aucune route ne donne accès à la donnée « ${donnee.nom} ».`, donnee.ligne);
  }
}

/**
 * « invitations vers "https://…" » : le message qui refuse l'adresse, ou rien si elle convient. Le lien porte un jeton
 * dans son fragment (#jeton=…) : il ne voyage qu'en https://, vers une adresse sans « # » ni identifiants.
 */
function adresseDeLienRefusee(nom: string, adresse: string): string | null {
  const debut = `« ${nom} vers "${adresse}" »`;
  if (nom === 'inscription libre') return `${debut} : « inscription libre » ouvre une page de l’application, écrivez son nom, par exemple « inscription libre comme client vers "confirmation" ».`;
  if (!/^https:\/\//i.test(adresse)) return `${debut} : le lien porte un jeton, il ne voyage qu’en https:// : écrivez par exemple « ${nom} vers "https://compte.exemple.fr/bienvenue" ».`;
  if (adresse.includes('#')) return `${debut} : écrivez l'adresse sans « # » : le jeton du lien s'y ajoute.`;
  let lue: URL | null = null;
  try {
    lue = /\s/.test(adresse) ? null : new URL(adresse);
  } catch {
    lue = null;
  }
  if (!lue || !lue.hostname || /^https:\/\/\//i.test(adresse)) return `${debut} : ce n’est pas une adresse valable : écrivez une adresse complète, par exemple « https://compte.exemple.fr/bienvenue ».`;
  if (lue.username || lue.password) return `${debut} : écrivez l'adresse sans identifiants (« nom:secret@ ») : elle part dans un e-mail.`;
  return null;
}

/** Une valeur écrite va-t-elle dans ce type de champ ? */
function valeurVaDans(valeur: ValeurFixe, type: TypeChamp): boolean {
  if (valeur.genre === 'aujourdhui' || valeur.genre === 'maintenant') return type.genre === 'date';
  if (type.genre === 'date') return typeof valeur.valeur === 'string' && !Number.isNaN(Date.parse(valeur.valeur));
  const attendu = type.genre === 'nombre' ? 'number' : type.genre === 'booleen' ? 'boolean' : type.genre === 'texte' ? 'string' : null;
  return typeof valeur.valeur === attendu;
}

const TYPES_EN_CLAIR = { decimal: 'un décimal exact', octets: 'des octets', texte: 'un texte', nombre: 'un nombre', booleen: 'un booléen', date: 'une date', liste: 'une liste', fiche: 'une fiche', donnee: 'une fiche', fichier: 'un fichier', dictionnaire: 'un dictionnaire' } as const;

/** « liste de fichier », ou un fichier tout court. */
const contientUnFichier = (type: TypeChamp): boolean => type.genre === 'fichier' || (type.genre === 'liste' && contientUnFichier(type.de)) || (type.genre === 'fiche' && type.champs.some((champ) => contientUnFichier(champ.type)));

/** « accepte ".cbz", ".pdf" », « accepte images ou pdf » : ce que le champ accepte, tel qu'on l'écrit. */
const accepteEcrit = (type: Extract<TypeChamp, { genre: 'fichier' }>): string =>
  `accepte ${[type.accepte.join(' ou '), type.extensions.map((e) => JSON.stringify(e)).join(', ')].filter(Boolean).join(', ') || 'pdf'}`;

/** Les limites d'un champ : chacune sur le bon type, cohérentes entre elles, et respectées par la valeur de départ. */
function verifierBornesChamp(champ: Donnee['champs'][number], erreur: (message: string, ligne: number) => void): void {
  const { bornes, type, nom, ligne } = champ;
  if (!bornes) return;
  const genre = type.genre === 'texte' && type.image ? 'une image' : TYPES_EN_CLAIR[type.genre];
  const pourNombre = bornes.min !== undefined || bornes.max !== undefined || bornes.entier !== undefined;
  const pourTexte = bornes.longueurMin !== undefined || bornes.longueurMax !== undefined || bornes.format !== undefined || bornes.parmi !== undefined;
  const pourListe = bornes.elementsMax !== undefined;
  const malPlacee =
    pourNombre && type.genre !== 'nombre'
      ? '« entre », « au moins », « au plus » et « entier » limitent un nombre'
      : pourTexte && !(type.genre === 'texte' && !type.image)
        ? 'une longueur, un format et « parmi » limitent un texte'
        : pourListe && type.genre !== 'liste'
          ? 'un nombre d’éléments limite une liste'
          : undefined;
  if (malPlacee) {
    erreur(`« ${nom} » : ${malPlacee} ; ce champ est ${genre}.`, ligne);
    return;
  }
  const comptes = [bornes.longueurMax, bornes.elementsMax].filter((n) => n !== undefined);
  if (comptes.some((n) => !Number.isInteger(n) || n < 1) || (bornes.longueurMin !== undefined && (!Number.isInteger(bornes.longueurMin) || bornes.longueurMin < 0))) {
    erreur(`« ${nom} » : un nombre de caractères ou d’éléments est un entier, 1 ou plus.`, ligne);
    return;
  }
  const [bas, haut] = pourNombre ? [bornes.min, bornes.max] : [bornes.longueurMin, bornes.longueurMax];
  if (bas !== undefined && haut !== undefined && bas > haut) {
    erreur(`« ${nom} » : la limite basse (${bas}) dépasse la limite haute (${haut}).`, ligne);
    return;
  }
  const double = bornes.parmi?.find((valeur, i) => bornes.parmi!.indexOf(valeur) !== i);
  if (double !== undefined) {
    erreur(`« ${nom} » : « parmi » cite deux fois ${JSON.stringify(double)}.`, ligne);
    return;
  }
  // « au depart "c" » avec « parmi "a" et "b" » : le serveur écrirait lui-même une valeur qu'il refuse.
  if ((champ.regle?.genre === 'depart' || champ.regle?.genre === 'defaut') && champ.regle.valeur.genre === 'valeur') {
    const faute = horsBornes(champ.regle.valeur.valeur, bornes);
    if (faute) erreur(`« ${nom} » : sa valeur de départ ${JSON.stringify(champ.regle.valeur.valeur)} ne respecte pas sa limite, elle ${faute}.`, ligne);
  }
}

/** « au depart », « du site », « calcule », « au plus » : chacun sur le bon type, et ce qu'ils lisent existe. */
function verifierRegleChamp(champ: Donnee['champs'][number], donnee: Donnee, serveur: Serveur, erreur: (message: string, ligne: number) => void): void {
  const { regle, type, nom, ligne } = champ;
  if (champ.nonVide && !((type.genre === 'texte' && !type.image) || type.genre === 'liste') ) {
    erreur(`« ${nom} » : « non vide » vaut pour un texte ou une liste.`, ligne);
  } else if (champ.nonVide && (regle?.genre === 'depart' || regle?.genre === 'nombreDe' || regle?.genre === 'somme')) {
    erreur(`« ${nom} » : le serveur donne déjà cette valeur, « non vide » ne sert à rien ici.`, ligne);
  }
  if (champ.propre && !(type.genre === 'texte' && !type.image)) {
    erreur(`« ${nom} » : « propre » vaut pour un texte.`, ligne);
  } else if (champ.propre && (regle?.genre === 'depart' || regle?.genre === 'nombreDe' || regle?.genre === 'somme')) {
    erreur(`« ${nom} » : le serveur donne déjà cette valeur, « propre » ne sert à rien ici.`, ligne);
  }
  verifierBornesChamp(champ, erreur);
  if (!regle || regle.genre === 'groupe' || regle.genre === 'auteur') return;
  const champDe = (d: Donnee | undefined, c: string) => d?.champs.find((x) => simplifier(x.nom) === simplifier(c));
  const prixDe = (donneeLue: string, prix: string) => {
    const lue = serveur.donnees.find((d) => d.nom === donneeLue);
    if (!lue) erreur(`« ${nom} » lit la donnée « ${donneeLue} », qui n'existe pas. Données : ${serveur.donnees.map((d) => d.nom).join(', ')}.`, ligne);
    else if (champDe(lue, prix)?.type.genre !== 'nombre') erreur(`« ${nom} » lit « ${prix} » de « ${donneeLue} » : ce doit être un champ nombre.`, ligne);
    return lue;
  };
  if (regle.genre === 'depart' || regle.genre === 'defaut') {
    if (!valeurVaDans(regle.valeur, type)) erreur(`« ${nom} » : cette valeur « ${regle.genre === 'depart' ? 'au depart' : 'par defaut'} » ne convient pas à son type.`, ligne);
  } else if (regle.genre === 'site') {
    const base = type.genre === 'liste' ? type.de : type;
    if (base.genre !== 'texte') erreur(`« ${nom} » : « du site » vaut pour un texte, une image ou une liste de textes.`, ligne);
  } else {
    if (type.genre !== 'nombre') erreur(`« ${nom} » : ce calcul ou ce plafond donne un nombre, le champ doit être de type nombre.`, ligne);
    if (regle.genre === 'auPlus') {
      const lue = prixDe(regle.donnee, regle.prix);
      if (lue && (!champDe(lue, regle.par) || !champDe(donnee, regle.par))) {
        erreur(`« ${nom} » compare « ${regle.par} » : les données « ${donnee.nom} » et « ${regle.donnee} » doivent toutes deux avoir ce champ.`, ligne);
      }
    } else {
      if (champDe(donnee, regle.liste)?.type.genre !== 'liste') erreur(`« ${nom} » lit « ${regle.liste} » : ce doit être un champ « liste de … » de « ${donnee.nom} ».`, ligne);
      if (regle.genre === 'somme') {
        prixDe(regle.donnee, regle.prix);
        const plus = regle.plus === undefined ? undefined : champDe(donnee, regle.plus);
        if (regle.plus !== undefined && (plus?.type.genre !== 'nombre' || plus.regle?.genre === 'somme')) {
          erreur(`« ${nom} » ajoute « ${regle.plus} » : ce doit être un champ nombre de « ${donnee.nom} », qui n'est pas lui-même une somme.`, ligne);
        }
      }
    }
  }
}

/** « si facture.compte est dans utilisateur.comptes_lies » : la fiche nommée est celle de la règle, et ses champs existent. */
function verifierConditionRegle(regle: Regle, donnee: Donnee | undefined, serveurGroupes: string[], erreur: (message: string, ligne: number) => void, avertissement: (message: string, ligne: number) => void): void {
  const { qui, si, ligne, parIdentifiant } = regle;
  if (!si || !donnee) return;
  if (qui === 'tout_le_monde' || parIdentifiant) erreur('une règle avec « si » regarde qui est connecté : elle ne vaut pas pour « tout le monde », ni « par identifiant ».', ligne);
  if (donnee.comptes) erreur('les comptes ne prennent pas de règle avec « si ».', ligne);
  for (const o of [si.gauche, si.droite]) {
    if (o.genre !== 'fiche') continue;
    if (o.donnee !== donnee.nom) erreur(`« ${o.donnee}.${o.champ} » : cette règle parle de « ${donnee.nom} ».`, ligne);
    else if (!donnee.champs.some((c) => simplifier(c.nom) === simplifier(o.champ)) && simplifier(o.champ) !== 'id') {
      erreur(`la donnée « ${donnee.nom} » n'a pas de champ « ${o.champ} ». Champs : ${donnee.champs.map((c) => c.nom).join(', ')}.${proposerNom(o.champ, donnee.champs.map((c) => c.nom))}`, ligne);
    }
  }
  const champsCompte = new Set(['id', 'email', 'role', ...serveurGroupes]);
  for (const o of [si.gauche, si.droite]) {
    if (o.genre === 'utilisateur' && !champsCompte.has(simplifier(o.champ))) avertissement(`aucune phrase n'écrit « ${o.champ} » sur un compte : cette condition restera fausse. Une liste de comptes dans la fiche fonctionne : si utilisateur.id est dans ${donnee.nom}.clients`, ligne);
  }
  if (si.dans && si.droite.genre === 'valeur') erreur('« est dans » demande une liste : le champ d\'une fiche ou de l\'utilisateur.', ligne);
  if (si.dans && si.droite.genre === 'fiche' && donnee.champs.find((c) => simplifier(c.nom) === simplifier((si.droite as { champ: string }).champ))?.type.genre !== 'liste') {
    erreur(`« ${si.droite.champ} » doit être un champ « liste de … » pour « est dans ».`, ligne);
  }
}

/** « creer suivi avec … dans commande.suivi » : la fiche liée a tout ce qu'il lui faut, et le serveur seul la remplit. */
function verifierCreationLiee(creation: CreationLiee, parent: string, serveur: Serveur, erreur: (message: string, ligne: number) => void): void {
  const { donnee, valeurs, dans, ligne } = creation;
  const liee = serveur.donnees.find((d) => d.nom === donnee);
  const scelle = serveur.journauxScelles?.find((j) => j.nom === donnee);
  if (scelle) {
    lireInscription(scelle, creation, ligne, erreur);
    return;
  }
  if (!liee || liee.comptes) {
    erreur(`« creer ${donnee} » : cette donnée n'existe pas. Données : ${serveur.donnees.filter((d) => !d.comptes).map((d) => d.nom).join(', ')}.`, ligne);
    return;
  }
  const source = serveur.donnees.find((d) => d.nom === parent);
  const existe = (d: Donnee | undefined, c: string) => d?.champs.find((x) => simplifier(x.nom) === simplifier(c));
  for (const { champ, valeur } of valeurs) {
    const cible = existe(liee, champ);
    if (!cible) erreur(`« creer ${donnee} » : la donnée « ${donnee} » n'a pas de champ « ${champ} ». Champs : ${liee.champs.map((c) => c.nom).join(', ')}.`, ligne);
    else if (cible.regle?.genre === 'depart' || cible.regle?.genre === 'nombreDe' || cible.regle?.genre === 'somme') erreur(`« creer ${donnee} » : le serveur donne déjà « ${champ} » : retirez-le de cette ligne.`, ligne);
    if (valeur.genre === 'champ' && (valeur.donnee !== parent || !existe(source, valeur.champ))) {
      erreur(`« ${valeur.donnee}.${valeur.champ} » : une fiche liée lit les champs de la fiche créée (« ${parent} »).`, ligne);
    }
  }
  if (liee.par !== undefined && liee.par !== source?.par) erreur(`« creer ${donnee} » : « ${donnee} » est séparée par ${liee.par}, mais « ${parent} » ${source?.par ? `par ${source.par}` : "ne l'est pas"}. Les deux doivent l'être de la même façon.`, ligne);
  const manquants = liee.champs.filter((c) => !valeurs.some((v) => simplifier(v.champ) === simplifier(c.nom)) && c.regle?.genre !== 'depart' && c.regle?.genre !== 'defaut' && c.regle?.genre !== 'nombreDe' && c.regle?.genre !== 'somme' && c.regle?.genre !== 'groupe');
  if (manquants.length > 0) erreur(`« creer ${donnee} » : il manque ${manquants.map((c) => `« ${c.nom} »`).join(', ')}.`, ligne);
  if (dans && (dans.donnee !== parent || existe(source, dans.champ)?.type.genre !== 'texte')) {
    erreur(`« dans ${dans.donnee}.${dans.champ} » : l'identifiant va dans un champ texte de « ${parent} ».`, ligne);
  }
}

/** Le destinataire et les « {message.nom} » d'un e-mail : des champs de la fiche qui vient d'être créée. */
function verifierEnvoiEmail(
  envoi: EnvoiEmail,
  donnee: string,
  serveur: Serveur,
  createur: Qui | null,
  erreur: (message: string, ligne: number) => void,
  avertissement: (message: string, ligne: number) => void,
): void {
  const champs = serveur.donnees.find((d) => d.nom === donnee)?.champs ?? [];
  const existe = (champ: string) => champs.some((c) => simplifier(c.nom) === simplifier(champ));
  const { destinataire } = envoi;
  if (destinataire.genre === 'adresse' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(destinataire.adresse)) {
    erreur(`« ${destinataire.adresse} » n'est pas une adresse e-mail.`, envoi.ligne);
  }
  if (destinataire.genre === 'champ') {
    if (destinataire.donnee !== donnee || !existe(destinataire.champ)) {
      erreur(`« ${destinataire.donnee}.${destinataire.champ} » : le destinataire est un champ de « ${donnee} ». Champs : ${champs.map((c) => c.nom).join(', ')}.`, envoi.ligne);
    } else if (createur === 'tout_le_monde') {
      avertissement(`tout le monde peut creer « ${donnee} » : n'importe qui peut faire partir cet e-mail vers l'adresse de son choix. Réservez la création, ou écrivez aux admins.`, envoi.ligne);
    }
  }
  for (const partie of [...envoi.sujet, ...envoi.texte]) {
    if (partie.type !== 'variable') continue;
    const [nom, champ, ...reste] = partie.valeur.split('.');
    if (nom !== donnee || champ === undefined || reste.length > 0 || !existe(champ)) {
      erreur(`« {${partie.valeur}} » : un e-mail montre les champs de la fiche créée, par exemple {${donnee}.${champs[0]?.nom ?? 'nom'}}.`, envoi.ligne);
    }
  }
}

export type Droits = Record<ActionDonnee, Qui | null> & { lireUn?: Qui };

/**
 * Qui peut faire chaque action d'une route. « modifier » couvre créer et
 * supprimer quand ils n'ont pas leur propre règle ; une
 * action sans règle reste fermée (null).
 */
export function droitsDeRoute(route: Route): Droits {
  const droits: Droits = { lire: null, creer: null, modifier: null, supprimer: null };
  for (const regle of route.regles) {
    if (regle.si) continue;
    if (regle.parIdentifiant) droits.lireUn = regle.qui;
    else for (const action of regle.actions) droits[action] = regle.qui;
  }
  if (droits.modifier) {
    droits.creer ??= droits.modifier;
    droits.supprimer ??= droits.modifier;
  }
  for (const { action } of route.fermees ?? []) droits[action] = null;
  return droits;
}

/** Les règles avec « si », action par action ; « modifier » couvre créer et supprimer, comme pour les autres règles. */
export function conditionsDeRoute(route: Route): Partial<Record<ActionDonnee, { qui: Qui; si: NonNullable<Regle['si']> }[]>> {
  const resultat: Partial<Record<ActionDonnee, { qui: Qui; si: NonNullable<Regle['si']> }[]>> = {};
  const ajouter = (action: ActionDonnee, regle: Regle) => (resultat[action] ??= []).push({ qui: regle.qui, si: regle.si! });
  for (const regle of route.regles) {
    if (!regle.si) continue;
    for (const action of regle.actions) {
      ajouter(action, regle);
      if (action === 'modifier') {
        if (!route.regles.some((r) => r.actions.includes('creer'))) ajouter('creer', regle);
        if (!route.regles.some((r) => r.actions.includes('supprimer'))) ajouter('supprimer', regle);
      }
    }
  }
  for (const { action } of route.fermees ?? []) delete resultat[action];
  return resultat;
}

/** « /api/produits », « /produits » et « produits » désignent la même route. */
export const adresseNormalisee = (adresse: string) => adresse.replace(/^\/+/, '').replace(/^api\//, '');
/** L'adresse d'une route d'agent (« route "aide" » ou « route "/aide" ») : celle du serveur et celle des pages. */
export const adresseRouteAgent = (adresse: string) => `/api/${adresse.replace(/^\/+/, '')}`;
