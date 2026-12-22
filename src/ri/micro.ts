/**
 * Le micro sert à une chose à la fois. Dans une application qui dicte :
 *
 * - commencer un enregistrement ou une conversation finit d'abord la dictée en cours, et attend que le micro soit rendu ;
 * - commencer une dictée finit l'enregistrement sans fenêtre en cours (son fichier est rendu) ;
 * - une dictée ne coupe jamais une conversation : elle est refusée, avec un message (« occupe »).
 */
import type { Action, Application } from './types.js';

export function unMicroALaFois(application: Application): Application {
  const pages = [application.ecrans, application.composants, application.disposition, application.fonctions];
  const texte = JSON.stringify(pages);
  if (!texte.includes('"operation":"dicter"')) return application;
  const enregistre = texte.includes('"sansFenetre":true'), converse = texte.includes('"type":"voix","operation":"parler"');
  const avant = (a: Action): Action[] => {
    if (a.type === 'enregistrerAudio' || a.type === 'enregistrerVideo' || (a.type === 'voix' && a.operation === 'parler')) return [{ type: 'voix', operation: 'arreterDictee', attendre: true }];
    return a.type === 'voix' && a.operation === 'dicter' && enregistre ? [{ type: 'voix', operation: 'arreterEnregistrement' }] : [];
  };
  const vus = new Set<object>();
  const voir = (noeud: unknown): void => {
    if (noeud === null || typeof noeud !== 'object' || vus.has(noeud)) return;
    vus.add(noeud);
    if (Array.isArray(noeud)) {
      // De la fin vers le début : les places déjà vues ne bougent pas.
      for (let i = noeud.length - 1; i >= 0; i--) {
        const a = noeud[i] as Action | undefined;
        voir(a);
        if (a === null || typeof a !== 'object' || typeof a.type !== 'string') continue;
        if (converse && a.type === 'voix' && a.operation === 'dicter') a.apresConversation = true;
        noeud.splice(i, 0, ...avant(a));
      }
    } else for (const valeur of Object.values(noeud)) voir(valeur);
  };
  voir(pages);
  return application;
}
