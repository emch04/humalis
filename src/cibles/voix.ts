/**
 * Les cibles d'une conversation en direct, de « un son joue » et d'un fil remonté : celles qui ont un micro et une
 * page vivante. Les autres s'arrêtent sur la phrase, avec sa ligne, plutôt que de l'ignorer.
 */
import type { Diagnostic } from '../analyse/erreurs.js';
import type { Application } from '../ri/types.js';
import { nomMontre } from '../outils/cibles.js';

const CIBLES_DE_LA_VOIX = new Set(['web', 'desktop', 'apple', 'android', 'windows', 'serveur']);

const PHRASES: Record<string, string> = {
  parler: 'parler en direct', raccrocher: 'raccrocher', couperMicro: 'couper micro', activerMicro: 'activer micro', couperParole: 'couper la parole',
  arreterSons: 'arreter le son', basDuFil: 'aller en bas de', microCoupe: 'micro est coupe', sonJoue: 'un son joue', filRemonte: 'est remonte',
};

/** La première phrase de voix du programme, et sa ligne. */
export function premiereVoix(application: Application): { phrase: string; ligne: number } | undefined {
  let trouvee: { phrase: string; ligne: number } | undefined;
  const voir = (noeud: unknown, ligne: number): void => {
    if (noeud === null || typeof noeud !== 'object') return;
    if (Array.isArray(noeud)) return noeud.forEach((n) => voir(n, ligne));
    const n = noeud as { type?: string; operation?: string; etat?: string; ligne?: unknown };
    const ici = typeof n.ligne === 'number' ? n.ligne : ligne;
    if (n.type === 'voix' && (!trouvee || (trouvee.phrase !== PHRASES.parler && n.operation === 'parler'))) trouvee = { phrase: PHRASES[n.operation ?? n.etat ?? ''] ?? '', ligne: ici };
    for (const v of Object.values(n)) voir(v, ici);
  };
  voir([application.ecrans, application.composants, application.disposition, application.programme], 1);
  return trouvee;
}

export function verifierVoixPourLaCible(application: Application, cible: string): Diagnostic[] {
  const premiere = premiereVoix(application);
  if (!premiere) return [];
  if (CIBLES_DE_LA_VOIX.has(cible)) {
    // Une application installée n'a pas d'adresse à elle : la conversation demande celle de l'API en entier.
    const relative = cible === 'web' || cible === 'serveur' ? undefined : application.sources.find((s) => !/^https?:\/\//.test(s.adresse) && JSON.stringify([application.ecrans, application.composants]).includes(`"operation":"parler","source":${JSON.stringify(s.nom)}`));
    return relative ? [{ gravite: 'erreur', ligne: premiere.ligne, message: `« parler en direct » avec la source « ${relative.nom} » demande une adresse complète pour la cible ${nomMontre(cible)} : écrivez adresse "https://…" dans la source.` }] : [];
  }
  return [{ gravite: 'erreur', ligne: premiere.ligne, message: `« ${premiere.phrase} » n'est pas produit pour la cible ${nomMontre(cible)}. Compilez avec --cible web, linux, apple, android ou windows.` }];
}
