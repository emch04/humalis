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
  arreterEnregistrement: 'arreter l\'enregistrement', enregistre: 'un enregistrement est en cours', sansFenetre: 'enregistrer audio … sans fenetre',
  recevoirChaque: 'recevoir chaque …', arreterReponse: 'arreter la reponse',
};

/** Un enregistrement sans fenêtre, sa fin et son état : partout où il y a un micro et une page vivante. */
const estSansFenetre = (n: { type?: string; operation?: string; etat?: string; sansFenetre?: boolean }) =>
  n.sansFenetre === true ? 'sansFenetre' : n.type === 'voix' && (n.operation === 'arreterEnregistrement' || n.etat === 'enregistre') ? (n.operation ?? n.etat)! : undefined;

function verifierSansFenetre(application: Application, cible: string): Diagnostic[] {
  if (CIBLES_DE_LA_VOIX.has(cible)) return [];
  let trouvee: { phrase: string; ligne: number } | undefined;
  const voir = (noeud: unknown, ligne: number): void => {
    if (trouvee?.phrase === PHRASES.sansFenetre || noeud === null || typeof noeud !== 'object') return;
    if (Array.isArray(noeud)) return noeud.forEach((n) => voir(n, ligne));
    const n = noeud as { type?: string; operation?: string; etat?: string; sansFenetre?: boolean; ligne?: unknown };
    const ici = typeof n.ligne === 'number' ? n.ligne : ligne;
    const sorte = estSansFenetre(n);
    // La phrase qui ouvre le micro dit le mieux où corriger ; sa fin et son état ne passent qu'en son absence.
    if (sorte && (!trouvee || sorte === 'sansFenetre')) trouvee = { phrase: PHRASES[sorte]!, ligne: ici };
    for (const v of Object.values(n)) voir(v, ici);
  };
  voir([application.ecrans, application.composants, application.disposition, application.programme], 1);
  return trouvee ? [{ gravite: 'erreur', ligne: trouvee.ligne, message: `« ${trouvee.phrase} » n'est pas produit pour la cible ${nomMontre(cible)}. Compilez avec --cible web, linux, apple, android ou windows.` }] : [];
}

/** La première phrase de voix du programme, et sa ligne. */
export function premiereVoix(application: Application): { phrase: string; ligne: number } | undefined {
  let trouvee: { phrase: string; ligne: number } | undefined;
  const voir = (noeud: unknown, ligne: number): void => {
    if (noeud === null || typeof noeud !== 'object') return;
    if (Array.isArray(noeud)) return noeud.forEach((n) => voir(n, ligne));
    const n = noeud as { type?: string; operation?: string; etat?: string; recu?: unknown; ligne?: unknown };
    const ici = typeof n.ligne === 'number' ? n.ligne : ligne;
    if (n.type === 'requete' && n.recu && !trouvee) trouvee = { phrase: PHRASES.recevoirChaque!, ligne: ici };
    if (n.type === 'voix' && !estSansFenetre(n) && (!trouvee || (trouvee.phrase !== PHRASES.parler && n.operation === 'parler'))) trouvee = { phrase: PHRASES[n.operation ?? n.etat ?? ''] ?? '', ligne: ici };
    for (const v of Object.values(n)) voir(v, ici);
  };
  voir([application.ecrans, application.composants, application.disposition, application.programme], 1);
  return trouvee;
}

export function verifierVoixPourLaCible(application: Application, cible: string): Diagnostic[] {
  const sansFenetre = verifierSansFenetre(application, cible);
  const premiere = premiereVoix(application);
  if (!premiere) return sansFenetre;
  if (CIBLES_DE_LA_VOIX.has(cible)) {
    // Une application installée n'a pas d'adresse à elle : la conversation demande celle de l'API en entier.
    const relative = cible === 'web' || cible === 'serveur' ? undefined : application.sources.find((s) => !/^https?:\/\//.test(s.adresse) && JSON.stringify([application.ecrans, application.composants]).includes(`"operation":"parler","source":${JSON.stringify(s.nom)}`));
    return relative ? [{ gravite: 'erreur', ligne: premiere.ligne, message: `« parler en direct » avec la source « ${relative.nom} » demande une adresse complète pour la cible ${nomMontre(cible)} : écrivez adresse "https://…" dans la source.` }, ...sansFenetre] : sansFenetre;
  }
  return [{ gravite: 'erreur', ligne: premiere.ligne, message: `« ${premiere.phrase} » n'est pas produit pour la cible ${nomMontre(cible)}. Compilez avec --cible web, linux, apple, android ou windows.` }];
}
