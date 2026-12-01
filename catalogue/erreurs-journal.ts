/**
 * Les messages du journal par niveau : « journal "…" avec … », « journal avertissement|erreur|detail "…" »,
 * « journal a partir de … », « journal en json ». Comme partout : aucun message n'est écrit ici, le site
 * affiche celui que produit le compilateur.
 */
import type { EntreeErreur, GroupeErreur } from './erreurs';

const e = (
  id: string,
  groupe: GroupeErreur,
  titre: string,
  explication: string,
  correction: string,
  fautif: string,
  corrige: string,
  motif: string,
  options: { sites?: number } = {},
): EntreeErreur => ({
  id, groupe, titre, explication, correction, fautif, corrige, motif,
  gravite: 'erreur',
  sites: options.sites ?? 1,
  atteignable: true,
});

/** Un bloc « programme : » avec ces lignes (décalées de quatre espaces). */
const programme = (...lignes: string[]) => ['programme :', ...lignes.map((l) => `    ${l}`)].join('\n');

/** Un serveur avec une action « valider » ; `bloc` va sous « serveur … : », `action` dans l'action. */
const serveur = (bloc: string[], action: string[]) => [
  'serveur "api" :',
  ...bloc.map((l) => `    ${l}`),
  '    donnee commande :',
  '        total : nombre',
  '    route "commandes" :',
  '        seul admin peut lire commande',
  '        seul admin peut modifier commande',
  '        seul admin peut faire "valider" sur commande :',
  ...action.map((l) => `            ${l}`),
  '',
  'page "a" :',
  '    titre "A"',
].join('\n');

export const ENTREES_ERREURS_JOURNAL: readonly EntreeErreur[] = [
  e('journal-niveau-inconnu', 'grammaire', 'Un niveau du journal inconnu',
    'Le journal a quatre niveaux, du plus fin au plus grave : detail, information (sans mot), avertissement et erreur. Un autre mot n’est pas compris.',
    'Écris l’un des quatre niveaux : « journal avertissement "Panne" », ou « journal "Panne" » pour une information.',
    programme('journal grave "Panne"'),
    programme('journal erreur "Panne"'),
    'n’est pas un niveau du journal', { sites: 2 }),
  e('journal-sans-message', 'grammaire', 'Un journal sans message',
    'Chaque ligne du journal dit ce qui s’est passé, par un message entre guillemets ; les valeurs viennent après « avec ».',
    'Écris le message : « journal avertissement "Stock bas" avec stock ».',
    programme('journal avertissement'),
    programme('journal avertissement "Stock bas"'),
    'il manque le message du journal'),
  e('journal-message-pas-texte', 'sens', 'Un message du journal qui n’est pas un texte',
    'Le message dit ce qui s’est passé, en mots. Un nombre ou une liste se met après « avec », où il garde son nom.',
    'Écris le message entre guillemets, puis la valeur après « avec ».',
    programme('variable stock = 3', 'journal stock'),
    programme('variable stock = 3', 'journal "Stock compté" avec stock'),
    'le message du journal est un texte'),
  e('journal-reglage-dans-action', 'grammaire', 'Le journal réglé dans une action du serveur',
    'Le seuil et le format du journal valent pour tout le serveur : ils se règlent une fois, juste sous « serveur … : ».',
    'Monte « journal a partir de … » ou « journal en json » sous « serveur … : ».',
    serveur([], ['journal en json']),
    serveur(['journal en json'], ['journal "Commande validée" avec commande.total']),
    'se règlent une fois, dans le bloc du serveur'),
  e('journal-ecrit-sous-serveur', 'grammaire', 'Une ligne du journal écrite sous « serveur … : »',
    'Sous « serveur … : », rien ne se passe encore : une ligne du journal s’écrit quand quelque chose arrive, dans une action, une tâche ou un « quand ».',
    'Écris la ligne dans l’action qui la provoque.',
    serveur(['journal "Démarrage"'], ['changer commande.total par 0']),
    serveur([], ['journal "Commande validée"', 'changer commande.total par 0']),
    'écrit un événement : il va dans une action'),
  e('journal-reglage-hors-programme', 'sens', 'Le journal réglé dans une page',
    'Le seuil et le format du journal se règlent pour un programme ou pour un serveur. Une page écrit dans la console du navigateur : information et plus en production, tout pendant le développement.',
    'Retire la ligne, ou mets-la dans le bloc « programme : ».',
    'page "accueil" :\n    titre "Accueil"\n    bouton "Go"\n    quand l\'utilisateur clique sur "Go" :\n        journal a partir de avertissement',
    'page "accueil" :\n    titre "Accueil"\n    bouton "Go"\n    quand l\'utilisateur clique sur "Go" :\n        journal avertissement "Go"',
    'se règlent dans le bloc « programme : » ou sous « serveur … : »'),
];
