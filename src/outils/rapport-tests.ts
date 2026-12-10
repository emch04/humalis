import { relative } from 'node:path';
import type { EtapeTest } from '../parser/ast.js';
import type { ResultatVerification } from './tests-web.js';

/** « avec sport "vélo" et minutes 30 », tel qu'on l'écrit dans l'essai. */
const argumentsLisibles = (args?: Record<string, string | number | boolean>) => {
  const paires = Object.entries(args ?? {});
  return paires.length === 0 ? '' : ` avec ${paires.map(([n, v]) => `${n} ${typeof v === 'string' ? `"${v}"` : v === true ? 'vrai' : v === false ? 'faux' : v}`).join(' et ')}`;
};

export function libelleEtape(etape: EtapeTest): string {
  if (etape.type === 'VerifierValeur' || etape.type === 'VerifierRefus') return `verifier que … (ligne ${etape.ligne})`;
  if (etape.type === 'IaSimulee') {
    return etape.geste.genre === 'repond'
      ? `avec une ia simulee qui repond "${etape.geste.texte}"`
      : `avec une ia simulee qui demande "${etape.geste.outil}"${etape.geste.donnee !== undefined ? ` sur ${etape.geste.donnee}` : ''}${etape.geste.cible !== undefined ? ` ${etape.geste.cible}` : ''}${argumentsLisibles(etape.geste.arguments)}`;
  }
  if (etape.type === 'Simuler' || etape.type === 'VerifierMonde' || etape.type === 'AucunContact') return libelleEtapeMonde(etape);
  const cible = `"${etape.cible}"`;
  switch (etape.type) {
    case 'Cliquer': return `cliquer sur ${cible}`;
    case 'RemplirChamp': return `remplir champ ${cible} avec "${etape.valeur}"`;
    case 'AllerVers': return `aller vers ${cible}`;
    case 'VerifierTexteVisible': return `verifier que texte ${cible} est visible`;
    case 'VerifierTexteAbsent': return `verifier que texte ${cible} est absent`;
    case 'VerifierPage': return `verifier que page est ${cible}`;
    case 'VerifierChamp': return `verifier que champ ${cible} vaut "${etape.valeur}"`;
  }
}

export function messageEchec(etape: EtapeTest, erreur: Error, obtenu?: string, detail = false): string {
  let message: string;
  switch (etape.type) {
    case 'VerifierValeur':
    case 'VerifierRefus':
    case 'IaSimulee':
    case 'Simuler':
    case 'VerifierMonde':
    case 'AucunContact': message = erreur.message; break;
    case 'Cliquer': message = `le bouton ou lien « ${etape.cible} » est introuvable (attendu 5 secondes)`; break;
    case 'RemplirChamp': message = `le champ « ${etape.cible} » est introuvable (attendu 5 secondes)`; break;
    case 'AllerVers': message = `la page « ${etape.cible} » ne s’est pas chargée (attendu 5 secondes)`; break;
    case 'VerifierTexteVisible': message = `le texte « ${etape.cible} » n’est pas apparu (attendu 5 secondes)`; break;
    case 'VerifierTexteAbsent': message = `le texte « ${etape.cible} » est encore visible (attendu 5 secondes)`; break;
    case 'VerifierPage': message = `la page attendue est « ${etape.cible} », la page affichée est « ${obtenu ?? 'inconnue'} »`; break;
    case 'VerifierChamp': message = obtenu === undefined
      ? `le champ « ${etape.cible} » est introuvable (attendu 5 secondes)`
      : `le champ « ${etape.cible} » devrait valoir « ${etape.valeur} », il vaut « ${obtenu} »`; break;
  }
  return detail ? `${message}\n${erreur.message}` : message;
}

/** Une étape d'un essai en simulation, telle qu'on l'écrit (Zone 5, S4). */
export function libelleEtapeMonde(etape: Extract<EtapeTest, { type: 'Simuler' | 'VerifierMonde' | 'AucunContact' }>): string {
  if (etape.type === 'Simuler') {
    const [n, unite] = etape.duree % 1e6 === 0 ? [etape.duree / 1e6, 'seconde'] : [etape.duree / 1e3, 'milliseconde'];
    return `simuler pendant ${String(n).replace('.', ',')} ${unite}${n > 1 ? 's' : ''}`;
  }
  if (etape.type === 'AucunContact') return `verifier qu'aucun contact n'a eu lieu entre "${etape.a}" et "${etape.b}"`;
  const valeur = etape.grandeur === 'etat' ? `l'etat de ${etape.objet}` : etape.grandeur === 'position' ? `la position de "${etape.objet}" en ${etape.axe}` : `${etape.grandeur === 'cap' ? 'le cap' : 'la vitesse'} de "${etape.objet}"`;
  const attendu = typeof etape.attendu === 'string' ? `"${etape.attendu}"` : etape.grandeur === 'cap' ? `${String(Math.round(etape.attendu * 180 / Math.PI * 1e6) / 1e6).replace('.', ',')} degres` : `${String(etape.attendu).replace('.', ',')} ${etape.grandeur === 'vitesse' ? 'metres par seconde' : 'metres'}`;
  return `verifier que ${valeur} est ${etape.comparaison === 'egal' ? 'egal' : etape.comparaison === 'inferieur' ? 'inferieur' : 'superieur'} a ${attendu}`;
}

export function resumeVerifications(reussites: number, echecs: number): string {
  return `${reussites} réussie${reussites > 1 ? 's' : ''}, ${echecs} échouée${echecs > 1 ? 's' : ''}.`;
}

export function ligneVerification(projet: string, resultat: ResultatVerification): string {
  return `${resultat.succes ? '✓' : '✗'} ${relative(projet, resultat.fichier)}, ligne ${resultat.ligne}, test « ${resultat.test} » : ${resultat.message}`;
}
