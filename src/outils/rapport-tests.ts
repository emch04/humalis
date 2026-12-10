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
    case 'IaSimulee': message = erreur.message; break;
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

export function resumeVerifications(reussites: number, echecs: number): string {
  return `${reussites} réussie${reussites > 1 ? 's' : ''}, ${echecs} échouée${echecs > 1 ? 's' : ''}.`;
}

export function ligneVerification(projet: string, resultat: ResultatVerification): string {
  return `${resultat.succes ? '✓' : '✗'} ${relative(projet, resultat.fichier)}, ligne ${resultat.ligne}, test « ${resultat.test} » : ${resultat.message}`;
}
