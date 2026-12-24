/**
 * Un serveur écrit en plusieurs morceaux, dans un fichier ou dans plusieurs : chaque morceau redit « serveur "ecole" : »
 * et y range une partie de ses données, de ses routes, de ses tâches… C'est un seul serveur, comme si tout était dans le
 * même bloc.
 */
import type { Serveur } from './parser/ast.js';
import type { Diagnostic } from './analyse/erreurs.js';
import { completerServeur, QUI_PEUT_AGIR } from './parser/parser.js';

/** Ce qui s'additionne, d'un fichier à l'autre. */
const LISTES = ['donnees', 'routes', 'taches', 'websockets', 'salons', 'blocsSalons', 'tables', 'documents', 'champsCompte', 'agents', 'iasNommees', 'departs', 'discussions', 'salles', 'receveurs', 'avantRequetes', 'journauxScelles', 'rolesAttendus'] as const;

/** Ce qui ne s'écrit qu'une fois dans un serveur, et la phrase qui le dit. */
const UNIQUES: [cle: 'captureErreurs' | 'documentationApi' | 'comptesDu' | 'ia' | 'droitIa' | 'invitations' | 'motDePasseOublie' | 'inscriptionLibre' | 'fidelite', phrase: string][] = [
  ['captureErreurs', 'quand une erreur arrive'],
  ['documentationApi', "documentation de l'api"],
  ['comptesDu', 'comptes du serveur'],
  ['ia', 'ia'],
  ['droitIa', 'peut demander a ia'],
  ['invitations', 'invitations'],
  ['motDePasseOublie', 'mot de passe oublie'],
  ['inscriptionLibre', 'inscription libre'],
  ['fidelite', 'fidelite'],
];

/** Ajoute à `serveur` ce qu'un autre morceau dit du même serveur. */
export function ajouterAuServeur(serveur: Serveur, suite: Serveur, diagnostics: Diagnostic[]): void {
  const deuxFois = (phrase: string, premiere: number, ligne: number) =>
    diagnostics.push({ gravite: 'erreur', message: `« ${phrase} » est déjà écrit dans le serveur « ${serveur.nom} » (ligne ${premiere}) : une seule fois suffit.`, ligne });

  // Les comptes se recomposent à la fin, avec les champs de tous les fichiers ; ce que Humalis ajoute lui-même pour les
  // discussions et les salles est le même partout.
  serveur.donnees = serveur.donnees.filter((d) => !d.comptes);
  const donnees = suite.donnees.filter((d) => !d.comptes && !(d.interne && serveur.donnees.some((x) => x.interne && x.nom === d.nom)));
  const routes = suite.routes.filter((r) => !(r.interne && serveur.routes.some((x) => x.interne && x.adresse === r.adresse)));
  for (const cle of LISTES) {
    const ajout = cle === 'donnees' ? donnees : cle === 'routes' ? routes : suite[cle];
    if (ajout?.length) (serveur as unknown as Record<string, unknown[]>)[cle] = [...((serveur[cle] as unknown[] | undefined) ?? []), ...ajout];
  }
  for (const [cle, phrase] of UNIQUES) {
    const autre = suite[cle];
    if (!autre) continue;
    const deja = serveur[cle];
    if (deja) deuxFois(phrase, deja.ligne, autre.ligne);
    else (serveur as unknown as Record<string, unknown>)[cle] = autre;
  }
  // Redire un besoin ou reprendre un rôle ne change rien.
  for (const cle of ['connexionGoogle', 'connexionApple', 'connexionCleAcces', 'doubleAuthentification', 'codeMotDePasse'] as const) serveur[cle] ??= suite[cle];
  serveur.appareilsConfiance ??= suite.appareilsConfiance;
  if (suite.moyensDouble) serveur.moyensDouble = [...new Set([...(serveur.moyensDouble ?? []), ...suite.moyensDouble])];
  serveur.emails ??= suite.emails;
  serveur.paiements ??= suite.paiements;
  if (suite.roles) serveur.roles = [...new Set([...(serveur.roles ?? []), ...suite.roles])];
  if (suite.journal) {
    if (serveur.journal?.seuil && suite.journal.seuil && serveur.journal.seuil !== suite.journal.seuil) deuxFois('journal a partir de', serveur.journal.ligne, suite.journal.ligne);
    serveur.journal = { ...suite.journal, ...serveur.journal };
  }
}

/** Une fois tous les fichiers lus : ce que les routes ajoutent aux données, et les rôles que personne n'a déclarés. */
export function finirServeurs(serveurs: Serveur[], diagnostics: Diagnostic[]): void {
  for (const serveur of serveurs) {
    completerServeur(serveur);
    if (!serveur.roles && !serveur.comptesDu) for (const { ligne } of serveur.rolesAttendus ?? []) diagnostics.push({ gravite: 'erreur', message: QUI_PEUT_AGIR, ligne });
    delete serveur.rolesAttendus;
  }
}
