/**
 * Les messages de l'IA (Zone 4, étape IA0) : les IA nommées d'un serveur (« ia "rapide" »), la question à une IA
 * nommée depuis une page, et l'IA simulée des essais de page. Comme partout : aucun message n'est écrit ici, le site
 * affiche celui que produit le compilateur.
 */
import type { EntreeErreur, GroupeErreur } from './erreurs';

/** `sites` : 0 pour un message des essais (src/parser/test.ts), que le décompte des endroits du compilateur ne lit pas. */
const e = (id: string, groupe: GroupeErreur, titre: string, explication: string, correction: string, fautif: string, corrige: string, motif: string, sites = 1): EntreeErreur => ({
  id, groupe, titre, explication, correction, fautif, corrige, motif, gravite: 'erreur', sites, atteignable: true,
});

/** Un serveur avec les lignes d'IA données, et une page qui interroge l'IA avec `action`. */
const programme = (lignes: string[], action = 'demander a ia "rapide" "Bonjour" dans reponse', suite = '') => [
  'serveur "boutique" :',
  '    roles gerant',
  ...lignes.map((l) => `    ${l}`),
  '    donnee commande :',
  '        total : nombre',
  '    route "commandes" :',
  '        seul gerant peut lire commande',
  '        seul gerant peut modifier commande',
  '',
  'page "aide" :',
  '    variable reponse = ""',
  '    titre "Aide"',
  '    texte reponse',
  '    bouton "Demander"',
  '    quand l\'utilisateur clique sur "Demander" :',
  `        ${action}`,
  suite,
].join('\n');
const IA_OK = ['ia', 'ia "rapide"', 'seul gerant peut demander a ia'];
const essai = (etape: string) => programme(IA_OK, 'demander a ia "rapide" "Bonjour" dans reponse', `\ntest "l'aide répond" de page "aide" :\n    ${etape}\n    cliquer sur "Demander"\n    verifier que texte "Bonjour à vous" est visible\n`);
const ESSAI_OK = essai('avec une ia simulee qui repond "Bonjour à vous"');

export const ENTREES_ERREURS_IA: EntreeErreur[] = [
  e('ia-nom-invalide', 'sens', 'Un nom d’IA qui ne peut pas nommer ses réglages',
    'Le nom d’une IA nomme ses réglages dans le .env du serveur : « ia "rapide" » se règle par HUMALIS_IA_RAPIDE_ADRESSE.',
    'Commence le nom par une lettre ; garde des lettres, des chiffres, des espaces, - ou _ (30 caractères au plus).',
    programme(['ia', 'ia "2rapide"', 'seul gerant peut demander a ia'], 'demander a ia "Bonjour" dans reponse'),
    programme(IA_OK),
    'un nom d’IA commence par une lettre'),
  e('ia-nommee-deja-declaree', 'sens', 'Une IA nommée déclarée deux fois',
    'Chaque IA du serveur a ses propres réglages : deux lignes pour le même nom se contrediraient.',
    'Retire la ligne en trop, ou donne un autre nom à la seconde IA.',
    programme([...IA_OK, 'ia "rapide"']),
    programme(IA_OK),
    'est déjà déclarée dans ce serveur'),
  e('ia-memes-reglages', 'sens', 'Deux IA qui partageraient leurs réglages',
    'Les réglages s’écrivent sans accent et en majuscules : « Rapide » et « rapide » liraient les mêmes variables.',
    'Donne aux deux IA des noms vraiment différents.',
    programme([...IA_OK, 'ia "Rapide"']),
    programme(IA_OK),
    'se règleraient par les mêmes variables'),
  e('ia-sans-nom-repetee', 'grammaire', 'L’IA sans nom déclarée deux fois',
    'Un serveur a au plus une IA sans nom ; les autres portent un nom.',
    'Retire la ligne en trop, ou nomme la seconde IA : ia "rapide".',
    programme(['ia', 'ia', 'ia "rapide"', 'seul gerant peut demander a ia']),
    programme(IA_OK),
    'l’IA sans nom est déjà déclarée dans ce serveur'),
  e('ia-nommee-service', 'grammaire', 'Un service écrit après le nom d’une IA',
    'Le programme dit seulement qu’il a besoin de cette IA : son service se choisit au déploiement, dans le .env.',
    'Écris « ia "rapide" », seul sur sa ligne.',
    programme(['ia', 'ia "rapide" par autre', 'seul gerant peut demander a ia']),
    programme(IA_OK),
    'pas dans le programme.'),
  e('demander-ia-inconnue', 'sens', 'Une question à une IA que le serveur n’a pas',
    'La page interroge une IA du serveur par son nom : le nom doit être celui d’une ligne « ia "…" ».',
    'Reprends le nom d’une IA du serveur, ou ajoute la ligne dans le serveur.',
    programme(IA_OK, 'demander a ia "rapdie" "Bonjour" dans reponse'),
    programme(IA_OK),
    'n’existe pas dans le serveur'),
  e('demander-ia-sans-nom', 'sens', 'Une question sans nom à un serveur qui n’a que des IA nommées',
    'Sans nom, la question va à l’IA sans nom (la ligne « ia ») : ce serveur n’en a pas.',
    'Nomme l’IA dans la question, ou ajoute la ligne « ia » dans le serveur.',
    programme(['ia "rapide"', 'seul gerant peut demander a ia'], 'demander a ia "Bonjour" dans reponse'),
    programme(['ia "rapide"', 'seul gerant peut demander a ia']),
    'sans nom demande la ligne « ia »'),
  e('ia-simulee-forme', 'grammaire', 'Une IA simulée mal écrite',
    'Dans un essai de page, l’IA simulée répond un texte écrit entre guillemets.',
    'Écris : avec une ia simulee qui repond "…".',
    essai('avec une ia simulee "Bonjour à vous"'),
    ESSAI_OK,
    'on écrit : avec une ia simulee qui repond', 0),
  e('ia-simulee-demande', 'grammaire', 'Une IA simulée qui demande un outil',
    'L’IA simulée qui demande un outil sert à essayer les agents : elle viendra avec eux.',
    'Pour l’instant, fais répondre l’IA simulée : avec une ia simulee qui repond "…".',
    essai('avec une ia simulee qui demande "rembourser" sur commande'),
    ESSAI_OK,
    'viendra avec les agents', 0),
  e('ia-simulee-essai-de-fonctions', 'grammaire', 'Une IA simulée dans un essai de fonctions',
    'Un essai de fonctions vérifie des valeurs ; seule une page interroge l’IA.',
    'Écris l’IA simulée dans un essai de page : test "…" de page "…" :.',
    'fonction double avec x :\n    rendre x * 2\n\npage "accueil" :\n    titre "Accueil"\n\ntest "double" :\n    avec une ia simulee qui repond "x"\n    verifier que double(2) vaut 4\n',
    'fonction double avec x :\n    rendre x * 2\n\npage "accueil" :\n    titre "Accueil"\n\ntest "double" :\n    verifier que double(2) vaut 4\n',
    'un essai de fonctions n’interroge pas l’IA', 0),
];
