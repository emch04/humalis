/**
 * « dicter dans champ "Message" » : le texte s'écrit pendant que la personne parle. Les règles, les mêmes sur chaque cible :
 *
 * - la voix reste sur l'appareil ; « sinon en ligne » permet un service extérieur quand l'appareil ne sait pas faire seul ;
 * - le texte s'ajoute à la fin de ce qui est écrit ; les derniers mots peuvent changer, une phrase sûre ne bouge plus ;
 * - la personne peut écrire en même temps : ce qui est affiché devient définitif, la suite s'ajoute après ;
 * - 30 secondes sans parole, dix minutes, la page quittée ou l'application passée derrière arrêtent l'écoute, et le texte reste.
 */
import type { Application } from '../../ri/types.js';

export const SILENCE_DE_DICTEE = 30_000;
export const DICTEE_MAX = 600_000;

export const MESSAGES_DICTEE = {
  micro: "L'accès au micro est refusé sur cet appareil.",
  sansMicro: "Cet appareil n'a pas de micro.",
  refusee: "La reconnaissance de la parole est refusée : autorisez-la dans les réglages de l'appareil.",
  indisponible: "La dictée n'est pas disponible sur cet appareil.",
  langue: "Cet appareil ne connaît pas encore cette langue pour la dictée.",
  installation: "La langue de la dictée s'installe sur l'appareil : réessayez dans un moment.",
  reseau: 'La dictée a besoin du réseau, et il ne répond pas.',
  windows: 'Activez « Reconnaissance vocale en ligne » dans les Paramètres de Windows (Confidentialité et sécurité, Voix), puis réessayez.',
  occupe: 'Le micro sert déjà : finissez la conversation en cours, puis réessayez.',
  echec: "La dictée s'est arrêtée : réessayez.",
} as const;

/** La langue et sa région, comme les systèmes les nomment. */
const REGIONS: Record<string, string> = { fr: 'fr-FR', en: 'en-US', es: 'es-ES', pt: 'pt-PT', sw: 'sw-KE', ln: 'ln-CD' };
export const regionDeDictee = (code: string): string => REGIONS[code] ?? code;

export interface DicteeRI { ligne: number; langue: string; enLigne: boolean }

/** Les phrases « dicter » de l'application, dans l'ordre. */
export function dictees(application: Application): DicteeRI[] {
  const trouvees: DicteeRI[] = [];
  const voir = (noeud: unknown, ligne: number): void => {
    if (noeud === null || typeof noeud !== 'object') return;
    if (Array.isArray(noeud)) return noeud.forEach((n) => voir(n, ligne));
    const n = noeud as { type?: string; operation?: string; langue?: string; enLigne?: true; ligne?: unknown };
    const ici = typeof n.ligne === 'number' ? n.ligne : ligne;
    if (n.type === 'voix' && n.operation === 'dicter') trouvees.push({ ligne: ici, langue: n.langue ?? 'fr', enLigne: n.enLigne === true });
    for (const v of Object.values(n)) voir(v, ici);
  };
  voir([application.ecrans, application.composants, application.disposition, application.fonctions], 1);
  return trouvees;
}
