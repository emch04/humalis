/** Constantes de version partagées entre le runtime navigateur/Node et la préparation native (sans dépendance Node). */
export const VERSION_SYMENGINE = '0.15.0';

/** SymEngine et nos gardes sur ses grands nombres (symbolique-gardes.ts) : incrémenter « g » à chaque changement de ces gardes. */
export const MARQUE_SYMENGINE = `${VERSION_SYMENGINE}-g1`;

/** Version des en-têtes Boost.Multiprecision (Boost Software License 1.0, en-têtes seuls). */
export const VERSION_BOOST = '1.87.0';

/** Version interne de l'enveloppe C/WASM : incrémentée si l'ABI C ou l'implémentation C++ change. */
export const VERSION_ENVELOPPE_SYMBOLIQUE = '6';

/** Le moteur ne distingue pas toujours une fonction non prise en charge d'une valeur complexe. */
export const ERREUR_EVALUATION_BRUTE = "impossible d'evaluer numeriquement la formule : Not Implemented";
export const ERREUR_EVALUATION_REELLE = "Le moteur ne peut pas évaluer cette formule dans le domaine réel. Vérifiez notamment le signe des arguments des logarithmes et des racines.";
