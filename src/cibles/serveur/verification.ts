/**
 * « … peut creer message avec verification humaine » : la création demande le jeton du contrôle anti-robots. Le jeton
 * arrive dans l'en-tête `x-human-token` (posé par la page) ; le pack de sécurité d'Astratra le vérifie auprès du
 * fournisseur choisi dans le .env (`createHumanVerification` : réponse, nom du site, âge du jeton, et un jeton ne sert
 * qu'une fois). Sans réglage complet, la création est refusée (503) : rien ne passe sans vérification.
 */
import type { ServeurRI } from '../../ri/types.js';

/** Vrai si une route du serveur demande la vérification humaine. */
export const avecVerificationHumaine = (serveur: ServeurRI): boolean => serveur.routes.some((r) => r.verificationHumaine);

/** Les lignes du .env.exemple. */
export const ENV_VERIFICATION = `# La vérification anti-robots (« … peut creer … avec verification humaine ») : le fournisseur choisi par vous, rien par
# défaut. L'adresse de vérification du fournisseur (https://), sa clé secrète, et les noms de vos sites, séparés par des
# virgules (le fournisseur dit sur quel site le contrôle a été fait). Sans les trois, ces créations sont refusées.
HUMALIS_VERIFICATION_ADRESSE=
HUMALIS_VERIFICATION_SECRET=
HUMALIS_VERIFICATION_DOMAINES=
`;

/** Le fichier src/humalis/verification.ts du serveur produit. */
export const VERIFICATION_TS = `// Produit par Humalis : la vérification anti-robots, faite par le pack de sécurité d'Astratra.
import { createHumanVerification, createMemoryReplayStore } from '@astratra/security';
import type { RequestHandler } from 'express';

type Verification = ReturnType<typeof createHumanVerification>;

/** Le réglage lu dans le .env, une fois, au premier envoi (ou la raison pour laquelle il manque). */
let reglage: { verification?: Verification; manque?: string } | undefined;

function lireReglage(): { verification?: Verification; manque?: string } {
  const adresse = process.env.HUMALIS_VERIFICATION_ADRESSE?.trim() ?? '';
  const secret = process.env.HUMALIS_VERIFICATION_SECRET?.trim() ?? '';
  const domaines = (process.env.HUMALIS_VERIFICATION_DOMAINES ?? '').split(',').map((d) => d.trim()).filter(Boolean);
  const manquent = [!adresse && 'HUMALIS_VERIFICATION_ADRESSE', !secret && 'HUMALIS_VERIFICATION_SECRET', domaines.length === 0 && 'HUMALIS_VERIFICATION_DOMAINES'].filter(Boolean);
  if (manquent.length) return { manque: \`\${manquent.join(', ')} manque dans le .env (voir .env.exemple)\` };
  try {
    // Un jeton ne sert qu'une fois : le magasin garde les jetons déjà vus, le temps de leur validité.
    return { verification: createHumanVerification({ verifyUrl: adresse, secret, expectedHostnames: domaines, replayStore: createMemoryReplayStore() }) };
  } catch (erreur) {
    return { manque: \`le réglage est refusé : \${(erreur as Error).message}\` };
  }
}

/** Dit au démarrage si la vérification n'est pas réglée : les créations qui la demandent seront refusées. */
export function annoncerVerificationHumaine(): void {
  reglage ??= lireReglage();
  if (reglage.manque) console.error(\`La vérification anti-robots n'est pas réglée : \${reglage.manque}. Les créations qui la demandent sont refusées.\`);
}

/** Avant une création « avec verification humaine » : le jeton de l'en-tête x-human-token, vérifié. */
export const verificationHumaine: RequestHandler = async (req, res, next) => {
  reglage ??= lireReglage();
  if (!reglage.verification) {
    res.status(503).json({ erreur: "La vérification anti-robots n'est pas réglée sur le serveur." });
    return;
  }
  const jeton = req.get('x-human-token');
  const resultat = await reglage.verification.verify(jeton === undefined ? undefined : jeton, { remoteIp: req.ip });
  if (resultat.ok) {
    next();
    return;
  }
  if (resultat.reason === 'missing-token' || resultat.reason === 'invalid-token') {
    res.status(400).json({ erreur: "Faites la vérification anti-robots avant d'envoyer." });
  } else if (resultat.reason === 'unavailable') {
    res.status(503).json({ erreur: 'La vérification anti-robots ne répond pas pour le moment. Réessayez dans un instant.' });
  } else {
    res.status(403).json({ erreur: 'La vérification anti-robots a échoué. Refaites-la, puis réessayez.' });
  }
};
`;
