/**
 * Ce que la machine ne peut pas faire pour de vrai, dit sans détour. Chaque limite est lue dans le
 * programme : on ne parle que de ce que le fichier emploie. Rien n'est jamais simulé en silence :
 * un envoi est gardé dans la boîte de la machine (« capté, pas envoyé »), le reste répond une erreur claire.
 */
import type { InstructionServeurRI, ServeurRI } from '../../ri/types.js';
import { situer } from '../../fichiers.js';

export interface Limite {
  /** Ce que le programme écrit. */
  fonction: string;
  /** « capte » : la machine garde l'envoi dans sa boîte ; « refuse » : la route répond une erreur claire ; « memoire » : gardé en mémoire, avec une limite. */
  traitement: 'capte' | 'refuse' | 'memoire';
  explication: string;
  emplacement?: string;
}

function parcourir(liste: InstructionServeurRI[], voir: (i: InstructionServeurRI) => void): void {
  for (const i of liste) {
    voir(i);
    if (i.type === 'si') { parcourir(i.alors, voir); parcourir(i.sinon, voir); }
    if (i.type === 'pourChaque') parcourir(i.corps, voir);
  }
}

export function instructionsDuServeur(serveur: ServeurRI): InstructionServeurRI[] {
  const blocs: InstructionServeurRI[][] = [
    ...(serveur.taches ?? []).map((t) => t.corps),
    ...serveur.routes.flatMap((r) => [...(r.actions ?? []).map((a) => a.corps), r.apresPaiement ?? [], r.apresCreation ?? [], r.apresModification ?? []]),
    ...(serveur.projet?.receveurs ?? []).map((r) => r.corps),
  ];
  const toutes: InstructionServeurRI[] = [];
  for (const bloc of blocs) parcourir(bloc, (i) => toutes.push(i));
  return toutes;
}

export const API_EXTERNE_INDISPONIBLE = "Les API externes sont indisponibles dans l’aperçu sans réseau. Essayez avec « humalis lancer ».";
export const APPEL_SERVICE_INDISPONIBLE = "La machine n'exécute pas les appels entre services.";
export const MESSAGE_SERVICE_INDISPONIBLE = "La machine ne transmet pas les messages entre services.";

/** Les outils IA dans une action ou une tâche : la machine n'a pas de modèle d'IA. */
export const IA_INDISPONIBLE = "la machine n'a pas de modèle d'IA : cette action n'est pas disponible ici (le vrai serveur interroge l'IA réglée dans son .env)";
/** « les N plus proches » : la machine n'a pas de service de plongements. */
export const SENS_INDISPONIBLE = "la machine n'a pas de service de plongements : la recherche par le sens n'est pas disponible ici (le vrai serveur la fait avec le service réglé dans son .env)";

export function limitesDuServeur(serveur: ServeurRI, fichiersProjet: string[] = [], avecApiExterne = false): Limite[] {
  const limites: Limite[] = [];
  const instructions = instructionsDuServeur(serveur);
  const limiteSituee = (fonction: string, explication: string, ligne: number | undefined) => {
    const position = ligne === undefined ? undefined : situer({ gravite: 'avertissement', message: '', ligne }, fichiersProjet);
    const emplacement = position && [position.fichier ?? fichiersProjet[0], `ligne ${position.ligne}`].filter(Boolean).join(', ');
    limites.push({ fonction, traitement: 'refuse', explication, emplacement });
  };
  for (const i of instructions) {
    if (!avecApiExterne && i.type === 'requeteExterne') limiteSituee(`envoyer requete … dans ${i.variable}`, API_EXTERNE_INDISPONIBLE, i.ligne);
    if (i.type === 'appelService') limiteSituee(`envoyer requete vers "${i.route}" du serveur "${i.serveur}"`, APPEL_SERVICE_INDISPONIBLE, i.ligne);
    if (i.type === 'faireService') limiteSituee(`faire "${i.action}" sur ${i.fiche} du serveur "${i.serveur}"`, APPEL_SERVICE_INDISPONIBLE, i.ligne);
    if (i.type === 'signaler') limiteSituee(`signaler "${i.message}" avec ${i.fiche}`, MESSAGE_SERVICE_INDISPONIBLE, i.ligne);
    if (i.type === 'demandeIa') limiteSituee(`demander a ia … dans ${i.variable}`, IA_INDISPONIBLE, i.ligne);
    if (i.type === 'demandeAgent') limiteSituee(`demander a agent "${i.agent}" … dans ${i.variable}`, IA_INDISPONIBLE, i.ligne);
    if (i.type === 'classerIa') limiteSituee(`classer … dans ${i.variable}`, IA_INDISPONIBLE, i.ligne);
    if (i.type === 'proches') limiteSituee(`les ${i.nombre} plus proches … parmi ${i.donnee}`, SENS_INDISPONIBLE, i.ligne);
  }
  for (const r of serveur.projet?.receveurs ?? []) {
    limiteSituee(`quand le serveur "${r.serveur}" signale "${r.message}"`, MESSAGE_SERVICE_INDISPONIBLE, r.ligne);
  }
  const emails = serveur.routes.some((r) => r.envois?.length) || instructions.some((i) => i.type === 'email') || serveur.invitations !== undefined || serveur.inscriptionLibre !== undefined || serveur.motDePasseOublie !== undefined || serveur.emails !== undefined;
  if (emails) limites.push({ fonction: 'e-mails (envoyer, inviter, inscription, mot de passe oublié)', traitement: 'capte', explication: "Aucun e-mail ne part : chacun est gardé dans la boîte de la machine, avec son lien, à ouvrir depuis le panneau /__machine." });
  const notifications = serveur.activeNotifications || serveur.routes.some((r) => r.notifications?.length) || instructions.some((i) => i.type === 'notification' || i.type === 'activite');
  if (notifications) limites.push({ fonction: 'notifications et activités en direct', traitement: 'capte', explication: "Aucune notification n'est poussée (pas d'appareil réel, pas de clés VAPID, APNs ni Firebase) : chacune est gardée dans la boîte de la machine." });
  if (serveur.routes.some((r) => r.apresPaiement !== undefined || r.payables?.length) || serveur.paiements) limites.push({ fonction: 'paiement (payer … pour …)', traitement: 'refuse', explication: "Pas de paiement réel : la route de paiement répond 501. Le panneau /__machine permet de marquer une fiche « payée » à la main, ce qui lance ce que le programme fait après un paiement." });
  if (serveur.routes.some((r) => r.bon) || serveur.documents?.length) limites.push({ fonction: 'documents et bons en PDF', traitement: 'refuse', explication: "Le PDF n'est pas produit par la machine : la route répond 501." });
  if (serveur.fidelite) limites.push({ fonction: 'carte de fidélité', traitement: 'refuse', explication: "La carte à tampons vient d'un pack Astratra que la machine n'embarque pas : la route répond 501." });
  if (serveur.donnees.some((d) => d.champs.some((c) => c.sens))) limites.push({ fonction: 'recherche par le sens', traitement: 'refuse', explication: SENS_INDISPONIBLE + ' (la route des plus proches répond 501).' });
  if (serveur.droitIa) limites.push({ fonction: 'demande à l’IA', traitement: 'refuse', explication: "Pas de modèle d'IA dans la machine : la route répond 501." });
  if (serveur.agents?.length) limites.push({ fonction: 'agents IA', traitement: 'refuse', explication: "Pas de modèle d'IA dans la machine : compilez le serveur pour parler aux agents." });
  if (serveur.routesMcp?.length || serveur.agents?.some((a) => a.outils.some((o) => o.genre === 'mcp'))) limites.push({ fonction: 'outils MCP (client et serveur)', traitement: 'refuse', explication: "La machine ne lance pas de client ni de serveur MCP : compilez le serveur pour activer les routes MCP." });
  if (serveur.connexionGoogle || serveur.connexionApple) limites.push({ fonction: 'connexion avec Google ou Apple', traitement: 'refuse', explication: "Pas d'identifiants OAuth : la route répond « pas réglée », comme un serveur sans GOOGLE_CLIENT_ID. Connectez-vous avec un compte d'essai." });
  if (serveur.donnees.some((d) => d.champs.some((c) => c.type.genre === 'fichier'))) limites.push({ fonction: 'fichiers des données', traitement: 'memoire', explication: "Les fichiers envoyés restent en mémoire, 256 Mo au plus pour tous, et disparaissent quand la machine s'arrête. Le vrai serveur les range sur le disque ou dans un seau S3 (HUMALIS_STOCKAGE)." });
  if (serveur.connexionCleAcces || serveur.doubleAuthentification) limites.push({ fonction: [serveur.doubleAuthentification ? 'double authentification' : '', serveur.connexionCleAcces ? 'clés d’accès' : ''].filter(Boolean).join(' et '), traitement: 'memoire', explication: "Les secrets à six chiffres et les clés d'accès sont gardés en mémoire et disparaissent quand la machine s'arrête. Une clé d'accès créée ici ne vaut que pour cette adresse (localhost) : le vrai serveur en demandera une autre." });
  for (const j of serveur.journauxScelles ?? []) limites.push({ fonction: `journal scelle ${j.nom}`, traitement: 'refuse', explication: "La machine n'a pas de journal scellé : l'action se fait, sans son inscription, et l'adresse de lecture n'existe pas ici. Le vrai serveur garde et vérifie la chaîne." });
  if (serveur.passerelles?.length) limites.push({ fonction: 'passerelles de sources à jeton secret', traitement: 'refuse', explication: "Les secrets restent dans l'environnement du vrai serveur : la machine n'appelle pas ces API et répond 501." });
  return limites;
}
