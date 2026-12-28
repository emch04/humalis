/**
 * Les cibles d'une conversation en direct, de « un son joue » et d'un fil remonté : celles qui ont un micro et une
 * page vivante. Les autres s'arrêtent sur la phrase, avec sa ligne, plutôt que de l'ignorer.
 */
import type { Diagnostic } from '../analyse/erreurs.js';
import type { Application } from '../ri/types.js';
import { nomMontre } from '../outils/cibles.js';

import { dictees } from './commun/dictee.js';

const CIBLES_DE_LA_VOIX = new Set(['web', 'desktop', 'apple', 'android', 'windows', 'serveur']);

const PHRASES: Record<string, string> = {
  parler: 'parler en direct', ecrire: 'ecrire … pendant l\'appel', raccrocher: 'raccrocher', couperMicro: 'couper micro', activerMicro: 'activer micro', couperParole: 'couper la parole',
  arreterSons: 'arreter le son', basDuFil: 'aller en bas de', microCoupe: 'micro est coupe', sonJoue: 'un son joue', filRemonte: 'est remonte',
  arreterEnregistrement: 'arreter l\'enregistrement', annulerEnregistrement: 'annuler l\'enregistrement', enregistre: 'un enregistrement est en cours', sansFenetre: 'enregistrer audio … sans fenetre',
  recevoirChaque: 'recevoir chaque …', arreterReponse: 'arreter la reponse',
  dicter: 'dicter', arreterDictee: 'arreter la dictee', dicte: 'une dictee est en cours', dicteePossible: 'la dictee est possible',
};

/** Celles qui commencent quelque chose disent le mieux où corriger ; les autres ne passent qu'en leur absence. */
const COMMENCENT = new Set([PHRASES.parler, PHRASES.sansFenetre, PHRASES.recevoirChaque, PHRASES.dicter]);

/** La première de ces phrases dans le programme, et sa ligne. */
export function premiereVoix(application: Application): { phrase: string; ligne: number } | undefined {
  let trouvee: { phrase: string; ligne: number } | undefined;
  const voir = (noeud: unknown, ligne: number): void => {
    if (noeud === null || typeof noeud !== 'object') return;
    if (Array.isArray(noeud)) return noeud.forEach((n) => voir(n, ligne));
    const n = noeud as { type?: string; operation?: string; etat?: string; sansFenetre?: boolean; recu?: unknown; ligne?: unknown };
    const ici = typeof n.ligne === 'number' ? n.ligne : ligne;
    const phrase = n.sansFenetre === true ? PHRASES.sansFenetre : n.type === 'requete' && n.recu ? PHRASES.recevoirChaque : n.type === 'voix' ? PHRASES[n.operation ?? n.etat ?? ''] : undefined;
    if (phrase && (!trouvee || (!COMMENCENT.has(trouvee.phrase) && COMMENCENT.has(phrase)))) trouvee = { phrase, ligne: ici };
    for (const v of Object.values(n)) voir(v, ici);
  };
  voir([application.ecrans, application.composants, application.disposition, application.programme], 1);
  return trouvee;
}

export function verifierVoixPourLaCible(application: Application, cible: string): Diagnostic[] {
  const premiere = premiereVoix(application);
  if (!premiere) return [];
  if (CIBLES_DE_LA_VOIX.has(cible)) {
    // Ce que la cible ne sait pas faire seule : la phrase ne marcherait jamais, autant le dire à la compilation.
    const muette = cible === 'desktop' ? dictees(application)[0] : cible === 'windows' ? dictees(application).find((d) => !d.enLigne) : undefined;
    if (muette) {
      return [{ gravite: 'erreur', ligne: muette.ligne, message: cible === 'desktop'
        ? `« dicter » n'est pas produit pour la cible ${nomMontre(cible)} : rien n'y reconnaît la voix. Compilez avec --cible web, apple, android ou windows.`
        : 'sur Windows, la dictée du système passe par le service de Microsoft : écrivez « sinon en ligne » à la fin de la phrase pour l\'accepter (dicter dans champ "Message" sinon en ligne).' }];
    }
    // Une application installée n'a pas d'adresse à elle : la conversation demande celle de l'API en entier.
    const relative = cible === 'web' || cible === 'serveur' ? undefined : application.sources.find((s) => !/^https?:\/\//.test(s.adresse) && JSON.stringify([application.ecrans, application.composants]).includes(`"operation":"parler","source":${JSON.stringify(s.nom)}`));
    return relative ? [{ gravite: 'erreur', ligne: premiere.ligne, message: `« parler en direct » avec la source « ${relative.nom} » demande une adresse complète pour la cible ${nomMontre(cible)} : écrivez adresse "https://…" dans la source.` }] : [];
  }
  return [{ gravite: 'erreur', ligne: premiere.ligne, message: `« ${premiere.phrase} » n'est pas produit pour la cible ${nomMontre(cible)}. Compilez avec --cible web, linux, apple, android ou windows.` }];
}
