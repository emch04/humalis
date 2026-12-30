import { MESSAGES, versionDe, type Versions } from '../../i18n/messages.js';
import type { Application } from '../../ri/types.js';

/** Les messages propres aux bibliothèques natives qui s'ajoutent à la table commune (l'en-tête « Part » d'un camembert, les repères de navigation). */
const PLUS_NATIFS: { fr: string; versions: Record<string, string> }[] = [
  { fr: 'Part', versions: { fr: 'Part', en: 'Share', es: 'Parte', pt: 'Parte', sw: 'Sehemu', ln: 'Eteni' } },
  { fr: 'Navigation', versions: { fr: 'Navigation', en: 'Navigation', es: 'Navegación', pt: 'Navegação', sw: 'Urambazaji', ln: 'Botamboli' } },
  { fr: 'En-tête', versions: { fr: 'En-tête', en: 'Header', es: 'Encabezado', pt: 'Cabeçalho', sw: 'Kijajuu', ln: 'Motó ya lokasa' } },
  { fr: 'Pied de page', versions: { fr: 'Pied de page', en: 'Footer', es: 'Pie de página', pt: 'Rodapé', sw: 'Kijachini', ln: 'Nse ya lokasa' } },
  { fr: 'Section', versions: { fr: 'Section', en: 'Section', es: 'Sección', pt: 'Secção', sw: 'Sehemu', ln: 'Eteni' } },
  { fr: 'Niveau', versions: { fr: 'Niveau', en: 'Level', es: 'Nivel', pt: 'Nível', sw: 'Kiwango', ln: 'Bokóli' } },
];

function texteNatif(m: Versions | (typeof PLUS_NATIFS)[number], code: string): string {
  return 'versions' in m ? (m.versions[code] ?? m.fr) : versionDe(m, code);
}

/** Tous les messages fixes des bibliothèques natives, dans chacune des langues demandées. */
export function messagesNatifsDe(codes: string[]): { fr: string; versions: Record<string, string> }[] {
  return [...MESSAGES, ...PLUS_NATIFS].map((m) => ({
    fr: m.fr,
    versions: Object.fromEntries(codes.map((c) => [c, texteNatif(m, c)])),
  }));
}

/** « erreurs pendant 2 secondes » du bloc site : le modèle des messages avec cette durée. Sans la ligne, il ne change pas. */
export function avecDureeDesErreurs(modele: string, application: Application): string {
  const duree = application.site?.dureeErreurs;
  if (duree === undefined) return modele;
  if (!modele.includes('erreur: 8000 }')) throw new Error('modèle des messages inattendu : erreur: 8000');
  return modele.replace('erreur: 8000 }', `erreur: ${duree} }`);
}

/** « sinon sur le serveur » : ce que la personne lit, une fois par lancement, quand l'appareil ne répond pas lui-même. */
export const REPLI_QUESTION = "L'IA de l'appareil n'est pas disponible : votre question est envoyée au serveur.";
export const REPLI_AGENT = "L'IA de l'appareil n'est pas disponible : l'agent réfléchit avec le serveur ; ses outils restent sur l'appareil.";

/**
 * Un message intégré dans le code d'une cible native : une chaîne, ou un appel à « t » avec chaque langue de l'application.
 * (Le web passe tous ses fichiers par `traduireMessages`.)
 */
export function messageNatif(fr: string, application: Pick<Application, 'langues'>, ecrire: { chaine: (texte: string) => string; langues: (versions: { code: string; texte: string }[]) => string }): string {
  const codes = (application.langues ?? []).map((l) => l.code);
  const message = [...MESSAGES, ...PLUS_NATIFS].find((m) => m.fr === fr);
  if (!message || !codes.some((c) => c !== 'fr')) return ecrire.chaine(fr);
  if (codes.length === 1) return ecrire.chaine(texteNatif(message, codes[0]!));
  return ecrire.langues(codes.map((code) => ({ code, texte: texteNatif(message, code) })));
}

/**
 * Un fichier de la bibliothèque d'une cible native, dans une application en plusieurs langues : chaque message intégré,
 * écrit en français entre guillemets, devient un appel qui rend celui de la langue choisie. Les messages à trous (« ${…} »)
 * sont écrits par la page elle-même. `constantes` prépare ce qu'une cible ne sait pas remplir par un appel.
 */
export function traduireLaBibliotheque(
  code: string,
  codes: string[],
  ecrire: { chaine: (texte: string) => string; langues: (versions: { code: string; texte: string }[]) => string; constantes: (code: string, litteral: string) => string },
): string {
  if (!codes.some((c) => c !== 'fr')) return code;
  let resultat = code;
  const unique = codes.length === 1 ? codes[0] : undefined;
  // Mis de côté d'abord : la version d'un message peut être le texte d'un autre.
  const appels: string[] = [];
  for (const m of [...MESSAGES, ...PLUS_NATIFS]) {
    if (m.fr.includes('${')) continue;
    const litteral = ecrire.chaine(m.fr);
    // Déjà dans un appel de langues (« "fr": "…" ») : la bibliothèque l'a écrit elle-même.
    const seul = new RegExp(`(?<!"\\w{2}"[:,] )${litteral.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'g');
    if (!seul.test(resultat)) continue;
    const remplacement = unique ? ecrire.chaine(texteNatif(m, unique)) : ecrire.langues(codes.map((c) => ({ code: c, texte: texteNatif(m, c) })));
    const rang = appels.push(remplacement) - 1;
    resultat = (unique ? resultat : ecrire.constantes(resultat, litteral)).replace(seul, () => `\u0000${rang}\u0000`);
  }
  return appels.length === 0 ? code : resultat.replace(/\u0000(\d+)\u0000/g, (_, rang: string) => appels[Number(rang)]!);
}
