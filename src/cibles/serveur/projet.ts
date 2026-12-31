import { ModeleAAdapter } from '../commun/modele-a-adapter.js';
import { enCommentaire } from '../commun/commentaire.js';
import { ENSEMBLE_TS } from './ensemble.js';
import { codeGardeDesMembres, codePremierMembre, MEMBRES_TS } from './membres.js';
import { avecModuleRefus, avecRefusPersonnalises, REFUS_TS } from './refus.js';
import { avecTablesExistantes, codeDemarrageTables, constanteTables, TABLES_TS } from './tables-existantes.js';
import { avecTon } from '../commun/ton.js';
import { experiencesServeurTs } from './experiences.js';
import { genererCalculsServeur } from '../programme/projet.js';
import { avecVerificationHumaine, ENV_VERIFICATION, VERIFICATION_TS } from './verification.js';
import { archivesProgrammeJs, IMPORTS_ARCHIVES_JS } from '../commun/archives-js.js';
import { estDecimalJson, estOctetsJson } from '../../analyse/formats-decimaux-octets.js';
import { schemaChamp } from './schema-champ.js';
import { readFileSync } from 'node:fs';
import { SQLITE, SYNCHRO_SQLITE } from './sqlite.js';
import { NOMS_GENERALISTE } from '../web/generaliste.js';
// Les tâches et les canaux ne vivent pas sur le serveur : leurs outils n'y sont pas.
import { NOMS_TACHES } from '../web/taches.js';
import { MYSQL, SYNCHRO_MYSQL } from './mysql.js';
import { EXPLOITATION_DOCUMENTS, EXPLOITATION_MYSQL } from './exploitation-bases.js';
import { documentsTs, SYNCHRO_DOCUMENTS } from './documents.js';
import { servicesTs, variableDuService } from './services.js';
import { champsRendus, DEFAUTS_TS, LISEZMOI_EVOLUTION, verifierDonneesMjs } from './evolution.js';
import { CODE_SANTE, CODE_SANTE_DEMARRAGE, codeArret, codeConnexionsDuRelais, fichiersDeploiement, lisezmoiExploitation, restaurerMjs, sauvegarderMjs } from './exploitation.js';
import { BORNES_TS, exempleDansLesBornes } from './bornes.js';
import { testsAttaques } from './attaques.js';
import { LIGNES_SERVEUR_TS } from './lignes.js';
import { COMPOSER_CARTES_JS } from '../lignes-humalis.js';
import { codeEffacerLesDonnees } from './suppression.js';
import { avecComptes, avecEmails, CLES_EMAILS, codeCreationComptes, codeEnvois, codeRoutesComptes, COMPTES, EMAILS, ENV_EMAILS, ENV_LIENS, testsComptes } from './comptes.js';
import { codeFicheVisible, codePortee, compteRelu, conditionsDe, constantesSeparation, estSeparee, SEPARATION, testsSeparee, type ParamGroupe } from './separation.js';
import { parametresDuChemin } from '../../analyse/adresses-serveur.js';
import { avecIa, avecRouteIa, envIa, IA, imagesIa, outilsIaServeur, routeIa } from './ia.js';
import { avecTranscription, demarrageTranscription, ENV_TRANSCRIPTION, outilsTranscription, TRANSCRIPTION_TS } from './transcription.js';
import { utiliseVision, utiliseVisionDnn } from '../../ri/actions.js';
import { contenuBinaire } from '../binaire.js';
import { NOMS_VISION_JS, visionServeurTs } from '../commun/vision-js.js';
import { fichiersAttendusVisionWeb, lireVisionWeb } from '../commun/vision-natif.js';
import { AGENTS, avecAgents, codeAgents, demarrerAgents, verifDemarrageAgents } from './agents.js';
import { avecAccordsMcp, avecAccordsOutilsMcp, avecMcp, avecMcpClient, avecMcpServeur, codeMcp, demarrerMcp, envMcp, lisezmoiMcp, mcpTs, verifDemarrageMcp } from './mcp.js';
import { ARRET_SENS, avecSens, codeSens, demarrerSens, donneesSens, envSens, routeProches, SENS } from './sens.js';
import { ENVOIS } from './envois.js';
import { MOTIF_SQL_DU_PACK, MOTIFS_SQL_CODE, TROUVER_CODE } from './pare-feu.js';
import { avecChemins, pourLesTables, codeResumes, avecPaiements, codePaiements, codeSurPaiement, ENV_PAIEMENTS, PAIEMENTS, avecLogique, avecNotifications, codeActions, cleDEcriture, codeApresEcriture, codeAvantRequetes, codeDocuments, codeGestionnairesFileAttente, codeNotificationsCreation, codeReceveurs, codeRequetesLibres, codeTaches, codeWebsockets, BRANCHER_WEBSOCKETS, ENV_WEBSOCKETS, IMPORT_WEBSOCKETS, IMPORT_SALONS, ENV_SALONS, avecWebsockets, DOCUMENT, employe, LOGIQUE, avecAnnonces, NOTIFICATIONS, ROUTES_APPAREILS, lisDesTableaux } from './logique.js';
import { tableauxServeurMjs, NOMS_TABLEAUX_SERVEUR, VERSION_DUCKDB_SERVEUR } from './tableaux.js';
import { optimServeurMjs, NOMS_OPTIM_SERVEUR } from './optim.js';
import { symboliqueServeurMjs, NOMS_SYMBOLIQUE_SERVEUR } from './symbolique.js';
import { utiliseHighs, utiliseOptim, utiliseOrTools } from '../../ri/optim.js';
import { utiliseSymbolique } from '../../ri/symbolique.js';
import { licencesTiercesHighs, lireHighsWeb } from '../commun/optim-natif.js';
import { licencesTiercesOrTools } from '../commun/optim-ortools-natif.js';
import { fichiersInstallationOrTools } from '../commun/optim-ortools-installer.js';
import { licencesTiercesSymbolique, lireSymboliqueWasm } from '../commun/symbolique-natif.js';
import { licencesTiercesDuckdb } from '../commun/licences-duckdb.js';
import { avecFileAttente, FILE_ATTENTE_TS } from './file-attente.js';
import { avecScelles, codeRoutesScellees, constanteScelles, constanteScellesExistants, importScelles, JOURNAL_SCELLE, preparationScellee, rangementsScelles } from './journal-scelle.js';
import { aCompleter, champsDuServeur, codeCompleter, codeEcritureModification, codeCreation, codePlafondsModification, refusModificationVide, noms as nomsVerifier, reglesEnvoi } from './regles.js';
import { avecSynchro, codeAvantSynchro, codeCreationSynchro, codeSynchroRoute, ENV_SYNCHRO, SYNCHRO, tablesSynchro, testsSynchro } from './synchro.js';
import { PROTECTION } from './protection.js';
import { avecSecurite, codeAvantSecurite, codeCreationSecurite, codeRoutesSecurite, envSecurite, SECURITE, testsSecurite } from './securite.js';
import { ligneLocale } from '../../fichiers.js';
import { avecLiveKit, avecTempsReel, codeMontageTempsReel, ENV_TEMPS_REEL, IMPORT_TEMPS_REEL, serveurOrdinaire, tempsReelTs, VERSION_LIVEKIT_SERVEUR } from './temps-reel.js';
import type { PasserelleRI, ServeurRI, TypeChamp, QuiPeut } from '../../ri/types.js';
import { simplifier } from '../../analyse/elements.js';
import { comparerRoutes, formeDeRoute } from '../../analyse/sources.js';
import { pascal, camel } from '../web/noms.js';
import { codeCaptureErreurs, codeRelaisErreurs, variablesCapture } from './capture-erreurs.js';
import { codeReglagesPostgres } from './connexion-postgres.js';
import { CACHE } from './cache.js';
import { codeApiExterne } from './api-externe.js';

/** Les fonctions des valeurs du serveur (valeurs-serveur.ts), recopiées dans src/humalis/logique.ts. */
const VALEURS_SERVEUR = ['operationTexteHumalis', 'remplacerHumalis', 'secoursHumalis', 'tableHumalis', 'horodatageHumalis', 'coupeHumalis', 'premierHumalis', 'premiersHumalis', 'compteHumalis', 'egalHumalis', 'ordreHumalis', 'decalerDateHumalis', 'joursEntreHumalis', 'adresseHumalis', 'intervalleHumalis', 'avantHumalis', 'elementHumalis', 'nombreHumalis', ...NOMS_GENERALISTE.filter((n) => !n.endsWith('ValeurHumalis') && !NOMS_TACHES.includes(n))];

const avecApiExterne = (serveur: ServeurRI) =>
  employe(serveur, (i) => i.type === 'requeteExterne' || (i.type === 'pourChaque' && 'liste' in i) || /"genre":"(acces|filtre)"/.test(JSON.stringify(i)));
import { codeArchives, EXTENSIONS_ARCHIVES } from './archives.js';
import { JOURNAL_SERVEUR_TS } from '../commun/journal.js';
import { CSP_DOCUMENTATION, genererOpenApi, pageDocumentation } from './openapi.js';
import { avecFichiers, champFichier, essaisEnFormulaire, FICHIERS_TS, regleFichier, routesAFichier, VERSION_AWS4FETCH, VERSION_BUSBOY, VERSION_TYPES_BUSBOY } from './fichiers.js';

export interface OptionsServeur {
  /** Le nom du projet, tiré du fichier Humalis. */
  nom: string;
  /** Le fichier Humalis d'origine, cité dans le LISEZMOI. */
  source: string;
  /** Le chemin de chaque page : celui qu'ouvre un lien envoyé par e-mail. */
  chemins?: Map<string, string>;
  /** Le texte du fichier Humalis : ses commentaires « # » décrivent les routes, données et actions d'openapi.json. */
  texteSource?: string;
  /** Les textes de tous les fichiers Humalis, dans l’ordre des décalages de ligne. */
  textesSources?: readonly string[];
  /**
   * La politique des signatures entre services quand le .env n'en dit rien (C3 du plan post-quantique) : « hybride »
   * pour un projet neuf ; « transition » jusqu'à une date pour un dossier déjà produit avant (la CLI la décide).
   */
  politiqueParDefaut?: PolitiqueParDefaut;
  /**
   * Pour les essais avant publication : d'autres versions des dépendances (une valeur « file:…/paquet-1.16.0.tgz » est
   * écrite telle quelle, et les packs Astratra du projet suivent la même). Sans elle, VERSIONS_SERVEUR.
   */
  versions?: Partial<typeof VERSIONS_SERVEUR>;
  /** OpenCV 5.1.0 en WebAssembly (vision S7) : lu et vérifié par la commande. */
  visionWeb?: Map<string, Buffer>;
  /** HiGHS 1.16.0 WebAssembly (optimisation O5) pour le serveur produit. */
  highsWeb?: ReadonlyMap<string, Buffer>;
  /** Fichiers modèles .lp / .mps littéraux employés par le serveur. */
  fichiersModelesOptim?: ReadonlyMap<string, Buffer>;
  /** SymEngine 0.15.0 WebAssembly (calcul symbolique Y6) pour le serveur produit. */
  symboliqueWeb?: ReadonlyMap<string, Buffer>;
}

/** Une version « 1.16.0 » (ou un chemin de paquet qui la contient) au moins égale à une autre. */
const versionAuMoins = (version: string, minimum: string): boolean => {
  const lire = (v: string) => (/(\d+)\.(\d+)\.(\d+)/.exec(v) ?? ['', '0', '0', '0']).slice(1).map(Number);
  const [a, b] = [lire(version), lire(minimum)];
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i]! > b[i]!;
  return true;
};

/**
 * Les jetons d'accès composites (ML-DSA-65-ES256) et la session côté serveur demandent @astratra/security 1.16.0
 * et @astratra/saas-kit 2.2.0 : le code produit ne s'en sert qu'une fois ces versions épinglées (publiées).
 */
export const jetonsHybridesDisponibles = (versions: Partial<typeof VERSIONS_SERVEUR> = {}): boolean => {
  const v = { ...VERSIONS_SERVEUR, ...versions };
  return versionAuMoins(v.security, '1.16.0') && versionAuMoins(v.saasKit, '2.2.0');
};

export type PolitiqueParDefaut = { politique: 'hybride' } | { politique: 'transition'; jusqua: string };

/** Versions épinglées des dépendances du serveur produit. */
/** Vrai si le serveur écrit « journal … » quelque part, ou règle son journal. */
export function avecJournal(serveur: ServeurRI): boolean {
  if (serveur.journal) return true;
  const chercher = (v: unknown): boolean => {
    if (Array.isArray(v)) return v.some(chercher);
    if (!v || typeof v !== 'object') return false;
    const o = v as Record<string, unknown>;
    if (o.type === 'noter' && typeof o.niveau === 'string') return true;
    return Object.values(o).some(chercher);
  };
  return chercher(serveur);
}

export const VERSIONS_SERVEUR = {
  // @astratra/ai : la route de l'IA (routeur des services, garde-fous) ; @astratra/agent : budget et accords ; @astratra/resilience : disjoncteurs.
  ai: '2.4.1',
  agent: '1.6.1',
  resilience: '1.2.0',
  core: '1.3.2',
  // @astratra/mcp : client et serveur MCP.
  mcp: '1.1.2',
  notify: '1.4.0',
  saasKit: '3.2.3',
  security: '1.22.0',
  storePostgres: '1.2.2',
  credentials: '1.2.2',
  tooling: '1.7.2',
  pdf: '1.1.0',
  pdfkit: '0.18.0',
  typesPdfkit: '0.17.7',
  loyalty: '1.1.0',
  // @astratra/flags : le serveur recalcule la variante de chaque mesure d'expérience. Dans Node, 1.1.0 suffit (la 1.1.1
  // ne corrige que le navigateur, avec les mêmes seaux).
  flags: '1.1.0',
  express: '5.3.0',
  pg: '8.23.1',
  mysql2: '3.27.0',
  mongodb: '7.10.1',
  redis: '6.4.0',
  typescript: '7.1.2',
  typesNode: '26.6.12',
  typesExpress: '5.0.6',
  typesPg: '8.23.1',
  supertest: '7.3.2',
  typesSupertest: '7.2.1',
  vitest: '4.1.12',
};

export const MARQUE_SERVEUR = '.humalis-projet';

/**
 * La ligne de la marque qui garde la politique choisie à la compilation (C3 du plan post-quantique) : un dossier déjà
 * produit avant le post-quantique passe en « transition » jusqu'à une date, qui reste la même aux compilations suivantes.
 */
export const ligneDePolitique = (p: PolitiqueParDefaut): string =>
  p.politique === 'hybride' ? 'Signatures entre services : hybride (ES256 et ML-DSA-65).' : `Signatures entre services : transition vers l'hybride jusqu'au ${p.jusqua}.`;

/**
 * La politique d'un projet en services selon ce que le dossier de sortie contient déjà : rien (projet neuf) ⇒ hybride ;
 * une marque avec sa ligne de politique ⇒ la même ; une marque sans elle (produit avant le post-quantique) ⇒ transition
 * jusqu'à dans 90 jours.
 */
export function politiqueDuDossier(marque: string | undefined, aujourdhui: Date = new Date()): PolitiqueParDefaut {
  if (marque === undefined) return { politique: 'hybride' };
  const date = /transition vers l'hybride jusqu'au (\d{4}-\d{2}-\d{2})/.exec(marque)?.[1];
  if (date) return { politique: 'transition', jusqua: date };
  if (marque.includes('Signatures entre services : hybride')) return { politique: 'hybride' };
  return { politique: 'transition', jusqua: new Date(aujourdhui.getTime() + 90 * 86_400_000).toISOString().slice(0, 10) };
}

type Action = 'lire' | 'creer' | 'modifier' | 'supprimer';
const ACTIONS: Action[] = ['lire', 'creer', 'modifier', 'supprimer'];

/**
 * Les fichiers d'un serveur Node + TypeScript complet. Toute la
 * sécurité (connexion, sessions, droits, CSRF, limites, en-têtes) vient
 * des packs Astratra ; le code produit ne fait que les assembler, décrire
 * les données et vérifier la forme des envois.
 */
/** Le canal « en direct » sert aussi au temps réel. */
const avecDirect = (serveur: ServeurRI & { tempsReel?: boolean }): boolean => serveur.tempsReel === true || avecAnnonces(serveur);
/** « en cache pendant … » dans une route ou une source relayée : le module du cache, et les annonces qui le vident partout. */
const avecCache = (serveur: ServeurRI): boolean => serveur.routes.some((r) => r.cache !== undefined) || (serveur.passerelles ?? []).some((p) => p.cache !== undefined);
/** Le module du cache sert aussi de relais Redis aux annonces en direct. */
const avecModuleCache = (_serveur: ServeurRI): boolean => true;

export function genererProjetServeur(complet: ServeurRI, options: OptionsServeur): Map<string, string> {
  return avecChemins(options.chemins, () => avecTon(complet.ton, complet, options, (c, o) => pourLesTables(c, () => produireProjetServeur(c, o))));
}

function produireProjetServeur(complet: ServeurRI, options: OptionsServeur): Map<string, string> {
  // Les routes du temps réel sont servies à part : le reste du générateur ne les voit pas.
  const serveur = serveurOrdinaire(complet);
  const fichiers = new Map<string, string>();
  if (avecTempsReel(complet)) fichiers.set('src/humalis/temps-reel.ts', tempsReelTs(complet));
  fichiers.set(MARQUE_SERVEUR, `Projet produit par Humalis depuis ${options.source}.\nLe compilateur réécrit ce dossier à chaque compilation.\n${serveur.projet ? ligneDePolitique(options.politiqueParDefaut ?? { politique: 'hybride' }) + '\n' : ''}`);
  fichiers.set('package.json', packageJson(options.nom, serveur, avecLiveKit(complet), options.versions));
  const hybride = Boolean(serveur.projet) && jetonsHybridesDisponibles(options.versions);
  const avecLectureArchive = employe(serveur, i => i.type === 'archive');
  const avecOptim = utiliseOptim(serveur);
  const avecSymbolique = utiliseSymbolique(serveur);
  if (lisDesTableaux(serveur)) {
    fichiers.set('src/humalis/tableaux.mjs', tableauxServeurMjs());
    // DuckDB, dépendance facultative : ses licences et celles de ce qu'il embarque.
    fichiers.set('LICENCES-TIERCES.md', licencesTiercesDuckdb('node'));
  }
  if (avecOptim) {
    fichiers.set('src/humalis/optim.mjs', optimServeurMjs());
    const avecHighs = utiliseHighs(serveur);
    const avecOrTools = utiliseOrTools(serveur);
    if (avecHighs) {
      let highsWeb = options.highsWeb;
      if (!highsWeb) {
        try { highsWeb = lireHighsWeb({ horsLigne: true }); } catch {}
      }
      for (const [nom, contenu] of highsWeb ?? []) {
        fichiers.set(`optim/highs/${nom}`, nom.endsWith('.wasm') ? contenuBinaire(contenu.toString('base64')) : contenu.toString('utf8'));
      }
    }
    // OR-Tools est un programme de la machine : le projet emporte de quoi l'installer là où il tourne.
    if (avecOrTools) for (const [chemin, contenu] of fichiersInstallationOrTools()) fichiers.set(chemin, contenu);
    for (const [chemin, contenu] of options.fichiersModelesOptim ?? []) {
      fichiers.set(`donnees-modeles/${chemin.replace(/^\.\//, '')}`, contenuBinaire(contenu.toString('base64')));
    }
    const notices = [
      ...(fichiers.has('LICENCES-TIERCES.md') ? [fichiers.get('LICENCES-TIERCES.md')!] : []),
      ...(avecHighs ? [licencesTiercesHighs('serveur')] : []),
      ...(avecOrTools ? [licencesTiercesOrTools()] : []),
    ];
    if (notices.length > 0) fichiers.set('LICENCES-TIERCES.md', notices.join('\n\n'));
  }
  if (avecSymbolique) {
    fichiers.set('src/humalis/symbolique.mjs', symboliqueServeurMjs());
    let symWeb = options.symboliqueWeb;
    if (!symWeb) {
      try { symWeb = lireSymboliqueWasm({ horsLigne: true }); } catch {}
    }
    for (const [nom, contenu] of symWeb ?? []) {
      fichiers.set(`symbolique/${nom}`, nom.endsWith('.wasm') ? contenuBinaire(contenu.toString('base64')) : contenu.toString('utf8'));
    }
    const notices = [
      ...(fichiers.has('LICENCES-TIERCES.md') ? [fichiers.get('LICENCES-TIERCES.md')!] : []),
      licencesTiercesSymbolique('serveur'),
    ];
    fichiers.set('LICENCES-TIERCES.md', notices.join('\n\n'));
  }
  fichiers.set('tsconfig.json', avecLectureArchive || serveur.calculsNatifs?.length || lisDesTableaux(serveur) || avecOptim || avecSymbolique ? TSCONFIG.replace('"strict": true,', '"strict": true,\n    "allowJs": true,') : TSCONFIG);
  fichiers.set('.gitignore', `node_modules\ndist\n.env\nsauvegardes\n${avecFichiers(serveur) ? 'donnees/fichiers\n' : ''}${utiliseOrTools(serveur) ? 'optim/ortools/\n' : ''}`);
  if (avecLectureArchive) {
    fichiers.set('src/humalis/archives-programme.mjs', IMPORTS_ARCHIVES_JS + archivesProgrammeJs(true) + '\nexport { lireArchiveHumalis, lireFichierArchiveHumalis };\n');
  }
  if (avecFichiers(serveur)) {
    fichiers.set('src/humalis/fichiers.ts', FICHIERS_TS);
    fichiers.set('src/humalis/archives.ts', codeArchives());
  }
  // L'exploitation : sauvegarde, restauration, exemples de déploiement.
  // Les fichiers des données sont sur le disque ou dans un seau : la sauvegarde de la base le dit, sans les copier.
  const fichiersAPart = (texte: string, mot: string) =>
    avecFichiers(serveur) ? texte.replaceAll(`console.log('${mot}`, `console.log('Les fichiers des données ne sont pas dans la base : sauvegardez et remettez à part le dossier HUMALIS_STOCKAGE (donnees/fichiers par défaut).');\n  console.log('${mot}`) : texte;
  fichiers.set('scripts/sauvegarder.mjs', fichiersAPart(sauvegarderMjs(serveur), 'Sauvegarde écrite : '));
  fichiers.set('scripts/verifier-donnees.mjs', verifierDonneesMjs(serveur, { camel, table: nomTable, schema: (donnee) => `SCHEMA_${simplifier(donnee).toUpperCase()}` }));
  fichiers.set('scripts/restaurer.mjs', fichiersAPart(restaurerMjs(serveur), 'Restauration f'));
  fichiers.set('scripts/bases/mysql.mjs', EXPLOITATION_MYSQL);
  if (serveur.projet && serveur.projet.comptes === serveur.nom) fichiers.set('scripts/cles-comptes.mjs', hybride ? CLES_COMPTES_COMPOSITES : CLES_COMPTES);
  if (serveur.projet) fichiers.set('scripts/cle-service.mjs', cleService(serveur.nom));
  fichiers.set('scripts/bases/documents.mjs', EXPLOITATION_DOCUMENTS);
  for (const [chemin, contenu] of fichiersDeploiement(serveur)) fichiers.set(chemin, contenu);
  fichiers.set('.env.exemple', envExemple(serveur, options.politiqueParDefaut, hybride));
  fichiers.set('LISEZMOI.md', lisezmoi(serveur, options));
  const avecPropre = serveur.donnees.some((d) => d.champs.some((c) => c.propre));
  fichiers.set(
    'src/humalis/verifier.ts',
    avecPropre
      ? new ModeleAAdapter(VERIFIER, 'verifier.ts').replace(
          'regles: { duServeur?: string[]; duSite?: string[]; nonVides?: string[]; fixes?: string[]; bornes?: Record<string, Bornes>; parDefaut?: Record<string, unknown> } = {},',
          'regles: { duServeur?: string[]; duSite?: string[]; nonVides?: string[]; propres?: string[]; fixes?: string[]; bornes?: Record<string, Bornes>; parDefaut?: Record<string, unknown> } = {},',
        ).replace(
          '    const recu = (corps as Record<string, unknown>)[champ];',
          '    let recu = (corps as Record<string, unknown>)[champ];',
        ).replace(
          '    if (regles.nonVides?.includes(champ) && (Array.isArray(recu) ? recu.length === 0 : typeof recu === \'string\' && recu.trim() === \'\')) {',
          `    if (regles.propres?.includes(champ) && typeof recu === 'string') {
      const nettoye = recu.trim().replace(/\\s+/g, ' ');
      if (/[\\u0000-\\u001f\\u007f]/.test(nettoye)) return { erreur: \`le champ « \${champ} » ne doit pas contenir de caractère de contrôle\` };
      recu = nettoye;
    }
    if (regles.nonVides?.includes(champ) && (Array.isArray(recu) ? recu.length === 0 : typeof recu === 'string' && recu.trim() === '')) {`,
        ).texte
      : VERIFIER,
  );
  // « … peut creer … avec verification humaine » : le contrôle anti-robots, vérifié par le pack de sécurité.
  if (avecVerificationHumaine(complet)) fichiers.set('src/humalis/verification.ts', VERIFICATION_TS);
  fichiers.set('src/humalis/stockage.ts', STOCKAGE);
  if (avecTablesExistantes(serveur)) fichiers.set('src/humalis/tables.ts', TABLES_TS);
  fichiers.set('src/humalis/sqlite.ts', SQLITE);
  fichiers.set('src/humalis/mysql.ts', MYSQL);
  fichiers.set('src/humalis/postgres.ts', codeReglagesPostgres(true));
  fichiers.set('src/humalis/ensemble.ts', ENSEMBLE_TS);
  if (serveur.projet) fichiers.set('src/humalis/services.ts', servicesTs(serveur, hybride));
  fichiers.set('src/humalis/documents.ts', documentsTs({ securite: avecSecurite(serveur), comptes: avecComptes(serveur), taches: Boolean(serveur.taches?.length), ia: avecIa(serveur) }));
  fichiers.set('src/humalis/envois.ts', ENVOIS);
  if (avecWebsockets(serveur)) fichiers.set('src/humalis/websocket.ts', websocketTs());
  if (serveur.salons?.length) fichiers.set('src/humalis/salons.ts', salonsTs());
  fichiers.set('src/humalis/compresser.ts', COMPRESSER);
  fichiers.set('src/humalis/renouvellements.ts', avecTablesExistantes(serveur) ? renouvellementsSurBaseExistante(RENOUVELLEMENTS) : RENOUVELLEMENTS);
  fichiers.set('src/humalis/sessions.ts', SESSIONS);
  if (serveur.captureErreurs) fichiers.set('src/humalis/capture-erreurs.ts', codeCaptureErreurs(serveur));
  if (serveur.relaisErreurs) fichiers.set('src/humalis/relais-erreurs.ts', codeRelaisErreurs(serveur.relaisErreurs, variablesCapture(serveur.captureErreurs?.requetes ?? [])));
  // Les lignes Humalis : les erreurs du journal et de la capture nomment le fichier .humalis et sa ligne.
  fichiers.set('src/humalis/lignes.ts', LIGNES_SERVEUR_TS);
  if (avecJournal(serveur)) fichiers.set('src/humalis/journal.ts', JOURNAL_SERVEUR_TS);
  // La description de l'API, toujours écrite ; servie seulement avec « documentation de l'api ».
  const descriptionApi = genererOpenApi(serveur, { nom: options.source, texteSource: options.texteSource, textesSources: options.textesSources });
  fichiers.set('openapi.json', JSON.stringify(descriptionApi, null, 2) + '\n');
  if (serveur.documentationApi) fichiers.set('src/humalis/documentation.ts', `// Produit par Humalis : la description de l'API (OpenAPI 3.1) et sa page de lecture, écrites à la compilation.\nexport const DESCRIPTION_API = ${JSON.stringify(descriptionApi)} as const;\n\nexport const PAGE_DOCUMENTATION = ${JSON.stringify(pageDocumentation(descriptionApi, serveur))};\n`);
  fichiers.set('humalis-cartes.mjs', COMPOSER_CARTES_JS);
  fichiers.set('src/humalis/coffre.ts', coffreTs(serveur));
  fichiers.set('src/donnees.ts', donneesTs(serveur));
  if (avecSynchro(serveur)) {
    fichiers.set('src/humalis/synchro.ts', SYNCHRO);
    fichiers.set('src/humalis/synchro-sqlite.ts', SYNCHRO_SQLITE);
    fichiers.set('src/humalis/synchro-mysql.ts', SYNCHRO_MYSQL);
    fichiers.set('src/humalis/synchro-documents.ts', SYNCHRO_DOCUMENTS);
    const route = serveur.routes.find((r) => r.synchronisee)!;
    const exemple = serveur.donnees.find((d) => d.nom === route.donnee)!.champs.filter((c) => !champsDuServeur(serveur.donnees.find((d) => d.nom === route.donnee)!, route).includes(camel(c.nom))).map((c) => `${camel(c.nom)}: ${exempleChamp(c.type)}`).join(', ');
    fichiers.set('tests/synchro.test.ts', testsSynchro(serveur, serveur.donnees.map((d) => `    ${camel(d.nom)}: creerStockageMemoire(),`).join('\n'), route, `{ ${exemple} }`));
    // Les mêmes essais sur SQLite : le journal y est écrit par le serveur, pas par des déclencheurs.
    fichiers.set(
      'tests/synchro-sqlite.test.ts',
      testsSynchro(serveur, serveur.donnees.map((d) => `    ${camel(d.nom)}: creerStockageSqlite(base, '${nomTable(d.nom)}'),`).join('\n'), route, `{ ${exemple} }`)
        .replace('// Produit par Humalis : la synchronisation, de bout en bout, sur le vrai serveur.', '// Produit par Humalis : la synchronisation, de bout en bout, sur le vrai serveur et une vraie base SQLite.')
        .replace("import { creerStockageMemoire } from '../src/humalis/stockage.js';", "import { creerStockageSqlite, ouvrirSqlite } from '../src/humalis/sqlite.js';\nimport { creerJournalSqlite } from '../src/humalis/synchro-sqlite.js';")
        .replace('  const stockages = {', "  const base = ouvrirSqlite(':memory:');\n  const stockages = {")
        .replace('usersStore, stockages })', `usersStore, stockages, journalSynchro: creerJournalSqlite(base, ${tablesSynchro(serveur, nomTable)}) })`),
    );
  }
  if (avecSecurite(serveur)) {
    fichiers.set('src/humalis/securite.ts', SECURITE);
    fichiers.set('src/humalis/protection.ts', PROTECTION);
    fichiers.set('tests/securite.test.ts', testsSecurite(serveur, serveur.donnees.map((d) => `    ${camel(d.nom)}: creerStockageMemoire(),`).join('\n')));
  }
  if (avecEmails(serveur)) fichiers.set('src/humalis/emails.ts', EMAILS);
  if (avecComptes(serveur)) fichiers.set('src/humalis/comptes.ts', COMPTES);
  if (serveur.invitations || serveur.inscriptionLibre || serveur.motDePasseOublie || serveur.routeComptes) {
    fichiers.set('tests/comptes.test.ts', testsComptes(serveur, serveur.donnees.map((d) => `    ${camel(d.nom)}: creerStockageMemoire(),`).join('\n')));
  }
  let codeServeur = serveurTs(serveur, options.chemins, avecTempsReel(complet) ? codeMontageTempsReel(complet) : '', hybride);
  if (avecTablesExistantes(serveur)) {
    const lus = [...(codeServeur.includes('calculerDansLaBase(') ? ["import { calculerDansLaBase } from './humalis/tables.js';"] : []), ...(codeServeur.includes(' as Filtres)') ? ["import type { Filtres } from './humalis/stockage.js';"] : [])];
    codeServeur = codeServeur.replace(/^import /m, `${lus.map((l) => `${l}\n`).join('')}import `);
  }
  if (serveur.calculsNatifs?.length) {
    fichiers.set('src/humalis/calculs-natifs.mjs', genererCalculsServeur(serveur.calculsNatifs, options));
  }
  fichiers.set('src/serveur.ts', serveur.calculsNatifs?.length
    ? `import * as calculsNatifs from './humalis/calculs-natifs.mjs';\n${codeServeur}`
    : codeServeur);
  fichiers.set('src/demarrer.ts', demarrerTs(serveur, options.politiqueParDefaut, hybride));
  fichiers.set('tests/regles.test.ts', testsRegles(serveur));
  // Les tests négatifs : ce qu'un attaquant essaie sur chaque route de ce programme.
  const attaques = testsAttaques(serveur);
  if (attaques) fichiers.set('tests/attaques.test.ts', attaques);
  fichiers.set('tests/sessions.test.ts', testsSessions(serveur));
  if (avecDirect(serveur)) fichiers.set('src/humalis/direct.ts', DIRECT);
  if (avecModuleCache(serveur)) fichiers.set('src/humalis/cache.ts', CACHE);
  if (compteRelu(serveur) || serveur.routes.some((r) => r.actions?.length && serveur.donnees.find((d) => d.nom === r.donnee)?.par)) fichiers.set('src/humalis/separation.ts', SEPARATION);
  if (serveur.rolesDans) fichiers.set('src/humalis/membres.ts', MEMBRES_TS);
  if (avecModuleRefus(serveur)) fichiers.set('src/humalis/refus.ts', REFUS_TS);
  if (avecLogique(serveur)) fichiers.set('src/humalis/logique.ts', LOGIQUE);
  if (avecFileAttente(serveur)) fichiers.set('src/humalis/file-attente.ts', FILE_ATTENTE_TS);
  if (avecScelles(serveur)) fichiers.set('src/humalis/journal-scelle.ts', JOURNAL_SCELLE);
  if (avecApiExterne(serveur)) fichiers.set('src/humalis/api-externe.ts', codeApiExterne());
  if (serveur.documents?.length) fichiers.set('src/humalis/document.ts', DOCUMENT);
  if (avecNotifications(serveur)) fichiers.set('src/humalis/notifications.ts', NOTIFICATIONS);
  if (avecIa(serveur)) fichiers.set('src/humalis/ia.ts', IA);
  // Les expériences : leurs mesures et leurs résultats (src/cibles/serveur/experiences.ts).
  if (serveur.experiences?.length) fichiers.set('src/humalis/experiences.ts', experiencesServeurTs(serveur.experiences));
  if (avecTranscription(serveur)) fichiers.set('src/humalis/transcription.ts', TRANSCRIPTION_TS);
  if (utiliseVision(serveur)) {
    const avecVisionDnn = utiliseVisionDnn(serveur);
    const variante = avecVisionDnn ? 'dnn' : 'noyau';
    const attendus = fichiersAttendusVisionWeb(variante);
    fichiers.set('src/humalis/vision.ts', visionServeurTs(avecVisionDnn));
    const visionWeb = options.visionWeb ?? lireVisionWeb(variante);
    for (const [nom, contenu] of visionWeb) {
      if (!(nom in attendus)) continue;
      fichiers.set(`vision/${nom}`, nom.endsWith('.wasm') ? contenuBinaire(contenu.toString('base64')) : contenu.toString('utf8'));
    }
  }
  if (avecAgents(serveur)) fichiers.set('src/humalis/agents.ts', AGENTS);
  if (avecMcp(serveur)) {
    fichiers.set('src/humalis/mcp.ts', mcpTs({
      client: avecMcpClient(serveur),
      serveur: avecMcpServeur(serveur),
      accords: avecAccordsMcp(serveur),
      accordsAutonomes: avecAccordsMcp(serveur) && !avecAgents(serveur),
    }));
  }
  if (avecSens(serveur)) fichiers.set('src/humalis/sens.ts', SENS);
  if (avecPaiements(serveur)) fichiers.set('src/humalis/paiements.ts', PAIEMENTS);
  if (serveur.routes.some((r) => r.bon)) {
    fichiers.set('src/humalis/bon.ts', BON);
    fichiers.set('tests/bon.test.ts', testsBon(serveur));
  }
  if (serveur.fidelite) {
    fichiers.set('src/humalis/fidelite.ts', FIDELITE);
    fichiers.set('tests/fidelite.test.ts', testsFidelite(serveur));
  }
  // Une donnée qui a un fichier se crée en formulaire : les essais produits l'envoient ainsi.
  if (avecFichiers(serveur)) {
    for (const [chemin, contenu] of fichiers) if (chemin.startsWith('tests/') && chemin.endsWith('.ts')) fichiers.set(chemin, essaisEnFormulaire(contenu, routesAFichier(serveur)));
  }
  // Un service qui prend ses comptes ailleurs : ni connexion ni session ici. Ses essais fabriquent les jetons comme le
  // service des comptes (ES256, une clé d'essai), et les essais de la session restent à ce service-là.
  if (serveur.projet && serveur.projet.comptes !== serveur.nom) {
    fichiers.delete('tests/sessions.test.ts');
    for (const [chemin, contenu] of fichiers) if (chemin.startsWith('tests/') && chemin.endsWith('.ts')) fichiers.set(chemin, essaisSansComptes(contenu));
  }
  return fichiers;
}

/** Les essais d'un service sans comptes : le jeton de chaque compte d'essai est signé ici, avec une clé d'essai. */
function essaisSansComptes(texte: string): string {
  if (!texte.includes("post('/auth/login')")) return texte;
  const corps = texte
    .replaceAll("request(app).post('/auth/login').send({ email, password: MOT_DE_PASSE }).expect(200)", '(async () => ({ body: { data: { token: await jetonDuTest(email) } } }))()')
    .replaceAll("creerServeur({ jwtSecret: 'secret-de-test-assez-long-pour-les-sessions', usersStore,", 'creerServeur({ jwtSecret: CLES_DU_TEST.publicKey, cleDesJetons: CLES_DU_TEST.publicKey, usersStore: (comptesDuTest.store = usersStore),')
    .replaceAll(".get('/auth/me')", ".get('/humalis-amorce')");
  const [premiere, ...reste] = corps.split('\n');
  return [
    premiere,
    "import { generateKeyPairSync, randomUUID, sign as signerJeton } from 'node:crypto';",
    ...reste,
    `
// Ce service prend ses comptes chez un autre : le jeton est fabriqué comme le service des comptes le fait (ES256).
const CLES_DU_TEST = generateKeyPairSync('ec', { namedCurve: 'P-256', privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });
const comptesDuTest: { store?: { findByEmail(email: string): unknown } } = {};
const jetonsSignes = new Map<string, string>();
async function jetonDeCompte(email: string): Promise<string> {
  const compte = (await comptesDuTest.store!.findByEmail(email)) as Record<string, unknown>;
  const { passwordHash: _cache, ...publique } = compte;
  void _cache;
  const b64 = (valeur: unknown) => Buffer.from(JSON.stringify(valeur)).toString('base64url');
  const maintenant = Math.floor(Date.now() / 1000);
  const debut = b64({ alg: 'ES256', typ: 'JWT' }) + '.' + b64({ ...publique, jti: randomUUID(), iat: maintenant, exp: maintenant + 900 });
  return debut + '.' + signerJeton('sha256', Buffer.from(debut), { key: CLES_DU_TEST.privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url');
}
function jetonDuTest(email: string): Promise<string> {
  return jetonDeCompte(email).then((jeton) => {
    jetonsSignes.set(email, jeton);
    return jeton;
  });
}
`,
  ].join('\n');
}

/** « produit » → « humalis_produit » : un nom de table sûr, fixé à la compilation. */
const nomTable = (donnee: string) => `humalis_${simplifier(donnee) || 'donnee'}`;
const adresseApi = (adresse: string) => `/api/${adresse.replace(/^\/+/, '')}`;
const cheminDeRoute = (route: { adresse: string; chemin?: string }) => route.chemin ?? adresseApi(route.adresse);

function typeTS(type: TypeChamp): string {
  switch (type.genre) {
    case 'texte':
    case 'decimal':
    case 'date':
      return 'string';
    case 'octets':
      return 'number[]';
    case 'nombre':
      return 'number';
    case 'booleen':
      return 'boolean';
    case 'liste':
      return `${typeTS(type.de)}[]`;
    case 'fiche':
      return `{ ${type.champs.map((champ) => `${camel(champ.nom)}: ${typeTS(champ.type)}`).join('; ')} }`;
    case 'donnee':
    case 'dictionnaire':
      // Une donnée imbriquée et un dictionnaire n'existent que dans une source, jamais dans un serveur.
      return 'unknown';
    case 'fichier':
      // La clé de rangement (disque ou seau) ne sort jamais : les réponses donnent l'adresse à la place.
      return 'FichierRange | undefined';
  }
}

/** Une valeur valide pour un champ, utilisée par les tests produits. */
function exempleChamp(type: TypeChamp): string {
  switch (type.genre) {
    case 'texte':
      return type.image ? "''" : "'exemple'";
    case 'decimal':
      return "'1'";
    case 'octets':
      return '[0, 255]';
    case 'nombre':
      return '1';
    case 'booleen':
      return 'true';
    case 'date':
      return "'2026-01-01'";
    case 'liste':
      return '[]';
    case 'fiche':
      return `{ ${type.champs.map((champ) => `${camel(champ.nom)}: ${exempleChamp(champ.type)}`).join(', ')} }`;
    case 'donnee':
    case 'dictionnaire':
    case 'fichier':
      return 'null';
  }
}

function packageJson(nom: string, serveur: ServeurRI, livekit = false, versions: Partial<typeof VERSIONS_SERVEUR> = {}): string {
  const v = { ...VERSIONS_SERVEUR, ...versions };
  const bon = serveur.routes.some((r) => r.bon) || Boolean(serveur.documents?.length);
  return JSON.stringify(
    {
      name: `${simplifier(nom).replace(/_/g, '-') || 'serveur'}-serveur`,
      version: '1.0.0',
      private: true,
      type: 'module',
      // Les packs Astratra demandent Node 22 ; --env-file-if-exists (scripts plus bas) existe depuis Node 22.9.
      // Un projet en services signe en hybride (ML-DSA-65 dans node:crypto : Node 24.8 et plus).
      engines: { node: serveur.projet ? '>=24.8' : '>=22.9' },
      scripts: {
        // Après tsc, les cartes de sources sont reliées aux fichiers Humalis : les piles d'erreurs nomment leurs lignes.
        build: 'tsc && node humalis-cartes.mjs',
        start: 'node --enable-source-maps --env-file-if-exists=.env dist/src/demarrer.js',
        test: 'vitest run --dir tests',
        sauvegarde: 'node --env-file-if-exists=.env scripts/sauvegarder.mjs',
        verification: 'node --env-file-if-exists=.env scripts/verifier-donnees.mjs',
        restauration: 'node --env-file-if-exists=.env scripts/restaurer.mjs',
        ...(serveur.projet && serveur.projet.comptes === serveur.nom ? { cles: 'node scripts/cles-comptes.mjs' } : {}),
        ...(serveur.projet ? { 'cle-service': 'node scripts/cle-service.mjs' } : {}),
        ...(utiliseOrTools(serveur) ? { ortools: 'node scripts/installer-ortools.mjs' } : {}),
        // Les failles connues des dépendances, et les secrets écrits en dur dans un journal ou une réponse.
        'audit:deps': 'astratra audit:deps',
        'audit:secrets': 'astratra audit:secrets',
      },
      // Pour les essais avant publication : les packs qui dépendent de @astratra/security prennent le paquet local.
      ...(v.security.startsWith('file:') ? { overrides: { '@astratra/security': '$@astratra/security' } } : {}),
      dependencies: {
        // @astratra/core : createLogger écrit les lignes de « journal … ».
        ...(avecIa(serveur) ? { '@astratra/ai': v.ai } : {}),
        ...(avecAgents(serveur) || avecAccordsMcp(serveur) ? { '@astratra/agent': v.agent } : {}),
        ...(avecMcp(serveur) ? { '@astratra/mcp': v.mcp } : {}),
        ...(avecJournal(serveur) ? { '@astratra/core': v.core } : {}),
        '@astratra/credentials': v.credentials,
        ...(serveur.fidelite ? { '@astratra/loyalty': v.loyalty } : {}),
        // @astratra/flags : le serveur recalcule la variante de chaque mesure d'expérience.
        ...(serveur.experiences?.length ? { '@astratra/flags': v.flags } : {}),
        // @astratra/notify : les e-mails, les codes par SMS de la double authentification, et les notifications web (Web Push écrit dans le paquet, sans web-push).
        ...(avecEmails(serveur) || avecNotifications(serveur) || serveur.doubleAuthentification ? { '@astratra/notify': v.notify } : {}),
        ...(avecEmails(serveur) ? { nodemailer: '10.6.6' } : {}),
        ...(bon ? { '@astratra/pdf': v.pdf } : {}),
        ...(avecIa(serveur) ? { '@astratra/resilience': v.resilience } : {}),
        '@astratra/saas-kit': v.saasKit,
        '@astratra/security': v.security,
        '@astratra/store-postgres': v.storePostgres,
        express: v.express,
        ...(bon ? { pdfkit: v.pdfkit } : {}),
        ...(livekit ? { 'livekit-server-sdk': VERSION_LIVEKIT_SERVEUR } : {}),
        mongodb: v.mongodb,
        mysql2: v.mysql2,
        pg: v.pg,
        // HUMALIS_CACHE_ADRESSE : le cache, les annonces et les limites de requêtes partagés par tous les exemplaires.
        redis: v.redis,
        // Les fichiers des données : le formulaire multipart, lu en flux.
        ...(avecFichiers(serveur) ? { aws4fetch: VERSION_AWS4FETCH, busboy: VERSION_BUSBOY } : {}),
      },
      devDependencies: {
        '@astratra/tooling': v.tooling,
        '@types/express': v.typesExpress,
        '@types/node': v.typesNode,
        ...(bon ? { '@types/pdfkit': v.typesPdfkit } : {}),
        ...(avecEmails(serveur) ? { '@types/nodemailer': '8.0.2' } : {}),
        '@types/pg': v.typesPg,
        ...(avecFichiers(serveur) ? { '@types/busboy': VERSION_TYPES_BUSBOY } : {}),
        '@types/supertest': v.typesSupertest,
        supertest: v.supertest,
        typescript: v.typescript,
        vitest: v.vitest,
      },
      // Les tableaux de données des tâches et des actions : DuckDB s'il s'installe, sinon le calcul en mémoire.
      ...(lisDesTableaux(serveur) ? { optionalDependencies: { '@duckdb/node-api': VERSION_DUCKDB_SERVEUR } } : {}),
    },
    null,
    2,
  ) + '\n';
}

const TSCONFIG = JSON.stringify(
  {
    compilerOptions: {
      target: 'ES2022',
      module: 'NodeNext',
      moduleResolution: 'NodeNext',
      strict: true,
      skipLibCheck: true,
      outDir: 'dist',
      sourceMap: true,
      types: ['node'],
    },
    include: ['src', 'tests'],
  },
  null,
  2,
) + '\n';

/** src/humalis/salons.ts : les salons du multijoueur, le même fichier que celui de la machine (src/reseau/salons.ts). */
export function salonsTs(): string {
  return readFileSync(new URL('../../../src/reseau/salons.ts', import.meta.url), 'utf8');
}

/** src/humalis/websocket.ts : le côté serveur du WebSocket, le même fichier que celui de la machine (src/reseau/websocket.ts). */
export function websocketTs(): string {
  return readFileSync(new URL('../../../src/reseau/websocket.ts', import.meta.url), 'utf8');
}

/** « envoyer notification » : chaque appareil reçoit par son service ; sans ces réglages, la notification ne part pas (le serveur le dit). */
const ENV_NOTIFICATIONS = `# Les notifications (« envoyer notification »). Sans réglage, rien ne part vers ce genre d'appareil.
# Le web (Web Push) : une paire de clés VAPID (npx web-push generate-vapid-keys) et un contact (mailto:…).
HUMALIS_VAPID_PUBLIQUE=
HUMALIS_VAPID_PRIVEE=
HUMALIS_VAPID_SUJET=
# Apple : la clé de notifications (.p8, son contenu), son identifiant, l'équipe, et l'identifiant de l'application.
HUMALIS_APNS_CLE=
HUMALIS_APNS_CLE_ID=
HUMALIS_APNS_EQUIPE=
HUMALIS_APNS_SUJET=
# Le bac à sable d'Apple, pour une application de développement : api.sandbox.push.apple.com
HUMALIS_APNS_HOTE=
# Android : le fichier JSON du compte de service Firebase (tel quel ou en base 64).
HUMALIS_FCM_COMPTE=
# Le nombre d'appareils qu'un compte garde pour ses notifications (20 par défaut) : au-delà, le plus ancien cède sa place.
HUMALIS_APPAREILS_MAX=
`;

/** « connexion apple » : les identifiants publics donnés par Apple (pas des secrets). */
const ENV_APPLE = `# La connexion avec Apple (« connexion apple »). Ce ne sont pas des secrets.
# APPLE_APP_ID : l'identifiant de l'application iPhone, iPad et Mac (dev.exemple.boutique).
# APPLE_SERVICE_ID : l'identifiant de services créé chez Apple, pour le site.
APPLE_APP_ID=
APPLE_SERVICE_ID=
# APPLE_RETOUR_ANDROID : le lien profond de l'application Android (magasin://connexion-apple).
# Apple renvoie la personne sur /auth/apple/retour, puis le serveur la renvoie dans l'application.
APPLE_RETOUR_ANDROID=
`;

/** « connexion google » : l'ID client OAuth de Google (pas un secret). */
const ENV_GOOGLE = `# La connexion avec Google (« connexion google ») : l'ID client OAuth d'une
# application Web, créé dans la Google Cloud Console (ce n'est pas un secret).
# Adresses de redirection autorisées : https://ton-site/auth-google.html
GOOGLE_CLIENT_ID=
# L'ID client de type « iOS » (com.xxx.apps.googleusercontent.com), pour l'application iPhone, iPad et Mac.
GOOGLE_CLIENT_ID_APPLE=
# L'ID client de type « application de bureau » et son secret, pour l'application Windows, et celle du Mac si tu la
# distribues hors de l'App Store. Le secret reste sur ce serveur.
GOOGLE_CLIENT_ID_BUREAU=
GOOGLE_CLIENT_SECRET_BUREAU=
`;

const ENV_EXEMPLE = `# Copie ce fichier en .env et remplis-le. Ne le publie jamais.

# Le secret des sessions : au moins 32 caractères au hasard.
JWT_SECRET=

# Le premier administrateur, créé au premier démarrage s'il n'existe pas.
# Le mot de passe doit être solide : 8 caractères minimum, avec majuscule,
# minuscule, chiffre et caractère spécial.
HUMALIS_ADMIN_EMAIL=
HUMALIS_ADMIN_MOT_DE_PASSE=

# La base, au choix : rien n'est choisi d'avance. Sans base, les données restent en mémoire (développement).
# DATABASE_URL : la base se reconnaît au début de l'adresse. Plusieurs exemplaires du serveur peuvent la partager.
#   postgres://utilisateur:mot-de-passe@hote:5432/base     PostgreSQL
#   mysql://utilisateur:mot-de-passe@hote:3306/base        MySQL (mariadb://… pour MariaDB)
#   mongodb://hote:27017/base?replicaSet=nom               une base de documents, avec transactions (jeu de répliques)
# Une base sur une autre machine se chiffre (TLS), le certificat du serveur vérifié :
#   PostgreSQL : ?sslmode=require (ou verify-full), et &sslrootcert=/chemin/ca.pem pour l'autorité de l'hébergeur ;
#     &channel_binding=require lie la connexion au canal chiffré. Donnez l'adresse directe, pas celle d'un relais
#     de connexions (« -pooler », port 6543) : il couperait les annonces en direct et les verrous
#   MySQL, MariaDB : ?ssl-mode=REQUIRED (ou VERIFY_IDENTITY), et &ssl-ca=/chemin/ca.pem ; VERIFY_CA ne vérifie pas le nom
#   documents : ?tls=true, ou une adresse mongodb+srv://… (chiffrée d'office), et &tlsCAFile=/chemin/ca.pem
DATABASE_URL=
# SQLite : un seul fichier, rien à installer (Node 24 ou plus récent). Un seul exemplaire du serveur par fichier.
# Exemple : HUMALIS_BASE=donnees/base.sqlite
HUMALIS_BASE=

# Le cache (facultatif) : Redis, Valkey ou un serveur compatible. redis://hote:6379, ou rediss://… (chiffré, certificat
# vérifié ; NODE_EXTRA_CA_CERTS=/chemin/ca.pem pour l'autorité d'un hébergeur). Il garde les lectures « en cache »,
# porte les annonces en direct et compte les limites de requêtes pour tous les exemplaires. Sans lui : la mémoire de
# chaque serveur. La base reste la seule mémoire de référence.
HUMALIS_CACHE_ADRESSE=

# La session : elle se renouvelle tant que la personne revient.
# HUMALIS_SESSION : après ce temps sans venir, il faut se reconnecter (« 3d », « 12h » ; 3 jours par défaut).
# HUMALIS_SESSION_MAX : après ce temps depuis la connexion, il faut se reconnecter, même en revenant chaque jour (30 jours par défaut).
HUMALIS_SESSION=
HUMALIS_SESSION_MAX=

# Le nombre de relais devant le serveur (nginx : 1). Sans lui, les limites de requêtes comptent le relais, pas chaque visiteur,
# et un envoi peut recevoir de temps en temps une erreur 502 du relais.
HUMALIS_RELAIS=
# L'adresse d'écoute. Derrière un relais sur la même machine : 127.0.0.1, le serveur n'est alors joignable que par lui. Sans elle, toutes les adresses.
HUMALIS_ECOUTE=

# Le coffre des clés de service, chiffrées en base et modifiables sans redémarrer (/auth/cles, réservé à l'admin).
# 32 octets au hasard : openssl rand -base64 32. Sans elle, le coffre reste fermé et le .env sert seul.
# La perdre rend illisibles les clés déjà rangées : garde-la hors de la base.
ENCRYPTION_KEY=
# Changer ENCRYPTION_KEY sans coupure : mets la nouvelle clé dans ENCRYPTION_KEY et l'ancienne ici (plusieurs, séparées
# par des virgules). Tout reste lu ; au démarrage, ce que l'ancienne a chiffré est réécrit avec la nouvelle, et le
# journal dit quand l'ancienne peut se retirer.
HUMALIS_COFFRE_ANCIENNES_CLES=
# Une clé qui a fui : son identifiant (donné par le journal à l'ouverture du coffre), séparés par des virgules. Elle
# est refusée tout de suite, même encore listée ; ce qu'elle a chiffré n'est plus lu.
HUMALIS_COFFRE_CLES_REVOQUEES=
# Un coffre rempli par une version d'avant le format v2 : ses valeurs restent lues jusqu'à cette date (par exemple
# 2027-03-01), le temps de les réenregistrer ; ensuite elles sont refusées. Vide : jamais (un coffre neuf n'en a pas).
HUMALIS_COFFRE_ANCIEN_FORMAT_JUSQUA=

PORT=3000
`;

/** Les tableaux de données des tâches et des actions : leur dossier, et la mémoire et les fils de DuckDB. */
const ENV_TABLEAUX = `# Les tableaux de données (« lire tableau "imports/produits.csv" » dans une tâche ou une action) : le seul dossier où
# ils lisent leurs fichiers (donnees-tableaux par défaut, où la compilation recopie ceux qu'elle a lus). Rien en dehors.
HUMALIS_DOSSIER_TABLEAUX=
# Avec DuckDB (installé avec le serveur quand il le peut) : sa mémoire en Mo et son nombre de fils (les siens sinon).
# HUMALIS_DONNEES=repli calcule en mémoire, sans lui.
HUMALIS_DUCKDB_MEMOIRE=
HUMALIS_DUCKDB_FILS=
`;

/** L'optimisation mathématique sur le serveur : concurrence bornée, délai maximal et dossier des modèles .lp/.mps. */
const ENV_OPTIM = `# L'optimisation mathématique (HiGHS / OR-Tools) : nombre maximal de calculs simultanés (2 par défaut), taille de file (32 par défaut) et délai maximal en secondes (30 par défaut).
HUMALIS_OPTIM_FILS=
HUMALIS_OPTIM_FILE_MAX=
HUMALIS_OPTIM_DELAI_MAX=
# Dossier des fichiers modèles .lp / .mps (« resoudre fichier modele ») : donnees-modeles par défaut.
HUMALIS_DOSSIER_MODELES=
`;

/** Le calcul symbolique exact sur le serveur : concurrence bornée, taille de file et délai maximal. */
const ENV_SYMBOLIQUE = `# Le calcul symbolique exact (SymEngine WASM dans worker_threads) : nombre maximal de calculs simultanés (2 par défaut), taille de file (32 par défaut) et délai maximal en secondes (5 par défaut).
HUMALIS_SYMBOLIQUE_FILS=
HUMALIS_SYMBOLIQUE_FILE_MAX=
HUMALIS_SYMBOLIQUE_DELAI_MAX=
`;

/** Où ranger les fichiers des données (« fichier : fichier … ») : un dossier, ou un seau compatible S3. */
const ENV_FICHIERS = `# Les fichiers des données (« fichier : fichier … ») : le dossier où ils sont rangés, sous un nom tiré au hasard
# (donnees/fichiers par défaut), ou un stockage objet compatible S3 (Cloudflare R2, S3, MinIO) : s3://nom-du-seau.
# Les fichiers se sauvegardent à part (le dossier, ou le seau) : « npm run sauvegarde » ne copie que la base.
HUMALIS_STOCKAGE=
# Avec s3://… : l'adresse du service (https://<compte>.r2.cloudflarestorage.com), la clé, le secret, la région (auto pour R2).
HUMALIS_S3_POINT=
HUMALIS_S3_CLE=
HUMALIS_S3_SECRET=
HUMALIS_S3_REGION=
# L'adresse publique du serveur (https://api.exemple.cd) : l'adresse de chaque fichier lu par une page la commence.
# Sans elle, l'adresse reste relative (/api/…), pour un site servi à la même adresse que le serveur.
HUMALIS_ADRESSE=
`;

function envExemple(serveur: ServeurRI, politiqueParDefaut?: PolitiqueParDefaut, hybride = false): string {
  const adressesApi = new Set<string>();
  const clesSources = new Map<string, string>();
  employe(serveur, (i) => {
    if (i.type === 'requeteExterne' && i.adresseEnvironnement !== undefined) adressesApi.add(i.adresseEnvironnement);
    if (i.type === 'requeteExterne' && i.cle) clesSources.set(i.cle.variable, i.source ?? '');
    return false;
  });
  for (const p of serveur.passerelles ?? []) clesSources.delete(p.variable);
  const enPlus = [
    ...(serveur.connexionGoogle ? [ENV_GOOGLE] : []),
    ...(serveur.connexionApple ? [ENV_APPLE] : []),
    ...(serveur.emails ? [ENV_EMAILS] : []),
    ...(avecSynchro(serveur) ? [ENV_SYNCHRO] : []),
    ...(avecSecurite(serveur) ? [envSecurite(serveur)] : []),
    ...(avecFichiers(serveur) ? [ENV_FICHIERS] : []),
    ...(lisDesTableaux(serveur) ? [ENV_TABLEAUX] : []),
    ...(utiliseOptim(serveur) ? [ENV_OPTIM] : []),
    ...(utiliseSymbolique(serveur) ? [ENV_SYMBOLIQUE] : []),
    `# Le plus grand nombre de fiches qu'une lecture de liste renvoie (1000 par défaut). La suite se lit avec ?depuis=1000.\nHUMALIS_LISTE_MAX=`,
    `# Le pare-feu. « strict » (par défaut) refuse aussi un texte envoyé qui contient une balise de script, « javascript: »,\n# « \${…} », « ../../../ » ou « eval( ». « adresses » ne lit que l'adresse pour ces motifs : à choisir pour un cours\n# d'informatique, un forum technique, un support où l'on colle du code. Les injections SQL restent refusées partout.\nHUMALIS_PARE_FEU=`,
    `# Requêtes par adresse et par 15 minutes (300 par défaut), tentatives de connexion (10 par défaut). À monter si beaucoup de personnes partagent une même adresse.\nHUMALIS_LIMITE_API=\nHUMALIS_LIMITE_CONNEXION=\n# HUMALIS_BASE_CONNEXIONS=20 : taille du pool PostgreSQL, MySQL ou MariaDB.\nHUMALIS_BASE_CONNEXIONS=\n# DATABASE_URL_LECTURE= : copie en lecture ; une personne qui vient d'écrire relit la base principale.\nDATABASE_URL_LECTURE=\n`,
    ...(avecTablesExistantes(serveur) ? [`# Comptes et sessions déjà en base : champ de l'empreinte du mot de passe (passwordHash par défaut),\n# table des renouvellements (sessions_renouvellement par défaut), tables des révocations (jetons_fermes, comptes_fermes),\n# émetteur et audience des jetons JWT.\nHUMALIS_CHAMP_MOT_DE_PASSE=\nHUMALIS_TABLE_RENOUVELLEMENTS=\nHUMALIS_TABLE_JETONS_REVOQUES=\nHUMALIS_TABLE_COMPTES_REVOQUES=\nHUMALIS_JWT_EMETTEUR=\nHUMALIS_JWT_AUDIENCE=\n`] : []),
    ...(avecIa(serveur) ? [envIa(serveur)] : []),
    ...(avecTranscription(serveur) ? [ENV_TRANSCRIPTION] : []),
    ...(avecMcp(serveur) ? [envMcp(serveur)] : []),
    ...(avecSens(serveur) ? [envSens()] : []),
    ...(avecVerificationHumaine(serveur) ? [ENV_VERIFICATION] : []),
    ...((serveur as { tempsReel?: boolean }).tempsReel ? [ENV_TEMPS_REEL] : []),
    ...(avecWebsockets(serveur) ? [ENV_WEBSOCKETS] : []),
    ...(serveur.salons?.length ? [ENV_SALONS] : []),
    ...(avecPaiements(serveur) ? [ENV_PAIEMENTS] : []),
    ...(serveur.invitations || serveur.inscriptionLibre || serveur.motDePasseOublie || serveur.donnees.some((d) => d.champs.some((c) => c.regle?.genre === 'site')) ? [ENV_LIENS] : []),
    ...[...adressesApi].map((nom) => `# Adresse d’une API externe appelée par le serveur.\n${nom}=\n`),
    // Les secrets des sources : seulement leur nom ; la valeur se met ici, sur le serveur, jamais dans le fichier Humalis.
    ...(serveur.passerelles ?? []).map((p) => `# Le secret de la source « ${p.source} » (jeton secret depuis l'environnement).\n${p.variable}=\n`),
    ...[...clesSources].map(([variable, source]) => `# Le secret de la source « ${source} », appelée par une tâche ou une action du serveur.\n${variable}=\n`),
    ...(avecNotifications(serveur) ? [ENV_NOTIFICATIONS] : []),
    // « quand une erreur arrive » : l'adresse et la clé du système de suivi choisi. Sans elles, rien ne part.
    ...(() => {
      const variables = variablesCapture([...(serveur.captureErreurs?.requetes ?? []), ...(serveur.relaisErreurs?.requetes ?? [])]);
      return variables.length ? [`# « quand une erreur arrive » : l'adresse et la clé du système de suivi des erreurs choisi. Sans elles, aucun rapport ne part.\n${variables.map((v) => `${v}=`).join('\n')}\n`] : [];
    })(),
  ];
  const exemple = ENV_EXEMPLE.replace('\nPORT=3000', [...enPlus, ...(serveur.projet ? [envServices(serveur, politiqueParDefaut, hybride)] : [])].join('\n') + '\nPORT=3000');
  // Un service sans comptes : ni secret des sessions ni administrateur ici, ils sont au service des comptes.
  return serveur.projet && serveur.projet.comptes !== serveur.nom
    ? exemple.replace(/# Le secret des sessions[\s\S]*?HUMALIS_ADMIN_MOT_DE_PASSE=\n\n/, '')
    : exemple;
}

/** Le .env d'un service du projet : le secret partagé, les adresses des services joints, la clé des jetons. */
function envServices(serveur: ServeurRI, parDefaut: PolitiqueParDefaut = { politique: 'hybride' }, hybride = false): string {
  const projet = serveur.projet!;
  const gardien = projet.comptes === serveur.nom;
  const joints = hybride && !gardien && !projet.joints.includes(projet.comptes) ? [...projet.joints, projet.comptes] : projet.joints;
  const politiqueTexte = parDefaut.politique === 'hybride' ? 'hybride' : `transition jusqu'au ${parDefaut.jusqua}`;
  return `# Les services du projet (${projet.services.map((n) => `« ${n} »`).join(', ')}).
# Chaque service signe ses appels et ses messages avec ses deux clés, ES256 et ML-DSA-65 (hybride, post-quantique) :
# « npm run cle-service » écrit ses clés privées (ici) et ses clés publiques (à donner aux autres services).
HUMALIS_SERVICE_CLE_PRIVEE=
# Les clés publiques de chaque autre service (« npm run cle-service » dans ce service-là), séparées par une virgule.
# Pendant un changement de clé : les nouvelles devant les anciennes.
${projet.services.filter((n) => n !== serveur.nom).map((n) => `${variableDuService(n)}_CLE=`).join('\n')}
# La politique des signatures entre services. Vide : celle choisie à la compilation (${politiqueTexte}).
# « hybride » : les deux signatures (ES256 et ML-DSA-65) exigées ; « transition » pendant la mise à jour d'un projet déjà
# déployé (l'ancien format et l'enveloppe classique d'un service dont on n'a pas encore la clé ML-DSA restent lus jusqu'à
# HUMALIS_SECURITE_TRANSITION_JUSQUA, une date comme 2027-03-01 ; dès que toutes les clés sont doubles, c'est l'hybride).
HUMALIS_SECURITE_POLITIQUE=
HUMALIS_SECURITE_TRANSITION_JUSQUA=
# Les identifiants (kid) des clés compromises, séparés par des virgules : refusées, même encore réglées.
HUMALIS_SECURITE_CLES_REVOQUEES=
${joints.length ? `# L'adresse de chaque service que celui-ci appelle ou prévient${joints.length > projet.joints.length ? ' (et celle du service des comptes, qui garde les sessions)' : ''}, sans / à la fin (par exemple http://127.0.0.1:3002).
${joints.map((j) => `${variableDuService(j)}=`).join('\n')}
` : ''}${gardien ? `# Ce service garde les comptes du projet et signe leurs jetons : sa clé privée. « npm run cles » écrit
# cette ligne, et la clé publique à donner aux autres services.
HUMALIS_COMPTES_CLE_PRIVEE=` : `# Ce service prend ses comptes chez « ${projet.comptes} » : la clé publique de ses jetons
# (« npm run cles » dans le service « ${projet.comptes} » la donne).
HUMALIS_COMPTES_CLE_PUBLIQUE=`}
# Derrière le relais « entree » : HUMALIS_RELAIS=1, pour que les limites comptent chaque visiteur.
`;
}

/**
 * Adapte creerMagasinPostgres quand une base existante possède déjà sa propre table de renouvellements
 * (ex. sessions_renouvellement avec compte_id et TIMESTAMPTZ, sans colonne debut) ou une table nommée par
 * HUMALIS_TABLE_RENOUVELLEMENTS. Ne modifie jamais une table existante.
 */
function renouvellementsSurBaseExistante(code: string): string {
  const debutRev = code.indexOf('export function creerRevocationsPostgres(');
  const fin = code.indexOf('\n/**\n * La borne que seul le serveur vérifie', debutRev);
  if (debutRev < 0 || fin < 0) throw new Error('projet.ts : creerRevocationsPostgres introuvable');
  const remplace = String.raw`export function creerRevocationsPostgres(pool: PoolPostgres): { revoke(jti: string, expiresAt: number): Promise<void>; isRevoked(jti?: string): Promise<boolean>; revokeAllForUser(userId: string, revokedBeforeMs: number): Promise<void>; isRevokedForUser(userId: string, issuedAtSeconds?: number): Promise<boolean> } {
  const tableJetons = tableDesSessions('HUMALIS_TABLE_JETONS_REVOQUES', 'jetons_fermes');
  const tableComptes = tableDesSessions('HUMALIS_TABLE_COMPTES_REVOQUES', 'comptes_fermes');
  const jetonsSql = '"' + tableJetons + '"';
  const comptesSql = '"' + tableComptes + '"';
  let schema: { jetonsDate: boolean; colCompte: string; colAvant: string; comptesDate: boolean } | undefined;
  let prete: Promise<unknown> | undefined;
  const preparer = () =>
    (prete ??= (async () => {
      const [rJ, rC] = await Promise.all([
        pool.query('SELECT column_name, udt_name FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1', [tableJetons]),
        pool.query('SELECT column_name, udt_name FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1', [tableComptes]),
      ]);
      const colsJ = new Map(rJ.rows.map((r) => [String(r.column_name), String(r.udt_name)]));
      const colsC = new Map(rC.rows.map((r) => [String(r.column_name), String(r.udt_name)]));
      // Une table nommée par le réglage existe déjà : absente, ses jetons fermés seraient oubliés. Rien ne passe.
      if ((rJ.rows.length === 0 && process.env.HUMALIS_TABLE_JETONS_REVOQUES?.trim()) || (rC.rows.length === 0 && process.env.HUMALIS_TABLE_COMPTES_REVOQUES?.trim())) throw new Error('la table des jetons fermés ou des comptes fermés nommée par le réglage n\'existe pas');
      if (rJ.rows.length === 0) await pool.query('CREATE TABLE IF NOT EXISTS ' + jetonsSql + ' (jti TEXT PRIMARY KEY, expire_le BIGINT NOT NULL)');
      if (rC.rows.length === 0) await pool.query('CREATE TABLE IF NOT EXISTS ' + comptesSql + ' (utilisateur TEXT PRIMARY KEY, avant BIGINT NOT NULL)');
      const colAvant = colsC.has('avant_le') ? 'avant_le' : 'avant';
      schema = {
        jetonsDate: colsJ.get('expire_le') === 'timestamptz' || colsJ.get('expire_le') === 'timestamp',
        colCompte: colsC.has('compte_id') ? 'compte_id' : 'utilisateur',
        colAvant,
        comptesDate: colsC.get(colAvant) === 'timestamptz' || colsC.get(colAvant) === 'timestamp',
      };
    })().catch((erreur: unknown) => {
      prete = undefined;
      throw erreur;
    }));
  const versSql = (ms: number, enDate: boolean) => (enDate ? new Date(ms) : ms);
  const versMs = (v: unknown) => (v instanceof Date ? v.getTime() : Number(v));
  return {
    async revoke(jti, expiresAt) {
      if (!jti) return;
      await preparer();
      const fin = Number(expiresAt);
      const maintenant = Date.now();
      await pool.query('DELETE FROM ' + jetonsSql + ' WHERE expire_le < $1', [versSql(maintenant, schema!.jetonsDate)]);
      await pool.query('INSERT INTO ' + jetonsSql + ' (jti, expire_le) VALUES ($1, $2) ON CONFLICT (jti) DO UPDATE SET expire_le = EXCLUDED.expire_le', [jti, versSql(Number.isFinite(fin) ? fin : maintenant, schema!.jetonsDate)]);
    },
    async isRevoked(jti) {
      if (!jti) return false;
      await preparer();
      return (await pool.query('SELECT 1 FROM ' + jetonsSql + ' WHERE jti = $1 AND expire_le >= $2', [jti, versSql(Date.now(), schema!.jetonsDate)])).rows.length > 0;
    },
    async revokeAllForUser(userId, revokedBeforeMs) {
      if (!userId) return;
      await preparer();
      const avant = Number(revokedBeforeMs);
      await pool.query('INSERT INTO ' + comptesSql + ' (' + schema!.colCompte + ', ' + schema!.colAvant + ') VALUES ($1, $2) ON CONFLICT (' + schema!.colCompte + ') DO UPDATE SET ' + schema!.colAvant + ' = GREATEST(' + comptesSql + '.' + schema!.colAvant + ', EXCLUDED.' + schema!.colAvant + ')', [userId, versSql(Number.isFinite(avant) ? avant : Date.now(), schema!.comptesDate)]);
    },
    async isRevokedForUser(userId, issuedAtSeconds) {
      if (!userId) return false;
      await preparer();
      const { rows } = await pool.query('SELECT ' + schema!.colAvant + ' AS avant FROM ' + comptesSql + ' WHERE ' + schema!.colCompte + ' = $1', [userId]);
      if (rows.length === 0) return false;
      if (issuedAtSeconds === undefined || issuedAtSeconds === null || (issuedAtSeconds as unknown) === '') return true;
      const emis = Number(issuedAtSeconds) * 1000;
      return !Number.isFinite(emis) || emis <= versMs(rows[0]!.avant);
    },
  };
}

export function creerMagasinPostgres(pool: PoolPostgres): MagasinRenouvellements {
  const table = tableDesSessions('HUMALIS_TABLE_RENOUVELLEMENTS', 'sessions_renouvellement');
  const tableSql = '"' + table + '"';
  let schema: { compte: string; avecDebut: boolean; enDate: boolean } | undefined;
  let prete: Promise<unknown> | undefined;
  const preparer = () =>
    (prete ??= (async () => {
      const { rows } = await pool.query(
        'SELECT column_name, udt_name FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1',
        [table],
      );
      if (rows.length > 0) {
        const cols = new Map(rows.map((r) => [String(r.column_name), String(r.udt_name)]));
        schema = {
          compte: cols.has('compte_id') ? 'compte_id' : 'utilisateur',
          avecDebut: cols.has('debut'),
          enDate: cols.get('cree_le') === 'timestamptz' || cols.get('cree_le') === 'timestamp',
        };
        return;
      }
      await pool.query(
        'CREATE TABLE IF NOT EXISTS ' + tableSql + ' (id TEXT PRIMARY KEY, famille TEXT NOT NULL, utilisateur TEXT NOT NULL, empreinte TEXT NOT NULL UNIQUE, cree_le BIGINT NOT NULL, debut BIGINT NOT NULL, expire_le BIGINT NOT NULL, consomme_le BIGINT, revoque_le BIGINT);' +
          ' CREATE INDEX IF NOT EXISTS ' + table + '_famille ON ' + tableSql + ' (famille);' +
          ' CREATE INDEX IF NOT EXISTS ' + table + '_utilisateur ON ' + tableSql + ' (utilisateur);',
      );
      schema = { compte: 'utilisateur', avecDebut: true, enDate: false };
    })().catch((erreur: unknown) => {
      prete = undefined;
      throw erreur;
    }));
  const versSql = (ms: number | null | undefined) => (ms === null || ms === undefined ? null : schema!.enDate ? new Date(ms) : ms);
  const versMs = (v: unknown): number | null => (v === null || v === undefined ? null : v instanceof Date ? v.getTime() : Number(v));
  const lire = (l: Record<string, unknown>): LigneRenouvellement => ({
    id: String(l.id),
    familyId: String(l.famille),
    userId: String(l[schema!.compte]),
    hash: String(l.empreinte),
    createdAt: versMs(l.cree_le)!,
    familyStartedAt: versMs(schema!.avecDebut ? l.debut : l.cree_le)!,
    expiresAt: versMs(l.expire_le)!,
    consumedAt: versMs(l.consomme_le),
    revokedAt: versMs(l.revoque_le),
  });
  return {
    async save(ligne) {
      await preparer();
      const l = ligne as LigneRenouvellement;
      if (schema!.avecDebut) {
        await pool.query(
          'INSERT INTO ' + tableSql + ' (id, famille, ' + schema!.compte + ', empreinte, cree_le, debut, expire_le, consomme_le, revoque_le) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)',
          [l.id, l.familyId, l.userId, l.hash, versSql(l.createdAt), versSql(l.familyStartedAt ?? l.createdAt), versSql(l.expiresAt), versSql(l.consumedAt), versSql(l.revokedAt)],
        );
      } else {
        await pool.query(
          'INSERT INTO ' + tableSql + ' (id, famille, ' + schema!.compte + ', empreinte, cree_le, expire_le, consomme_le, revoque_le) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)',
          [l.id, l.familyId, l.userId, l.hash, versSql(l.createdAt), versSql(l.expiresAt), versSql(l.consumedAt), versSql(l.revokedAt)],
        );
      }
    },
    async findByHash(hash) {
      await preparer();
      const { rows } = await pool.query('SELECT * FROM ' + tableSql + ' WHERE empreinte = $1', [hash]);
      return rows[0] ? lire(rows[0]) : null;
    },
    async markConsumed(id, at) {
      await preparer();
      await pool.query('UPDATE ' + tableSql + ' SET consomme_le = $2 WHERE id = $1 AND consomme_le IS NULL', [id, versSql(at)]);
    },
    async revokeFamily(familyId, at) {
      await preparer();
      await pool.query('UPDATE ' + tableSql + ' SET revoque_le = COALESCE(revoque_le, $2) WHERE famille = $1', [familyId, versSql(at)]);
    },
    async revokeAllForUser(userId, at) {
      await preparer();
      await pool.query('UPDATE ' + tableSql + ' SET revoque_le = COALESCE(revoque_le, $2) WHERE ' + schema!.compte + ' = $1', [userId, versSql(at)]);
    },
    async deleteExpired(before) {
      await preparer();
      // Sans colonne « debut », la première ligne d'une session vivante dit seule quand la personne est entrée : elle reste jusqu'à la fin
      // de cette session. Effacée, la limite de trente jours repartait de zéro à chaque ménage.
      const vivante = schema!.avecDebut ? '' : ' AND NOT EXISTS (SELECT 1 FROM ' + tableSql + ' AS v WHERE v.famille = ' + tableSql + '.famille AND v.expire_le > $1)';
      const resultat = await pool.query('DELETE FROM ' + tableSql + ' WHERE expire_le <= $1' + vivante, [versSql(before)]);
      return resultat.rowCount ?? 0;
    },
    async debutDeFamille(familyId) {
      await preparer();
      const col = schema!.avecDebut ? 'debut' : 'cree_le';
      const { rows } = await pool.query('SELECT MIN(' + col + ') AS debut FROM ' + tableSql + ' WHERE famille = $1', [familyId]);
      return versMs(rows[0]?.debut);
    },
    async familleRevoquee(familyId) {
      await preparer();
      const { rows } = await pool.query('SELECT id FROM ' + tableSql + ' WHERE famille = $1 AND revoque_le IS NOT NULL LIMIT 1', [familyId]);
      return rows.length > 0;
    },
  };
}
`;
  return "import { tableDesSessions } from './tables.js';\n" + code.slice(0, debutRev) + remplace + code.slice(fin);
}

/**
 * Le magasin des renouvellements de session : l'empreinte de chaque jeton, jamais le jeton, en
 * mémoire ou dans PostgreSQL. Le service de @astratra/security fait la rotation et révoque toute la
 * famille d'un jeton rejoué ; `plafonner` ajoute le plafond absolu depuis la connexion.
 */
const RENOUVELLEMENTS = `import type { RefreshTokenRecord, RefreshTokenStore } from '@astratra/security';
import type { PoolPostgres } from './stockage.js';

/**
 * Produit par Humalis. \`familyStartedAt\` : la connexion d'origine, recopiée à chaque rotation
 * (le ménage efface les vieilles lignes d'une famille, jamais la dernière).
 */
export type LigneRenouvellement = RefreshTokenRecord & { familyStartedAt?: number };

export interface MagasinRenouvellements extends RefreshTokenStore {
  debutDeFamille(familyId: string): Promise<number | null>;
  /** Vrai dès qu'une seule ligne de la famille est révoquée : toute la session l'est. */
  familleRevoquee(familyId: string): Promise<boolean>;
}

/** Perdu à l'arrêt du serveur : développement et tests seulement. */
export function creerMagasinMemoire(): MagasinRenouvellements {
  const lignes = new Map<string, LigneRenouvellement>();
  const deLaFamille = (familyId: string) => [...lignes.values()].filter((l) => l.familyId === familyId);
  return {
    async save(ligne) {
      lignes.set(ligne.id, { ...ligne });
    },
    async findByHash(hash) {
      const ligne = [...lignes.values()].find((l) => l.hash === hash);
      return ligne ? { ...ligne } : null;
    },
    async markConsumed(id, at) {
      const ligne = lignes.get(id);
      if (ligne) ligne.consumedAt ??= at;
    },
    async revokeFamily(familyId, at) {
      for (const ligne of deLaFamille(familyId)) ligne.revokedAt ??= at;
    },
    async revokeAllForUser(userId, at) {
      for (const ligne of lignes.values()) if (ligne.userId === userId) ligne.revokedAt ??= at;
    },
    async deleteExpired(before) {
      let retirees = 0;
      for (const [id, ligne] of lignes) {
        if (ligne.expiresAt <= before) retirees += Number(lignes.delete(id));
      }
      return retirees;
    },
    async debutDeFamille(familyId) {
      const debuts = deLaFamille(familyId).map((l) => l.familyStartedAt ?? l.createdAt);
      return debuts.length > 0 ? Math.min(...debuts) : null;
    },
    async familleRevoquee(familyId) {
      return deLaFamille(familyId).some((l) => l.revokedAt);
    },
  };
}

/**
 * Les jetons fermés avant leur fin, dans PostgreSQL : une déconnexion ou un compte retiré valent sur tous les
 * exemplaires du serveur, et après un redémarrage. Un jeton d'accès dure quinze minutes : les lignes passées sont effacées.
 */
export function creerRevocationsPostgres(pool: PoolPostgres): { revoke(jti: string, expiresAt: number): Promise<void>; isRevoked(jti?: string): Promise<boolean>; revokeAllForUser(userId: string, revokedBeforeMs: number): Promise<void>; isRevokedForUser(userId: string, issuedAtSeconds?: number): Promise<boolean> } {
  let prete: Promise<unknown> | undefined;
  const preparer = () =>
    (prete ??= pool
      .query(
        'CREATE TABLE IF NOT EXISTS jetons_fermes (jti TEXT PRIMARY KEY, expire_le BIGINT NOT NULL);' +
          ' CREATE TABLE IF NOT EXISTS comptes_fermes (utilisateur TEXT PRIMARY KEY, avant BIGINT NOT NULL);',
      )
      .catch((erreur: unknown) => {
        prete = undefined;
        throw erreur;
      }));
  return {
    async revoke(jti, expiresAt) {
      if (!jti) return;
      await preparer();
      const fin = Number(expiresAt);
      await pool.query('DELETE FROM jetons_fermes WHERE expire_le < $1', [Date.now()]);
      await pool.query('INSERT INTO jetons_fermes (jti, expire_le) VALUES ($1, $2) ON CONFLICT (jti) DO UPDATE SET expire_le = EXCLUDED.expire_le', [jti, Number.isFinite(fin) ? fin : Date.now()]);
    },
    async isRevoked(jti) {
      if (!jti) return false;
      await preparer();
      return (await pool.query('SELECT 1 FROM jetons_fermes WHERE jti = $1 AND expire_le >= $2', [jti, Date.now()])).rows.length > 0;
    },
    async revokeAllForUser(userId, revokedBeforeMs) {
      if (!userId) return;
      await preparer();
      const avant = Number(revokedBeforeMs);
      await pool.query('INSERT INTO comptes_fermes (utilisateur, avant) VALUES ($1, $2) ON CONFLICT (utilisateur) DO UPDATE SET avant = GREATEST(comptes_fermes.avant, EXCLUDED.avant)', [userId, Number.isFinite(avant) ? avant : Date.now()]);
    },
    async isRevokedForUser(userId, issuedAtSeconds) {
      if (!userId) return false;
      await preparer();
      const { rows } = await pool.query('SELECT avant FROM comptes_fermes WHERE utilisateur = $1', [userId]);
      if (rows.length === 0) return false;
      if (issuedAtSeconds === undefined || issuedAtSeconds === null || (issuedAtSeconds as unknown) === '') return true;
      const emis = Number(issuedAtSeconds) * 1000;
      return !Number.isFinite(emis) || emis <= Number(rows[0]!.avant);
    },
  };
}

/** Requêtes paramétrées ; un redémarrage du serveur ne déconnecte personne. */
export function creerMagasinPostgres(pool: PoolPostgres): MagasinRenouvellements {
  let prete: Promise<unknown> | undefined;
  const preparer = () =>
    (prete ??= pool
      .query(
        'CREATE TABLE IF NOT EXISTS sessions_renouvellement (id TEXT PRIMARY KEY, famille TEXT NOT NULL, utilisateur TEXT NOT NULL, empreinte TEXT NOT NULL UNIQUE, cree_le BIGINT NOT NULL, debut BIGINT NOT NULL, expire_le BIGINT NOT NULL, consomme_le BIGINT, revoque_le BIGINT);' +
          ' CREATE INDEX IF NOT EXISTS sessions_renouvellement_famille ON sessions_renouvellement (famille);' +
          ' CREATE INDEX IF NOT EXISTS sessions_renouvellement_utilisateur ON sessions_renouvellement (utilisateur);',
      )
      .catch((erreur: unknown) => {
        // La base revient : on réessaiera au prochain appel.
        prete = undefined;
        throw erreur;
      }));
  const nombre = (valeur: unknown) => (valeur === null || valeur === undefined ? null : Number(valeur));
  const lire = (l: Record<string, unknown>): LigneRenouvellement => ({
    id: String(l.id),
    familyId: String(l.famille),
    userId: String(l.utilisateur),
    hash: String(l.empreinte),
    createdAt: Number(l.cree_le),
    familyStartedAt: Number(l.debut),
    expiresAt: Number(l.expire_le),
    consumedAt: nombre(l.consomme_le),
    revokedAt: nombre(l.revoque_le),
  });
  return {
    async save(ligne) {
      await preparer();
      const l = ligne as LigneRenouvellement;
      await pool.query(
        'INSERT INTO sessions_renouvellement (id, famille, utilisateur, empreinte, cree_le, debut, expire_le, consomme_le, revoque_le) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)',
        [l.id, l.familyId, l.userId, l.hash, l.createdAt, l.familyStartedAt ?? l.createdAt, l.expiresAt, l.consumedAt, l.revokedAt],
      );
    },
    async findByHash(hash) {
      await preparer();
      const { rows } = await pool.query('SELECT * FROM sessions_renouvellement WHERE empreinte = $1', [hash]);
      return rows[0] ? lire(rows[0]) : null;
    },
    async markConsumed(id, at) {
      await preparer();
      await pool.query('UPDATE sessions_renouvellement SET consomme_le = $2 WHERE id = $1 AND consomme_le IS NULL', [id, at]);
    },
    async revokeFamily(familyId, at) {
      await preparer();
      await pool.query('UPDATE sessions_renouvellement SET revoque_le = COALESCE(revoque_le, $2) WHERE famille = $1', [familyId, at]);
    },
    async revokeAllForUser(userId, at) {
      await preparer();
      await pool.query('UPDATE sessions_renouvellement SET revoque_le = COALESCE(revoque_le, $2) WHERE utilisateur = $1', [userId, at]);
    },
    async deleteExpired(before) {
      await preparer();
      const resultat = await pool.query('DELETE FROM sessions_renouvellement WHERE expire_le <= $1', [before]);
      return resultat.rowCount ?? 0;
    },
    async debutDeFamille(familyId) {
      await preparer();
      const { rows } = await pool.query('SELECT MIN(debut) AS debut FROM sessions_renouvellement WHERE famille = $1', [familyId]);
      return nombre(rows[0]?.debut);
    },
    async familleRevoquee(familyId) {
      await preparer();
      const { rows } = await pool.query('SELECT id FROM sessions_renouvellement WHERE famille = $1 AND revoque_le IS NOT NULL LIMIT 1', [familyId]);
      return rows.length > 0;
    },
  };
}

/**
 * La borne que seul le serveur vérifie : un jeton renouvelé n'expire jamais après connexion + maximum,
 * même si la personne revient chaque jour.
 *
 * Deux onglets qui renouvellent au même instant présentent le même jeton : le service y verrait
 * un vol et fermerait la session. Pendant \`graceMs\`, un jeton déjà utilisé reste donc accepté ;
 * passé ce délai, le rejeu révoque toute la famille.
 *
 * Un jeton enregistré pendant « tout révoquer » échappe à cette écriture : elle ne touche que les lignes vues à son
 * départ. Un voleur qui renouvelle sans arrêt en a toujours un. Le reste de sa famille, lui, est révoqué : c'est la
 * famille entière qui est contrôlée, pas seulement le jeton présenté.
 */
export function plafonner(
  magasin: MagasinRenouvellements,
  { maximumMs, horloge = Date.now, graceMs = 10_000 }: { maximumMs: number; horloge?: () => number; graceMs?: number },
): RefreshTokenStore {
  return {
    ...magasin,
    async save(ligne) {
      const debut = (await magasin.debutDeFamille(ligne.familyId)) ?? ligne.createdAt;
      const bornee: LigneRenouvellement = { ...ligne, familyStartedAt: debut, expiresAt: Math.min(ligne.expiresAt, debut + maximumMs) };
      return magasin.save(bornee);
    },
    async findByHash(hash) {
      const ligne = await magasin.findByHash(hash);
      if (!ligne || ligne.revokedAt) return ligne;
      if (await magasin.familleRevoquee(ligne.familyId)) return { ...ligne, revokedAt: horloge() };
      if (ligne.consumedAt && horloge() - ligne.consumedAt <= graceMs) return { ...ligne, consumedAt: null };
      return ligne;
    },
    async markConsumed(id, at) {
      // Le délai de grâce compte depuis le premier usage (le magasin n'écrit que sur un jeton neuf) : un rejeu ne l'allonge
      // pas. Rien n'est rendu : pendant ce délai, un second onglet n'est pas un vol.
      await magasin.markConsumed(id, at);
    },
  };
}
`;

/**
 * La session glissante : un jeton d'accès court (cookie HttpOnly du pack) et un jeton de
 * renouvellement dans un autre cookie HttpOnly, limité à /auth. Le navigateur ne le voit jamais ;
 * le téléphone, qui n'a pas de cookie sûr, le garde dans son coffre.
 */
const SESSIONS = `import { clearSessionCookie, createCsrfMiddleware, createRefreshTokenService, DEFAULT_SESSION_COOKIE_NAME, parseCookieHeader, setSessionCookie, type RefreshTokenService } from '@astratra/security';
import type { RequestHandler } from 'express';
import { creerMagasinMemoire, plafonner, type MagasinRenouvellements } from './renouvellements.js';

/** Produit par Humalis. Le jeton d'accès est court : c'est lui qui limite les dégâts d'un vol. */
const DUREE_JETON = '15m';
const COOKIE = { name: 'humalis_renouvellement', path: '/auth' };
const UNITES: Record<string, number> = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 };

export interface ReglagesSession {
  /** La durée du jeton d'accès (« 15m »). */
  jeton: string;
  /** Sans venir pendant ce temps, il faut se reconnecter. */
  dureeMs: number;
  /** Depuis la connexion, jamais plus que ce temps. */
  maximumMs: number;
  magasin: MagasinRenouvellements;
  horloge?: () => number;
}

/** « 3d », « 12h », « 45m » : refuse le reste, avec une phrase qui dit quoi écrire. */
export function lireDuree(valeur: string | undefined, defaut: string, nom: string): number {
  const texte = valeur?.trim() || defaut;
  const morceaux = /^(\\d+)([smhd])$/.exec(texte);
  if (!morceaux || Number(morceaux[1]) === 0) throw new Error(nom + ' doit être une durée comme 3d, 12h ou 45m.');
  return Number(morceaux[1]) * UNITES[morceaux[2]];
}

export function reglagesDeSession(env: Record<string, string | undefined>, magasin: MagasinRenouvellements = creerMagasinMemoire()): ReglagesSession {
  return {
    jeton: DUREE_JETON,
    dureeMs: lireDuree(env.HUMALIS_SESSION, '3d', 'HUMALIS_SESSION'),
    maximumMs: lireDuree(env.HUMALIS_SESSION_MAX, '30d', 'HUMALIS_SESSION_MAX'),
    magasin,
  };
}

export function creerRenouvellement({ magasin, dureeMs, maximumMs, horloge }: ReglagesSession): RefreshTokenService {
  const service = createRefreshTokenService({
    store: plafonner(magasin, { maximumMs, horloge }),
    ttlMs: dureeMs,
    ...(horloge ? { now: horloge } : {}),
  });
  // Le ménage : les jetons expirés quittent la table. Cette minuterie ne retient jamais le serveur.
  setInterval(() => void service.prune().catch(() => {}), 6 * 3_600_000).unref();
  return service;
}

const CHEMINS = new Set(['/auth/login', '/auth/refresh', '/auth/logout', '/auth/suppression-compte', '/auth/google', '/auth/apple', '/auth/mot-de-passe', '/auth/double/verifier', '/auth/appareil/connexion', '/auth/cle-acces/connexion/verifier']);

/**
 * Autour des routes de session du pack : le jeton de renouvellement part dans le cookie HttpOnly et
 * disparaît de la réponse. Seul un téléphone (x-humalis-mobile) le reçoit en JSON à la connexion ;
 * un jeton venu d'un cookie ne ressort jamais en JSON, quel que soit l'en-tête : une page piégée ne peut pas le lire.
 */
export function renouvellementEnCookie(dureeMs: number, renouvellement?: RefreshTokenService): RequestHandler {
  const reglages = { ...COOKIE, maxAgeMs: dureeMs };
  const csrf = createCsrfMiddleware() as unknown as RequestHandler;
  return (req, res, next) => {
    if (req.method !== 'POST' || !CHEMINS.has(req.path)) {
      next();
      return;
    }
    const recu = parseCookieHeader(req.headers.cookie)[COOKIE.name];
    // Lus tout de suite : plus loin, les routeurs du pack raccourcissent req.path.
    const chemin = req.path;
    const renouveler = chemin === '/auth/refresh';
    // Déconnecté, ou compte supprimé : la session s'en va de la même façon.
    const sortie = chemin === '/auth/logout' || chemin === '/auth/suppression-compte';
    const poursuivre = () => {
      if (renouveler && recu) {
        req.body = { refreshToken: recu };
        (req as unknown as { _body: boolean })._body = true;
        // Le corps envoyé ne compte pas : sans Content-Type, le lecteur JSON d'Express passe son chemin. Sinon il
        // remplaçait ce corps (« Content-Type: application/json » et rien dedans, ou un autre jeton) et la session
        // se perdait ; le jeton du cookie l'emporte toujours.
        delete req.headers['content-type'];
      }
      const parCookie = renouveler ? Boolean(recu) : req.headers['x-humalis-mobile'] !== '1';
      const repondre = res.json.bind(res);
      res.json = ((corps: unknown) => {
        // Si le cookie d'accès (15 min) a expiré alors que humalis_renouvellement (3 j) vit encore,
        // POST /auth/logout avec CSRF valide révoque quand même la famille et ferme les cookies.
        if (chemin === '/auth/logout' && recu && renouvellement && res.statusCode === 401) {
          void (async () => {
            try {
              const suivant = await renouvellement.rotate(recu);
              await renouvellement.revokeFamily(suivant.familyId);
              clearSessionCookie(res, { name: DEFAULT_SESSION_COOKIE_NAME, path: '/' });
              res.status(200);
              return repondre({ success: true });
            } catch {
              clearSessionCookie(res, reglages);
              clearSessionCookie(res, { name: DEFAULT_SESSION_COOKIE_NAME, path: '/' });
              return repondre(corps);
            }
          })();
          return res;
        }
        return repondre(parCookie ? sansJeton(corps, (jeton) => setSessionCookie(res, jeton, reglages)) : corps);
      }) as typeof res.json;
      // Déconnecté, ou renouvellement refusé : le cookie s'en va, juste avant que les en-têtes partent.
      const finir = res.end.bind(res) as (...valeurs: unknown[]) => typeof res;
      res.end = ((...valeurs: unknown[]) => {
        const fermee = sortie ? res.statusCode < 300 : renouveler && res.statusCode === 401;
        if (!res.headersSent) {
          if (fermee) clearSessionCookie(res, reglages);
          // Efface le cache HTTP du navigateur à la déconnexion, à la suppression ou au changement de session :
          // sur poste partagé, une lecture « private, max-age=… » (dont les fichiers immuables) ne survit pas à la session.
          if (fermee || (parCookie && !renouveler && res.statusCode < 300)) res.setHeader('Clear-Site-Data', '"cache"');
        }
        return finir(...valeurs);
      }) as typeof res.end;
      next();
    };
    // Toute requête authentifiée par le cookie humalis_renouvellement (/auth/refresh ou /auth/logout après
    // expiration du jeton d'accès) doit passer la vérification CSRF ; un client mobile en JSON sans cookie n'en a pas besoin.
    if ((renouveler || chemin === '/auth/logout') && recu) {
      csrf(req, res, poursuivre);
      return;
    }
    poursuivre();
  };
}

/** La réponse sans son jeton de renouvellement (à la racine, ou dans « data » pour les routes du pack). */
function sansJeton(corps: unknown, poser: (jeton: string) => void): unknown {
  if (typeof corps !== 'object' || corps === null) return corps;
  const { refreshToken, ...reste } = corps as Record<string, unknown>;
  if (typeof refreshToken === 'string') {
    poser(refreshToken);
    return reste;
  }
  return 'data' in reste ? { ...reste, data: sansJeton(reste.data, poser) } : corps;
}
`;

/** Les clés que l'admin peut gérer : celles que ce serveur lit vraiment. Une ligne de plus suffira pour l'e-mail. */
function coffreTs(serveur: ServeurRI): string {
  const clesGoogle = serveur.connexionGoogle
    ? `      {
        key: 'GOOGLE_CLIENT_ID',
        label: 'Connexion avec Google',
        help: "L'ID client OAuth de l'application Web. Sans lui, la connexion avec Google reste fermée.",
        where: 'Google Cloud Console, API et services, Identifiants',
      },
      {
        key: 'GOOGLE_CLIENT_ID_APPLE',
        label: 'Connexion avec Google (application Apple)',
        help: "L'ID client de type iOS. Sans lui, l'application iPhone, iPad et Mac ne peut pas se connecter avec Google.",
        where: 'Google Cloud Console, API et services, Identifiants',
      },
      {
        key: 'GOOGLE_CLIENT_ID_BUREAU',
        label: 'Connexion avec Google (application Windows et Mac)',
        help: "L'ID client de type application de bureau. Sans lui, l'application Windows ne peut pas se connecter avec Google.",
        where: 'Google Cloud Console, API et services, Identifiants',
      },
      {
        key: 'GOOGLE_CLIENT_SECRET_BUREAU',
        label: 'Secret du client de bureau de Google',
        help: "Le secret donné avec l'ID client de type application de bureau. Il reste sur ce serveur.",
        where: 'Google Cloud Console, API et services, Identifiants',
      },
`
    : '';
  const clesApple = serveur.connexionApple
    ? `      {
        key: 'APPLE_APP_ID',
        label: 'Connexion avec Apple (application)',
        help: "L'identifiant de l'application iPhone, iPad et Mac. Sans lui, l'application ne peut pas se connecter avec Apple.",
        where: 'Apple Developer, Certificates, Identifiers & Profiles, Identifiers',
      },
      {
        key: 'APPLE_SERVICE_ID',
        label: 'Connexion avec Apple (site)',
        help: "L'identifiant de services du site. Sans lui, le site ne peut pas se connecter avec Apple.",
        where: 'Apple Developer, Certificates, Identifiers & Profiles, Identifiers, Services IDs',
      },
`
    : '';
  const cles = clesGoogle + clesApple + (serveur.emails ? CLES_EMAILS : '');
  return `import type { RequestHandler, Router } from 'express';
import type { PoolPostgres } from './stockage.js';

/**
 * Produit par Humalis : le coffre des clés de service (@astratra/credentials). Les valeurs sont
 * chiffrées avant d'arriver ici : ce magasin ne voit jamais un secret en clair, et process.env
 * reste à jour sans redémarrer. Sans valeur dans le coffre, le .env sert, comme avant.
 */
export interface LigneCle {
  key: string;
  value: string;
  secret: boolean;
  updatedAt?: Date | string | number | null;
  updatedBy?: string | null;
}

/** Une ligne par clé, avec des requêtes paramétrées, comme creerStockagePostgres. */
export function creerMagasinCles(pool: PoolPostgres) {
  let prete: Promise<unknown> | undefined;
  const preparer = () =>
    (prete ??= pool
      .query('CREATE TABLE IF NOT EXISTS coffre_cles (cle TEXT PRIMARY KEY, valeur TEXT NOT NULL, secret BOOLEAN NOT NULL, modifie_le TIMESTAMPTZ NOT NULL DEFAULT now(), modifie_par TEXT)')
      .catch((erreur: unknown) => {
        prete = undefined;
        throw erreur;
      }));
  return {
    async findAll(): Promise<LigneCle[]> {
      await preparer();
      const { rows } = await pool.query('SELECT cle, valeur, secret, modifie_le, modifie_par FROM coffre_cles');
      return rows.map((l) => ({ key: String(l.cle), value: String(l.valeur), secret: l.secret === true, updatedAt: l.modifie_le as Date, updatedBy: l.modifie_par === null ? null : String(l.modifie_par) }));
    },
    async upsert(ligne: LigneCle): Promise<void> {
      await preparer();
      await pool.query(
        'INSERT INTO coffre_cles (cle, valeur, secret, modifie_par) VALUES ($1, $2, $3, $4) ON CONFLICT (cle) DO UPDATE SET valeur = EXCLUDED.valeur, secret = EXCLUDED.secret, modifie_le = now(), modifie_par = EXCLUDED.modifie_par',
        [ligne.key, ligne.value, ligne.secret, ligne.updatedBy ?? null],
      );
    },
  };
}

const ESPACES: { id: string; label: string; keys: { key: string; label: string; help: string; where: string }[] }[] = [
  {
    id: 'services',
    label: 'Services',
    keys: [
${cles}    ],
  },
];

export interface Coffre {
  routes(garde: RequestHandler): Router;
  chiffre: { encrypt(texte: string): string; decrypt(texte: string): string };
}

/** Une clé de 32 octets, en base64 ou en hexadécimal ; null sinon. */
function octetsDeCle(texte: string): Buffer | null {
  const base64 = Buffer.from(texte, 'base64');
  if (base64.length === 32) return base64;
  const hex = Buffer.from(texte, 'hex');
  return hex.length === 32 ? hex : null;
}

const liste = (texte: string | undefined) => (texte ?? '').split(',').map((v) => v.trim()).filter(Boolean);

/**
 * Sans ENCRYPTION_KEY : le coffre reste fermé, rien n'est chargé, et le .env sert seul.
 *
 * Changer de clé sans coupure : la nouvelle dans ENCRYPTION_KEY, l'ancienne dans HUMALIS_COFFRE_ANCIENNES_CLES. Le pack
 * lit avec toutes et écrit avec la nouvelle ; au démarrage, chaque valeur d'une ancienne clé (ou de l'ancien format)
 * est réécrite avec la nouvelle (createCredentialRotation), et le journal dit quand l'ancienne peut se retirer.
 * HUMALIS_COFFRE_CLES_REVOQUEES refuse une clé qui a fui, même encore listée.
 */
export async function ouvrirCoffre(pool: PoolPostgres | null, env: NodeJS.ProcessEnv = process.env, magasin?: ReturnType<typeof creerMagasinCles>): Promise<Coffre | null> {
  const noms = ESPACES.flatMap((espace) => espace.keys.map((cle) => cle.key));
  const AVEC_CHAMPS_SECRETS = ${serveur.donnees.some((d) => d.champs.some((c) => c.enSecret))};
  if (noms.length === 0 && !AVEC_CHAMPS_SECRETS) return null;
  const cle = env.ENCRYPTION_KEY?.trim();
  if (!cle) {
    console.log('Coffre des clés fermé : ENCRYPTION_KEY n\\'est pas réglée (voir .env.exemple). Le .env sert seul.');
    return null;
  }
  const { createFieldCipher, fieldKeyIdOf } = await import('@astratra/security');
  const { createCredentialCatalog, createCredentialRotation, createCredentialsRoutes, createCredentialVault, createEnvHydrator, createMemoryCredentialStore } = await import('@astratra/credentials');
  const courante = octetsDeCle(cle);
  if (!courante) {
    console.error('Coffre des clés fermé : ENCRYPTION_KEY doit faire 32 octets, en base64 ou en hexadécimal (openssl rand -base64 32).');
    return null;
  }
  const anciennes = liste(env.HUMALIS_COFFRE_ANCIENNES_CLES).map(octetsDeCle);
  if (anciennes.some((octets) => octets === null)) {
    console.error('Coffre des clés fermé : HUMALIS_COFFRE_ANCIENNES_CLES : chaque clé doit faire 32 octets, en base64 ou en hexadécimal, séparées par des virgules.');
    return null;
  }
  const revoquees = liste(env.HUMALIS_COFFRE_CLES_REVOQUEES);
  const idCourant = fieldKeyIdOf(courante);
  if (revoquees.includes(idCourant)) {
    console.error('Coffre des clés fermé : ENCRYPTION_KEY est révoquée (HUMALIS_COFFRE_CLES_REVOQUEES). Mets une nouvelle clé (openssl rand -base64 32) ; les valeurs rangées avec la clé révoquée ne seront plus lues : redonne-les dans /auth/cles.');
    return null;
  }
  // La clé courante d'abord (elle chiffre), puis les anciennes (elles ne font que relire), chacune une seule fois.
  const vues = new Set<string>();
  const cles = [courante, ...(anciennes as Buffer[])].filter((octets) => {
    const id = fieldKeyIdOf(octets);
    if (vues.has(id)) return false;
    vues.add(id);
    return true;
  });
  // Les valeurs écrites avant le format v2 (sans clé nommée) : lues jusqu'à HUMALIS_COFFRE_ANCIEN_FORMAT_JUSQUA (une
  // date), puis refusées ; @astratra/security 1.16.0 ne les lit plus sans date de fin.
  const ancienFormatJusqua = env.HUMALIS_COFFRE_ANCIEN_FORMAT_JUSQUA?.trim();
  let cipher: ReturnType<typeof createFieldCipher>;
  let seule: ReturnType<typeof createFieldCipher>;
  try {
    cipher = createFieldCipher({
      keys: cles.map((key) => ({ key })),
      ...(revoquees.length > 0 ? { revokedKeyIds: revoquees } : {}),
      ...(ancienFormatJusqua ? { legacyUntil: ancienFormatJusqua } : {}),
    });
    // La clé courante seule, sans l'ancien format : ce qu'elle ne lit pas est à réécrire.
    seule = createFieldCipher({ key: courante });
  } catch {
    console.error('Coffre des clés fermé : HUMALIS_COFFRE_ANCIEN_FORMAT_JUSQUA doit être une date (par exemple 2027-03-01).');
    return null;
  }
  const catalog = createCredentialCatalog({
    spaces: ESPACES,
    // La serrure ne se range pas dans le coffre qu'elle ferme.
    reservedKeys: ['ENCRYPTION_KEY', 'JWT_SECRET', 'DATABASE_URL', 'HUMALIS_ADMIN_MOT_DE_PASSE'],
  });
  const store = magasin ?? (pool ? creerMagasinCles(pool) : createMemoryCredentialStore());
  const vault = createCredentialVault({
    store: store as Parameters<typeof createCredentialVault>[0]['store'],
    catalog,
    cipher,
    env,
    // Une clé enregistrée sert tout de suite, pas à la minute suivante.
    onChange: async () => {
      await hydrator.hydrate(noms);
    },
  });
  if (cles.length > 1 || ancienFormatJusqua) await reecrireLeCoffre(createCredentialRotation({ store: store as never, catalog, to: seule, from: cipher }), cles.length > 1);
  const hydrator = createEnvHydrator({ vault, env });
  if (noms.length > 0) {
    await hydrator.hydrate(noms);
    hydrator.startRefresh(noms, { intervalMs: 60_000 });
  }
  const ids = cles.map((octets) => fieldKeyIdOf(octets));
  console.log('Coffre des clés ouvert (/auth/cles, réservé à l\\'admin ; clé ' + idCourant + (ids.length > 1 ? ', anciennes clés ' + ids.slice(1).join(', ') : '') + ').');
  return { routes: (garde) => createCredentialsRoutes({ vault, authorize: garde as never }) as unknown as Router, chiffre: cipher };
}

const pluriel = (n: number, un: string, plusieurs: string) => n + ' ' + (n > 1 ? plusieurs : un);

/**
 * Réécrit avec la clé courante chaque valeur qu'une ancienne clé (ou l'ancien format) a chiffrée. Une valeur déjà
 * réécrite est reconnue et laissée : relancer ne fait rien de plus. Une valeur qu'aucune clé ne lit n'est jamais écrasée.
 */
async function reecrireLeCoffre(rotation: { apply(): Promise<{ written: number; unreadable: number; unreadableKeys: string[] }> }, anciennesCles: boolean): Promise<void> {
  let bilan: Awaited<ReturnType<typeof rotation.apply>>;
  try {
    bilan = await rotation.apply();
  } catch {
    console.warn('Coffre des clés : le magasin n\\'a pas pu être relu pour réécrire les valeurs avec la clé courante ; ce sera refait au prochain démarrage.');
    return;
  }
  if (bilan.written > 0) console.log('Coffre des clés : ' + pluriel(bilan.written, 'valeur réécrite', 'valeurs réécrites') + ' avec la clé courante.');
  if (bilan.unreadable > 0) {
    console.warn('Coffre des clés : ' + pluriel(bilan.unreadable, 'valeur illisible', 'valeurs illisibles') + ' (' + bilan.unreadableKeys.join(', ') + ') : ni ENCRYPTION_KEY ni HUMALIS_COFFRE_ANCIENNES_CLES ne les lisent (clé retirée ou révoquée) ; le .env sert à leur place. Redonne-les dans /auth/cles.');
  } else if (anciennesCles) {
    console.log('Coffre des clés : plus aucune valeur ne dépend des anciennes clés, HUMALIS_COFFRE_ANCIENNES_CLES peut être retirée${serveur.doubleAuthentification ? " (les codes de secours de la double authentification donnés avant le changement ne servent que tant qu\\'elle est là : voir le LISEZMOI)" : ''}.');
  }
}
`;
}

const VERIFIER = `/**
 * Produit par Humalis : la vérification de la forme des données reçues.
 * Ce n'est pas de la sécurité (elle vient des packs Astratra) : c'est
 * la description des champs, que seul le programme connaît.
 */
import type { Filtres } from './stockage.js';

export type TypeChamp = 'texte' | 'decimal' | 'octets' | 'nombre' | 'booleen' | 'date' | 'image' | 'fichier' | { liste: TypeChamp } | { fiche: Schema };
export type Schema = Record<string, TypeChamp>;

const NOMS: Record<string, string> = {
  texte: 'un texte',
  decimal: 'une chaîne JSON décimale canonique, limitée à 28 chiffres et à 28 décimales',
  octets: 'une liste d’entiers de 0 à 255',
  nombre: 'un nombre',
  booleen: 'vrai ou faux (true ou false)',
  date: 'une date (par exemple 2026-01-31)',
  image: 'une image PNG, JPEG ou WebP de moins de 70 Ko (choisie dans la page), une adresse https://…, ou vide',
  fichier: 'un fichier, envoyé en formulaire (multipart/form-data) à la création',
};

/** Une image reçue : réduite par la page, gardée telle quelle (data:…;base64), ou l'adresse d'une image en ligne. */
const IMAGE = /^data:image\\/(png|jpeg|webp);base64,[A-Za-z0-9+\\/]+=*$/;
const TAILLE_IMAGE = 95_000;

const estDecimalJson: (valeur: unknown) => boolean = (${String(estDecimalJson)});
const estOctetsJson: (valeur: unknown) => boolean = (${String(estOctetsJson)});

function conforme(type: TypeChamp, valeur: unknown): boolean {
  if (typeof type === 'object') {
    if ('liste' in type) return Array.isArray(valeur) && valeur.every((v) => conforme(type.liste, v));
    if (valeur === null || typeof valeur !== 'object' || Array.isArray(valeur)) return false;
    const fiche = valeur as Record<string, unknown>;
    return Object.keys(fiche).length === Object.keys(type.fiche).length &&
      Object.entries(type.fiche).every(([nom, champ]) => Object.hasOwn(fiche, nom) && conforme(champ, fiche[nom]));
  }
  if (type === 'decimal') return estDecimalJson(valeur);
  if (type === 'octets') return estOctetsJson(valeur);
  if (type === 'texte') return typeof valeur === 'string';
  // Un fichier rangé : ce que le serveur a écrit lui-même (nom, type, taille, clé), ou rien.
  if (type === 'fichier') return valeur === null || valeur === undefined || (typeof valeur === 'object' && typeof (valeur as { cle?: unknown }).cle === 'string');
  if (type === 'image') {
    // Pas de photo choisie : la page envoie null, gardé comme un champ vide.
    if (valeur === null) return true;
    if (typeof valeur !== 'string') return false;
    return valeur === '' || /^https:\\/\\/[^\\s"<>]+$/.test(valeur) || (valeur.length <= TAILLE_IMAGE && IMAGE.test(valeur));
  }
  if (type === 'nombre') return typeof valeur === 'number' && Number.isFinite(valeur);
  if (type === 'booleen') return typeof valeur === 'boolean';
  return typeof valeur === 'string' && !Number.isNaN(Date.parse(valeur));
}

const decrire = (type: TypeChamp): string =>
  typeof type === 'object' ? ('liste' in type ? \`une liste dont chaque élément est \${decrire(type.liste)}\` : 'une fiche avec les champs attendus') : NOMS[type];

/** « du site » : un chemin de ce site, son adresse (HUMALIS_ADRESSE_SITE), une image choisie dans la page, ou rien. */
export function estDuSite(valeur: unknown, adresseDuSite = process.env.HUMALIS_ADRESSE_SITE): boolean {
  if (Array.isArray(valeur)) return valeur.every((v) => estDuSite(v, adresseDuSite));
  if (valeur === null || valeur === '') return true;
  if (typeof valeur !== 'string' || /[\\s"<>\\\\]/.test(valeur)) return false;
  if (/^\\/(?!\\/)/.test(valeur)) return true;
  if (valeur.length <= TAILLE_IMAGE && IMAGE.test(valeur)) return true;
  const site = (adresseDuSite ?? '').trim().replace(/\\/+$/, '');
  return site !== '' && valeur.startsWith(site + '/');
}

/** « calcule somme prix de produit par refs » : le prix relu pour chaque identifiant ; un texte dit ce qui ne va pas. */
export async function sommeDesPrix(stockage: { trouver(id: string): Promise<Record<string, unknown> | null> }, liste: unknown, champ: string, voit?: (fiche: Record<string, unknown>) => boolean): Promise<number | string> {
  const ids = Array.isArray(liste) ? liste.map(String) : [];
  const differents = new Set(ids);
  if (differents.size > 200) return 'la liste est trop longue';
  const prix = new Map<string, number>();
  for (const id of differents) {
    const fiche = await stockage.trouver(id);
    // Une fiche que cette personne ne pourrait pas lire (autre boutique, « seul son auteur », « si … ») n'existe pas pour elle.
    if (!fiche || (voit && !voit(fiche))) return \`« \${id} » n'existe pas\`;
    prix.set(id, Number(fiche[champ]) || 0);
  }
  return ids.reduce((total, id) => total + prix.get(id)!, 0);
}

/** « au plus prix de zone par commune » : le prix de la fiche dont le champ est égal ; 0 si aucune, ce qui laisse passer 0. */
export async function plafondDe(stockage: { lister(filtres: Filtres): Promise<Record<string, unknown>[]> }, par: string, valeur: unknown, champ: string, voit?: (fiche: Record<string, unknown>) => boolean): Promise<number> {
  if (typeof valeur !== 'string' && typeof valeur !== 'number') return 0;
  const fiche = (await stockage.lister({ egal: { [par]: valeur } })).find((f) => !voit || voit(f));
  return fiche ? Number(fiche[champ]) || 0 : 0;
}

${BORNES_TS}
${DEFAUTS_TS}
/** Un texte qui n'est pas de l'Unicode bien formé (un demi-caractère, seul), où qu'il soit dans ce qui est envoyé. */
export function texteMalForme(valeur: unknown, profondeur = 0): boolean {
  if (typeof valeur === 'string') return /\\p{Surrogate}/u.test(valeur);
  if (profondeur > 32 || valeur === null || typeof valeur !== 'object') return false;
  for (const [cle, element] of Object.entries(valeur)) if (texteMalForme(cle, profondeur + 1) || texteMalForme(element, profondeur + 1)) return true;
  return false;
}

/**
 * \`complet\` : à la création, chaque champ est obligatoire ; à la
 * modification, seuls les champs envoyés sont vérifiés.
 */
export function verifierEnvoi(
  schema: Schema,
  corps: unknown,
  complet: boolean,
  regles: { duServeur?: string[]; duSite?: string[]; nonVides?: string[]; fixes?: string[]; bornes?: Record<string, Bornes>; parDefaut?: Record<string, unknown> } = {},
): { valeur: Record<string, unknown> } | { erreur: string } {
  if (typeof corps !== 'object' || corps === null || Array.isArray(corps)) {
    return { erreur: 'les données envoyées doivent être un objet JSON' };
  }
  const champs = Object.keys(schema);
  for (const cle of Object.keys(corps)) {
    if (cle === 'id') return { erreur: "l'identifiant est donné par le serveur : ne l'envoie pas" };
    if ((complet && regles.duServeur?.includes(cle)) || regles.fixes?.includes(cle)) return { erreur: \`le champ « \${cle} » est donné par le serveur : ne l'envoie pas\` };
    if (!Object.hasOwn(schema, cle)) return { erreur: \`le champ « \${cle} » n'existe pas. Champs : \${champs.join(', ')}\` };
    if (schema[cle] === 'fichier') return { erreur: \`le champ « \${cle} » est un fichier : il s'envoie en formulaire (multipart/form-data), à la création, et ne se change pas ensuite\` };
  }
  const valeur: Record<string, unknown> = {};
  for (const champ of champs) {
    // Le fichier est reçu à part (formulaire, src/humalis/fichiers.ts), jamais dans le JSON.
    if (schema[champ] === 'fichier') continue;
    const recu = (corps as Record<string, unknown>)[champ];
    if (recu === undefined) {
      // « par defaut … » : un champ que la création n'envoie pas prend sa valeur.
      if (complet && regles.parDefaut && Object.hasOwn(regles.parDefaut, champ)) valeur[champ] = regles.parDefaut[champ];
      else if (complet && !regles.duServeur?.includes(champ)) return { erreur: \`le champ « \${champ} » manque\` };
      continue;
    }
    // Une image « du site » peut aussi être un chemin de ce site (/images/photo.jpg), en plus de ce qu'accepte une image.
    const chemin = schema[champ] === 'image' && regles.duSite?.includes(champ) && estDuSite(recu);
    if (!chemin && !conforme(schema[champ], recu)) return { erreur: \`le champ « \${champ} » doit être \${decrire(schema[champ])}\` };
    if (regles.nonVides?.includes(champ) && (Array.isArray(recu) ? recu.length === 0 : typeof recu === 'string' && recu.trim() === '')) {
      return { erreur: \`le champ « \${champ} » ne doit pas être vide\` };
    }
    if (regles.duSite?.includes(champ) && !estDuSite(recu)) return { erreur: \`le champ « \${champ} » doit être une adresse de ce site (/images/photo.jpg)\` };
    // Les limites du champ (« entre 0 et 100 », « de 2 a 80 caracteres »…), et celles par défaut. Un chemin du site n'en a pas d'autre.
    const faute = horsBornes(recu, regles.bornes?.[champ]);
    if (faute && !chemin) return { erreur: \`le champ « \${champ} » \${faute}\` };
    valeur[champ] = recu;
  }
  return { valeur };
}

/** Le texte d'un paramètre d'adresse, s'il n'y en a qu'un. */
const seul = (valeur: unknown): string | undefined => (typeof valeur === 'string' ? valeur : undefined);

/** Un entier positif (ou nul) écrit dans l'adresse ; sinon rien. */
function entier(valeur: unknown): number | undefined {
  const texte = seul(valeur);
  return texte !== undefined && /^\\d{1,9}$/.test(texte) ? Number(texte) : undefined;
}

/**
 * Les filtres d'une lecture de liste : « GET /api/photos?produit=abc » ne
 * renvoie que les photos de ce produit. Seuls les champs de la donnée (texte,
 * nombre, vrai ou faux, date) comptent, comparés par égalité ; une autre clé
 * est ignorée. Une valeur qui ne peut pas être celle du champ (« ?prix=abc »)
 * ne trouve rien : la réponse est \`null\`. « limite » et « depuis » découpent
 * la liste (« ?limite=20&depuis=40 »), sauf si la donnée a un champ de ce nom.
 */
/**
 * Le plus grand nombre de fiches qu'une lecture de liste renvoie : 1 000, ou HUMALIS_LISTE_MAX. Sans plafond,
 * une seule requête sur une grande table remplit la mémoire du serveur. Pour lire la suite : « ?depuis=1000 ».
 */
export function plafondDesListes(env: Record<string, string | undefined> = process.env): number {
  const regle = Number(env.HUMALIS_LISTE_MAX);
  return Number.isInteger(regle) && regle > 0 ? regle : 1000;
}

export function lireFiltres(schema: Schema, requete: Record<string, unknown>): Filtres | null {
  const filtres: Filtres = { egal: {} };
  for (const [cle, brut] of Object.entries(requete)) {
    const type = Object.hasOwn(schema, cle) ? schema[cle] : undefined;
    if (type === undefined) {
      if (cle === 'limite') filtres.limite = entier(brut);
      if (cle === 'depuis') filtres.depuis = entier(brut);
      continue;
    }
    // Une image, un fichier ou une liste ne se compare pas dans une adresse.
    if (typeof type === 'object' || type === 'image' || type === 'fichier' || type === 'octets') continue;
    const texte = seul(brut);
    if (texte === undefined) return null;
    if (type === 'nombre') {
      const nombre = texte.trim() === '' ? Number.NaN : Number(texte);
      if (!Number.isFinite(nombre)) return null;
      filtres.egal[cle] = nombre;
    } else if (type === 'booleen') {
      if (!['true', 'false', 'vrai', 'faux'].includes(texte)) return null;
      filtres.egal[cle] = texte === 'true' || texte === 'vrai';
    } else {
      filtres.egal[cle] = texte;
    }
  }
  const plafond = plafondDesListes();
  if (filtres.limite === undefined || filtres.limite > plafond) filtres.limite = plafond;
  return filtres;
}
`;

const COMPRESSER = `import type { Application, RequestHandler, Response } from 'express';
import { brotliCompress, constants, gzip } from 'node:zlib';

/**
 * Produit par Humalis : les réponses compressées (brotli, sinon gzip), avec
 * le zlib de Node, sans dépendance. Une réponse envoyée d'un coup (res.json)
 * de plus de 1 Ko, d'un type texte, l'est ; un flux (res.write, événements
 * du serveur) part tel quel, sans attendre. La compression se fait hors du
 * fil principal : le serveur continue de répondre aux autres pendant ce temps.
 */
const MINIMUM = 1024;
const COMPRESSIBLE = /^(text\\/|application\\/([\\w.+-]*\\+)?(json|javascript|xml)\\b|image\\/svg\\+xml)/i;

/** « br;q=0 » refuse brotli : seul un codage accepté avec un poids positif compte. */
function accepte(entete: string, codage: string): boolean {
  return entete.split(',').some((partie) => {
    const [nom, ...reglages] = partie.trim().toLowerCase().split(';');
    const poids = reglages.map((r) => r.trim()).find((r) => r.startsWith('q='));
    return (nom === codage || nom === '*') && (poids === undefined || Number(poids.slice(2)) > 0);
  });
}

type Fin = (corps?: unknown, codage?: unknown, rappel?: unknown) => unknown;

export const compresser: RequestHandler = (req, res, next) => {
  const entete = String(req.headers['accept-encoding'] ?? '');
  const codage = accepte(entete, 'br') ? 'br' : accepte(entete, 'gzip') ? 'gzip' : undefined;
  // La réponse dépend de ce que le navigateur accepte : un relais garde les deux versions.
  res.vary('Accept-Encoding');
  if (codage === undefined || req.method === 'HEAD') {
    next();
    return;
  }
  const ecrire = res.write.bind(res) as (...valeurs: unknown[]) => boolean;
  const finir = res.end.bind(res) as Fin;
  let enFlux = false;
  res.write = ((...valeurs: unknown[]) => {
    enFlux = true;
    return ecrire(...valeurs);
  }) as typeof res.write;
  res.end = ((corps?: unknown, codageDuCorps?: unknown, rappel?: unknown) => {
    const type = String(res.getHeader('Content-Type') ?? '');
    const garde =
      enFlux ||
      res.headersSent ||
      (typeof corps !== 'string' && !Buffer.isBuffer(corps)) ||
      res.statusCode === 204 ||
      res.statusCode === 304 ||
      res.getHeader('Content-Encoding') !== undefined ||
      /no-transform/.test(String(res.getHeader('Cache-Control') ?? '')) ||
      !COMPRESSIBLE.test(type);
    if (garde) return finir(corps, codageDuCorps, rappel);
    const brut = Buffer.isBuffer(corps) ? corps : Buffer.from(corps as string, typeof codageDuCorps === 'string' ? (codageDuCorps as BufferEncoding) : 'utf8');
    if (brut.length < MINIMUM) return finir(corps, codageDuCorps, rappel);
    const fin = typeof codageDuCorps === 'function' ? codageDuCorps : rappel;
    const envoyer = (erreur: Error | null, compresse: Buffer) => {
      // Une compression ratée : la réponse part telle quelle, jamais perdue.
      if (erreur) {
        finir(brut, fin);
        return;
      }
      res.setHeader('Content-Encoding', codage);
      res.setHeader('Content-Length', compresse.length);
      finir(compresse, fin);
    };
    if (codage === 'br') {
      // Qualité 5 : presque aussi petit que le maximum, beaucoup plus rapide (le maximum, 11, est fait pour les fichiers figés).
      brotliCompress(brut, { params: { [constants.BROTLI_PARAM_QUALITY]: 5, [constants.BROTLI_PARAM_SIZE_HINT]: brut.length } }, envoyer);
    } else {
      gzip(brut, { level: 6 }, envoyer);
    }
    return res;
  }) as typeof res.end;
  next();
};

/**
 * Une réponse JSON courte part d'un seul envoi avec son en-tête. Pour calculer l'ETag, Express remplace le texte
 * par sa copie en octets, que Node envoie alors en deux morceaux. Ici, l'ETag est posé avant, par le générateur
 * d'Express lui-même (le même ETag) : Express garde le texte, et la réponse part d'un coup. Le reste (réponse 304,
 * HEAD, longueur) est celui d'Express ; une réponse longue ou déjà marquée suit son chemin habituel.
 */
export function jsonDUnSeulEnvoi(app: Application): void {
  const etag = app.get('etag fn') as ((corps: string, codage: string) => string | undefined) | undefined;
  if (typeof etag !== 'function') return;
  // Le prototype des réponses de cette application (Express le pose sur chaque réponse qu'elle reçoit).
  const reponse = (app as unknown as { response: Response }).response;
  const json = reponse.json;
  reponse.json = function (this: Response, valeur?: unknown) {
    if (this.app.get('json escape')) return json.call(this, valeur);
    const texte: string | undefined = JSON.stringify(valeur, this.app.get('json replacer'), this.app.get('json spaces'));
    if (!this.get('Content-Type')) this.set('Content-Type', 'application/json');
    if (texte !== undefined && texte.length > 0 && texte.length < 1000 && this.get('ETag') === undefined) {
      const marque = etag(texte, 'utf8');
      if (marque) this.set('ETag', marque);
    }
    return this.send(texte);
  };
}
`;

const STOCKAGE = `import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';

/**
 * Produit par Humalis : le stockage des données de l'application, en
 * mémoire (développement, tests) ou dans PostgreSQL. Il suit le modèle de
 * createPostgresUsersStore (@astratra/store-postgres) : une table par
 * donnée, l'objet complet dans une colonne JSONB, et uniquement des
 * requêtes paramétrées.
 */
export interface Enregistrement {
  id: string;
  [champ: string]: unknown;
}

/** « ?produit=abc&limite=20&depuis=40 » : les champs égaux à ces valeurs, puis une tranche de la liste. */
export interface Filtres {
  egal: Record<string, string | number | boolean>;
  limite?: number;
  depuis?: number;
  /** Ce champ, sans espaces, tirets ni « + », vaut cette valeur : « +243 848 » et « 243848 » désignent le même numéro. */
  numero?: { champ: string; valeur: string };
  /** Dans une transaction, les fiches lues restent à celui qui les lit jusqu'à la fin (« pour chaque … changer »). */
  retenir?: boolean;
}

/** Un numéro sans ses séparateurs, pour comparer deux écritures du même numéro. */
export const sansSeparateurs = (valeur: unknown): string => (typeof valeur === 'string' ? valeur.replace(/[\\s+-]/g, '') : '');

/** La tranche demandée d'une liste déjà filtrée. */
function trancher<T>(liste: T[], filtres?: Filtres): T[] {
  const debut = filtres?.depuis ?? 0;
  return filtres?.limite === undefined ? liste.slice(debut) : liste.slice(debut, debut + filtres.limite);
}

/**
 * En mémoire, une transaction note de quoi défaire chacune de SES écritures (et seulement les siennes) : annulée,
 * elle les défait une à une, sans toucher à ce qu'une autre requête a écrit pendant ce temps.
 */
export const journalMemoire = new AsyncLocalStorage<(() => void)[]>();

/** La synchronisation : la fiche créée garde l'identifiant choisi par l'appareil, le temps d'un seul « creer ». */
export const idImpose = new AsyncLocalStorage<{ id: string; pris: boolean }>();
export const nouvelId = () => {
  const impose = idImpose.getStore();
  if (!impose || impose.pris) return randomUUID();
  impose.pris = true;
  return impose.id;
};

export interface Stockage {
  lister(filtres?: Filtres): Promise<Enregistrement[]>;
  /** « pourEcrire » : dans une transaction, la fiche reste à celui qui la lit jusqu'à la fin. */
  trouver(id: string, pourEcrire?: boolean): Promise<Enregistrement | null>;
  /** En mémoire seulement : une photo des données, et de quoi y revenir. */
  instantane?(): () => void;
  creer(valeurs: Record<string, unknown>): Promise<Enregistrement>;
  modifier(id: string, valeurs: Record<string, unknown>): Promise<Enregistrement | null>;
  supprimer(id: string): Promise<boolean>;
}

export interface OptionsIndexStockage {
  uniques?: readonly string[];
  index?: readonly (readonly string[])[];
}

function erreurDoublon(): Error {
  return Object.assign(new Error('cette valeur existe déjà'), { statusCode: 409 });
}

/** Les données sont perdues à l'arrêt du serveur : développement et tests seulement. */
export function creerStockageMemoire(options?: OptionsIndexStockage): Stockage {
  const lignes = new Map<string, Enregistrement>();
  const uniques = options?.uniques ?? [];
  const verifierUnicite = (valeurs: Record<string, unknown>, saufId?: string) => {
    for (const champ of uniques) {
      const v = valeurs[champ];
      if (v === undefined || v === null) continue;
      for (const [id, ligne] of lignes) {
        if (id !== saufId && ligne[champ] === v) throw erreurDoublon();
      }
    }
  };
  return {
    async lister(filtres) {
      const egal = Object.entries(filtres?.egal ?? {});
      const numero = filtres?.numero;
      return trancher(
        [...lignes.values()].filter((ligne) => egal.every(([champ, valeur]) => ligne[champ] === valeur) && (!numero || sansSeparateurs(ligne[numero.champ]) === numero.valeur)),
        filtres,
      ).map((ligne) => ({ ...ligne }));
    },
    // Une copie, jamais la fiche gardée : « changer » sur la fiche lue ne touchait sinon à ce qu'une transaction
    // annulée remet en place.
    async trouver(id) {
      const ligne = lignes.get(id);
      return ligne ? { ...ligne } : null;
    },
    instantane() {
      const photo = new Map([...lignes].map(([id, ligne]) => [id, { ...ligne }]));
      return () => {
        lignes.clear();
        for (const [id, ligne] of photo) lignes.set(id, ligne);
      };
    },
    async creer(valeurs) {
      verifierUnicite(valeurs);
      const enregistrement = { ...valeurs, id: nouvelId() };
      lignes.set(enregistrement.id, enregistrement);
      journalMemoire.getStore()?.push(() => lignes.delete(enregistrement.id));
      return { ...enregistrement };
    },
    async modifier(id, valeurs) {
      const actuel = lignes.get(id);
      if (!actuel) return null;
      const nouveau = { ...actuel, ...valeurs, id };
      verifierUnicite(nouveau, id);
      lignes.set(id, nouveau);
      journalMemoire.getStore()?.push(() => lignes.set(id, actuel));
      return { ...nouveau };
    },
    async supprimer(id) {
      const actuel = lignes.get(id);
      const fait = lignes.delete(id);
      if (fait && actuel) journalMemoire.getStore()?.push(() => lignes.set(id, actuel));
      return fait;
    },
  };
}

/** Les séparateurs d'un numéro, pour PostgreSQL : les mêmes que sansSeparateurs. */
const SEPARATEURS = '[[:space:]\\\\u00a0\\\\u2000-\\\\u200a\\\\u202f\\\\u205f\\\\u3000+-]';

/** Ce que le stockage attend d'un Pool de \`pg\`. */
export interface PoolPostgres {
  query(texte: string, valeurs?: unknown[]): Promise<{ rows: Record<string, unknown>[]; rowCount?: number | null }>;
}

/**
 * \`champs\` : les champs de la donnée d'aujourd'hui. Une fiche est rendue à cette forme : un champ retiré du
 * programme reste dans la base, il n'en sort plus. Sans liste (les données du temps réel), la fiche revient telle quelle.
 */
export function creerStockagePostgres(pool: PoolPostgres, table: string, champs?: readonly string[], options?: OptionsIndexStockage): Stockage {
  // Le nom de la table est fixé par le compilateur ; on le vérifie quand même.
  if (!/^[a-z_][a-z0-9_]*$/.test(table)) throw new Error(\`nom de table invalide : \${table}\`);
  const requetes: [string, string][] = [[table, \`CREATE TABLE IF NOT EXISTS \${table} (id TEXT PRIMARY KEY, data JSONB NOT NULL, cree_le TIMESTAMPTZ NOT NULL DEFAULT now())\`]];
  for (const c of options?.uniques ?? []) {
    if (/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(c)) {
      requetes.push([\`\${table}_uniq_\${c}\`, \`CREATE UNIQUE INDEX IF NOT EXISTS \${table}_uniq_\${c} ON \${table} ((data->>'\${c}')) WHERE data ? '\${c}' AND data->>'\${c}' IS NOT NULL\`]);
    }
  }
  for (const cols of options?.index ?? []) {
    if (cols.length > 0 && cols.every((c) => /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(c))) {
      const nom = \`\${table}_idx_\${cols.join('_')}\`;
      requetes.push([nom, \`CREATE INDEX IF NOT EXISTS \${nom} ON \${table} (\${cols.map((c) => \`(data->>'\${c}')\`).join(', ')})\`]);
    }
  }
  let prete: Promise<unknown> | undefined;
  /**
   * La table et ses index, une seule fois. Deux transactions qui les créent en même temps échoueraient toutes les deux ou l'une des
   * deux : quand il manque quelque chose, elles passent l'une après l'autre. Un échec n'est pas gardé : la requête suivante réessaie.
   */
  const preparer = () =>
    (prete ??= (async () => {
      const { rows } = await pool.query("SELECT count(*) AS n FROM unnest($1::text[]) AS o WHERE to_regclass(quote_ident(current_schema()) || '.' || o) IS NOT NULL", [requetes.map(([nom]) => nom)]);
      if (Number(rows[0]?.n) === requetes.length) return;
      await pool.query("SELECT pg_advisory_xact_lock(hashtextextended('humalis_tables', 0)); " + requetes.map(([, texte]) => texte).join('; '));
    })().catch((erreur: unknown) => {
      prete = undefined;
      throw erreur;
    }));
  const lire = (ligne: Record<string, unknown>): Enregistrement => {
    const donnees = (ligne.data ?? {}) as Record<string, unknown>;
    if (!champs) return { ...donnees, id: String(ligne.id) };
    const fiche: Enregistrement = { id: String(ligne.id) };
    for (const champ of champs) if (champ !== 'id' && Object.hasOwn(donnees, champ)) fiche[champ] = donnees[champ];
    return fiche;
  };

  return {
    async lister(filtres) {
      await preparer();
      // « data @> {...} » : l'objet contient ces champs avec ces valeurs exactes (texte, nombre, vrai ou faux).
      const valeurs: unknown[] = [];
      const conditions: string[] = [];
      if (filtres && Object.keys(filtres.egal).length > 0) {
        valeurs.push(JSON.stringify(filtres.egal));
        conditions.push(\`data @> $\${valeurs.length}::jsonb\`);
      }
      if (filtres?.numero) {
        // La même comparaison que sansSeparateurs, faite par la base : seules les bonnes lignes reviennent.
        valeurs.push(filtres.numero.champ, SEPARATEURS, filtres.numero.valeur);
        conditions.push(\`regexp_replace(data->>$\${valeurs.length - 2}, $\${valeurs.length - 1}, '', 'g') = $\${valeurs.length}\`);
      }
      let texte = \`SELECT id, data FROM \${table}\`;
      if (conditions.length > 0) texte += \` WHERE \${conditions.join(' AND ')}\`;
      // L'identifiant départage deux fiches créées au même instant : d'un morceau à l'autre, l'ordre ne bouge pas.
      texte += ' ORDER BY cree_le, id';
      if (filtres?.limite !== undefined) {
        valeurs.push(filtres.limite);
        texte += \` LIMIT $\${valeurs.length}\`;
      }
      if (filtres?.depuis !== undefined) {
        valeurs.push(filtres.depuis);
        texte += \` OFFSET $\${valeurs.length}\`;
      }
      if (filtres?.retenir) texte += ' FOR UPDATE';
      return (await pool.query(texte, valeurs)).rows.map(lire);
    },
    async trouver(id, pourEcrire) {
      await preparer();
      const { rows } = await pool.query(\`SELECT id, data FROM \${table} WHERE id = $1\${pourEcrire ? ' FOR UPDATE' : ''}\`, [id]);
      return rows[0] ? lire(rows[0]) : null;
    },
    async creer(valeurs) {
      await preparer();
      const id = nouvelId();
      try {
        await pool.query(\`INSERT INTO \${table} (id, data) VALUES ($1, $2)\`, [id, JSON.stringify(valeurs)]);
      } catch (e) {
        if ((e as { code?: string } | null)?.code === '23505') throw erreurDoublon();
        throw e;
      }
      return { ...valeurs, id };
    },
    async modifier(id, valeurs) {
      await preparer();
      try {
        const { rows } = await pool.query(\`UPDATE \${table} SET data = data || $2::jsonb WHERE id = $1 RETURNING id, data\`, [
          id,
          JSON.stringify(valeurs),
        ]);
        return rows[0] ? lire(rows[0]) : null;
      } catch (e) {
        if ((e as { code?: string } | null)?.code === '23505') throw erreurDoublon();
        throw e;
      }
    },
    async supprimer(id) {
      await preparer();
      const resultat = await pool.query(\`DELETE FROM \${table} WHERE id = $1\`, [id]);
      return (resultat.rowCount ?? 0) > 0;
    },
  };
}
`;

function donneesTs(serveur: ServeurRI): string {
  const blocs = serveur.donnees.map((d) => {
    const champs = d.champs.map((c) => `  ${camel(c.nom)}: ${typeTS(c.type)};`).join('\n');
    const schema = d.champs.map((c) => `  ${camel(c.nom)}: ${schemaChamp(c.type)},`).join('\n');
    return `/** La donnée « ${enCommentaire(d.nom)} ». */
export interface ${pascal(d.nom)} {
  id: string;
${champs}
}

export const SCHEMA_${simplifier(d.nom).toUpperCase()}: Schema = {
${schema}
};`;
  });
  const avecFichiers = serveur.donnees.some((d) => d.champs.some((c) => c.type.genre === 'fichier'));
  return `// Produit par Humalis : les données du serveur « ${enCommentaire(serveur.nom)} ».
import type { Schema } from './humalis/verifier.js';
${avecFichiers ? `
/** Un fichier reçu : son nom, son type et sa taille ; « cle » le retrouve sur le disque ou dans le seau, et ne sort jamais. */
export interface FichierRange {
  nom: string;
  type: string;
  taille: number;
  cle: string;
  /** Les pages d'une archive d'images (CBZ, EPUB) : où les lire dans le fichier ; les réponses n'en donnent que le nombre. */
  archive?: [position: number, compresse: number, taille: number, methode: number, extension: string][];
}
` : ''}
${blocs.join('\n\n')}
`;
}

/** Le rôle et les groupes viennent du compte relu : un changement compte tout de suite, sur chaque serveur. */
const COMPTE_RELU = `      const compteRelu: RequestHandler = async (req, res, next) => {
        try {
          const session = req as unknown as { user?: Record<string, unknown> };
          const compte = await usersStore.findById(String(session.user?.id));
          if (!compte) {
            res.status(401).json({ erreur: "ce compte n'existe plus" });
            return;
          }
          session.user = { ...compte, ...session.user, role: compte.role, id: String(compte.id) };
          next();
        } catch (erreur) {
          next(erreur);
        }
      };
`;

/** Dans creerServeur : les autres services du projet (appels, boîte d'envoi, messages reçus, jetons fermés). */
function codeCreationServices(serveur: ServeurRI, hybride = false): string {
  const projet = serveur.projet!;
  const gardien = projet.comptes === serveur.nom;
  const autres = projet.services.filter((n) => n !== serveur.nom);
  const droits = Object.fromEntries(serveur.routes.filter((r) => r.droitsServices?.length).map((r) => [cheminDeRoute(r), r.droitsServices!]));
  return `  // Plusieurs services : appels signés, boîte d'envoi et messages reçus (voir src/humalis/services.ts).
  stockages.humalisBoite ??= creerStockageMemoire();
  stockages.humalisRecus ??= creerStockageMemoire();${hybride && gardien ? '\n  stockages.humalisSessions ??= creerStockageMemoire();' : ''}
  // Remplis plus bas, à côté des fonctions qui complètent une fiche créée (un message reçu peut en créer une).
  const receveurs: Record<string, (corps: Record<string, unknown>, id: string) => Promise<void>> = {};
  const services: Services | undefined = reglagesServices
    ? creerServices({
        ...reglagesServices,
        envois,
        boite: stockages.humalisBoite,
        recus: stockages.humalisRecus,
        transaction: transaction as unknown as Parameters<typeof creerServices>[0]['transaction'],
        receveurs,
        autres: ${JSON.stringify(autres)},${gardien ? '' : `
        // Le service des comptes annonce chaque jeton et chaque compte fermés : ils le sont aussi ici.
        messagesHumalis: {
          'humalis:jeton-ferme': async (corps) => {
            await revocationsLocales.revoke(String(corps.jti), Number(corps.expire));
          },
          'humalis:compte-ferme': async (corps) => {
            await revocationsLocales.revokeAllForUser?.(String(corps.utilisateur), Number(corps.avant));
          },
        },`}
      })
    : undefined;
${hybride ? `  // Les jetons composites restent côté serveur : le service des comptes garde les sessions dans sa base ; les autres
  // les lisent chez lui par une requête signée.
  const sessionsDuServeur = jetonsComposites ? ${gardien ? 'magasinDeSessions(stockages.humalisSessions!)' : 'sessionsDistantes(() => services)'} : undefined;
` : ''}  // Une transition dont toutes les clés sont doubles (la sienne et celle de chaque autre service) se comporte en hybride.
  if (services && reglagesServices?.securite?.politique === 'transition' && services.toutesDoubles) console.log('Signatures entre services : toutes les clés sont doubles, la transition se comporte en hybride (HUMALIS_SECURITE_POLITIQUE=hybride peut maintenant être écrit).');
${gardien ? `  // Un jeton ou un compte fermé ici l'est aussi dans les autres services, dès que l'annonce leur arrive.
  const revocations: RevocationStore = services
    ? {
        revoke: async (jti, fin) => {
          await revocationsLocales.revoke(jti, fin);
          await services.prevenirTous('humalis:jeton-ferme', { jti, expire: fin });
        },
        isRevoked: (jti) => revocationsLocales.isRevoked(jti),
        revokeAllForUser: async (utilisateur, avant) => {
          await revocationsLocales.revokeAllForUser?.(utilisateur, avant);
          await services.prevenirTous('humalis:compte-ferme', { utilisateur, avant });
        },
        isRevokedForUser: async (utilisateur, emis) => (await revocationsLocales.isRevokedForUser?.(utilisateur, emis)) ?? false,
      }
    : revocationsLocales;
` : '  const revocations = revocationsLocales;\n'}  /** Un refus de l'autre service (400, 403, 404) devient un refus ici, avec son message ; une panne reste une panne. */
  const refusDistant = (erreur: unknown): never => {
    throw erreur instanceof RefusDuService ? new Refus(erreur.message) : erreur;
  };
  void refusDistant;
  /** Les droits des autres services, route par route (« le serveur "x" peut … »). */
  const DROITS_DES_SERVICES: Record<string, { serveur: string; actions: string[]; faire?: string }[]> = ${JSON.stringify(droits)};
  void DROITS_DES_SERVICES;
`;
}

/** scripts/cles-comptes.mjs : « npm run cles » écrit la paire de clés des jetons du projet. */
const CLES_COMPTES = `// Produit par Humalis : la paire de clés des jetons d'accès du projet (ES256, courbe P-256).
// La clé privée reste dans ce service, qui garde les comptes ; la clé publique va dans les autres services.
import { generateKeyPairSync } from 'node:crypto';
const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256', privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });
const ligne = (texte) => Buffer.from(texte).toString('base64');
console.log('# Dans le .env de ce service (ne la donne à personne) :');
console.log('HUMALIS_COMPTES_CLE_PRIVEE=' + ligne(privateKey));
console.log('');
console.log('# Dans le .env de chaque autre service du projet :');
console.log('HUMALIS_COMPTES_CLE_PUBLIQUE=' + ligne(publicKey));
`;

/** scripts/cles-comptes.mjs, jetons composites : la clé ML-DSA-65-ES256 (post-quantique et classique), en JWK. */
const CLES_COMPTES_COMPOSITES = `// Produit par Humalis : la clé des jetons d'accès du projet, composite ML-DSA-65-ES256 (post-quantique et classique,
// draft-ietf-jose-pq-composite-sigs), en JWK. Un tel jeton (environ 5 ko) reste côté serveur : le navigateur et les
// applications ne gardent qu'un identifiant de session. La clé privée reste dans ce service, qui garde les comptes.
import { generateJwtKeyPair } from '@astratra/security';
const { privateJwk, publicJwk } = generateJwtKeyPair('ML-DSA-65-ES256');
const ligne = (cle) => Buffer.from(JSON.stringify(cle)).toString('base64');
console.log('# Dans le .env de ce service (ne la donne à personne) :');
console.log('HUMALIS_COMPTES_CLE_PRIVEE=' + ligne(privateJwk));
console.log('');
console.log('# Dans le .env de chaque autre service du projet (pendant un changement de clé : devant les anciennes, séparées par une virgule) :');
console.log('HUMALIS_COMPTES_CLE_PUBLIQUE=' + ligne(publicJwk));
console.log('');
console.log('# Identifiant de cette clé (kid) : ' + publicJwk.kid);
`;

/** scripts/cle-service.mjs : « npm run cle-service » écrit les deux paires de clés avec lesquelles ce service signe ses appels. */
const cleService = (nom: string): string => `// Produit par Humalis : les clés de ce service (« ${nom.replace(/[`$\\]/g, '')} ») : ES256 (courbe P-256) et ML-DSA-65
// (post-quantique, FIPS 204). Chaque appel et chaque message porte les deux signatures (hybride), toutes deux exigées.
// Les clés privées restent dans ce service ; les clés publiques vont dans chaque autre service.
import { createHash, createPublicKey, generateKeyPairSync } from 'node:crypto';
const encodage = { privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } };
const classique = generateKeyPairSync('ec', { namedCurve: 'P-256', ...encodage });
const postQuantique = generateKeyPairSync('ml-dsa-65', encodage);
const ligne = (texte) => Buffer.from(texte).toString('base64');
const kid = (publique) => createHash('sha256').update(createPublicKey(publique).export({ type: 'spki', format: 'der' })).digest('base64url').slice(0, 16);
console.log('# Dans le .env de ce service (ne les donne à personne) :');
console.log('HUMALIS_SERVICE_CLE_PRIVEE=' + ligne(classique.privateKey) + ',' + ligne(postQuantique.privateKey));
console.log('');
console.log('# Dans le .env de chaque autre service du projet (pendant un changement de clé : devant les anciennes, séparées par une virgule) :');
console.log(${JSON.stringify(variableDuService(nom) + '_CLE=')} + ligne(classique.publicKey) + ',' + ligne(postQuantique.publicKey));
// Les identifiants des clés (« kid ») : ceux que portent les signatures, et ceux à révoquer si une clé fuit.
console.log('');
console.log('# Identifiants de ces clés (kid) : ES256 ' + kid(classique.publicKey) + ', ML-DSA-65 ' + kid(postQuantique.publicKey));
`;

/** Dans demarrer.ts : la clé des jetons (privée ici si ce service garde les comptes, publique sinon) et le secret des services. */
function codeSecretsServices(serveur: ServeurRI, parDefaut: PolitiqueParDefaut = { politique: 'hybride' }, hybride = false): string {
  const projet = serveur.projet!;
  const gardien = projet.comptes === serveur.nom;
  return `/**
 * Une clé lue dans le .env : le texte PEM (les retours à la ligne écrits \\n), ou ce texte en base64 sur une ligne.
 * \`npm run cles\` dans le service des comptes écrit les deux lignes à recopier.
 */
function cleDuService(nom: string, genre: 'privee' | 'publique', valeur?: string, rang = 0, avecMlDsa = false): string {
  const brute = (valeur ?? process.env[nom])?.trim();
  if (!brute) arreter(nom + ' manque (voir .env.exemple : ' + (genre === 'privee' ? 'npm run cles' : 'la clé publique donnée par npm run cles dans le service des comptes') + ').');
  const pem = brute.includes('-----BEGIN') ? brute.replace(/\\\\n/g, '\\n') : Buffer.from(brute, 'base64').toString('utf8');
  try {
    const cle = genre === 'privee' ? createPrivateKey(pem) : createPublicKey(pem);
    const ec = cle.asymmetricKeyType === 'ec' && cle.asymmetricKeyDetails?.namedCurve === 'prime256v1';
    if (!ec && !(avecMlDsa && cle.asymmetricKeyType === 'ml-dsa-65')) throw new Error(avecMlDsa ? 'une clé EC P-256 (ES256) ou ML-DSA-65 est attendue' : 'une clé EC P-256 est attendue');
  } catch (erreur) {
    arreter(nom + (rang ? ' (clé n° ' + (rang + 1) + ')' : '') + " n'est pas une clé " + (genre === 'privee' ? 'privée' : 'publique') + ' lisible : ' + (erreur instanceof Error ? erreur.message : String(erreur)));
  }
  return pem;
}
${hybride ? `/** Une clé des jetons en JWK composite (ML-DSA-65-ES256), en base64 ou telle quelle ; undefined pour une clé PEM. */
function jwkDesJetons(brute: string, privee: boolean): Record<string, unknown> | undefined {
  const texte = brute.startsWith('{') ? brute : Buffer.from(brute, 'base64').toString('utf8');
  if (!texte.trimStart().startsWith('{')) return undefined;
  let cle: Record<string, unknown>;
  try {
    cle = JSON.parse(texte) as Record<string, unknown>;
  } catch {
    arreter("La clé des jetons (HUMALIS_COMPTES_CLE_…) n'est ni une clé PEM ni un JWK lisible : « npm run cles » dans le service des comptes en donne une.");
  }
  if (cle.kty !== 'AKP' || cle.alg !== 'ML-DSA-65-ES256' || typeof cle.pub !== 'string' || typeof cle.kid !== 'string' || (privee ? typeof cle.priv !== 'string' : 'priv' in cle)) {
    arreter('La clé des jetons (HUMALIS_COMPTES_CLE_…) doit être un JWK ML-DSA-65-ES256 ' + (privee ? 'privé' : 'public') + ' avec son kid : « npm run cles » dans le service des comptes.');
  }
  return cle;
}
` : ''}${gardien ? `const jwtSecret = process.env.JWT_SECRET ?? '';
if (jwtSecret.length < 32) {
  arreter('JWT_SECRET doit contenir au moins 32 caractères au hasard (voir .env.exemple).');
}
${hybride ? `// Ce service garde les comptes du projet : il signe les jetons d'accès avec sa clé privée, composite ML-DSA-65-ES256
// (« npm run cles », un JWK), ou ES256 (une clé PEM d'avant le post-quantique : le type de la clé décide).
const brutDesJetons = (process.env.HUMALIS_COMPTES_CLE_PRIVEE ?? '').trim();
const jwkPriveDesJetons = jwkDesJetons(brutDesJetons, true);
const cleDesJetons: string | undefined = jwkPriveDesJetons ? undefined : cleDuService('HUMALIS_COMPTES_CLE_PRIVEE', 'privee');
// Pendant un changement de clé : les anciennes clés publiques, encore acceptées (séparées par une virgule).
const anciennesClesDesJetons = (process.env.HUMALIS_COMPTES_CLE_PUBLIQUE ?? '').split(',').map((cle) => cle.trim()).filter(Boolean);` : `// Ce service garde les comptes du projet : il signe les jetons d'accès avec sa clé privée (ES256).
const cleDesJetons = cleDuService('HUMALIS_COMPTES_CLE_PRIVEE', 'privee');`}` : hybride ? `// Ce service prend ses comptes chez le serveur « ${projet.comptes.replace(/[\\'\`$]/g, '')} » : il vérifie ses jetons avec les clés publiques
// (un JWK composite ML-DSA-65-ES256, ou une clé PEM ES256 d'avant ; plusieurs pendant un changement de clé), sans pouvoir en fabriquer.
const anciennesClesDesJetons = (process.env.HUMALIS_COMPTES_CLE_PUBLIQUE ?? '').split(',').map((cle) => cle.trim()).filter(Boolean);
if (!anciennesClesDesJetons.length) cleDuService('HUMALIS_COMPTES_CLE_PUBLIQUE', 'publique');
const jwkPriveDesJetons = undefined;
const cleDesJetons: string | undefined = anciennesClesDesJetons.every((cle) => !jwkDesJetons(cle, false)) ? cleDuService('HUMALIS_COMPTES_CLE_PUBLIQUE', 'publique', anciennesClesDesJetons[0]) : undefined;` : `// Ce service prend ses comptes chez le serveur « ${projet.comptes.replace(/[\\'\`$]/g, '')} » : il vérifie ses jetons avec la clé publique, sans pouvoir en fabriquer.
const cleDesJetons = cleDuService('HUMALIS_COMPTES_CLE_PUBLIQUE', 'publique');
const jwtSecret = cleDesJetons;`}${hybride ? `
/**
 * Les jetons composites (C4 du plan post-quantique) : la clé de signature (JWK), le jeu des clés publiques (le « kid »
 * choisit ; une ancienne clé ES256 reste lue pendant un changement), les clés révoquées. Un tel jeton reste côté serveur.
 */
const jeuDesJetons = ([
  ...(jwkPriveDesJetons ? [Object.fromEntries(Object.entries(jwkPriveDesJetons).filter(([nom]) => nom !== 'priv'))] : []),
  ...anciennesClesDesJetons.map((cle, i) => jwkDesJetons(cle, false) ?? { ...createPublicKey(cleDuService('HUMALIS_COMPTES_CLE_PUBLIQUE', 'publique', cle, i)).export({ format: 'jwk' }), alg: 'ES256', kid: idDeCle(cleDuService('HUMALIS_COMPTES_CLE_PUBLIQUE', 'publique', cle, i)) }),
] as Record<string, unknown>[]).filter((cle, i, toutes) => toutes.findIndex((autre) => autre.kid === cle.kid) === i);
const jetonsComposites = jwkPriveDesJetons || jeuDesJetons.some((cle) => cle.kty === 'AKP')
  ? {
      cle: (jwkPriveDesJetons ?? jeuDesJetons.find((cle) => cle.kty === 'AKP'))!,
      jeu: { keys: jeuDesJetons },
      algorithmes: ['ML-DSA-65-ES256', ...(jeuDesJetons.some((cle) => cle.kty === 'EC') ? ['ES256'] : [])],
    }
  : undefined;
${projet.comptes === serveur.nom ? '' : `// Un texte stable (les salons en tirent leur propre clé HS256) : la clé publique des jetons.
const jwtSecret = cleDesJetons ?? JSON.stringify(jetonsComposites!.cle);`}` : ''}
// Chaque service signe ses appels et ses messages avec sa propre clé privée ; il vérifie ceux des autres avec leur clé
// publique. « npm run cle-service » écrit la paire d'un service. Pendant un changement de clé, la variable d'un autre
// service porte ses deux clés publiques, séparées par une virgule (la nouvelle et l'ancienne).
// Hybride (post-quantique) : deux clés par service, ES256 et ML-DSA-65, séparées par une virgule.
const clesDuServiceIci = (process.env.HUMALIS_SERVICE_CLE_PRIVEE ?? '').split(',').map((cle) => cle.trim()).filter(Boolean).map((cle, i) => cleDuService('HUMALIS_SERVICE_CLE_PRIVEE', 'privee', cle, i, true));
if (!clesDuServiceIci.length) cleDuService('HUMALIS_SERVICE_CLE_PRIVEE', 'privee');
const typeDe = (pem: string) => (createPublicKey(pem).asymmetricKeyType === 'ml-dsa-65' ? 'ML-DSA-65' : 'ES256');
const avecCleMlDsa = clesDuServiceIci.some((cle) => typeDe(cle) === 'ML-DSA-65');
const clesDesServices: Record<string, string[]> = {};
for (const service of ${JSON.stringify(projet.services.filter((s) => s !== serveur.nom))}) {
  const nom = ${JSON.stringify('HUMALIS_SERVICE_')} + service.normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, '_') + '_CLE';
  const lues = (process.env[nom] ?? '').split(',').map((cle) => cle.trim()).filter(Boolean);
  if (lues.length) clesDesServices[service] = lues.map((cle, i) => cleDuService(nom, 'publique', cle, i, true));
  else console.warn(nom + " n'est pas réglée : les appels et les messages du serveur « " + service + " » seront refusés (« npm run cle-service » dans ce service donne sa clé publique).");
}
// La politique des signatures entre services : celle du .env, sinon celle choisie à la compilation (${parDefaut.politique === 'hybride' ? '« hybride » : un projet neuf' : `« transition » jusqu'au ${parDefaut.jusqua} : un projet déjà produit avant le post-quantique`}).
// « hybride » exige les deux signatures (ES256 et ML-DSA-65) ; « transition » lit encore, jusqu'à une date, l'ancien format
// et l'enveloppe classique des services dont on n'a pas la clé ML-DSA ; « classique » n'a que ES256.
const politique = (process.env.HUMALIS_SECURITE_POLITIQUE?.trim() || ${JSON.stringify(parDefaut.politique)}).toLowerCase();
if (politique !== 'classique' && politique !== 'transition' && politique !== 'hybride') arreter('HUMALIS_SECURITE_POLITIQUE vaut « hybride », « transition » ou « classique » (voir .env.exemple).');
if (politique === 'hybride' && !avecCleMlDsa) arreter("HUMALIS_SECURITE_POLITIQUE=hybride demande la clé ML-DSA-65 de ce service : « npm run cle-service » donne ses deux clés (ES256 et ML-DSA-65), à mettre dans HUMALIS_SERVICE_CLE_PRIVEE ; ou « transition » pendant une mise à jour.");
const finDeTransition = Date.parse(process.env.HUMALIS_SECURITE_TRANSITION_JUSQUA?.trim() || (process.env.HUMALIS_SECURITE_POLITIQUE?.trim() ? '' : ${JSON.stringify(parDefaut.politique === 'transition' ? parDefaut.jusqua : '')}));
if (politique === 'transition' && !Number.isFinite(finDeTransition)) arreter("HUMALIS_SECURITE_POLITIQUE=transition demande une date de fin : HUMALIS_SECURITE_TRANSITION_JUSQUA (par exemple 2027-03-01) ; après elle, l'ancien format est refusé.");
if (politique === 'transition' && finDeTransition < Date.now()) console.warn("La transition est finie (HUMALIS_SECURITE_TRANSITION_JUSQUA) : l'ancien format et l'enveloppe classique sont refusés. Donne à chaque service ses deux clés (npm run cle-service), puis HUMALIS_SECURITE_POLITIQUE=hybride.");
if (politique === 'hybride') {
  for (const [service, cles] of Object.entries(clesDesServices)) {
    if (!cles.some((cle) => typeDe(cle) === 'ML-DSA-65')) console.warn('La clé ML-DSA-65 du serveur « ' + service + " » n'est pas réglée : en hybride, ses appels et ses messages seront refusés.");
  }
}
const clesRevoquees = (process.env.HUMALIS_SECURITE_CLES_REVOQUEES ?? '').split(',').map((id) => id.trim()).filter(Boolean);
const securiteDesServices = { politique: politique as 'classique' | 'transition' | 'hybride', ...(politique === 'transition' ? { transitionJusqua: finDeTransition } : {}), revoquees: clesRevoquees };
// Jamais la même clé pour deux usages : la clé des jetons d'accès ne signe pas entre services, et inversement.
{
${hybride ? `  // Une clé composite : chacune de ses deux parties (ML-DSA-65 et ES256) compte, jamais reprise ailleurs (RFC 10073, 3.1).
  const partiesDe = (jwk: Record<string, unknown>) => {
    const pub = Buffer.from(String(jwk.pub), 'base64url');
    const point = pub.subarray(1952);
    return [
      idDeCle(createPublicKey({ key: { kty: 'AKP', alg: 'ML-DSA-65', pub: pub.subarray(0, 1952).toString('base64url') } as unknown as JsonWebKey, format: 'jwk' })),
      idDeCle(createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: point.subarray(1, 33).toString('base64url'), y: point.subarray(33).toString('base64url') }, format: 'jwk' })),
    ];
  };
  const idsDesJetons = [...(cleDesJetons ? [idDeCle(cleDesJetons)] : []), ...jeuDesJetons.filter((cle) => cle.kty === 'AKP').flatMap(partiesDe)];
  const idDesJetons = { includes: (id: string) => idsDesJetons.includes(id) };
  if (clesDuServiceIci.some((cle) => idDesJetons.includes(idDeCle(cle))) || Object.values(clesDesServices).flat().some((cle) => idDesJetons.includes(idDeCle(cle)))) {` : `  const idDesJetons = idDeCle(cleDesJetons);
  if (clesDuServiceIci.some((cle) => idDeCle(cle) === idDesJetons) || Object.values(clesDesServices).flat().some((cle) => idDeCle(cle) === idDesJetons)) {`}
    arreter("La clé des jetons d'accès (HUMALIS_COMPTES_CLE_…) sert aussi à signer entre services (HUMALIS_SERVICE_…) : jamais la même clé pour deux usages. « npm run cle-service » donne une clé propre à ce service.");
  }
  if (clesDuServiceIci.some((cle) => clesRevoquees.includes(idDeCle(cle)))) arreter('La clé de ce service (HUMALIS_SERVICE_CLE_PRIVEE) est révoquée (HUMALIS_SECURITE_CLES_REVOQUEES) : « npm run cle-service » lui en donne une nouvelle.');
}
for (const [service, adresse] of Object.entries(adressesDesServices())) {
  if (!adresse) console.warn("L'adresse du serveur « " + service + " » n'est pas réglée (" + ${JSON.stringify('HUMALIS_SERVICE_')} + service.normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, '_') + ') : ses appels et ses messages attendront.');
}`;
}

/** Dans « avant » : une requête signée par un autre service, les messages reçus, et les comptes tenus ailleurs. */
function codeAvantServices(serveur: ServeurRI, hybride = false): string {
  const projet = serveur.projet!;
  const gardien = projet.comptes === serveur.nom;
  return `
  // Une requête signée par un autre service du projet est vérifiée avant tout (signature, rejeu), puis traitée comme les autres.
  if (services) {
    avant.use(services.verifier);
    avant.post('/humalis/messages', express.json({ limit: '1mb' }), services.recevoir);
  }${hybride && gardien ? `
  // Les sessions côté serveur, lues par les autres services : seulement par une requête signée d'un service du projet,
  // par l'empreinte de l'identifiant (jamais l'identifiant) ; la réponse est le jeton chiffré, qui ne s'ouvre qu'avec lui.
  avant.get('/humalis/sessions/:cle', (req, res, next) => {
    if (!(req as unknown as { humalisService?: string }).humalisService || !sessionsDuServeur) {
      res.status(401).json({ erreur: 'réservé aux services du projet' });
      return;
    }
    sessionsDuServeur.find(String(req.params.cle)).then((ligne) => {
      if (ligne) res.json({ userId: ligne.userId, sealed: ligne.sealed, expiresAt: ligne.expiresAt });
      else res.status(404).json({ erreur: 'session inconnue' });
    }, next);
  });` : ''}${gardien ? '' : `
  // Les comptes sont tenus par le serveur « ${projet.comptes.replace(/[\\'\`$]/g, '')} » : ni connexion ni comptes ici (le coffre des clés, l'IA et les accords d'agents restent).
  avant.use('/auth', (req, res, next) => {
    if (/^\\\/+(?:cles|ia|agents\\\/+accords)(?:\\\/|$)/i.test(req.path)) next();
    else res.status(404).json({ erreur: ${JSON.stringify(`les comptes sont tenus par le serveur « ${projet.comptes} »`)} });
  });
  avant.use(['/users', '/settings'], (_req, res) => {
    res.status(404).json({ erreur: ${JSON.stringify(`les comptes sont tenus par le serveur « ${projet.comptes} »`)} });
  });`}`;
}

/**
 * Un service qui ne garde pas les comptes : le jeton, signé par le service des comptes, dit qui est la personne et son
 * rôle. Un changement de rôle compte à son prochain jeton (quinze minutes au plus) ; un jeton ou un compte fermé est
 * annoncé par le service des comptes, et refusé ici dès que l'annonce arrive.
 */
const COMPTE_RELU_DISTANT = `      const compteRelu: RequestHandler = (_req, _res, next) => next();
`;

const GARDES: Record<'tout_le_monde' | 'connecte' | 'admin', string> = {
  tout_le_monde: 'toutLeMonde',
  connecte: 'connecte',
  admin: 'seulAdmin',
};

/** Les intergiciels d'accès d'un droit : un rôle déclaré passe par acces.roles, un admin passe toujours. */
export function gardeDe(qui: QuiPeut): string {
  return qui.startsWith('role:') ? `roles(${JSON.stringify(qui.slice(5).split(','))})` : GARDES[qui as keyof typeof GARDES];
}

function decrireDroits(droits: Record<Action, QuiPeut | null>, conditions?: Record<string, unknown[]>): string {
  const qui = (q: QuiPeut | null) => (q === null ? 'personne' : q === 'tout_le_monde' ? 'tout le monde' : q === 'connecte' ? 'un utilisateur connecté' : q === 'admin' ? 'seul un admin' : `les rôles ${q.slice(5).split(',').join(', ')}`);
  return ACTIONS.map((a) => `${a} : ${droits[a] === null && conditions?.[a]?.length ? 'un utilisateur connecté, selon une condition' : qui(droits[a])}`).join(' ; ');
}

function serveurTs(serveur: ServeurRI, chemins?: Map<string, string>, montageTempsReel = '', hybride = false): string {
  const stockages = serveur.donnees.map((d) => `    ${camel(d.nom)}: Stockage;`).join('\n') + (serveur.journauxScelles ?? []).map((j) => `\n    /** « journal scelle ${enCommentaire(j.nom)} » ; par défaut, en mémoire. */\n    ${camel(j.nom)}?: MagasinScelle;`).join('') + (serveur.projet ? `\n    /** La boîte d'envoi des messages aux autres services, et les messages reçus (par défaut, en mémoire). */\n    humalisBoite?: Stockage;\n    humalisRecus?: Stockage;${hybride ? '\n    /** Les sessions côté serveur (jetons composites) : l’empreinte de l’identifiant et le jeton chiffré. */\n    humalisSessions?: Stockage;' : ''}` : '');
  const avecCheminExact = serveur.routes.some((r) => r.chemin !== undefined) || avecScelles(serveur) || Boolean(serveur.routeComptes?.chemin) || Boolean(serveur.routeMonCompte?.chemin) || Boolean(serveur.requetesLibres?.length);
  const routesOrdonnees = avecCheminExact
    ? [...serveur.routes].sort((a, b) => {
        const segA = cheminDeRoute(a).split('/').filter(Boolean);
        const segB = cheminDeRoute(b).split('/').filter(Boolean);
        if (segB.length !== segA.length) return segB.length - segA.length;
        const fixesA = segA.filter((s) => !s.startsWith(':')).length;
        const fixesB = segB.filter((s) => !s.startsWith(':')).length;
        return fixesB - fixesA;
      })
    : serveur.routes;
  const routes = routesOrdonnees
    .map((route) => {
      const donnee = camel(route.donnee);
      const schema = `SCHEMA_${simplifier(route.donnee).toUpperCase()}`;
      const variable = `route${pascal(route.adresse)}`;
      const donneeRoute = serveur.donnees.find((d) => d.nom === route.donnee)!;
      const separee = estSeparee(donneeRoute, route);
      const cheminRoute = cheminDeRoute(route);
      const paramsChemin = parametresDuChemin(route.chemin);
      const paramGroupe: ParamGroupe | undefined =
        donneeRoute.par && donneeRoute.par !== 'compte'
          ? (() => {
              const p = paramsChemin.find((x) => simplifier(x) === simplifier(donneeRoute.par!));
              return p ? { param: p, champ: camel(donneeRoute.par!), donnee: route.donnee } : undefined;
            })()
          : undefined;
      const paramsChamps = paramsChemin
        .filter((p) => !paramGroupe || p !== paramGroupe.param)
        .flatMap((p) => {
          const ch = donneeRoute.champs.find((c) => simplifier(c.nom) === simplifier(p));
          return ch ? [{ param: p, champ: camel(ch.nom) }] : [];
        });
      const champsOrdre = donneeRoute.champs.map((c) => camel(c.nom));
      const champCreation = donneeRoute.membres === 'groupe' ? donneeRoute.champs.find((c) => c.regle?.genre === 'depart' && c.regle.valeur.genre === 'maintenant')?.nom : undefined;
      const msgLecture = route.enveloppe?.message;
      const msgModif = route.enveloppe?.messageModification ?? route.enveloppe?.message;
      const formaterFiche = (expr: string, msg?: { fr: string; en?: string }) => {
        const env = route.enveloppe;
        if (!env || (!env.avecRole && !msg)) {
          return env?.fiche ? `{ ${JSON.stringify(env.fiche)}: ${expr} }` : expr;
        }
        const rendu = env.avecRole
          ? `ordonnerFiche(f, ${JSON.stringify(champsOrdre)}, roleDansLeGroupe(req, f, separation${variable}))`
          : 'f';
        if (msg) {
          return `((f) => { const rendue = ${rendu}; return { ${JSON.stringify(env.fiche!)}: rendue, message: rendreMessage(req, ${JSON.stringify(msg)}, rendue) }; })(${expr})`;
        }
        return env.fiche
          ? `((f) => ({ ${JSON.stringify(env.fiche)}: ${rendu} }))(${expr})`
          : `((f) => ${rendu})(${expr})`;
      };
      const envelopperListe = (expr: string) => {
        const items = route.enveloppe?.avecRole
          ? `(${expr}).map((f) => ordonnerFiche(f, ${JSON.stringify(champsOrdre)}, roleDansLeGroupe(req, f, separation${variable})))`
          : expr;
        return route.enveloppe ? `{ ${JSON.stringify(route.enveloppe.liste)}: ${items} }` : items;
      };
      const envelopperFiche = (expr: string) => formaterFiche(expr, msgLecture);
      const envelopperModif = (expr: string) => formaterFiche(expr, msgModif);
      const verifParamsChamps = (nomFiche: string) =>
        paramsChamps.length
          ? `          if (${paramsChamps.map((pc) => `String(${nomFiche}[${JSON.stringify(pc.champ)}] ?? '') !== String(req.params[${JSON.stringify(pc.param)}] ?? '')`).join(' || ')}) {
            sansCache(res).status(404).json({ erreur: introuvable('${route.donnee}') });
            return;
          }
`
          : '';
      // Une règle avec « si » regarde qui est connecté : la porte s'ouvre aux comptes, la fiche décide ensuite.
      // « le serveur "x" peut lire produit » sur une action fermée aux personnes : seul ce service passe.
      const pourServices = (a: Action) => (route.droitsServices ?? []).some((d) => d.actions.includes(a));
      const garde = (a: Action) => (route.droits[a] === null ? (conditionsDe(route, a).length ? '...acces.connecte' : pourServices(a) ? '...acces.seulServices' : 'refuse') : `...acces.${conditionsDe(route, a).length && route.droits[a] !== 'tout_le_monde' ? 'connecte' : gardeDe(route.droits[a]!)}`);
      const gardeLireUne = route.droits.lireUn
        ? `...acces.${conditionsDe(route, 'lire').length && route.droits.lireUn !== 'tout_le_monde' ? 'connecte' : gardeDe(route.droits.lireUn)}`
        : garde('lire');
      const actionLireUne = route.droits.lireUn && conditionsDe(route, 'lire').length > 0 ? 'lireUn' : 'lire';
      const csrf = (a: Action) => (route.droits[a] === null && !conditionsDe(route, a).length && !pourServices(a) ? '' : ', csrfMiddleware');
      const voir = (a: Action | 'lireUn') => (separee ? codeFicheVisible(variable, donnee, route.donnee, a, donneeRoute.par, paramGroupe, donneeRoute.membres !== undefined) : '');
      const voirUne = () => voir(actionLireUne);
      // Ce que tout le monde peut lire se garde un peu (navigateur, relais) ; une lecture réservée, jamais.
      const cache = route.droits.lire === 'tout_le_monde' ? 'lecturePublique' : 'lecturePrivee';
      // « en cache pendant … » : après la garde des droits ; une copie par compte quand la réponse dépend de la personne.
      const parPersonne = separee || conditionsDe(route, 'lire').length > 0 || route.droits.lire === null;
      // « fichier : fichier » : chaque réponse montre l'adresse du fichier, jamais sa clé ; une lecture en cache garde déjà cette forme.
      const fichier = champFichier(donneeRoute);
      const champDuFichier = fichier ? camel(fichier.nom) : '';
      const presente = fichier && route.cache !== undefined ? `, presenter${variable}` : '';
      const enCache = route.cache !== undefined ? `, cacheHumalis.lecture(${JSON.stringify(route.donnee)}, ${route.cache}, ${parPersonne ? 'personneDuCache' : 'undefined'})${presente}` : '';
      // Une liste ne garde que les paramètres qu'elle comprend : ses champs, « limite » et « depuis ».
      const parametresListe = [...donneeRoute.champs.map((c) => camel(c.nom)), 'limite', 'depuis'];
      const enCacheListe = route.cache !== undefined ? `, cacheHumalis.lecture(${JSON.stringify(route.donnee)}, ${route.cache}, ${parPersonne ? 'personneDuCache' : 'undefined'}, ${JSON.stringify(parametresListe)})${presente}` : '';
      const gardesLectureUne = route.droits.lireUn ? `lecturePrivee, ${gardeLireUne}` : `${cache}, ${garde('lire')}`;
      // GET /:id/<champ> : le fichier, à qui peut lire la fiche (même séparation), avec les plages.
      const routeDuFichier = fichier
        ? `      ${variable}.get('/:id/${champDuFichier}', ${gardesLectureUne}, async (req, res, next) => {
        try {
${voirUne()}          const trouve = ${separee ? 'visible' : `await stockages.${donnee}.trouver(String(req.params.id))`};
          if (!trouve) {
            sansCache(res).status(404).json({ erreur: introuvable('${route.donnee}') });
            return;
          }
${verifParamsChamps('trouve')}          await servirFichier(req, res, rangement, trouve.${champDuFichier});
        } catch (erreur) {
          sansCache(res);
          next(erreur);
        }
      });
      // GET /:id/<champ>/pages/:numero : une page d'une archive d'images (CBZ, EPUB), avec les mêmes droits.
      ${variable}.get('/:id/${champDuFichier}/pages/:numero', ${gardesLectureUne}, async (req, res, next) => {
        try {
${voirUne()}          const trouve = ${separee ? 'visible' : `await stockages.${donnee}.trouver(String(req.params.id))`};
          if (!trouve) {
            sansCache(res).status(404).json({ erreur: introuvable('${route.donnee}') });
            return;
          }
${verifParamsChamps('trouve')}          await servirPage(res, rangement, trouve.${champDuFichier}, String(req.params.numero));
        } catch (erreur) {
          sansCache(res);
          next(erreur);
        }
      });
`
        : '';
      // Une écriture réussie vide, avant de répondre, les copies des données qu'elle change.
      const videes = [...new Set([route.donnee, ...(route.creations ?? []).map((c) => c.donnee)])].filter((d) => donneesEnCache(serveur).has(d));
      return `      // « ${enCommentaire(route.adresse)} » (ligne ${ligneLocale(route.ligne)}) — ${enCommentaire(decrireDroits(route.droits))}.
      const ${variable} = express.Router(${paramsChemin.length ? '{ mergeParams: true }' : ''});
${paramsChemin.length ? `      ${variable}.use(verifierMorceauxAdresse);\n` : ''}${fichier ? `      const presenter${variable} = presenterFichiers('${cheminRoute}', '${champDuFichier}');
      ${variable}.use(presenter${variable});
` : ''}${clesAnnoncees(serveur, route).length ? `      ${variable}.use(direct.apres(${JSON.stringify(clesAnnoncees(serveur, route))}));
` : ''}${videes.length ? `      ${variable}.use(cacheHumalis.ecriture(${JSON.stringify(videes)}));
` : ''}${separee ? constantesSeparation(variable, donneeRoute, route) : ''}${route.synchronisee ? codeSynchroRoute(route, donneeRoute, variable, garde, separee ? codePortee(variable, 'lire', paramGroupe) : '') : ''}${codeResumes(route, variable, separee, enCache, paramGroupe, donneeRoute.membres ? serveur.rolesDans!.groupe : undefined)}${route.direct ? routeDirect(variable, garde('lire'), route.donnee, separee ? { separation: `separation${variable}`, regles: `regles${variable}.lire` } : undefined) : ''}      ${variable}.get('/', ${cache}, ${garde('lire')}${enCacheListe}, async (req, res, next) => {
        try {
${separee ? codePortee(variable, 'lire', paramGroupe) : ''}          // « ?produit=… » : seulement ce qui est demandé, pas toute la liste.
          const filtres = lireFiltres(${schema}, req.query as Record<string, unknown>);
${paramsChamps.length ? `          if (filtres) { ${paramsChamps.map((pc) => `filtres.egal[${JSON.stringify(pc.champ)}] = String(req.params[${JSON.stringify(pc.param)}] ?? '');`).join(' ')} }\n` : ''}          res.json(${envelopperListe(`filtres ? await ${separee ? `listerDans(stockages.${donnee}, filtres, portee${champCreation ? `, ${JSON.stringify(camel(champCreation))}` : ''})` : `stockages.${donnee}.lister(filtres)`} : []`)});
        } catch (erreur) {
          sansCache(res);
          next(erreur);
        }
      });
${donneesSens(serveur).some((d) => d.nom === route.donnee) ? routeProches(variable, route.donnee, garde('lire'), separee ? codePortee(variable, 'lire', paramGroupe) : '', Boolean(separee)) : ''}      ${variable}.get('/:id', ${route.droits.lireUn ? `lecturePrivee, ${gardeLireUne}` : `${cache}, ${garde('lire')}${enCache}`}, async (req, res, next) => {
        try {
${voirUne()}          const trouve = ${separee ? 'visible' : `await stockages.${donnee}.trouver(String(req.params.id))`};
${paramsChamps.length ? `          if (!trouve) { sansCache(res).status(404).json({ erreur: introuvable('${route.donnee}') }); return; }\n${verifParamsChamps('trouve')}          res.json(${envelopperFiche('trouve')});\n` : `          if (trouve) res.json(${envelopperFiche('trouve')});
          else sansCache(res).status(404).json({ erreur: introuvable('${route.donnee}') });`}
        } catch (erreur) {
          sansCache(res);
          next(erreur);
        }
      });
${routeDuFichier}${route.bon ? routeBon(variable, route, gardeLireUne, schema, donnee, separee, voirUne(), verifParamsChamps('trouve')) : ''}      ${variable}.post('/', ${garde('creer')}${csrf('creer')}${route.verificationHumaine ? ', verificationHumaine' : ''}${fichier ? `, recevoirFichier({ regle: ${regleFichier(fichier)}, schema: ${schema}, rangement, pareFeu: pareFeuDesFormulaires, malForme: texteMalForme })` : ''}, async (req, res, next) => {
        try {
${codeCreation(serveur, route, donneeRoute, schema, [route.envois?.length ? codeEnvois(serveur, route) : '', codeNotificationsCreation(route)].filter(Boolean).join('\n'), separee && donneeRoute.membres !== 'groupe' ? variable : undefined, [donneeRoute.membres === 'groupe' ? codePremierMembre(serveur, aCompleter(serveur.donnees.find((d) => d.nom === serveur.rolesDans!.selon)!), pascal) : '', codeApresEcriture(serveur, route, route.apresCreation, 'cree', donneeRoute.par)].filter(Boolean).join('\n'), avecAnnonces(serveur), paramGroupe, paramsChamps, cleDEcriture(route, route.apresCreation))}
        } catch (erreur) {
${route.apresCreation || donneeRoute.membres === 'groupe' ? "          if (erreur instanceof Refus) { res.status(erreur.statut).json({ erreur: erreur.message }); return; }\n" : ''}          next(erreur);
        }
      });
      ${variable}.patch('/:id', ${garde('modifier')}${csrf('modifier')}, async (req, res, next) => {
        try {
${voir('modifier')}${paramsChamps.length ? `          const cible = ${separee ? 'visible' : `await stockages.${donnee}.trouver(String(req.params.id))`};
          if (!cible) { res.status(404).json({ erreur: introuvable('${route.donnee}') }); return; }
${verifParamsChamps('cible')}` : ''}          const envoi = verifierEnvoi(${schema}, ${route.enveloppe?.avecRole ? 'sansRoleEnvoye(req.body)' : 'req.body'}, false${reglesEnvoi(donneeRoute, route, true)});
          if ('erreur' in envoi) {
            res.status(400).json({ erreur: envoi.erreur });
            return;
          }
${route.apresModification ? `          if (Object.keys(envoi.valeur).length === 0) {
            res.status(400).json({ erreur: ${JSON.stringify(refusModificationVide(donneeRoute))} });
            return;
          }
` : ''}${codePlafondsModification(donneeRoute, serveur)}${codeEcritureModification(donneeRoute, route, avecLogique(serveur), serveur, route.apresModification ? { corps: codeApresEcriture(serveur, route, route.apresModification, 'modifiee', donneeRoute.par), annonce: avecAnnonces(serveur), cle: cleDEcriture(route, route.apresModification) } : undefined)}
          if (modifie) res.json(${envelopperModif('modifie')});
          else res.status(404).json({ erreur: introuvable('${route.donnee}') });
        } catch (erreur) {
${route.apresModification ? "          if (erreur instanceof Refus) { res.status(erreur.statut).json({ erreur: erreur.message }); return; }\n" : ''}          next(erreur);
        }
      });
      ${variable}.delete('/:id', ${garde('supprimer')}${csrf('supprimer')}, async (req, res, next) => {
        try {
${voir('supprimer')}${paramsChamps.length ? `          const cible = ${separee ? 'visible' : `await stockages.${donnee}.trouver(String(req.params.id))`};
          if (!cible) { res.status(404).json({ erreur: introuvable('${route.donnee}') }); return; }
${verifParamsChamps('cible')}` : ''}${fichier ? `          // La fiche partie, son fichier part aussi (sur le disque ou dans le seau).
          const avecFichier = ${separee ? 'visible' : `await stockages.${donnee}.trouver(String(req.params.id))`};
          if (await stockages.${donnee}.supprimer(String(req.params.id))) {
            await effacerFichier(rangement, avecFichier?.${champDuFichier});
            res.status(204).end();
          }` : `          if (await stockages.${donnee}.supprimer(String(req.params.id))) res.status(204).end();`}
          else res.status(404).json({ erreur: introuvable('${route.donnee}') });
        } catch (erreur) {
          next(erreur);
        }
      });
${codePaiements(route, variable, gardeLireUne, voirUne(), separee, donnee, verifParamsChamps('fiche'))}${codeDocuments(serveur, route, variable, gardeLireUne, separee, voirUne(), verifParamsChamps)}${codeActions(serveur, route, variable, paramGroupe)}      app.use('${cheminRoute}', ${variable});`;
    })
    .join('\n\n');
  const schemas = [...new Set(serveur.routes.map((r) => `SCHEMA_${simplifier(r.donnee).toUpperCase()}`))].join(', ');
  const google = avecEtapeApresFournisseur(serveur, avecInscriptionParFournisseur(serveur, (serveur.connexionGoogle ? ROUTE_GOOGLE : '') + (serveur.connexionApple ? ROUTE_APPLE : ''))) + routeMotDePasse(serveur, Boolean(serveur.projet && hybride && serveur.projet.comptes === serveur.nom));
  const boutique = JSON.stringify(serveur.nom);
  const fidelite = serveur.fidelite ? routeFidelite(serveur.fidelite) : '';
  const avecBon = serveur.routes.some((r) => r.bon);
  const comptes = avecComptes(serveur);
  const envoisDansRoutes = serveur.routes.some((r) => r.envois?.length);

  return `// Produit par Humalis : le serveur « ${enCommentaire(serveur.nom)} », assemblé avec les packs Astratra.
import { createSaasApp, ${comptes ? 'createMemoryPasswordResetStore, type PasswordResetStore, ' : ''}type UsersStore } from '@astratra/saas-kit';
import { ${[...(serveur.connexionGoogle ? ['createGoogleIdTokenVerifier'] : []), ...(serveur.connexionApple ? ['createAppleIdTokenVerifier'] : []), ...(serveur.connexionGoogle || serveur.connexionApple ? ['IdTokenError'] : []), ...(serveur.invitations || serveur.inscriptionLibre || avecMcpServeur(serveur) ? ['createApiLimiter'] : []), ].map((n) => n + ', ').join('')}createMemoryRevocationStore, type RevocationStore, createLoginLimiter, hashPassword, isStrongPassword, verifyPasswordHash, WAF_PATTERNS } from '@astratra/security';
import { AsyncLocalStorage } from 'node:async_hooks';
import express, { type RequestHandler, type Response } from 'express';
import { cacheHumalis } from './humalis/cache.js';
${avecVerificationHumaine(serveur) ? "import { annoncerVerificationHumaine, verificationHumaine } from './humalis/verification.js';\n" : ''}${avecFichiers(serveur) ? "import { effacerFichier, presenterFichiers, rangementDeLEnvironnement, recevoirFichier, servirFichier, servirPage, type Rangement } from './humalis/fichiers.js';\n" : ''}${avecTranscription(serveur) ? "import { creerTranscription } from './humalis/transcription.js';\n" : ''}${utiliseVision(serveur) ? `import { ${NOMS_VISION_JS.join(', ')} } from './humalis/vision.js';\n` : ''}${montageTempsReel ? IMPORT_TEMPS_REEL : ''}${avecWebsockets(serveur) ? IMPORT_WEBSOCKETS : ''}${serveur.salons?.length ? IMPORT_SALONS : ''}import { erreurDuJournal, journaliserErreur, noterHumalis } from './humalis/lignes.js';
${serveur.captureErreurs ? "import { brancherErreursProcessus, rapporterErreur } from './humalis/capture-erreurs.js';\n" : ''}${serveur.documentationApi ? "import { DESCRIPTION_API, PAGE_DOCUMENTATION } from './humalis/documentation.js';\n" : ''}${avecJournal(serveur) ? `import { journalHumalis, nommerJournalHumalis, reglerJournalHumalis, requeteJournal } from './humalis/journal.js';\n\n// « journal … » : le nom du service dans chaque ligne${serveur.journal ? ', et le seuil ou le format écrits sous « serveur … : »' : ''}.\nnommerJournalHumalis(${JSON.stringify(serveur.nom)});\n${serveur.journal ? `reglerJournalHumalis({ ${[serveur.journal.seuil ? `seuil: ${JSON.stringify(serveur.journal.seuil)}` : '', serveur.journal.json ? 'json: true' : ''].filter(Boolean).join(', ')} });\n` : ''}` : ''}${serveur.relaisErreurs ? "import { relaisErreurs } from './humalis/relais-erreurs.js';\n" : ''}
${avecAnnonces(serveur) ? "import { direct } from './humalis/direct.js';\n" : ''}import { ${schemas} } from './donnees.js';${avecCache(serveur) ? `

// Le cache suit les annonces : une écriture faite ici (action, tâche) le vide partout, une annonce reçue le vide ici.
direct.suivre(cacheHumalis.annonceLocale, cacheHumalis.annonceDistante);
cacheHumalis.relierAnnonces(direct.annonce);
/** Ce qui sépare les copies d'une lecture qui dépend de la personne : son compte, ou le service qui appelle. */
const personneDuCache = (req: unknown): string => {
  const moi = (req as { user?: Record<string, unknown> }).user;
  const service = (req as { humalisService?: unknown }).humalisService;
  if (!moi) return service === undefined ? '' : 'service:' + String(service);
  // Son compte, son rôle et ses groupes : un changement de rôle ou de boutique donne une autre copie.
  const stable = Object.entries(moi).filter(([nom]) => !['iat', 'exp', 'nbf', 'jti', 'sid'].includes(nom)).sort(([a], [b]) => (a < b ? -1 : 1));
  return JSON.stringify(stable);
};` : ''}
import type { Coffre } from './humalis/coffre.js';
${comptes ? "import { creerComptes, refuserMotDePasseFaible, sansLesRetires } from './humalis/comptes.js';\n" : ''}${avecEmails(serveur) ? `import { creerEmails, ${envoisDansRoutes ? 'enTexte, ' : ''}type Emails } from './humalis/emails.js';\n` : ''}import { compresser, jsonDUnSeulEnvoi } from './humalis/compresser.js';
import { creerEnvoisMemoire, creerUnSeulEnvoi, type MagasinEnvois } from './humalis/envois.js';${avecScelles(serveur) ? "\nimport { creerScelleMemoire, inscrire, lireScelle, type JournalScelle, type MagasinScelle } from './humalis/journal-scelle.js';" : ''}${avecFileAttente(serveur) ? "\nimport { creerFileAttenteMemoire, demarrerFileAttente, type MagasinFileAttente } from './humalis/file-attente.js';" : ''}${avecSynchro(serveur) ? "\nimport { creerJournalMemoire, creerSynchro, type JournalSynchro } from './humalis/synchro.js';" : ''}${avecSecurite(serveur) ? "\nimport { creerMagasinSecuriteMemoire, creerSecurite, oublierCompte, type MagasinSecurite } from './humalis/securite.js';" : ''}${serveur.codeMotDePasse ? "\nimport { RefusProtection } from './humalis/protection.js';" : ''}${avecPaiements(serveur) ? "\nimport { creerPaiements, type SurPaiement } from './humalis/paiements.js';" : ''}${avecSens(serveur) ? "\nimport { creerSens, magasinSensMemoire, type MagasinSens } from './humalis/sens.js';" : ''}${serveur.experiences?.length ? "\nimport { creerExperiencesMemoire, routesExperiences, type MagasinExperiences } from './humalis/experiences.js';" : ''}${avecIa(serveur) ? `\nimport { compterMemoire${avecRouteIa(serveur) ? ', creerIa' : ''}${serveur.iaServeur ? ', creerOutilsIa' : ''}, type Compter } from './humalis/ia.js';` : ''}${avecAgents(serveur) ? "\nimport type { ApprovalStore } from '@astratra/agent';\nimport { creerAgents, type MagasinConversations, type TourSimule, type VerrouTours } from './humalis/agents.js';" : avecAccordsMcp(serveur) ? "\nimport type { ApprovalStore } from '@astratra/agent';" : ''}${avecMcp(serveur) ? `\nimport { ${[avecAccordsOutilsMcp(serveur) ? 'appelerOutilMcpAccorde' : '', avecMcpClient(serveur) ? 'chargerOutilsMcp' : '', avecMcpServeur(serveur) ? 'creerServeurMcp' : ''].filter(Boolean).join(', ')} } from './humalis/mcp.js';` : ''}${avecMcpServeur(serveur) ? "\nimport type { OAuthStore, RateLimitStore } from '@astratra/security';" : ''}${avecNotifications(serveur) ? `\nimport { creerNotifications, sessionsAvecAppareils${!envoisDansRoutes && !avecLogique(serveur) && serveur.routes.some((r) => r.notifications?.length) ? ', enTexte' : ''} } from './humalis/notifications.js';` : ''}${serveur.documents?.length ? "\nimport { creerDocument } from './humalis/document.js';" : ''}${avecBon ? "\nimport { creerBon } from './humalis/bon.js';" : ''}${serveur.fidelite ? "\nimport { carteDeFidelite } from './humalis/fidelite.js';" : ''}
${employe(serveur, i => i.type === 'archive') ? "import { lireArchiveHumalis, lireFichierArchiveHumalis } from './humalis/archives-programme.mjs';\n" : ''}${lisDesTableaux(serveur) ? `import { ${NOMS_TABLEAUX_SERVEUR.join(', ')} } from './humalis/tableaux.mjs';\n` : ''}${utiliseOptim(serveur) ? `import { ${NOMS_OPTIM_SERVEUR.join(', ')} } from './humalis/optim.mjs';\n` : ''}${utiliseSymbolique(serveur) ? `import { ${NOMS_SYMBOLIQUE_SERVEUR.join(', ')} } from './humalis/symbolique.mjs';\n` : ''}${avecApiExterne(serveur) ? "import { lireApiExterne, listeApiExterne, champApiExterne" + (employe(serveur, (i) => i.type === 'requeteExterne' && i.depuis !== undefined) ? ', nommerApiExterne' : '') + " } from './humalis/api-externe.js';\n" : ''}${avecLogique(serveur) ? `import { ${['Refus', 'agreger', 'resumer', ...(envoisDansRoutes ? [] : ['enTexte']), 'estVide', 'contient', 'garderLimites', ...VALEURS_SERVEUR, 'noter', 'nouveauTravail', 'recommencer', 'terminer', 'transactionMemoire', ...(serveur.taches?.length ? ['lancerTaches', 'type Reclamer'] : []), 'type Transaction'].join(', ')} } from './humalis/logique.js';\n` : ''}import { creerRenouvellement, reglagesDeSession, renouvellementEnCookie, type ReglagesSession } from './humalis/sessions.js';
import { ${avecNotifications(serveur) || serveur.projet ? 'creerStockageMemoire, ' : ''}${serveur.fidelite ? 'sansSeparateurs, ' : ''}type Stockage } from './humalis/stockage.js';${serveur.projet ? "\nimport { creerServices, droitDuService, idDeCle, noterRecu, RefusDuService, type Services" + (hybride ? ', magasinDeSessions, sessionsDistantes' : '') + " } from './humalis/services.js';" : ''}
${compteRelu(serveur) ? (serveur.routes.some((r) => estSeparee(serveur.donnees.find((d) => d.nom === r.donnee)!, r)) ? `import { dansPortee, groupeACreer, listerDans, moiDe, porteeDe, REFUS_FICHES, ${avecAgents(serveur) || avecMcpServeur(serveur) ? 'type Moi, ' : ''}type RegleAcces, type Separation } from './humalis/${serveur.rolesDans ? 'membres' : 'separation'}.js';\n${serveur.rolesDans ? `import { creerMembreAvec, dansLeGroupe, garderLesMembres${serveur.routes.some((r) => r.enveloppe?.avecRole) ? ', roleDansLeGroupe' : ''} } from './humalis/membres.js';\n` : ''}` : avecAgents(serveur) || avecMcpServeur(serveur) ? "import type { Moi } from './humalis/separation.js';\n" : '') : ''}${avecModuleRefus(serveur) ? `import { ${[...(avecRefusPersonnalises(serveur) ? ['contientOctetNul', 'formaterRefus'] : []), ...(serveur.routes.some((r) => r.enveloppe?.avecRole) ? ['ordonnerFiche', 'sansRoleEnvoye'] : []), ...(serveur.routes.some((r) => r.enveloppe?.message || r.enveloppe?.messageCreation || r.enveloppe?.messageModification) ? ['rendreMessage'] : [])].join(', ')} } from './humalis/refus.js';\n` : ''}import { lireFiltres, ${nomsVerifier(serveur).map((n) => n + ', ').join('')}texteMalForme, verifierEnvoi } from './humalis/verifier.js';

${constanteScelles(serveur)}export interface OptionsDuServeur {
  /** Le secret des sessions (au moins 32 caractères). */
  jwtSecret: string;
  usersStore: UsersStore;
  stockages: {
${stockages}
  };
  /** Copie en lecture (DATABASE_URL_LECTURE) : une personne qui vient d'écrire relit la base principale. */
  stockagesLecture?: Partial<OptionsDuServeur['stockages']>;${serveur.connexionGoogle ? '\n  /** L\'ID client OAuth de Google (« connexion google »), relu à chaque demande ; sans lui, la connexion avec Google est fermée. */\n  googleClientId?: string | (() => string | undefined);\n  /** L\'ID client de type iOS, pour l\'application Apple. */\n  googleClientIdApple?: () => string | undefined;\n  /** Le client Google « application de bureau » (Mac et Windows), et son secret : il reste ici, l\'application ne le reçoit pas. */\n  googleBureau?: () => { id?: string; secret?: string };' : ''}${serveur.connexionApple ? '\n  /** Les identifiants Apple (« connexion apple »), relus à chaque demande. */\n  identifiantsApple?: () => { application?: string; site?: string };' : ''}
${avecLogique(serveur) ? `  /** Comment écrire tout ou rien ; par défaut, en mémoire. */
  transaction?: Transaction<OptionsDuServeur['stockages']>;
` : ''}${serveur.taches?.length ? `  /** Donné par demarrer.ts : sans lui, aucune tâche ne tourne. */
  reclamerTache?: Reclamer;
` : ''}${avecFileAttente(serveur) ? `  /** La file d'attente persistante en base ; par défaut, en mémoire. */
  fileAttente?: MagasinFileAttente;
  baseDelaiFileAttenteMs?: number;
` : ''}${serveur.experiences?.length ? `  /** Les mesures des expériences ; par défaut, en mémoire. */
  magasinExperiences?: MagasinExperiences;
` : ''}${avecIa(serveur) ? `  /** Le compteur des questions à l'IA ; par défaut, en mémoire. */
  compterIa?: Compter;
` : ''}${avecAgents(serveur) ? `  /** Les conversations et journaux des agents ; par défaut, en mémoire. */
  magasinConversations?: MagasinConversations;
  /** Les accords en attente des agents ; par défaut, en mémoire. */
  magasinAccords?: ApprovalStore;
  /** Pour les essais : une IA simulée sans service réseau. */
  iaSimulee?: TourSimule;
  /** Un tour d'agent à la fois par conversation, sur tous les exemplaires (Redis ou PostgreSQL) ; par défaut, en mémoire. */
  verrouTours?: VerrouTours;
` : avecAccordsMcp(serveur) ? `  /** Les accords en attente des outils MCP ; par défaut, en mémoire. */
  magasinAccords?: ApprovalStore;
` : ''}${avecMcpServeur(serveur) ? `  /** Les autorisations OAuth des agents extérieurs (route MCP) ; par défaut, en mémoire. */
  magasinOAuth?: OAuthStore;
` : ''}${avecSens(serveur) ? `  /** Les plongements de la recherche par le sens ; par défaut, en mémoire. */
  magasinSens?: MagasinSens;
` : ''}${avecNotifications(serveur) ? `  /** Les appareils inscrits ; par défaut, en mémoire. */
  appareils?: Stockage;
` : ''}${avecSynchro(serveur) ? `  /** Le journal de la synchronisation ; par défaut, en mémoire. */
  journalSynchro?: JournalSynchro;
` : ''}${avecSecurite(serveur) ? `  /** Les clés d'accès et les secrets du code à six chiffres ; par défaut, en mémoire. */
  magasinSecurite?: MagasinSecurite;
  /** L'horloge du code à six chiffres (les tests la règlent). */
  horlogeSecurite?: () => number;
` : ''}  /** Les envois déjà faits (en-tête X-Humalis-Envoi) ; par défaut, en mémoire. */
  envois?: MagasinEnvois;
  /** La durée de la session et où garder ses renouvellements ; par défaut, HUMALIS_SESSION et HUMALIS_SESSION_MAX, en mémoire. */
  session?: ReglagesSession;
  /** Les jetons fermés avant leur fin (déconnexion, compte retiré) ; par défaut, en mémoire. */
  revocations?: RevocationStore;
  /** Ce que GET /sante vérifie (la base répond, le serveur ne s'arrête pas) ; par défaut, toujours prêt. */
  sante?: () => Promise<boolean>;${avecEmails(serveur) ? `
  /** Les e-mails ; par défaut, SMTP vers le serveur d'envoi du .env (HUMALIS_EMAILS_HOTE, HUMALIS_EMAILS_PORT, HUMALIS_EMAILS_EXPEDITEUR). */
  emails?: Emails;` : ''}${comptes ? `
  /** Les empreintes des liens envoyés par e-mail ; par défaut, en mémoire. */
  jetons?: PasswordResetStore;` : ''}
${serveur.projet ? `
  /** Les autres services du projet : la clé privée de ce service, la clé publique de chacun des autres, leurs adresses. */
  services?: { clePrivee: string | string[]; clesPubliques: Record<string, string | string[] | undefined>; securite?: { politique: 'classique' | 'transition' | 'hybride'; transitionJusqua?: number; revoquees?: string[] }; adresses?: Record<string, string | undefined>; horloge?: () => number };
  /** La clé des jetons d'accès (ES256) : privée dans le service des comptes, publique ailleurs ; sans elle, jwtSecret (HS256). */
  cleDesJetons?: string;${hybride ? `
  /** Les jetons composites ML-DSA-65-ES256 : la clé (JWK), le jeu des clés publiques, les clés révoquées. Ils restent côté serveur. */
  jetonsComposites?: { cle: Record<string, unknown>; jeu: { keys: Record<string, unknown>[] }; algorithmes: string[]; revoquees: string[] };` : ''}` : ''}
  /** Le coffre des clés de service, si ENCRYPTION_KEY est réglée. */
  coffre?: Coffre | null;${avecFichiers(serveur) ? `
  /** Où ranger les fichiers des données ; par défaut, HUMALIS_STOCKAGE (un dossier, donnees/fichiers sans réglage). */
  rangement?: Rangement;` : ''}
}

const introuvable = (donnee: string) => \`aucun « \${donnee} » avec cet identifiant\`;${avecBon ? `

/** Le nom écrit en tête de chaque bon : celui du serveur, tel qu'il est écrit dans le programme. */
const BOUTIQUE = ${boutique};` : ''}

/** Une action sans règle est refusée à tout le monde : la porte est fermée par défaut. */
const refuse: RequestHandler = (_req, res) => {
  res.status(403).json({ erreur: "cette action n'est permise à personne" });
};${avecCheminExact ? `

const MORCEAU_BRUT_PIEGE = /(?:%2f|%5c|%00|%0d|%0a|%2e%2e|\\0|(?:^|\\/)\\.\\.(?:\\/|$))/i;
const MORCEAU_DECODE_PIEGE = /(?:[\\/\\\\\\0\\x00-\\x1f\\x7f]|\\.\\.)/;
const verifierMorceauxAdresse: RequestHandler = (req, res, next) => {
  const brut = (req.originalUrl ?? req.url ?? '').split('?')[0] ?? '';
  if (MORCEAU_BRUT_PIEGE.test(brut)) {
    res.status(400).json({ erreur: "l'adresse de la requête contient un morceau invalide" });
    return;
  }
  for (const valeur of Object.values(req.params ?? {})) {
    const texte = String(valeur ?? '');
    if (texte === '.' || texte === '..' || MORCEAU_DECODE_PIEGE.test(texte)) {
      res.status(400).json({ erreur: "un morceau de l'adresse est invalide" });
      return;
    }
  }
  next();
};` : ''}

/**
 * Une lecture que tout le monde peut faire : le navigateur (ou un relais) la
 * garde 30 secondes, puis la ressert encore 5 minutes le temps de la relire
 * en arrière-plan. L'ETag d'Express rend la relecture légère (304). Une
 * réponse qui pose un cookie (le premier jeton CSRF du visiteur) n'est gardée
 * que par son navigateur : un relais ne doit jamais donner ce cookie à un autre.
 */
const lecturePublique: RequestHandler = (_req, res, next) => {
  const cookie = res.getHeader('Set-Cookie') !== undefined;
  res.set('Cache-Control', \`\${cookie ? 'private' : 'public'}, max-age=30, stale-while-revalidate=300\`);
  next();
};

/** Une lecture réservée (connecté, admin) ou refusée : jamais gardée, ni partagée. */
const lecturePrivee: RequestHandler = (_req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
};

/**
 * Le pare-feu du pack lit d'un seul tenant l'adresse, ses paramètres et le corps de la requête. Ici :
 * - les mots de passe ne sont pas lus : hachés, jamais interprétés, ils peuvent contenir « -- » ou « /* » ;
 * - un refus dit en français ce qui est refusé, et dans quel champ ;
 * - HUMALIS_PARE_FEU=adresses : les motifs qui ne visent qu'un texte affiché ou exécuté tel quel (balise de
 *   script, « javascript: », « \${…} », « ../../../ », « eval( ») ne lisent plus le corps. Les pages affichent
 *   toujours un texte comme un texte : un cours d'informatique ou un forum technique peut alors les enregistrer.
 *   Les injections SQL restent refusées partout, et l'adresse reste lue en entier.
 */
const dernierRefus = { erreur: '' };
/** La réponse d'un refus : le pack l'envoie telle quelle, elle se lit au moment de l'envoi. */
const REFUS_DU_PARE_FEU = { toJSON: () => ({ erreur: dernierRefus.erreur }) };

/** Sépare ce que le pack lit d'un seul tenant : l'adresse et ses paramètres (une valeur JSON) d'un côté, le corps de l'autre. */
export function partagerCibles(cibles: string): { adresse: string; corps: string } {
  const debut = cibles.indexOf(' ');
  if (debut < 0) return { adresse: cibles, corps: '' };
  let i = debut + 1;
  let profondeur = 0;
  let chaine = false;
  for (; i < cibles.length; i++) {
    const c = cibles[i];
    if (chaine) {
      if (c === '\\\\') i++;
      else if (c === '"') chaine = false;
    } else if (c === '"') chaine = true;
    else if (c === '{' || c === '[') profondeur++;
    else if ((c === '}' || c === ']') && --profondeur === 0) {
      i++;
      break;
    }
  }
  return { adresse: cibles.slice(0, i), corps: cibles.slice(i + 1) };
}

/** Ce qui a été reconnu, sans déborder sur la suite du JSON : vingt-quatre caractères au plus. */
const extrait = (trouve: string) => trouve.split('"')[0]!.slice(0, 24);

/** Les motifs lisent tous la même requête l'un après l'autre : elle n'est préparée qu'une fois (sans les mots de passe, coupée en deux). */
let derniereRequete: string | undefined;
let derniereLecture: { adresse: string; corps: string } = { adresse: '', corps: '' };
function lire(cibles: string): { adresse: string; corps: string } {
  if (cibles !== derniereRequete) {
    const lisible = cibles.replace(/"(password|actuel|nouveau)":"(?:[^"\\\\\\\\]|\\\\\\\\.)*"/g, '""');
    derniereLecture = partagerCibles(lisible);
    // Une requête avec un mot de passe n'est pas gardée en mémoire jusqu'à la suivante : elle sera relue.
    derniereRequete = lisible === cibles ? cibles : undefined;
  }
  return derniereLecture;
}

${TROUVER_CODE}
export class MotifDuPareFeu extends RegExp {
  /** Le même motif sans « g » : il lit depuis le début à chaque fois. */
  private readonly seul: RegExp;
  /**
   * Un motif du pack, interrogé par sa propre lecture (en un seul passage), ou une suite de motifs d'ici.
   * « affichage » : ce motif ne vise qu'un texte affiché ou exécuté tel quel ; « corpsLibre » : HUMALIS_PARE_FEU=adresses.
   */
  constructor(private readonly motif: RegExp | readonly RegExp[], private readonly affichage = false, private readonly corpsLibre = false) {
    const premier = motif instanceof RegExp ? motif : motif[0]!;
    super(premier.source, premier.flags);
    this.seul = new RegExp(premier.source, premier.flags.replace('g', ''));
  }

  /** Le texte reconnu, ou null. Le coût suit la longueur du texte : tout ceci se lit avant la connexion. */
  private trouver(texte: string): string | null {
    const { motif } = this;
    if (!(motif instanceof RegExp)) return trouverSuite(texte, motif) ?? (texte.includes('/*') ? trouverSuite(sansCommentaires(texte), motif) : null);
    motif.lastIndex = 0;
    return motif.test(texte) ? (this.seul.exec(texte)?.[0] ?? '') : null;
  }

  override test(cibles: string): boolean {
    const { adresse, corps } = lire(cibles);
    const dansLAdresse = this.trouver(adresse);
    if (dansLAdresse !== null) {
      dernierRefus.erreur = 'cette adresse est refusée par sécurité : elle contient « ' + extrait(dansLAdresse) + ' »';
      return true;
    }
    if (this.affichage && this.corpsLibre) return false;
    const dansLeCorps = this.trouver(corps);
    if (dansLeCorps === null) return false;
    // Le champ en cause, pour que la personne sache quoi changer.
    let champ: string | undefined;
    try {
      const envoi: unknown = JSON.parse(corps);
      if (envoi !== null && typeof envoi === 'object') champ = Object.entries(envoi).find(([cle, valeur]) => this.trouver(JSON.stringify({ [cle]: valeur })) !== null)?.[0];
    } catch {
      // Un corps qui n'est pas du JSON : le refus reste, sans nom de champ.
    }
    dernierRefus.erreur = (champ === undefined ? 'cet envoi' : 'le champ « ' + champ + ' »') + ' contient « ' + extrait(dansLeCorps) + ' », que le serveur refuse par sécurité';
    return true;
  }
}

/**
 * Les motifs SQL, plus étroits que celui du pack : « Please select a size from the list » passe,
 * « ' UNION SELECT … », « '; DROP TABLE … » et « 1 UNION SELECT … » restent refusés (src/cibles/serveur/pare-feu.ts du compilateur).
 */
const MOTIFS_SQL: RegExp[][] = ${MOTIFS_SQL_CODE};

/** Une erreur ou un « introuvable » ne se garde pas, même sur une route publique. */
const sansCache = (res: Response) => res.set('Cache-Control', 'no-store');

${serveur.routeMonCompte?.supprimer ? codeEffacerLesDonnees(serveur) : ''}/**
 * La connexion (/auth/login), les sessions, les rôles, le CSRF, les
 * limites et les en-têtes de sécurité viennent de createSaasApp. Les
 * routes des données s'ajoutent par extendRoutes, avec les gardes du pack.
 */
export function creerServeur({ ${avecSynchro(serveur) ? 'journalSynchro = creerJournalMemoire(), ' : ''}${avecSecurite(serveur) ? 'magasinSecurite = creerMagasinSecuriteMemoire(), horlogeSecurite = Date.now, ' : ''}envois = creerEnvoisMemoire(), ${avecFileAttente(serveur) ? 'fileAttente = creerFileAttenteMemoire(), baseDelaiFileAttenteMs = 1000, ' : ''}jwtSecret, usersStore${comptes ? ': tousLesComptes' : ''}, stockages, stockagesLecture${avecLogique(serveur) ? ', transaction = transactionMemoire(stockages)' : ''}${serveur.taches?.length ? ', reclamerTache' : ''}${avecNotifications(serveur) ? ', appareils = creerStockageMemoire()' : ''}${avecIa(serveur) ? ', compterIa = compterMemoire()' : ''}${serveur.experiences?.length ? ', magasinExperiences = creerExperiencesMemoire()' : ''}${avecAgents(serveur) ? ', magasinConversations, magasinAccords, iaSimulee, verrouTours' : avecAccordsMcp(serveur) ? ', magasinAccords' : ''}${avecMcpServeur(serveur) ? ', magasinOAuth' : ''}${avecSens(serveur) ? ', magasinSens' : ''}${serveur.connexionGoogle ? ', googleClientId, googleClientIdApple = () => undefined, googleBureau = () => ({})' : ''}${serveur.connexionApple ? ', identifiantsApple = () => ({})' : ''}, session = reglagesDeSession(process.env), coffre${avecEmails(serveur) ? `, emails = creerEmails({ nom: ${boutique} })` : ''}${comptes ? ', jetons = createMemoryPasswordResetStore()' : ''}${serveur.projet ? ', revocations: revocationsLocales = createMemoryRevocationStore(), services: reglagesServices, cleDesJetons' + (hybride ? ', jetonsComposites' : '') : ', revocations = createMemoryRevocationStore()'}, sante = async () => true${avecFichiers(serveur) ? ', rangement = rangementDeLEnvironnement()' : ''} }: OptionsDuServeur) {
${avecAgents(serveur) ? "  let demanderAgentHumalis: (agent: string, question: string | Array<{ t: string } | { d: string }>) => Promise<string> = async () => '';\n" : ''}${avecMcpServeur(serveur) ? '  let monterMcp: ((cible: express.Application) => void) | undefined;\n' : ''}${avecSens(serveur) ? codeSens(serveur, avecLogique(serveur)) : ''}${(serveur.journauxScelles ?? []).map((j) => `  stockages.${camel(j.nom)} ??= creerScelleMemoire();\n`).join('')}  const ecritsRecemment = new Map<string, number>();
  const forcerPrincipal = new AsyncLocalStorage<boolean>();
  if (stockagesLecture) {
    const avecLecture = (principal: Stockage, lecture?: Stockage): Stockage => {
      if (!lecture) return principal;
      return {
        lister: (f) => (forcerPrincipal.getStore() ? principal.lister(f) : lecture.lister(f)),
        trouver: (id, e) => (e || forcerPrincipal.getStore() ? principal.trouver(id, e) : lecture.trouver(id, false)),
        creer: (v) => principal.creer(v),
        modifier: (id, v) => principal.modifier(id, v),
        supprimer: (id) => principal.supprimer(id),
        ...(principal.instantane ? { instantane: () => principal.instantane!() } : {}),
      };
    };
    const copie = { ...stockages } as ${avecScelles(serveur) ? 'unknown as ' : ''}Record<string, Stockage>;
    for (const [nom, lect] of Object.entries(stockagesLecture)) {
      if (copie[nom] && lect) copie[nom] = avecLecture(copie[nom], lect as Stockage);
    }
    stockages = copie as ${avecScelles(serveur) ? 'unknown as ' : ''}OptionsDuServeur['stockages'];
  }
${(() => {
  const avecSecrets = serveur.donnees.filter((d) => d.champs.some((c) => c.enSecret));
  if (avecSecrets.length === 0) return '';
  const carte = Object.fromEntries(avecSecrets.map((d) => [camel(d.nom), d.champs.filter((c) => c.enSecret).map((c) => camel(c.nom))]));
  return `  const CHAMPS_SECRETS: Record<string, readonly string[]> = ${JSON.stringify(carte)};
  const chiffrerFiche = (valeurs: Record<string, unknown>, champs: readonly string[]): Record<string, unknown> => {
    if (!coffre) throw Object.assign(new Error("le coffre des secrets n'est pas ouvert sur ce serveur (ENCRYPTION_KEY)"), { statusCode: 503 });
    const copie = { ...valeurs };
    for (const c of champs) {
      if (Object.hasOwn(copie, c) && copie[c] !== undefined && copie[c] !== null) {
        copie[c] = coffre.chiffre.encrypt(JSON.stringify(copie[c]));
      }
    }
    return copie;
  };
  const dechiffrerFiche = <T extends Record<string, unknown> | null>(fiche: T, champs: readonly string[]): T => {
    if (!fiche) return fiche;
    if (!coffre) throw Object.assign(new Error("le coffre des secrets n'est pas ouvert sur ce serveur (ENCRYPTION_KEY)"), { statusCode: 503 });
    const copie = { ...fiche } as Record<string, unknown>;
    for (const c of champs) {
      const v = copie[c];
      if (typeof v === 'string') copie[c] = JSON.parse(coffre.chiffre.decrypt(v));
    }
    return copie as T;
  };
  const envelopperStockage = (base: Stockage, champs: readonly string[]): Stockage => ({
    async lister(f) { return (await base.lister(f)).map((x) => dechiffrerFiche(x, champs)); },
    async trouver(id, e) { return dechiffrerFiche(await base.trouver(id, e), champs); },
    async creer(v) { return dechiffrerFiche(await base.creer(chiffrerFiche(v, champs)), champs); },
    async modifier(id, v) { return dechiffrerFiche(await base.modifier(id, chiffrerFiche(v, champs)), champs); },
    supprimer: (id) => base.supprimer(id),
    ...(base.instantane ? { instantane: () => base.instantane!() } : {}),
  });
  const envelopperStockages = (entree: OptionsDuServeur['stockages']): OptionsDuServeur['stockages'] => {
    const sortie = { ...entree } as ${avecScelles(serveur) ? 'unknown as ' : ''}Record<string, Stockage>;
    for (const [nom, champs] of Object.entries(CHAMPS_SECRETS)) {
      if (sortie[nom]) sortie[nom] = envelopperStockage(sortie[nom], champs);
    }
    return sortie as ${avecScelles(serveur) ? 'unknown as ' : ''}OptionsDuServeur['stockages'];
  };
  stockages = envelopperStockages(stockages);${avecLogique(serveur) ? '\n  const transactionBase = transaction;\n  transaction = (corps, cle) => transactionBase((s) => corps(envelopperStockages(s)), cle);' : ''}\n`;
})()}
${serveur.projet ? codeCreationServices(serveur, hybride) : ''}${serveur.rolesDans ? codeGardeDesMembres(serveur) : ''}
${serveur.captureErreurs ? '  brancherErreursProcessus();\n' : ''}
  const renouvellement = creerRenouvellement(${avecNotifications(serveur) ? '{ ...session, magasin: sessionsAvecAppareils(session.magasin, appareils) }' : 'session'});
  // Le pare-feu : « strict » (par défaut) lit aussi les textes envoyés ; « adresses » ne lit que l'adresse pour les motifs d'affichage.
  // Vide (le .env.exemple copié tel quel) : le réglage par défaut, sans avertissement.
  const reglagePareFeu = (process.env.HUMALIS_PARE_FEU?.trim() || 'strict').toLowerCase();
  if (reglagePareFeu !== 'strict' && reglagePareFeu !== 'adresses') console.warn('HUMALIS_PARE_FEU vaut « ' + reglagePareFeu + ' » : seuls « strict » et « adresses » sont connus ; le pare-feu reste strict.');
  const corpsLibre = reglagePareFeu === 'adresses';
  const motifsDuPareFeu: RegExp[] = [
    ...WAF_PATTERNS.filter((motif) => !motif.source.includes('--') && !motif.source.includes('${MOTIF_SQL_DU_PACK}')).map((motif) => new MotifDuPareFeu(motif, !motif.source.includes('(or|and)'), corpsLibre)),
    ...MOTIFS_SQL.map((suite) => new MotifDuPareFeu(suite)),
  ];${avecFichiers(serveur) ? `
  // Un formulaire de fichier n'est pas lu par le pare-feu du pack (il ne lit que le JSON) : ses champs repassent par les mêmes motifs.
  const pareFeuDesFormulaires = (chemin: string, requete: unknown, champs: Record<string, unknown>): string | undefined => {
    const cibles = [chemin, JSON.stringify(requete ?? {}), JSON.stringify(champs)].join(' ');
    for (const motif of motifsDuPareFeu) {
      motif.lastIndex = 0;
      if (motif.test(cibles)) return dernierRefus.erreur || 'cet envoi est refusé par sécurité';
    }
    return undefined;
  };` : ''}
${comptes ? codeCreationComptes(serveur, chemins).replace('usersStore,', 'usersStore: tousLesComptes,') + '  // Pour les packs, un compte retiré n\'existe plus.\n  const usersStore = sansLesRetires(tousLesComptes);\n' : ''}${envoisDansRoutes || employe(serveur, (i) => i.type === 'email' && i.a.genre === 'admins') ? `  const adressesDesAdmins = async () => (await usersStore.list({ role: 'admin', limit: 100 })).map((compte) => String(compte.email)).filter(Boolean);\n` : ''}${avecNotifications(serveur) ? '  const notifications = creerNotifications({ usersStore, appareils });\n' : ''}${outilsIaServeur(serveur)}${outilsTranscription(serveur)}${avecFileAttente(serveur) ? codeGestionnairesFileAttente(serveur) : ''}${avecPaiements(serveur) ? `  let surPaiement: SurPaiement<ReturnType<typeof nouveauTravail>, OptionsDuServeur['stockages']> = {};
  const paiements = creerPaiements({
${serveur.captureErreurs ? `    // Un paiement reçu mais non enregistré part aussi à « quand une erreur arrive », pour que quelqu'un le voie.
    surErreur: (erreur) => void rapporterErreur(erreur, '/paiements/webhook'),` : ''}
    surConfirme: async (donnee, id, champ, montant) => {
      const travail = nouveauTravail();
      await transaction((s) => {
        recommencer(travail);
        return surPaiement[donnee]?.(travail, s, id, champ, montant) ?? Promise.resolve();
      });
      terminer(travail${avecAnnonces(serveur) ? ', direct.annonce' : ''});
    },
  });
` : ''}${avecSynchro(serveur) ? codeCreationSynchro(serveur) : ''}${avecSecurite(serveur) ? codeCreationSecurite(serveur).replace('jwtSecret,', 'jwtSecret,\n    horloge: horlogeSecurite,') : ''}  ${avecWebsockets(serveur) ? '// Donné par le montage des websockets (dans extendRoutes) : les demandes « Upgrade » y passent.\n  let brancherWebsockets: ((serveurHttp: ServeurHttpWs, application: unknown) => void) | undefined;\n  ' : ''}// L'empreinte d'un mot de passe tiré au hasard, calculée une fois : elle sert à comparer quand le compte n'a pas de
  // mot de passe à lui (voir verifyPassword).
  let empreinteFactice: Promise<string> | undefined;
  const empreinteSansCompte = () => (empreinteFactice ??= hashPassword(globalThis.crypto.randomUUID() + globalThis.crypto.randomUUID()));
  // Le journal de sécurité (refus 401, 403, 429) : le premier refus d'une adresse, sur un chemin, s'écrit tout de suite ;
  // les suivants sont comptés, puis résumés en une ligne chaque minute. Une attaque ne remplit ni le journal ni la mémoire.
  const refusDeSecurite = new Map<string, { status: unknown; method: unknown; path: unknown; ip: unknown; nombre: number }>();
  let refusNonSuivis = 0;
  let resumeDeSecurite: ReturnType<typeof setInterval> | undefined;
  const ecrireSecurite = (evenement: string, details: object) => console.warn(\`\${new Date().toISOString()} [astratra-security-audit] WARN: \${evenement} \${JSON.stringify(details)}\`);
  const journalDeSecurite = (_evenement: string, evenement: object) => {
    const details = evenement as Record<string, unknown>;
    const cle = \`\${String(details.status)} \${String(details.ip ?? '?')} \${String(details.method)} \${String(details.path)}\`;
    const deja = refusDeSecurite.get(cle);
    if (deja) deja.nombre++;
    else if (refusDeSecurite.size >= 10_000) refusNonSuivis++;
    else {
      refusDeSecurite.set(cle, { status: details.status, method: details.method, path: details.path, ip: details.ip, nombre: 0 });
      ecrireSecurite('security_event', details);
    }
    resumeDeSecurite ??= setInterval(() => {
      for (const refus of refusDeSecurite.values()) if (refus.nombre > 0) ecrireSecurite('security_event_repeated', { status: refus.status, method: refus.method, path: refus.path, ip: refus.ip, count: refus.nombre, windowSeconds: 60 });
      if (refusNonSuivis > 0) ecrireSecurite('security_event_untracked', { count: refusNonSuivis, windowSeconds: 60 });
      refusDeSecurite.clear();
      refusNonSuivis = 0;
      clearInterval(resumeDeSecurite);
      resumeDeSecurite = undefined;
    }, 60_000);
    resumeDeSecurite.unref?.();
  };
${avecMcpServeur(serveur) ? `  // « Se déconnecter partout » (route du pack des comptes), un compte supprimé ou retiré : ses agents autorisés (OAuth)
  // perdent aussi leur accès. Branché dès que le serveur MCP existe (plus bas) ; un changement de rôle ne les retire pas.
  let retirerAutorisationsOAuth: (id: string) => Promise<void> = async () => {};
  const revocationsDesSessions: RevocationStore = {
    revoke: (jti, fin) => revocations.revoke(jti, fin),
    isRevoked: (jti) => revocations.isRevoked(jti),
    revokeAllForUser: async (utilisateur, avant) => {
      await revocations.revokeAllForUser?.(utilisateur, avant);
      await retirerAutorisationsOAuth(String(utilisateur));
    },
    isRevokedForUser: async (utilisateur, emis) => (await revocations.isRevokedForUser?.(utilisateur, emis)) ?? false,
  };
` : ''}  const serveur = createSaasApp({
    jwtSecret${serveur.projet && hybride ? `: jetonsComposites ? (jetonsComposites.cle as unknown as import('@astratra/security').Jwk) : cleDesJetons ?? jwtSecret,
    // Jetons composites ML-DSA-65-ES256 (post-quantiques et classiques) : vérifiés par le jeu des clés publiques (le
    // « kid » choisit), et gardés côté serveur ; le cookie et le « token » rendu ne portent qu'un identifiant de session.
    ...(jetonsComposites
      ? { jwtAlgorithms: jetonsComposites.algorithmes, jwtVerificationKeys: jetonsComposites.jeu as unknown as import('@astratra/security').JwkSet, jwtRevokedKeyIds: jetonsComposites.revoquees, serverSessions: { store: sessionsDuServeur! } }
      : cleDesJetons ? { jwtAlgorithms: ['ES256'], jwtKeyId: idDeCle(cleDesJetons) } : {}),` : serveur.projet ? ": cleDesJetons ?? jwtSecret,\n    // Plusieurs services : le service des comptes signe les jetons avec sa clé privée, les autres les vérifient avec la publique.\n    ...(cleDesJetons ? { jwtAlgorithms: ['ES256'] } : {})," : ','}${serveur.projet && !hybride ? `
    // « kid » dans chaque jeton d'accès : l'empreinte de la clé publique qui le vérifie (écrit par @astratra/saas-kit
    // à partir de sa version 2.2.0 ; ignoré avant).
    ...(cleDesJetons ? { jwtKeyId: idDeCle(cleDesJetons) } : {}),` : ''}
    // Le pare-feu du pack, sans son motif des commentaires SQL : le stockage passe par des requêtes paramétrées,
    // et « avenue #12 » ou « appeler -- après 18h » sont de vrais textes. Son motif « select … from » est remplacé
    // par MOTIFS_SQL : une phrase anglaise passe, une injection non. Les autres motifs restent.
    // HUMALIS_PARE_FEU=adresses : les textes du corps ne sont plus lus pour les motifs d'affichage (voir MotifDuPareFeu).
    waf: {
      message: REFUS_DU_PARE_FEU as unknown as Record<string, unknown>,
      patterns: motifsDuPareFeu,
    },
    securityAudit: { log: journalDeSecurite },
    // Le résumé des comptes du pack (GET /dashboard/summary : leur nombre, par rôle) : aucun programme ne le demande,
    // la route n'est pas montée. (Lu à partir de @astratra/saas-kit 2.3.0, qui la réserve de toute façon aux admins.)
    dashboard: false,
    // Les limites par adresse : un établissement entier peut sortir par une seule adresse.
${serveur.projet ? `    // Une requête signée par un autre service du projet ne compte pas dans les limites : elle vient d'une seule adresse.
    apiRateLimit: {
      ...(process.env.HUMALIS_LIMITE_API ? { max: Number(process.env.HUMALIS_LIMITE_API) } : {}),
      store: cacheHumalis.limites('api'),
      // Seule une requête signée par un autre service passe ; une requête de la machine compte (un relais local en est une).
      skip: (req: { ip?: string }) => Boolean((req as unknown as { humalisService?: string }).humalisService),
    },` : `    // Avec HUMALIS_CACHE_ADRESSE, les limites se comptent dans Redis : les mêmes pour tous les exemplaires.
    apiRateLimit: {
      ...(process.env.HUMALIS_LIMITE_API ? { max: Number(process.env.HUMALIS_LIMITE_API) } : {}),
      store: cacheHumalis.limites('api'),
    },`}
    loginRateLimit: {
      ...(process.env.HUMALIS_LIMITE_CONNEXION ? { max: Number(process.env.HUMALIS_LIMITE_CONNEXION) } : {}),
      store: cacheHumalis.limites('connexion'),
    },
    // Derrière un relais (nginx) : son nombre, pour que les limites comptent chaque visiteur et non le relais.
    ...(process.env.HUMALIS_RELAIS ? { trustProxy: Number(process.env.HUMALIS_RELAIS) } : {}),
    // Un jeton d'accès court, renouvelé tant que la personne revient : voir src/humalis/sessions.ts.
    jwtExpiresIn: session.jeton,${avecTablesExistantes(serveur) ? `
    ...(process.env.HUMALIS_JWT_EMETTEUR?.trim() ? { jwtIssuer: process.env.HUMALIS_JWT_EMETTEUR.trim() } : {}),
    ...(process.env.HUMALIS_JWT_AUDIENCE?.trim() ? { jwtAudience: process.env.HUMALIS_JWT_AUDIENCE.trim() } : {}),` : ''}
    refreshTokens: { enabled: true, service: renouvellement },
    usersStore,
    roles: { adminRoles: ['admin'], ownerRoles: ['admin'] },
    // Un compte invité, ou une inscription pas encore confirmée, n'ouvre aucune session par mot de passe. Une empreinte
    // est calculée dans tous les cas (celle d'un mot de passe que personne ne connaît, pour un compte qui n'en a pas ou
    // qui attend) : le temps d'un refus ne dit pas si le compte est ouvert, invité ou en attente de confirmation.
    verifyPassword: async (utilisateur, motDePasse) => {
${avecTablesExistantes(serveur) ? `      const empreinte = utilisateur.passwordHash;
      const ouvert = typeof empreinte === 'string' && empreinte !== '' && (utilisateur as { invitation?: unknown }).invitation !== true && (utilisateur as { emailVerifie?: unknown }).emailVerifie !== false;
      const juste = await verifyPasswordHash(motDePasse, ouvert ? empreinte : await empreinteSansCompte());` : `      const ouvert = typeof utilisateur.passwordHash === 'string' && (utilisateur as { invitation?: unknown }).invitation !== true;
      const juste = await verifyPasswordHash(motDePasse, ouvert ? (utilisateur.passwordHash as string) : await empreinteSansCompte());`}
      return ouvert && juste${serveur.doubleAuthentification ? `
        // « double authentification » : la route de connexion du pack n'ouvre jamais, par le seul mot de passe, la session
        // d'un compte qui a le code, quelle que soit la façon dont la requête est écrite. La garde placée devant
        // /auth/login donne l'étape du code ; la session s'ouvre par /auth/double/verifier.
        && !(await securite.aLeCode(String(utilisateur.id)))` : ''};
    },
    notify: async () => {},
    // Un jeton fermé (déconnexion, compte retiré) le reste sur tous les exemplaires du serveur, et après un redémarrage.
    revocationStore: ${avecMcpServeur(serveur) ? 'revocationsDesSessions' : 'revocations'},${comptes ? `
    // Le mot de passe oublié et la consommation d'un lien (invitation comprise) : les routes du pack, jeton haché et usage unique.
    hashPassword,
    passwordReset: { send: comptes.envoyerLienOublie, store: jetons },` : ''}
    extendRoutes: (app, contexte) => {
      // Les gardes du pack, telles quelles.
${serveur.projet ? `      const authDuPack = contexte.authMiddleware as unknown as RequestHandler;
      // Un autre service du projet, sans personne connectée : seulement ce que « le serveur "x" peut … » lui donne ici.
      const authMiddleware: RequestHandler = (req, res, next) => {
        const r = req as unknown as { humalisService?: string; humalisSansPersonne?: boolean; user?: Record<string, unknown> };
        if (!r.humalisSansPersonne) {
          authDuPack(req, res, next);
          return;
        }
        if (!droitDuService(DROITS_DES_SERVICES[req.baseUrl], r.humalisService!, req.method, req.path)) {
          res.status(403).json({ erreur: 'le serveur « ' + r.humalisService + ' » n\\'a pas ce droit ici' });
          return;
        }
        r.user = { id: 'service:' + r.humalisService, role: 'admin', email: '' };
        next();
      };` : '      const authMiddleware = contexte.authMiddleware as unknown as RequestHandler;'}
      const authorizeAdmin = contexte.authorizeAdmin as unknown as RequestHandler;
      const authorizeRoles = contexte.authorizeRoles as unknown as (...roles: string[]) => RequestHandler;
      const csrfMiddleware = contexte.csrfMiddleware as unknown as RequestHandler;
      const issueSession = (contexte as unknown as { issueSession: (res: unknown, compte: unknown) => Promise<object> }).issueSession;
      // Un demi-caractère Unicode, seul, est refusé à l'entrée : MySQL le refuserait (erreur 500), d'autres bases l'écriraient autrement.
      app.use((req: express.Request, res: express.Response, next: express.NextFunction) => {
        if (texteMalForme(req.body)${avecRefusPersonnalises(serveur) ? ' || contientOctetNul(req.body)' : ''}) {
${avecRefusPersonnalises(serveur) ? "          res.locals.humalisChamps = 'caracteres';\n" : ''}          res.status(400).json({ erreur: 'un texte envoyé est mal formé (un caractère Unicode coupé en deux)' });
          return;
        }
        next();
      });
${avecJournal(serveur) ? "      // « journal … » : chaque ligne écrite pendant une requête porte son numéro.\n      app.use((req: express.Request, _res: express.Response, next: express.NextFunction) => requeteJournal.run(String((req as { requestId?: string }).requestId ?? ''), next));\n" : ''}${compteRelu(serveur) ? (() => {
  const base = serveur.projet && serveur.projet.comptes !== serveur.nom ? COMPTE_RELU_DISTANT : serveur.projet ? COMPTE_RELU.replace('        try {\n', "        try {\n          // Un autre service du projet, sans personne : il n'a pas de compte à relire.\n          if (String((req as unknown as { user?: Record<string, unknown> }).user?.id ?? '').startsWith('service:')) {\n            next();\n            return;\n          }\n") : COMPTE_RELU;
  return base;
})() : ''}      const unSeulEnvoi = creerUnSeulEnvoi(envois);
      const acces = {
        toutLeMonde: [unSeulEnvoi] as RequestHandler[],
        connecte: [authMiddleware${compteRelu(serveur) ? ', compteRelu' : ''}, unSeulEnvoi],
        seulAdmin: [authMiddleware${compteRelu(serveur) ? ', compteRelu' : ''}, authorizeAdmin, unSeulEnvoi],
        // « seul directeur peut … » : le rôle vient de la session, vérifié par le pack de sécurité. Un admin passe toujours.
        roles: (permis: string[]): RequestHandler[] => [authMiddleware${compteRelu(serveur) ? ', compteRelu' : ''}, ${serveur.rolesDans ? 'membreAvec(permis)' : "authorizeRoles('admin', ...permis)"}, unSeulEnvoi],${serveur.projet ? `
        // « le serveur "x" peut … » sur une action fermée aux personnes : seul un service, avec ce droit.
        seulServices: [(req, res, next) => ((req as unknown as { humalisSansPersonne?: boolean }).humalisSansPersonne ? authMiddleware(req, res, next) : refuse(req, res, next)), unSeulEnvoi] as RequestHandler[],` : ''}
      };
      // Les réponses des routes ci-dessous partent compressées (brotli ou gzip) quand le navigateur l'accepte.
      app.use(compresser);
${utiliseVision(serveur) ? "      app.use((_req: express.Request, _res: express.Response, next: express.NextFunction) => { initialiserVisionHumalis().then(() => next(), next); });\n" : ''}
      if (stockagesLecture) {
        app.use((req: express.Request, _res: express.Response, next: express.NextFunction) => {
          const cle = (req as unknown as { user?: { id?: unknown } }).user?.id
            ? 'u:' + String((req as unknown as { user: { id: unknown } }).user.id)
            : 'ip:' + String(req.ip ?? '');
          const maintenant = Date.now();
          if (req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'OPTIONS') {
            ecritsRecemment.set(cle, maintenant + 5000);
            forcerPrincipal.run(true, next);
            return;
          }
          const jusqua = ecritsRecemment.get(cle);
          if (jusqua && jusqua > maintenant) {
            forcerPrincipal.run(true, next);
            return;
          }
          if (jusqua) ecritsRecemment.delete(cle);
          forcerPrincipal.run(false, next);
        });
      }
${codeAvantRequetes(serveur, (adr) => {
  const r = serveur.routes.find((x) => x.adresse === adr) ?? (serveur.routeComptes?.adresse === adr ? serveur.routeComptes : undefined) ?? (serveur.routeMonCompte?.adresse === adr ? serveur.routeMonCompte : undefined);
  return r?.chemin ?? adresseApi(adr);
})}
${serveur.documentationApi ? `      // « documentation de l'api${serveur.documentationApi.pour === 'admin' ? ' pour admin' : ''} » : la description OpenAPI et sa page de lecture (HTML sans script).
      const routeDocumentation = express.Router();
      routeDocumentation.get('/openapi.json', ...acces.${serveur.documentationApi.pour === 'admin' ? 'seulAdmin' : 'toutLeMonde'}, (_req, res) => {${serveur.documentationApi.pour === 'admin' ? " res.set('Cache-Control', 'private, no-store');" : ''} res.json(DESCRIPTION_API); });
      routeDocumentation.get('/documentation', ...acces.${serveur.documentationApi.pour === 'admin' ? 'seulAdmin' : 'toutLeMonde'}, (_req, res) => {
        ${serveur.documentationApi.pour === 'admin' ? "res.set('Cache-Control', 'private, no-store');\n        " : ''}res.set('Content-Security-Policy', ${JSON.stringify(CSP_DOCUMENTATION)}).type('html').send(PAGE_DOCUMENTATION);
      });
      app.use(routeDocumentation);
` : ''}${google}${avecSecurite(serveur) ? codeRoutesSecurite(serveur) : ''}
      // Le coffre des clés de service : admin seulement, et le CSRF garde les écritures.
      const coffreFerme: RequestHandler = (_req, res) => {
        res.status(503).json({ erreur: "le coffre des clés n'est pas ouvert sur ce serveur (ENCRYPTION_KEY)" });
      };
      app.use('/auth/cles', authMiddleware, authorizeAdmin, csrfMiddleware, coffre ? coffre.routes(authorizeAdmin) : coffreFerme);

${serveur.experiences?.length ? "      // Les expériences : les mesures des pages et des applications, les résultats pour un admin.\n      app.use('/api/experiences', routesExperiences(magasinExperiences, acces));\n" : ''}${avecCache(serveur) ? "      // Une écriture (action, paiement, message d'un autre service) attend, avant de répondre, les vidages du cache qu'elle a lancés.\n      app.use(cacheHumalis.ecriture());\n" : ''}${avecRouteIa(serveur) ? routeIa(serveur) : ''}${avecNotifications(serveur) ? ROUTES_APPAREILS : ''}${codeCompleter(serveur)}${serveur.projet ? `      // Les messages reçus des autres services : ici, ils voient les fonctions qui complètent une fiche créée.
      Object.assign(receveurs, {
${codeReceveurs(serveur)}      } satisfies typeof receveurs);
` : ''}${comptes ? codeRoutesComptes(serveur, adresseApi, (a) => `route${pascal(a)}`) : ''}${codeRoutesScellees(serveur)}${routes}${codeRequetesLibres(serveur)}${codePasserelles(serveur)}
${fidelite}${avecPaiements(serveur) ? codeSurPaiement(serveur) : ''}${codeAgents(serveur)}${codeMcp(serveur, avecAgents(serveur))}${codeTaches(serveur)}${codeWebsockets(serveur)}${montageTempsReel}      // Une erreur venue d'une ligne Humalis est écrite avec cette ligne dans le journal.
      app.use((erreur: unknown, req: express.Request, _res: express.Response, next: express.NextFunction) => { journaliserErreur(erreur, \`\${req.method} \${req.path}\`); next(erreur); });
${serveur.captureErreurs ? "      app.use((erreur: unknown, req: express.Request, _res: express.Response, next: express.NextFunction) => { const e = (erreur ?? {}) as { statusCode?: unknown; status?: unknown }; const brut = Number(e.statusCode ?? e.status); const statut = Number.isInteger(brut) && brut >= 400 && brut < 600 ? brut : 500; if (statut >= 500) void rapporterErreur(erreur, req.path); next(erreur); });\n" : ''}      // Le dernier avant la réponse d'erreur.
      // La réponse d'erreur, écrite ici plutôt que par le pack : jamais la pile ni le message interne
      // d'une erreur 500, même hors production (chemins du disque, requêtes SQL). Le détail reste
      // dans le journal du serveur.
      app.use((erreur: unknown, req: express.Request, res: express.Response, next: express.NextFunction) => {
        if (res.headersSent) return next(erreur);
        const e = (erreur ?? {}) as { statusCode?: unknown; status?: unknown; message?: unknown };
        const brut = Number(e.statusCode ?? e.status);
        const statut = Number.isInteger(brut) && brut >= 400 && brut < 600 ? brut : 500;
        if (statut >= 500) console.error(\`[requestId=\${(req as { requestId?: string }).requestId ?? 'n/a'}]\`, erreurDuJournal(erreur));
        const message = statut >= 500 ? 'Erreur interne du serveur.' : typeof e.message === 'string' && e.message ? e.message : 'Requête refusée.';
        res.status(statut).json({ success: false, message, data: null, timestamp: new Date().toISOString(), error: message });
      });
    },
  });
  // Express s'annonce par défaut : l'application du pack ne le fait plus.
  (serveur as unknown as express.Application).disable('x-powered-by');
  // En tête de tout : le jeton de renouvellement passe par son cookie.
  const avant = express().disable('x-powered-by');
  // Les réponses JSON courtes partent d'un seul envoi (le même ETag qu'Express, calculé sur le texte).
  jsonDUnSeulEnvoi(avant);
  // Derrière un relais, ce qui est monté ici (le relais des rapports d'erreur) compte aussi chaque visiteur, pas le relais.
  const nRelais = process.env.HUMALIS_RELAIS === 'true' ? 1 : Number(process.env.HUMALIS_RELAIS);
  if (Number.isInteger(nRelais) && nRelais > 0) avant.set('trust proxy', nRelais);
  // Toute réponse, routes de tête comprises (/sante, paiements, relais) : le navigateur ne devine pas le type, et une
  // page d'une autre origine ne charge pas une réponse sans passer par CORS (fetch, téléchargements restent permis).
  avant.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    next();
  });${avecRefusPersonnalises(serveur) ? `\n  avant.use(formaterRefus(${JSON.stringify(serveur.refusDans ?? 'erreur')}, ${JSON.stringify(serveur.textesRefus ?? {})}));` : ''}${avecCheminExact ? '\n  avant.use(verifierMorceauxAdresse);' : ''}
${CODE_SANTE}${avecMcpServeur(serveur) ? '  monterMcp?.(avant);\n' : ''}${avecPaiements(serveur) ? "  avant.post('/paiements/webhook', ...paiements.webhook);\n" : ''}${serveur.relaisErreurs ? "  // Les rapports d'erreur des pages et des applications : ce serveur y ajoute la clé et l'adresse du .env.\n  avant.post('/humalis/erreurs', ...relaisErreurs, ((erreur: unknown, _req: unknown, res: express.Response, next: (e?: unknown) => void) => { const e = (erreur ?? {}) as { statusCode?: unknown; status?: unknown }; const brut = Number(e.statusCode ?? e.status); if (Number.isInteger(brut) && brut >= 400 && brut < 500) res.status(brut).end(); else next(erreur); }) as unknown as express.ErrorRequestHandler);\n" : ''}${serveur.projet ? codeAvantServices(serveur, hybride) : ''}${codeAvantSecurite(serveur)}${codeAvantSynchro(serveur, adresseApi)}${comptes ? "\n  avant.post('/auth/reset-password', express.json({ limit: '16kb' }), refuserMotDePasseFaible);" : ''}${imagesIa(serveur) && avecRouteIa(serveur) ? "\n  // Une page joint une image à sa question (5 Mo au plus, vérifiée par le module IA) : ce corps-là peut aller jusqu'à 8 Mo.\n  avant.post('/auth/ia', express.json({ limit: '8mb' }), ((erreur: unknown, _req: unknown, res: express.Response, suite: (e?: unknown) => void) => {\n    if ((erreur as { type?: string } | null)?.type === 'entity.too.large') res.status(413).json({ erreur: 'cette demande dépasse 8 Mo : une image jointe fait au plus 5 Mo' });\n    else suite(erreur);\n  }) as unknown as express.ErrorRequestHandler);" : ''}
  // Le routeur de l'application du pack, monté tel quel : mêmes étapes, mêmes réglages (trust proxy est réglé des deux côtés),
  // sans une seconde application Express qui changerait encore le prototype de chaque requête et de chaque réponse.
  ${avecWebsockets(serveur) ? `const application = avant.use(renouvellementEnCookie(session.dureeMs, renouvellement)).use((serveur as unknown as express.Application).router);\n${BRANCHER_WEBSOCKETS}  return application;` : 'return avant.use(renouvellementEnCookie(session.dureeMs, renouvellement)).use((serveur as unknown as express.Application).router);'}
}
`;
}

/** « , ["nom","prix"] » : les champs qu'une lecture rend ; rien pour une donnée du temps réel. */
function listeDesChamps(serveur: ServeurRI, donnee: ServeurRI['donnees'][number]): string {
  const champs = champsRendus(serveur, donnee, camel);
  return champs ? `, ${JSON.stringify(champs)}` : '';
}

/**
 * « unique » et « index sur » sur PostgreSQL, créés au démarrage avec les autres index : avant toute écriture, pour
 * qu'aucun doublon n'entre (une création dans une transaction comprise). Des doublons déjà en base arrêtent le démarrage,
 * avec le nom de l'index : le responsable les retire, puis relance.
 */
function indexUniquesPostgres(serveur: ServeurRI): string {
  const lignes: string[] = [];
  for (const d of serveur.donnees) {
    if (d.table) continue;
    const table = nomTable(d.nom);
    for (const c of d.champs.filter((x) => x.unique).map((x) => camel(x.nom))) {
      lignes.push(`  await pool.query(\`CREATE UNIQUE INDEX IF NOT EXISTS ${table}_uniq_${c} ON ${table} ((data->>'${c}')) WHERE data ? '${c}' AND data->>'${c}' IS NOT NULL\`);`);
    }
    for (const idx of d.index ?? []) {
      const cols = idx.map((x) => camel(x));
      lignes.push(`  await pool.query(\`CREATE INDEX IF NOT EXISTS ${table}_idx_${cols.join('_')} ON ${table} (${cols.map((x) => `(data->>'${x}')`).join(', ')})\`);`);
    }
  }
  return lignes.length ? '\n' + lignes.join('\n') : '';
}

function optionsIndex(donnee: ServeurRI['donnees'][number]): string {
  const uniques = donnee.champs.filter((c) => c.unique).map((c) => camel(c.nom));
  const index = (donnee.index ?? []).map((idx) => idx.map((c) => camel(c)));
  if (uniques.length === 0 && index.length === 0) return '';
  return `, ${JSON.stringify({ ...(uniques.length ? { uniques } : {}), ...(index.length ? { index } : {}) })}`;
}

function demarrerTs(serveur: ServeurRI, politiqueParDefaut?: PolitiqueParDefaut, hybride = false): string {
  const comptes = avecComptes(serveur);
  const stockages = serveur.donnees
    .map((d) => {
      if (d.table) return `  ${camel(d.nom)}: creerStockageTable(pool!, TABLES_EXISTANTES.${camel(d.nom)}!),`;
      const ch = listeDesChamps(serveur, d);
      const opt = optionsIndex(d);
      const args = opt ? `${ch || ', undefined'}${opt}` : ch;
      return `  ${camel(d.nom)}: pool ? creerStockagePostgres(pool, '${nomTable(d.nom)}'${args}) : sqlite ? creerStockageSqlite(sqlite, '${nomTable(d.nom)}'${args}) : mysql ? creerStockageMysql(mysql, '${nomTable(d.nom)}'${args}) : documents ? creerStockageDocuments(documents, '${nomTable(d.nom)}'${args}) : creerStockageMemoire(${opt ? opt.slice(2) : ''}),`;
    })
    .join('\n') + (serveur.projet ? '\n' + ([['humalisBoite', 'humalis_boite_envoi'], ['humalisRecus', 'humalis_messages_recus'], ...(hybride && serveur.projet.comptes === serveur.nom ? [['humalisSessions', 'humalis_sessions'] as const] : [])] as const).map(([nom, table]) => `  ${nom}: pool ? creerStockagePostgres(pool, '${table}') : sqlite ? creerStockageSqlite(sqlite, '${table}') : mysql ? creerStockageMysql(mysql, '${table}') : documents ? creerStockageDocuments(documents, '${table}') : creerStockageMemoire(),`).join('\n') : '');
  const premiere = serveur.routes[0] ? cheminDeRoute(serveur.routes[0]) : '/auth/me';
  return `// Produit par Humalis : lit l'environnement, crée le premier admin, démarre le serveur « ${serveur.nom} ».
import { createServer, IncomingMessage, ServerResponse, type RequestListener } from 'node:http';
import { createMemoryUsersStore, type UsersStore } from '@astratra/saas-kit';
import { hashPassword, isStrongPassword } from '@astratra/security';
import { createPostgresUsersStore } from '@astratra/store-postgres';
import pg from 'pg';
import { nouveauClientPostgres, reglagesPostgres, relaisDeConnexions } from './humalis/postgres.js';${serveur.projet ? "\nimport { createPrivateKey, createPublicKey } from 'node:crypto';\nimport { adressesDesServices, idDeCle } from './humalis/services.js';" : ''}
import { creerServeur } from './serveur.js';
${utiliseOrTools(serveur) ? "import { verifierOrToolsServeur } from './humalis/optim.mjs';\n" : ''}${avecVerificationHumaine(serveur) ? "import { annoncerVerificationHumaine } from './humalis/verification.js';\n" : ''}${avecDirect(serveur) ? "import { direct } from './humalis/direct.js';\n" : ''}${avecModuleCache(serveur) ? "import { cacheHumalis } from './humalis/cache.js';\n" : ''}${avecIa(serveur) ? "import { compterPostgres } from './humalis/ia.js';\n" : ''}${serveur.experiences?.length ? "import { creerExperiencesDocuments, creerExperiencesSql } from './humalis/experiences.js';\n" : ''}${avecTranscription(serveur) ? "import { reglageTranscription } from './humalis/transcription.js';\n" : ''}${avecAgents(serveur) ? "import { magasinAccordsPostgres, magasinAccordsSqlite, magasinConversationsPostgres, magasinConversationsSqlite, verifierReglagesAgents, verrouToursPartage } from './humalis/agents.js';\n" : ''}${(!avecAgents(serveur) && avecAccordsMcp(serveur)) || avecMcpServeur(serveur) ? `import { ${[...(!avecAgents(serveur) && avecAccordsMcp(serveur) ? ['magasinAccordsMcpPostgres', 'magasinAccordsMcpSqlite'] : []), ...(avecMcpServeur(serveur) ? ['magasinOAuthBase'] : [])].join(', ')} } from './humalis/mcp.js';\n` : ''}${avecSens(serveur) ? "import { magasinSensBase } from './humalis/sens.js';\n" : ''}${avecLogique(serveur) ? `import { transactionPostgres${serveur.taches?.length ? ', reclamerMemoire, reclamerPostgres' : ''} } from './humalis/logique.js';\n` : ''}import { creerEnvoisPostgres } from './humalis/envois.js';${avecFileAttente(serveur) ? "\nimport { creerFileAttenteDocuments, creerFileAttenteMemoire, creerFileAttenteMysql, creerFileAttentePostgres, creerFileAttenteSqlite } from './humalis/file-attente.js';" : ''}
import { ouvrirCoffre } from './humalis/coffre.js';${importScelles(serveur)}${avecTablesExistantes(serveur) ? "\nimport { comptesExistants, creerStockageTable, lireTablesExistantes, verifierLesSessions, type DescriptionTable } from './humalis/tables.js';" : ''}${avecSynchro(serveur) ? "\nimport { creerJournalPostgres } from './humalis/synchro.js';" : ''}${avecSecurite(serveur) ? `\nimport { creerMagasinSecuritePostgres${serveur.doubleAuthentification ? ', reecrireSecretsDouble' : ''} } from './humalis/securite.js';` : ''}${comptes ? "\nimport { creerMagasinJetons } from './humalis/comptes.js';" : ''}
import { creerMagasinMemoire, creerMagasinPostgres, creerRevocationsPostgres } from './humalis/renouvellements.js';
import { reglagesDeSession, type ReglagesSession } from './humalis/sessions.js';
import { creerStockageMemoire, creerStockagePostgres } from './humalis/stockage.js';
import { creerStockageSqlite, ouvrirSqlite, preparerTableSqlite, transactionSqlite, type BaseSqlite } from './humalis/sqlite.js';${avecSynchro(serveur) ? "\nimport { creerJournalSqlite } from './humalis/synchro-sqlite.js';\nimport { creerJournalMysql } from './humalis/synchro-mysql.js';" : ''}
import { creationsReprises, tourPostgres } from './humalis/ensemble.js';
import { canalMysql, cheminJson, connexionMysql, creerStockageMysql, ouvrirMysql, preparerTableMysql, transactionMysql, type BaseMysql } from './humalis/mysql.js';
import { canalDocuments, creerClesDocuments, creerComptesDocuments, creerEnvoisDocuments, creerRevocationsDocuments, creerSessionsDocuments, creerStockageDocuments, ouvrirDocuments, preparerCollection, transactionDocuments, type BaseDocuments${avecSecurite(serveur) ? ', creerSecuriteDocuments' : ''}${comptes ? ', creerJetonsDocuments' : ''}${serveur.taches?.length ? ', reclamerDocuments' : ''}${avecIa(serveur) ? ', compterDocuments' : ''} } from './humalis/documents.js';${avecSynchro(serveur) ? "\nimport { creerJournalDocuments } from './humalis/synchro-documents.js';" : ''}

${avecTablesExistantes(serveur) ? `${constanteTables(serveur)}\n` : ''}${constanteScellesExistants(serveur)}function arreter(message: string): never {
  console.error(message);
  process.exit(1);
}


${serveur.projet ? codeSecretsServices(serveur, politiqueParDefaut, hybride) : `const jwtSecret = process.env.JWT_SECRET ?? '';
if (jwtSecret.length < 32) {
  arreter('JWT_SECRET doit contenir au moins 32 caractères au hasard (voir .env.exemple).');
}`}

// DATABASE_URL : la base choisie par celui qui déploie, d'après le début de l'adresse. Le programme n'en nomme aucune.
const adresseBase = process.env.DATABASE_URL?.trim() || null;
const genreBase = adresseBase === null ? null : /^postgres(ql)?:\\/\\//i.test(adresseBase) ? 'postgres' : /^(mysql|mariadb):\\/\\//i.test(adresseBase) ? 'mysql' : /^mongodb(\\+srv)?:\\/\\//i.test(adresseBase) ? 'documents' : null;
if (adresseBase !== null && genreBase === null) {
  arreter('DATABASE_URL doit commencer par postgres://, mysql://, mariadb:// ou mongodb:// (ici : « ' + adresseBase.split(':')[0] + ' »).');
}
let reglagesBase: ReturnType<typeof reglagesPostgres> | null = null;
if (genreBase === 'postgres') {
  try {
    reglagesBase = reglagesPostgres(adresseBase!, pg as never);
  } catch (erreur) {
    arreter('DATABASE_URL : ' + (erreur instanceof Error ? erreur.message : String(erreur)));
  }
  if (relaisDeConnexions(adresseBase!)) {
    console.warn("DATABASE_URL passe par un relais de connexions (« -pooler » ou port 6543) : en mode transaction, il coupe les annonces en direct entre exemplaires et les verrous. Donnez l'adresse directe de la base.");
  }
}
const maxConnexions = Number(process.env.HUMALIS_BASE_CONNEXIONS) > 0 ? Number(process.env.HUMALIS_BASE_CONNEXIONS) : undefined;
const pool = reglagesBase ? new pg.Pool({ ...(reglagesBase as pg.PoolConfig), ...(maxConnexions ? { max: maxConnexions } : {}) }) : null;
const adresseLecture = process.env.DATABASE_URL_LECTURE?.trim() || null;
const poolLecture = adresseLecture && genreBase === 'postgres' ? new pg.Pool({ ...(reglagesPostgres(adresseLecture, pg as never) as pg.PoolConfig), ...(maxConnexions ? { max: maxConnexions } : {}) }) : null;
poolLecture?.on('error', (erreur) => console.error('La copie en lecture a coupé une connexion au repos :', erreur.message));
// Quand la base redémarre, elle coupe les connexions au repos : sans cette écoute, l'erreur ferait tomber le serveur.
// Le pool en rouvre une à la requête suivante ; pendant la coupure, /sante répond 503 et les requêtes, 500.
pool?.on('error', (erreur) => console.error('La base a coupé une connexion au repos : le serveur continue.', erreur.message));
// Une connexion prêtée (transaction, verrou d'un lot, tâche planifiée) n'est plus écoutée par le pool : une base qui
// redémarre entre deux requêtes ferait tomber le serveur. La requête suivante échoue, et c'est elle qui le dit.
for (const reservoir of [pool, poolLecture]) reservoir?.on('connect', (client) => client.on('error', () => undefined));
// HUMALIS_BASE : un fichier SQLite, pour un serveur seul (un fichier ne se partage pas entre plusieurs exemplaires).
const fichierSqlite = process.env.HUMALIS_BASE?.trim() || null;
// Une adresse de base (postgres://, mysql://, mongodb://) dans HUMALIS_BASE serait prise pour un nom de fichier SQLite.
if (fichierSqlite && /^[a-z][a-z0-9+.-]*:\\/\\//i.test(fichierSqlite)) {
  arreter('HUMALIS_BASE est le chemin d\\'un fichier SQLite ; une adresse de base (postgres://, mysql://…) se met dans DATABASE_URL.');
}
if (adresseBase && fichierSqlite) {
  arreter('DATABASE_URL et HUMALIS_BASE (SQLite) sont réglées toutes les deux : gardez-en une seule.');
}
let mysql: BaseMysql | null = null;
if (genreBase === 'mysql') {
  // Un chiffrement mal écrit arrête ici, avant toute connexion : jamais de repli en clair.
  try {
    connexionMysql(adresseBase!);
  } catch (erreur) {
    arreter('DATABASE_URL : ' + (erreur instanceof Error ? erreur.message : String(erreur)));
  }
  try {
    mysql = await ouvrirMysql(adresseBase!);
  } catch (erreur) {
    arreter('La base MySQL ou MariaDB ne répond pas : ' + (erreur instanceof Error ? erreur.message : String(erreur)));
  }
  console.log('Base ' + (mysql.mariadb ? 'MariaDB' : 'MySQL') + ' : plusieurs exemplaires du serveur peuvent la partager.');
}
let mysqlLecture: BaseMysql | null = null;
if (adresseLecture && genreBase === 'mysql') {
  try {
    connexionMysql(adresseLecture);
    mysqlLecture = await ouvrirMysql(adresseLecture);
  } catch (erreur) {
    arreter('DATABASE_URL_LECTURE : ' + (erreur instanceof Error ? erreur.message : String(erreur)));
  }
}
const stockagesLecture = poolLecture || mysqlLecture ? {
${serveur.donnees.map((d) => {
  if (d.table) return `  ${camel(d.nom)}: creerStockageTable(poolLecture!, TABLES_EXISTANTES.${camel(d.nom)}!),`;
  const ch = listeDesChamps(serveur, d);
  const opt = optionsIndex(d);
  const args = opt ? `${ch || ', undefined'}${opt}` : ch;
  return `  ${camel(d.nom)}: poolLecture ? creerStockagePostgres(poolLecture, '${nomTable(d.nom)}'${args}) : creerStockageMysql(mysqlLecture!, '${nomTable(d.nom)}'${args}),`;
}).join('\n')}
} : undefined;
let documents: BaseDocuments | null = null;
if (genreBase === 'documents') {
  try {
    documents = await ouvrirDocuments(adresseBase!);
  } catch (erreur) {
    arreter('La base de documents ne convient pas : ' + (erreur instanceof Error ? erreur.message : String(erreur)));
  }
  console.log('Base de documents : « ' + documents.db.databaseName + ' », avec transactions.');
}
let sqlite: BaseSqlite | null = null;
try {
  sqlite = fichierSqlite ? ouvrirSqlite(fichierSqlite) : null;
} catch (erreur) {
  arreter('La base SQLite « ' + fichierSqlite + ' » ne s\\'ouvre pas : ' + (erreur instanceof Error ? erreur.message : String(erreur)));
}
if (sqlite) console.log('Base SQLite : ' + fichierSqlite + ' (un seul exemplaire du serveur par fichier).');
if (!pool && !sqlite && !mysql && !documents) {
  console.warn('Sans DATABASE_URL ni HUMALIS_BASE, les données restent en mémoire et sont perdues à l\\'arrêt : développement seulement.');
}
// Les magasins du serveur (comptes, sessions, envois, coffre…) écrivent leurs requêtes une fois ; SQLite les
// reçoit par la même porte, et traduit les quelques tournures qui lui manquent (versSqlite).
const sql = (pool ?? sqlite ?? mysql) as unknown as pg.Pool | null;
if (pool) creationsReprises(pool);
// Plusieurs exemplaires lancés ensemble préparent la base l'un après l'autre (tables, premier administrateur, coffre).
let rendreLeTour: () => Promise<void> = async () => undefined;
try {
  if (pool) rendreLeTour = await tourPostgres(nouveauClientPostgres(adresseBase!, pg as never) as unknown as pg.Client);
  else if (mysql) rendreLeTour = await mysql.tour();
} catch (erreur) {
  arreter('La base ne répond pas : ' + (erreur instanceof Error ? erreur.message : String(erreur)));
}

${avecModuleCache(serveur) ? `// HUMALIS_CACHE_ADRESSE : Redis (ou Valkey) garde le cache et porte les annonces de tous les exemplaires.
try {
  const genreCache = await cacheHumalis.brancher(process.env.HUMALIS_CACHE_ADRESSE?.trim() || undefined, ${JSON.stringify(simplifier(serveur.nom))}, process.env.DATABASE_URL?.trim() || '', process.env.HUMALIS_BASE?.trim() || '', jwtSecret);
  if (genreCache === 'memoire') console.log('Cache : en mémoire de ce serveur (HUMALIS_CACHE_ADRESSE pour le partager).');
  else if (cacheHumalis.pret()) console.log('Cache : Redis, partagé par tous les exemplaires.');
} catch (erreur) {
  arreter('HUMALIS_CACHE_ADRESSE : ' + (erreur instanceof Error ? erreur.message : String(erreur)));
}
` : ''}${demarrageTranscription(serveur)}${avecDirect(serveur) ? "if (pool) await direct.brancher(pool);\nelse if (mysql) direct.sonder(canalMysql(mysql));\nelse if (documents) direct.sonder(canalDocuments(documents));\ndirect.relayer(cacheHumalis);\n" : ''}const usersStore = ${avecTablesExistantes(serveur) ? 'comptesExistants(' : ''}(${serveur.projet && serveur.projet.comptes !== serveur.nom ? "createMemoryUsersStore()" : "documents ? creerComptesDocuments(documents) : sql ? createPostgresUsersStore({ pool: sql }) : createMemoryUsersStore()"}) as UsersStore${avecTablesExistantes(serveur) ? ')' : ''};
${avecTablesExistantes(serveur) ? codeDemarrageTables(serveur) : ''}${preparationScellee(serveur)}const stockages = {
${stockages}${rangementsScelles(serveur).map((l) => `\n  ${l},`).join('')}
};
// Les index, créés une fois au démarrage : sans eux, chaque lecture filtrée ou triée parcourt toute la table.
// L'index des données sert les filtres (« ?produit=… ») et la séparation par groupe ; l'autre, l'ordre de création.
if (pool) {
  for (const table of [${serveur.donnees.filter((d) => !d.table).map((d) => `'${nomTable(d.nom)}'`).join(', ')}]${serveur.donnees.length > 0 && serveur.donnees.every((d) => d.table) ? ' as string[]' : ''}) {
    await pool.query(\`CREATE TABLE IF NOT EXISTS \${table} (id TEXT PRIMARY KEY, data JSONB NOT NULL, cree_le TIMESTAMPTZ NOT NULL DEFAULT now())\`);
    await pool.query(\`CREATE INDEX IF NOT EXISTS \${table}_donnees ON \${table} USING GIN (data jsonb_path_ops)\`);
    await pool.query(\`CREATE INDEX IF NOT EXISTS \${table}_cree_le ON \${table} (cree_le)\`);
  }${indexUniquesPostgres(serveur)}
}
${codeEvolutionEtDeparts(serveur)}
// Le premier administrateur vient de l'environnement : aucun mot de passe
// n'est écrit dans le code.
${serveur.projet && serveur.projet.comptes !== serveur.nom ? '// Les comptes sont tenus par le serveur « ' + serveur.projet.comptes.replace(/[\\'`$]/g, '') + ' » : aucun administrateur ici.\nconst email: string | undefined = undefined;\nconst motDePasse: string | undefined = undefined;' : `const email = process.env.HUMALIS_ADMIN_EMAIL;
const motDePasse = process.env.HUMALIS_ADMIN_MOT_DE_PASSE;`}
if (email && motDePasse && !(await usersStore.findByEmail(email))) {
  if (!isStrongPassword(motDePasse)) {
    arreter('HUMALIS_ADMIN_MOT_DE_PASSE est trop faible : 8 caractères minimum, avec majuscule, minuscule, chiffre et caractère spécial.');
  }
  try {
    await usersStore.create({ email, role: 'admin', passwordHash: await hashPassword(motDePasse) });
    console.log(\`Administrateur créé : \${email}\`);
  } catch (erreur) {
    // Un autre exemplaire vient de le créer : c'est ce qu'on voulait.
    if (!(await usersStore.findByEmail(email))) throw erreur;
  }
}

let session: ReglagesSession;
try {
  // Dans PostgreSQL, un redémarrage ne déconnecte personne.
  session = reglagesDeSession(process.env, documents ? creerSessionsDocuments(documents) : sql ? creerMagasinPostgres(sql) : creerMagasinMemoire());
} catch (erreur) {
  arreter(erreur instanceof Error ? erreur.message : String(erreur));
}

// Le coffre garde process.env à jour : les clés qu'il gère y sont relues à chaud.
const coffre = await ouvrirCoffre(sql, process.env, documents ? creerClesDocuments(documents) : undefined);

${CODE_SANTE_DEMARRAGE}
const port = Number(process.env.PORT ?? 3000);
${avecSecurite(serveur) ? `const magasinSecurite = documents ? creerSecuriteDocuments(documents) : sql ? creerMagasinSecuritePostgres(sql) : undefined;
${serveur.doubleAuthentification ? `// Après un changement d'ENCRYPTION_KEY, les secrets de la double authentification passent à la nouvelle clé.
if (magasinSecurite) await reecrireSecretsDouble(magasinSecurite, process.env);
` : ''}` : ''}${avecSens(serveur) ? ARRET_SENS : ''}${verifDemarrageAgents(serveur)}${verifDemarrageMcp(serveur)}const app = creerServeur({ sante, ...(documents ? { envois: creerEnvoisDocuments(documents), revocations: creerRevocationsDocuments(documents) } : sql ? { envois: creerEnvoisPostgres(sql), revocations: creerRevocationsPostgres(sql) } : {})${avecSecurite(serveur) ? ', ...(magasinSecurite ? { magasinSecurite } : {})' : ''}${avecSynchro(serveur) ? `, ...(pool ? { journalSynchro: creerJournalPostgres(pool, ${tablesSynchro(serveur, nomTable)}) } : sqlite ? { journalSynchro: creerJournalSqlite(sqlite, ${tablesSynchro(serveur, nomTable)}) } : mysql ? { journalSynchro: creerJournalMysql(mysql, ${tablesSynchro(serveur, nomTable)}) } : documents ? { journalSynchro: creerJournalDocuments(documents, ${tablesSynchro(serveur, nomTable)}) } : {})` : ''}, jwtSecret, usersStore, stockages, stockagesLecture${avecLogique(serveur) ? `, ...(pool ? { transaction: transactionPostgres(pool, (client) => ({ ${[...serveur.donnees.map((d) => (d.table ? `${camel(d.nom)}: creerStockageTable(client, TABLES_EXISTANTES.${camel(d.nom)}!)` : `${camel(d.nom)}: creerStockagePostgres(client, '${nomTable(d.nom)}'${listeDesChamps(serveur, d)})`)), ...(serveur.projet ? ["humalisBoite: creerStockagePostgres(client, 'humalis_boite_envoi')", "humalisRecus: creerStockagePostgres(client, 'humalis_messages_recus')"] : []), ...rangementsScelles(serveur, true)].join(', ')} })) } : sqlite ? { transaction: transactionSqlite(sqlite, stockages) } : mysql ? { transaction: transactionMysql(mysql, stockages) } : documents ? { transaction: transactionDocuments(documents, stockages) } : {})` : ''}${serveur.taches?.length ? ', reclamerTache: documents ? reclamerDocuments(documents) : sql ? reclamerPostgres(sql) : reclamerMemoire()' : ''}${avecFileAttente(serveur) ? ', fileAttente: documents ? creerFileAttenteDocuments(documents) : pool ? creerFileAttentePostgres(pool) : sqlite ? creerFileAttenteSqlite(sqlite) : mysql ? creerFileAttenteMysql(mysql) : creerFileAttenteMemoire()' : ''}${avecNotifications(serveur) ? ", ...(pool ? { appareils: creerStockagePostgres(pool, 'humalis_appareils') } : sqlite ? { appareils: creerStockageSqlite(sqlite, 'humalis_appareils') } : mysql ? { appareils: creerStockageMysql(mysql, 'humalis_appareils') } : documents ? { appareils: creerStockageDocuments(documents, 'humalis_appareils') } : {})" : ''}${avecIa(serveur) ? ', ...(documents ? { compterIa: compterDocuments(documents) } : sql ? { compterIa: compterPostgres(sql) } : {})' : ''}${serveur.experiences?.length ? ', ...(documents ? { magasinExperiences: creerExperiencesDocuments(documents) } : sql ? { magasinExperiences: creerExperiencesSql(sql) } : {})' : ''}${demarrerAgents(serveur)}${demarrerMcp(serveur, avecAgents(serveur))}${avecSens(serveur) ? demarrerSens(serveur) : ''}${serveur.connexionGoogle ? ', googleClientId: () => process.env.GOOGLE_CLIENT_ID || undefined, googleClientIdApple: () => process.env.GOOGLE_CLIENT_ID_APPLE || undefined, googleBureau: () => ({ id: process.env.GOOGLE_CLIENT_ID_BUREAU || undefined, secret: process.env.GOOGLE_CLIENT_SECRET_BUREAU || undefined })' : ''}${serveur.connexionApple ? ', identifiantsApple: () => ({ application: process.env.APPLE_APP_ID || undefined, site: process.env.APPLE_SERVICE_ID || undefined })' : ''}${comptes ? ', jetons: documents ? creerJetonsDocuments(documents) : creerMagasinJetons(sql)' : ''}, session, coffre${serveur.projet ? ', services: { clePrivee: clesDuServiceIci, clesPubliques: clesDesServices, securite: securiteDesServices }, cleDesJetons' + (hybride ? ', jetonsComposites: jetonsComposites ? { ...jetonsComposites, revoquees: clesRevoquees } : undefined' : '') : ''} }) as unknown as { listen(port: number, pret: () => void): unknown };
${utiliseOrTools(serveur) ? '// Dit tout de suite si OR-Tools manque sur cette machine ; le reste du serveur marche sans lui.\nvoid verifierOrToolsServeur().then((manque: string | null) => { if (manque) console.error(manque); });\n' : ''}${avecVerificationHumaine(serveur) ? '// « avec verification humaine » : dit tout de suite si le .env ne la règle pas.\nannoncerVerificationHumaine();\n' : ''}// HUMALIS_ECOUTE : l'adresse d'écoute (127.0.0.1 derrière un relais) ; sans elle, toutes les adresses.
const pret = () => console.log(\`Serveur « ${serveur.nom} » prêt : http://localhost:\${port}${premiere}\`);
const ecoute = process.env.HUMALIS_ECOUTE?.trim();
// Chaque requête et chaque réponse naissent avec les prototypes de l'application Express : elle n'a plus à les changer
// (Object.setPrototypeOf sur chaque requête, l'un des coûts les plus lourds d'Express).
const prototypes = app as unknown as { request: object; response: object };
const classeAvec = <T extends Function>(base: T, prototype: object): T => {
  const classe = function (...args: unknown[]) {
    return Reflect.construct(base, args, classe);
  } as unknown as T;
  (classe as unknown as { prototype: object }).prototype = prototype;
  return classe;
};
const auditeur = createServer({ IncomingMessage: classeAvec(IncomingMessage, prototypes.request), ServerResponse: classeAvec(ServerResponse, prototypes.response) }, app as unknown as RequestListener);${avecWebsockets(serveur) ? `
// Les websockets et les salons : leurs demandes de connexion (« Upgrade ») passent par ce serveur HTTP.
(app as unknown as { brancherWebsockets?: (serveurHttp: unknown) => void }).brancherWebsockets?.(auditeur);` : ''}
${codeConnexionsDuRelais('auditeur')}await rendreLeTour();
if (ecoute) auditeur.listen(port, ecoute, pret);
else auditeur.listen(port, pret);
${codeArret()}`;
}

function testsRegles(serveur: ServeurRI): string {
  const stockages = serveur.donnees.map((d) => `      ${camel(d.nom)}: creerStockageMemoire(),`).join('\n');
  const ok: Record<Action, number> = { lire: 200, creer: 201, modifier: 200, supprimer: 204 };

  const blocs = serveur.routes.map((route) => {
    const donnee = serveur.donnees.find((d) => d.nom === route.donnee)!;
    // Les champs à règle ont des exemples qui les respectent ; un envoi laisse de côté ce que le serveur décide.
    // Une liste non vide lue par une somme contient une vraie référence, créée à la volée.
    const lueParSomme = (c: (typeof donnee.champs)[number]) => donnee.champs.flatMap((x) => (x.regle?.genre === 'somme' && x.regle.liste === c.nom ? [x.regle.donnee] : []))[0];
    const exempleDe = (c: (typeof donnee.champs)[number]) => {
      if (c.regle?.genre === 'site') return c.type.genre === 'liste' ? "['/a.png']" : "'/a.png'";
      if (c.regle?.genre === 'auPlus') return '0';
      if (c.nonVide && c.type.genre === 'liste') {
        const lue = lueParSomme(c);
        return lue ? `[(await stockages.${camel(lue)}.creer(${ficheExemple(serveur, lue)})).id]` : "['exemple']";
      }
      return exempleDansLesBornes(c.type, c.bornes) ?? exempleChamp(c.type);
    };
    const duServeur = champsDuServeur(donnee, route);
    const exemple = `{ ${donnee.champs.map((c) => `${camel(c.nom)}: ${exempleDe(c)}`).join(', ')} }`;
    const envoiExemple = `{ ${donnee.champs.filter((c) => !duServeur.includes(camel(c.nom))).map((c) => `${camel(c.nom)}: ${exempleDe(c)}`).join(', ')} }`;
    const adresse = cheminDeRoute(route);
    if (estSeparee(donnee, route)) return testsSeparee(serveur, route, donnee, adresse, exemple, envoiExemple);
    const tests: string[] = [];

    for (const action of ACTIONS) {
      const qui = route.droits[action];
      const appel = (jeton: string) => {
        const avec = jeton === 'visiteur' ? '' : `.set('authorization', \`Bearer \${${jeton}}\`)`;
        switch (action) {
          case 'lire':
            return `request(app).get('${adresse}')${avec}`;
          case 'creer':
            return `${jeton === 'visiteur' ? 'visiteurAvecCsrf' : 'request(app)'}.post('${adresse}')${avec}${jeton === 'visiteur' ? '.set(csrf)' : ''}.send(${envoiExemple})`;
          case 'modifier':
            return `${jeton === 'visiteur' ? 'visiteurAvecCsrf' : 'request(app)'}.patch(\`${adresse}/\${existant.id}\`)${avec}${jeton === 'visiteur' ? '.set(csrf)' : ''}.send({})`;
          case 'supprimer':
            // Un enregistrement neuf à chaque fois : une suppression réussie efface le précédent.
            return `${jeton === 'visiteur' ? 'visiteurAvecCsrf' : 'request(app)'}.delete(\`${adresse}/\${(await stockages.${camel(route.donnee)}.creer(${exemple})).id}\`)${avec}${jeton === 'visiteur' ? '.set(csrf)' : ''}`;
        }
      };
      const attendu = (permis: boolean, refus: number) => (permis ? ok[action] : refus);
      // Visiteur, utilisateur connecté, admin : ce que chacun doit obtenir.
      const visiteur = qui === 'tout_le_monde' ? ok[action] : qui === null ? 403 : 401;
      const utilisateur = attendu(qui === 'tout_le_monde' || qui === 'connecte', 403);
      const admin = attendu(qui !== null, 403);
      tests.push(`    it('${action} : visiteur ${visiteur}, utilisateur ${utilisateur}, admin ${admin}', async () => {
      await ${appel('visiteur')}.expect(${visiteur});
      await ${appel('jetonUtilisateur')}.expect(${utilisateur});
      await ${appel('jetonAdmin')}.expect(${admin});
    });`);
    }

    const createur = route.droits.creer === null ? null : route.droits.creer === 'tout_le_monde' ? 'visiteur' : route.droits.creer === 'connecte' ? 'jetonUtilisateur' : 'jetonAdmin';
    if (createur && donnee.champs.length > duServeur.length) {
      const avec = createur === 'visiteur' ? `visiteurAvecCsrf.post('${adresse}').set(csrf)` : `request(app).post('${adresse}').set('authorization', \`Bearer \${${createur}}\`)`;
      tests.push(`    it('refuse un envoi mal formé (400)', async () => {
      const reponse = await ${avec}.send({});
      expect(reponse.status).toBe(400);
      expect(reponse.body.erreur).toContain('manque');
    });`);
    }

    if (createur && duServeur.length > 0) {
      const avec = createur === 'visiteur' ? `visiteurAvecCsrf.post('${adresse}').set(csrf)` : `request(app).post('${adresse}').set('authorization', \`Bearer \${${createur}}\`)`;
      tests.push(`    it('ce que le serveur décide est refusé à l\\'envoi : ${duServeur.join(', ')}', async () => {
${duServeur.map((c) => `      expect((await ${avec}.send({ ...${envoiExemple}, ${c}: ${exempleChamp(donnee.champs.find((x) => camel(x.nom) === c)!.type)} })).body.erreur).toContain('donné par le serveur');`).join('\n')}
    });`);
    }
    const somme = donnee.champs.find((c) => c.regle?.genre === 'somme');
    if (createur && somme?.regle?.genre === 'somme') {
      const { donnee: lue, prix, liste } = somme.regle;
      // Le calcul ne lit qu'une fiche que la personne pourrait lire par sa route : si la fiche lue est
      // réservée à son auteur, l'essai se fait avec un compte neuf, auteur de la fiche. Un visiteur
      // n'est l'auteur de rien : il n'y a alors rien à essayer.
      const champAuteur = serveur.donnees.find((d) => d.nom === lue)?.champs.find((c) => c.regle?.genre === 'auteur');
      const reserveeASonAuteur = champAuteur !== undefined && serveur.routes.some((r) => r.donnee === lue && r.interne === undefined && r.droits.lire === null
        && (r.conditions?.lire ?? []).some((c) => c.gauche.genre === 'fiche' && c.gauche.champ === champAuteur.nom && c.droite.genre === 'utilisateur' && c.droite.champ === 'id'));
      const parSonAuteur = reserveeASonAuteur && createur !== 'visiteur';
      const avec = createur === 'visiteur' ? `visiteurAvecCsrf.post('${adresse}').set(csrf)` : `request(app).post('${adresse}').set('authorization', \`Bearer \${${parSonAuteur ? 'auteur.jeton' : createur}}\`)`;
      const liees = (route.creations ?? []).filter((c) => c.dans !== undefined);
      if (!reserveeASonAuteur || parSonAuteur) tests.push(`    it('« ${somme.nom} » est recalculé depuis « ${lue} », et une référence inconnue est refusée', async () => {
${parSonAuteur ? `      const auteur = await nouveauCompte('${createur === 'jetonAdmin' ? 'admin' : 'utilisateur'}');\n` : ''}      const fiche = await stockages.${camel(lue)}.creer({ ...${ficheExemple(serveur, lue)}, ${camel(prix)}: 7${parSonAuteur ? `, ${camel(champAuteur!.nom)}: auteur.id` : ''} });
      const reponse = await ${avec}.send({ ...${envoiExemple}, ${camel(liste)}: [fiche.id, fiche.id] }).expect(201);
      expect(reponse.body.${camel(somme.nom)}).toBe(14);
${liees.map((c) => `      expect(await stockages.${camel(c.donnee)}.trouver(reponse.body.${camel(c.dans!)})).not.toBeNull();`).join('\n')}
      expect((await ${avec}.send({ ...${envoiExemple}, ${camel(liste)}: ['inconnue'] })).status).toBe(400);
    });`);
    }
    const champNonVide = donnee.champs.find((c) => c.nonVide);
    if (createur && champNonVide) {
      const avec = createur === 'visiteur' ? `visiteurAvecCsrf.post('${adresse}').set(csrf)` : `request(app).post('${adresse}').set('authorization', \`Bearer \${${createur}}\`)`;
      tests.push(`    it('« ${champNonVide.nom} » refuse une valeur vide', async () => {
      const reponse = await ${avec}.send({ ...${envoiExemple}, ${camel(champNonVide.nom)}: ${champNonVide.type.genre === 'liste' ? '[]' : "'  '"} });
      expect(reponse.status).toBe(400);
      expect(reponse.body.erreur).toContain('ne doit pas être vide');
    });`);
    }
    const champSite = donnee.champs.find((c) => c.regle?.genre === 'site');
    if (createur && champSite) {
      const avec = createur === 'visiteur' ? `visiteurAvecCsrf.post('${adresse}').set(csrf)` : `request(app).post('${adresse}').set('authorization', \`Bearer \${${createur}}\`)`;
      const mauvais = champSite.type.genre === 'liste' ? "['https://ailleurs.example/a.png']" : "'https://ailleurs.example/a.png'";
      tests.push(`    it('« ${champSite.nom} » refuse une adresse d\\'un autre site', async () => {
      const reponse = await ${avec}.send({ ...${envoiExemple}, ${camel(champSite.nom)}: ${mauvais} });
      expect(reponse.status).toBe(400);
      expect(reponse.body.erreur).toContain('adresse de ce site');
    });`);
    }
    if (route.droits.lireUn) {
      const qui = route.droits.lireUn;
      const visiteur = qui === 'tout_le_monde' ? 200 : 401;
      tests.push(`    it('une fiche par son identifiant : visiteur ${visiteur}, jamais gardée', async () => {
      const fiche = await stockages.${camel(route.donnee)}.creer(${exemple});
      const reponse = await request(app).get(\`${adresse}/\${fiche.id}\`).expect(${visiteur});
      expect(reponse.headers['cache-control']).toBe('private, no-store');
    });`);
    }

    // Le cache : public pour ce que tout le monde lit, jamais pour une lecture réservée.
    const publique = route.droits.lire === 'tout_le_monde';
    const enTete = publique ? 'public, max-age=30, stale-while-revalidate=300' : 'private, no-store';
    tests.push(`    it('lecture : Cache-Control « ${enTete} »', async () => {
      const reponse = await request(app).get('${adresse}').set(csrf).set('authorization', \`Bearer \${jetonAdmin}\`);
      expect(reponse.headers['cache-control']).toBe('${enTete}');${
        publique
          ? `
      // La première lecture d'un visiteur pose son jeton CSRF : seul son navigateur la garde, jamais un relais.
      const premiere = await request(app).get('${adresse}');
      expect(premiere.headers['cache-control']).toBe('private, max-age=30, stale-while-revalidate=300');`
          : ''
      }
    });`);
    const texte = donnee.champs.find((c) => c.type.genre === 'texte' && !c.type.image);
    if (route.droits.lire !== null && texte) {
      const champ = camel(texte.nom);
      tests.push(`    it('lecture filtrée : ?${champ}=… ne renvoie que les éléments de ce ${champ}', async () => {
      await stockages.${camel(route.donnee)}.creer({ ...${exemple}, ${champ}: 'filtre-a' });
      await stockages.${camel(route.donnee)}.creer({ ...${exemple}, ${champ}: 'filtre-b' });
      const reponse = await request(app).get('${adresse}?${champ}=filtre-a&inconnu=1').set('authorization', \`Bearer \${jetonAdmin}\`).expect(200);
      expect(reponse.body.length).toBeGreaterThan(0);
      expect(reponse.body.every((e: Record<string, unknown>) => e.${champ} === 'filtre-a')).toBe(true);
    });`);
    }

    return `  describe('route « ${route.adresse} » (${decrireDroits(route.droits)})', () => {
    let existant: { id: string };
    beforeEach(async () => {
      existant = await stockages.${camel(route.donnee)}.creer(${exemple});
    });

${tests.join('\n\n')}
  });`;
  });

  return `// Produit par Humalis : une vérification par règle d'accès du serveur « ${serveur.nom} ».
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createMemoryUsersStore, type UsersStore } from '@astratra/saas-kit';
import { hashPassword } from '@astratra/security';
import { creerServeur } from '../src/serveur.js';
import { creerStockageMemoire } from '../src/humalis/stockage.js';

const MOT_DE_PASSE = 'Essai-Solide-2026!';
const stockages = {
${stockages}
};
let app: Parameters<typeof request>[0];
let jetonAdmin = '';
let jetonUtilisateur = '';
// Un visiteur garde son cookie CSRF, amorcé par une première lecture.
let visiteurAvecCsrf: ReturnType<typeof request.agent>;
let csrf: Record<string, string> = {};
let comptesCrees = 0;
let nouveauCompte: (role: string, groupes?: Record<string, string>) => Promise<{ id: string; jeton: string }>;

async function connecter(email: string): Promise<string> {
  const reponse = await request(app).post('/auth/login').send({ email, password: MOT_DE_PASSE }).expect(200);
  return reponse.body.data.token;
}

beforeAll(async () => {
  const usersStore = createMemoryUsersStore() as UsersStore;
  const passwordHash = await hashPassword(MOT_DE_PASSE);
  await usersStore.create({ email: 'admin@exemple.cd', role: 'admin', passwordHash });
  await usersStore.create({ email: 'awa@exemple.cd', role: 'utilisateur', passwordHash });
  app = creerServeur({ jwtSecret: 'secret-de-test-assez-long-pour-les-sessions', usersStore, stockages }) as never;
  jetonAdmin = await connecter('admin@exemple.cd');
  jetonUtilisateur = await connecter('awa@exemple.cd');
  nouveauCompte = async (role, groupes = {}) => {
    const email = \`compte\${++comptesCrees}@exemple.cd\`;
    const compte = await usersStore.create({ email, role, passwordHash, ...groupes });
    return { id: String(compte.id), jeton: await connecter(email) };
  };
  visiteurAvecCsrf = request.agent(app);
  const amorce = await visiteurAvecCsrf.get('/auth/me');
  const cookie = ([] as string[]).concat(amorce.headers['set-cookie'] ?? []).find((c) => c.startsWith('astratra_csrf='));
  // Hors développement, le pack marque ce cookie « Secure » : en http, l'agent
  // ne le renverrait pas. Le visiteur le renvoie donc lui-même, avec l'en-tête.
  const jeton = cookie?.split(';')[0].split('=')[1];
  csrf = jeton ? { 'x-csrf-token': jeton, cookie: \`astratra_csrf=\${jeton}\` } : {};
});

describe('règles d\\'accès', () => {
  it('le serveur ne dit pas qu\\'il tourne sous Express', async () => {
    const reponse = await request(app).get('/auth/me');
    expect(reponse.headers['x-powered-by']).toBeUndefined();
  });

${blocs.join('\n\n')}
});
`;
}

/** Les tests produits de la session et du coffre, avec les vrais packs et une horloge injectée. */
function testsSessions(serveur: ServeurRI): string {
  // La panne est provoquée par une lecture : il faut une route que l'admin peut lire (une route sans règle de lecture répond 403 avant de lire).
  const routeLue = serveur.routes.find((r) => r.droits.lire !== null);
  const stockages = serveur.donnees.map((d) => `      ${camel(d.nom)}: creerStockageMemoire(),`).join('\n');
  return `// Produit par Humalis : la session glissante, sa borne de 30 jours et le coffre des clés.
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createMemoryUsersStore, type UsersStore } from '@astratra/saas-kit';
import { hashPassword } from '@astratra/security';
import { creerServeur } from '../src/serveur.js';
import { creerMagasinMemoire } from '../src/humalis/renouvellements.js';
import { lireDuree, type ReglagesSession } from '../src/humalis/sessions.js';
import { creerStockageMemoire } from '../src/humalis/stockage.js';
import { ouvrirCoffre } from '../src/humalis/coffre.js';

const JOUR = 86_400_000;
const MOT_DE_PASSE = 'Essai-Solide-2026!';
const stockages = () => ({
${stockages}
});
let usersStore: UsersStore;
let maintenant = 0;

const reglages = (): ReglagesSession => ({ jeton: '15m', dureeMs: 3 * JOUR, maximumMs: 30 * JOUR, magasin: creerMagasinMemoire(), horloge: () => maintenant });
const leServeur = (plus: object = {}) => creerServeur({ jwtSecret: 'secret-de-test-assez-long-pour-les-sessions', usersStore, stockages: stockages(), session: reglages(), ...plus }) as never;

/** Le cookie de renouvellement posé par une réponse (hors développement il est « Secure » : le test le renvoie lui-même). */
function cookieDe(reponse: request.Response): string | undefined {
  const lignes = ([] as string[]).concat(reponse.headers['set-cookie'] ?? []);
  return lignes.find((l) => l.startsWith('humalis_renouvellement='))?.split(';')[0];
}
const connecter = (app: never, email = 'admin@exemple.cd', entetes: Record<string, string> = {}) =>
  request(app).post('/auth/login').set(entetes).send({ email, password: MOT_DE_PASSE }).expect(200);
const CSRF_TEST = 'csrf-session-essai-stable';
const renouveler = (app: never, cookie: string) => request(app).post('/auth/refresh').set('cookie', \`\${cookie}; astratra_csrf=\${CSRF_TEST}\`).set('x-csrf-token', CSRF_TEST);

beforeAll(async () => {
  usersStore = createMemoryUsersStore() as UsersStore;
  const passwordHash = await hashPassword(MOT_DE_PASSE);
  await usersStore.create({ email: 'admin@exemple.cd', role: 'admin', passwordHash });
  await usersStore.create({ email: 'awa@exemple.cd', role: 'utilisateur', passwordHash });
});

beforeEach(() => {
  maintenant = Date.UTC(2026, 0, 1);
});

describe('la session', () => {
  it('le jeton de renouvellement reste dans un cookie HttpOnly, jamais dans la réponse du navigateur', async () => {
    const reponse = await connecter(leServeur());
    expect(reponse.body.data.refreshToken).toBeUndefined();
    const ligne = ([] as string[]).concat(reponse.headers['set-cookie']).find((l) => l.startsWith('humalis_renouvellement='))!;
    expect(ligne).toContain('HttpOnly');
    expect(ligne).toContain('Path=/auth');
    expect(ligne).toContain('Max-Age=' + 3 * 86_400);
    // Le CSRF : sans x-csrf-token, un renouvellement par cookie est refusé (403) sans brûler le jeton.
    const appSansCsrf = leServeur();
    await request(appSansCsrf).post('/auth/refresh').set('cookie', cookieDe(await connecter(appSansCsrf))!).expect(403);
    // Une page piégée qui se fait passer pour un téléphone n'y gagne rien : un jeton venu d'un cookie ne ressort jamais.
    const piege = await renouveler(leServeur(), cookieDe(reponse)!).set('x-humalis-mobile', '1');
    expect(piege.body.data?.refreshToken).toBeUndefined();
  });

  it('se renouvelle avant 3 jours, et le renouvellement rouvre 3 jours', async () => {
    const app = leServeur();
    let cookie = cookieDe(await connecter(app))!;
    for (let i = 0; i < 4; i++) {
      maintenant += 2 * JOUR;
      const reponse = await renouveler(app, cookie).expect(200);
      expect(reponse.body.data.token).toBeTruthy();
      expect(reponse.body.data.refreshToken).toBeUndefined();
      cookie = cookieDe(reponse)!;
    }
    // Le jeton d'accès neuf ouvre bien /auth/me.
    const jeton = (await renouveler(app, cookie).expect(200)).body.data.token;
    await request(app).get('/auth/me').set('authorization', 'Bearer ' + jeton).expect(200);
  });

  it('se renouvelle aussi quand le client annonce du JSON, et le jeton du cookie l’emporte sur celui du corps', async () => {
    const app = leServeur();
    const cookie = cookieDe(await connecter(app))!;
    const vide = await renouveler(app, cookie).set('content-type', 'application/json').send('').expect(200);
    expect(vide.body.data.token).toBeTruthy();
    const glisse = await renouveler(app, cookieDe(vide)!).set('content-type', 'application/json').send({ refreshToken: 'jeton-glisse' }).expect(200);
    expect(glisse.body.data.token).toBeTruthy();
  });

  it('refuse après 3 jours sans venir, et efface le cookie', async () => {
    const app = leServeur();
    const cookie = cookieDe(await connecter(app))!;
    maintenant += 3 * JOUR + 1000;
    const reponse = await renouveler(app, cookie).expect(401);
    expect(cookieDe(reponse)).toBe('humalis_renouvellement=');
  });

  it('refuse après 30 jours malgré des retours réguliers', async () => {
    const app = leServeur();
    let cookie = cookieDe(await connecter(app))!;
    const debut = maintenant;
    // Chaque jour : toujours bon jusqu'au 29e.
    for (let jour = 1; jour <= 29; jour++) {
      maintenant = debut + jour * JOUR;
      cookie = cookieDe(await renouveler(app, cookie).expect(200))!;
    }
    maintenant = debut + 30 * JOUR;
    await renouveler(app, cookie).expect(401);
  });

  it('un jeton rejoué après le délai de grâce ferme toute la famille ; deux onglets au même instant passent', async () => {
    const app = leServeur();
    const premier = cookieDe(await connecter(app))!;
    const suivant = cookieDe(await renouveler(app, premier).expect(200))!;
    // Le second onglet, le même instant : accepté.
    await renouveler(app, premier).expect(200);
    maintenant += 11_000;
    await renouveler(app, premier).expect(401);
    await renouveler(app, suivant).expect(401);
  });

  it('la déconnexion ferme la famille et efface le cookie', async () => {
    const app = leServeur();
    const connexion = await connecter(app);
    const cookie = cookieDe(connexion)!;
    const sortie = await request(app).post('/auth/logout').set('authorization', 'Bearer ' + connexion.body.data.token).expect(200);
    expect(cookieDe(sortie)).toBe('humalis_renouvellement=');
    await renouveler(app, cookie).expect(401);
  });

  it('changer le mot de passe ferme les autres sessions, celle-ci repart', async () => {
    const app = leServeur();
    const ailleurs = cookieDe(await connecter(app, 'awa@exemple.cd'))!;
    const ici = await connecter(app, 'awa@exemple.cd');
    const change = await request(app)
      .post('/auth/mot-de-passe')
      .set('authorization', 'Bearer ' + ici.body.data.token)
      .send({ actuel: MOT_DE_PASSE, nouveau: MOT_DE_PASSE })
      .expect(200);
    expect(change.body.change).toBe(true);
    expect(change.body.refreshToken).toBeUndefined();
    await renouveler(app, ailleurs).expect(401);
    await renouveler(app, cookieDe(ici)!).expect(401);
    await renouveler(app, cookieDe(change)!).expect(200);
  });

  it('un téléphone reçoit son jeton en JSON et le présente dans le corps', async () => {
    const app = leServeur();
    const connexion = await connecter(app, 'awa@exemple.cd', { 'x-humalis-mobile': '1' });
    expect(connexion.body.data.refreshToken).toBeTruthy();
    expect(cookieDe(connexion)).toBeUndefined();
    const suite = await request(app).post('/auth/refresh').set('x-humalis-mobile', '1').send({ refreshToken: connexion.body.data.refreshToken }).expect(200);
    expect(suite.body.data.refreshToken).toBeTruthy();
    expect(suite.body.data.refreshToken).not.toBe(connexion.body.data.refreshToken);
  });

  it('refuse une durée illisible avec une phrase claire', () => {
    expect(lireDuree(undefined, '3d', 'HUMALIS_SESSION')).toBe(3 * JOUR);
    expect(lireDuree('12h', '3d', 'HUMALIS_SESSION')).toBe(JOUR / 2);
    expect(() => lireDuree('trois jours', '3d', 'HUMALIS_SESSION')).toThrow('HUMALIS_SESSION doit être une durée');
  });
});

describe('le coffre des clés', () => {
  it('sans ENCRYPTION_KEY, fermé : le serveur marche, /auth/cles répond 503 à un admin et 401 à un visiteur', async () => {
    const coffre = await ouvrirCoffre(null, { ENCRYPTION_KEY: '' });
    expect(coffre).toBeNull();
    const app = leServeur({ coffre });
    await request(app).get('/auth/cles').expect(401);
    const jeton = (await connecter(app)).body.data.token;
    await request(app).get('/auth/cles').set('authorization', 'Bearer ' + jeton).expect(503);
  });

  it('une ENCRYPTION_KEY de mauvaise taille laisse le coffre fermé, sans arrêter le serveur', async () => {
    expect(await ouvrirCoffre(null, { ENCRYPTION_KEY: 'trop-courte' })).toBeNull();
  });${serveur.connexionGoogle ? `

  it('une clé enregistrée sert tout de suite, sans redémarrer ; rien ne ressort en clair ; débranchée, elle se tait', async () => {
    const env: NodeJS.ProcessEnv = { ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64') };
    const coffre = await ouvrirCoffre(null, env);
    const app = leServeur({ coffre, googleClientId: () => env.GOOGLE_CLIENT_ID });
    const admin = (await connecter(app)).body.data.token;
    const utilisateur = (await connecter(app, 'awa@exemple.cd')).body.data.token;
    const avecJeton = (jeton: string) => ({ authorization: 'Bearer ' + jeton });
    expect((await request(app).get('/auth/google').expect(200)).body.clientId).toBeNull();
    await request(app).put('/auth/cles/GOOGLE_CLIENT_ID').set(avecJeton(utilisateur)).send({ value: 'id-de-test' }).expect(403);
    await request(app).put('/auth/cles/GOOGLE_CLIENT_ID').send({ value: 'id-de-test' }).expect(401);
    await request(app).put('/auth/cles/JWT_SECRET').set(avecJeton(admin)).send({ value: 'non' }).expect(400);
    await request(app).put('/auth/cles/GOOGLE_CLIENT_ID').set(avecJeton(admin)).send({ value: 'id-de-test-abcd' }).expect(200);
    expect((await request(app).get('/auth/google').expect(200)).body.clientId).toBe('id-de-test-abcd');
    const etat = await request(app).get('/auth/cles').set(avecJeton(admin)).expect(200);
    expect(JSON.stringify(etat.body)).not.toContain('id-de-test-abcd');
    await request(app).delete('/auth/cles/GOOGLE_CLIENT_ID').set(avecJeton(admin)).expect(200);
    expect((await request(app).get('/auth/google').expect(200)).body.clientId).toBeNull();
  });

  it('un envoi depuis une page sans jeton CSRF est refusé', async () => {
    const coffre = await ouvrirCoffre(null, { ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64') });
    const app = leServeur({ coffre });
    const cookies = ([] as string[]).concat((await connecter(app)).headers['set-cookie']);
    const session = cookies.find((c) => c.startsWith('astratra_session='))!.split(';')[0];
    await request(app).put('/auth/cles/GOOGLE_CLIENT_ID').set('cookie', session).send({ value: 'id' }).expect(403);
  });` : ''}
});

`;
}

/** Ce que le LISEZMOI ajoute pour « telecharger bon de … » et « fidelite … ». */
function lisezmoiEnPlus(serveur: ServeurRI): string {
  const bons = serveur.routes.filter((r) => r.bon).map((r) => `\`GET ${adresseApi(r.adresse)}/:id/bon\``);
  const lignes: string[] = [
    ...(bons.length > 0 ? [`\nLe bon d'une fiche, en PDF, avec les mêmes droits que sa lecture et jamais gardé en cache : ${bons.join(', ')}.`] : []),
    ...(serveur.fidelite
      ? [`\nLa carte de fidélité d'un client, calculée sur les fiches, réservée à l'admin et sans écriture : \`GET /api/fidelite/<${serveur.fidelite.champ}>\` rend \`{ tampons, objectif, restant, recompenses, recompense }\`. Les récompenses données ne sont pas enregistrées : \`recompenses\` compte celles qui ont été gagnées.`]
      : []),
  ];
  for (const route of serveur.routes) {
    const donnee = serveur.donnees.find((d) => d.nom === route.donnee);
    const champ = donnee ? champFichier(donnee) : undefined;
    if (!champ) continue;
    const adresse = cheminDeRoute(route);
    lignes.push(`\nLes fichiers de « ${route.donnee} » : \`POST ${adresse}\` reçoit un formulaire \`multipart/form-data\`, le fichier sous le nom \`${camel(champ.nom)}\` et les autres champs à côté ; l'extension et la taille (au plus ${champ.type.octets ?? 0} octets) sont vérifiées en lisant, et le fichier est rangé sous un nom tiré au hasard, dans le dossier \`HUMALIS_STOCKAGE\` (\`donnees/fichiers\` par défaut) ou dans un seau compatible S3 (\`HUMALIS_STOCKAGE=s3://seau\` et \`HUMALIS_S3_POINT\`, \`HUMALIS_S3_CLE\`, \`HUMALIS_S3_SECRET\`, \`HUMALIS_S3_REGION\`). La fiche garde \`{ nom, type, taille, cle }\` ; les réponses donnent \`{ nom, type, taille, pages, adresse }\`, jamais la clé. \`GET ${adresse}/:id/${camel(champ.nom)}\` sert le fichier à qui peut lire la fiche (plages \`Range\` comprises),${EXTENSIONS_ARCHIVES.some((e) => JSON.parse(regleFichier(champ)).extensions.includes(e)) ? ` et \`GET ${adresse}/:id/${camel(champ.nom)}/pages/:n\` la page n d'une archive d'images (CBZ, EPUB), indexée à la réception (\`pages\` en donne le nombre, 0 pour une archive illisible ou piégée, \`src/humalis/archives.ts\`) ;` : ''} \`DELETE ${adresse}/:id\` l'efface avec sa fiche. Ce dossier (ou ce seau) se sauvegarde à part : la sauvegarde de la base ne le copie pas (\`src/humalis/fichiers.ts\`).`);
  }
  if (avecMcp(serveur)) lignes.push(lisezmoiMcp(serveur));
  if (serveur.inscriptionLibre) {
    lignes.push(`\nL'inscription libre : \`POST /auth/inscription\` (\`{ email, motDePasse, champs }\`, dix par heure et par adresse IP) crée un compte au rôle « ${serveur.inscriptionLibre.role} », qui ne se connecte qu'après \`POST /auth/confirmation\` (\`{ jeton }\`, le jeton du lien, valable 24 heures). La réponse est la même que l'adresse ait déjà un compte ou non ; une inscription jamais confirmée est vidée au bout de sept jours.`);
  }
  if (serveur.invitations || serveur.inscriptionLibre || serveur.motDePasseOublie) {
    lignes.push(`\nLes liens envoyés par e-mail ont besoin du serveur d'envoi (\`HUMALIS_EMAILS_HOTE\`, \`HUMALIS_EMAILS_PORT\`, \`HUMALIS_EMAILS_EXPEDITEUR\`) et de \`HUMALIS_ADRESSE_SITE\`. Le jeton est dans le fragment de l'adresse, le serveur n'en garde que l'empreinte, et il ne sert qu'une fois (\`src/humalis/comptes.ts\`).`);
  } else if (serveur.emails) {
    lignes.push(`\nLes e-mails partent par SMTP, vers le serveur d'envoi choisi dans le \`.env\` : \`HUMALIS_EMAILS_HOTE\`, \`HUMALIS_EMAILS_PORT\`, \`HUMALIS_EMAILS_EXPEDITEUR\`, et si besoin \`HUMALIS_EMAILS_UTILISATEUR\` et \`HUMALIS_EMAILS_MOT_DE_PASSE\` (\`src/humalis/emails.ts\`).`);
  }
  if (serveur.transcription) {
    lignes.push(`\n« transcrire » envoie le fichier d'une fiche au service de transcription choisi dans le \`.env\` : \`HUMALIS_TRANSCRIPTION_ADRESSE\` (au format \`/v1/audio/transcriptions\` ; whisper.cpp le sert avec \`whisper-server --inference-path /v1/audio/transcriptions\`), et si besoin \`HUMALIS_TRANSCRIPTION_MODELE\` et \`HUMALIS_TRANSCRIPTION_CLE\`. Rien par défaut : sans adresse, chaque transcription est refusée avec un message clair (\`src/humalis/transcription.ts\`).`);
  }
  return lignes.length > 0 ? lignes.join('\n') + '\n' : '';
}

/** Ce que le LISEZMOI dit des tableaux de données, pour un serveur qui en lit (tâches et actions). */
function lisezmoiTableaux(serveur: ServeurRI): string {
  if (!lisDesTableaux(serveur)) return '';
  return `
## Les tableaux de données

Les tâches et les actions qui lisent un tableau (\`lire tableau "…"\`) ne lisent que dans un seul dossier :
\`donnees-tableaux/\` (ou celui de \`HUMALIS_DOSSIER_TABLEAUX\`), où la compilation a recopié les fichiers lus. Un
chemin qui en sort, un lien symbolique vers l'extérieur ou une adresse réseau sont refusés.

Le calcul se fait avec DuckDB (\`@duckdb/node-api\`, dépendance facultative : \`npm install\` l'installe quand la
plateforme le permet), sinon en mémoire, avec les mêmes résultats ; \`HUMALIS_DONNEES=repli\` impose le calcul en
mémoire. DuckDB est fermé avant toute requête : ni extension installée ou chargée, ni accès hors du dossier, ni
réglage changé ensuite. Sa mémoire (en Mo) et son nombre de fils se règlent dans le \`.env\` :
\`HUMALIS_DUCKDB_MEMOIRE\`, \`HUMALIS_DUCKDB_FILS\`. Ses licences sont dans \`LICENCES-TIERCES.md\`.
`;
}

function lisezmoi(serveur: ServeurRI, options: OptionsServeur): string {
  const routes = serveur.routes
    .map((r) => `| \`${adresseApi(r.adresse)}\` | ${r.donnee} | ${decrireDroits(r.droits, r.conditions)} |`)
    .join('\n');
  return `# Serveur « ${serveur.nom} »

Produit par Humalis depuis \`${options.source}\`. La sécurité (connexion,
sessions, rôles, protection CSRF, limites, en-têtes) vient des packs
Astratra (\`@astratra/saas-kit\`, \`@astratra/security\`) ; le code produit les
assemble, décrit les données et vérifie la forme des envois.

Il faut Node.js 24 (et son npm 11 : avec npm 10, \`npm install\` peut
échouer sur l'erreur « edgesOut », un bug de npm).

\`\`\`sh
npm install
cp .env.exemple .env      # puis remplis JWT_SECRET et l'administrateur
npm test                  # vérifie chaque règle d'accès
npm run build && npm start
\`\`\`

Sans \`DATABASE_URL\`, les données restent en mémoire (développement). Avec,
chaque donnée a sa table, ou sa collection dans une base de documents (\`${serveur.donnees.map((d) => nomTable(d.nom)).join('`, `')}\`).

## Les routes

| Adresse | Donnée | Qui peut quoi |
|---|---|---|
${routes}

Chaque adresse accepte \`GET\` (liste), \`GET /:id\`, \`POST\`, \`PATCH /:id\` et
\`DELETE /:id\`. Une action sans règle est refusée à tout le monde (403).

La liste se filtre par les champs de la donnée, comparés par égalité :
\`GET /api/…?champ=valeur\` (une autre clé est ignorée), et se découpe avec
\`?limite=20&depuis=40\`. Une lecture que tout le monde peut faire est gardée
30 secondes par le navigateur (\`Cache-Control: public\`, avec ETag) ; une
lecture réservée ne l'est jamais (\`private, no-store\`). Les réponses de plus
de 1 Ko partent compressées (brotli ou gzip).
Se connecter : \`POST /auth/login\` avec \`{ "email", "password" }\`.
${lisezmoiEnPlus(serveur)}${lisezmoiTableaux(serveur)}${lisezmoiExploitation(serveur)}${LISEZMOI_EVOLUTION}
## La sécurité et ses mises à jour

Toute la sécurité vient des packs Astratra (\`@astratra/saas-kit\`,
\`@astratra/security\`, \`@astratra/store-postgres\`), à des versions
exactes. Pour savoir si ce projet est en retard sur ton Humalis :
\`humalis packs --verifier .\` ; pour passer aux nouvelles versions,
recompile ton programme. Pour les failles connues des autres
dépendances : \`npm audit\`.

\`npm run audit:deps\` (failles connues, il faut le package-lock.json) et
\`npm run audit:secrets\` (secrets écrits en dur dans un journal ou une réponse)
le disent aussi, avec un code de sortie pour une chaîne d'intégration.

## La session

Elle se renouvelle tant que la personne revient : sans venir pendant
\`HUMALIS_SESSION\` (3 jours), ou \`HUMALIS_SESSION_MAX\` (30 jours) après la
connexion même en revenant chaque jour, il faut se reconnecter. Le serveur vérifie
ces deux bornes (un jeton d'accès déjà délivré vit encore 15 minutes au plus).
Les jetons de renouvellement tournent à chaque usage : un jeton rejoué, la
déconnexion ou un changement de mot de passe ferment la session. Le navigateur les
reçoit dans un cookie HttpOnly limité à \`/auth\` ; la table
\`sessions_renouvellement\` n'en garde que l'empreinte.${avecTablesExistantes(serveur) ? `

Sur une base qui existe déjà (comptes déjà présents dans \`astratra_users\`) :
- \`HUMALIS_CHAMP_MOT_DE_PASSE\` : le nom du champ qui porte l'empreinte du mot de passe (\`passwordHash\` par défaut).
- \`HUMALIS_TABLE_RENOUVELLEMENTS\` : le nom de la table des jetons de renouvellement (\`sessions_renouvellement\` par défaut ; si elle existe déjà, le serveur lit ses colonnes telles quelles sans la modifier).
- \`HUMALIS_TABLE_JETONS_REVOQUES\` et \`HUMALIS_TABLE_COMPTES_REVOQUES\` : les tables de révocation des jetons et comptes (\`jetons_fermes\` et \`comptes_fermes\` par défaut ; s'adaptent aux colonnes existantes sans rien modifier).
- \`HUMALIS_JWT_EMETTEUR\` et \`HUMALIS_JWT_AUDIENCE\` : l'émetteur (\`iss\`) et l'audience (\`aud\`) des jetons JWT partagés avec une autre application.` : ''}

## Facultatif : le coffre des clés

Sans cette variable, rien n'est chargé et le serveur marche pareil (\`.env.exemple\`).

- \`ENCRYPTION_KEY\` : les clés de service se rangent chiffrées dans la table
  \`coffre_cles\` (en mémoire sans \`DATABASE_URL\`) et se modifient sans redémarrer.
  Routes réservées à l'admin, avec le jeton CSRF : \`GET /auth/cles\` (jamais une valeur
  secrète, seulement ses 4 derniers caractères), \`PUT /auth/cles/:cle\` avec
  \`{ "value": "…" }\`, \`DELETE /auth/cles/:cle\`. La valeur du coffre passe avant le \`.env\`.
- **Changer \`ENCRYPTION_KEY\` sans coupure** : mets la nouvelle clé (\`openssl rand -base64 32\`)
  dans \`ENCRYPTION_KEY\` et l'ancienne dans \`HUMALIS_COFFRE_ANCIENNES_CLES\` (plusieurs, séparées
  par des virgules), puis redémarre. Tout reste lu ; au démarrage, chaque valeur d'une ancienne clé
  est réécrite avec la nouvelle${serveur.doubleAuthentification ? ', comme les secrets de la double authentification' : ''}, et le journal dit quand
  \`HUMALIS_COFFRE_ANCIENNES_CLES\` peut se retirer.${serveur.doubleAuthentification ? ` Les codes de secours donnés avant le
  changement ne servent que tant que l'ancienne clé est là : ensuite, chacun en refait depuis son
  compte (son code à six chiffres suffit).` : ''} Plusieurs exemplaires du serveur : donne d'abord à
  chacun la nouvelle clé dans \`HUMALIS_COFFRE_ANCIENNES_CLES\` (il la lit sans encore s'en servir),
  puis échange les deux clés partout ; l'ancienne se retire quand le journal d'un démarrage fait
  après l'échange le dit.
- **Une clé qui a fui** : son identifiant (le journal le donne à l'ouverture du coffre) dans
  \`HUMALIS_COFFRE_CLES_REVOQUEES\`. Elle est refusée tout de suite, même encore listée ; ce qu'elle a
  chiffré n'est plus lu (le .env sert à sa place) : redonne ces valeurs dans \`/auth/cles\`.

Ce dossier est réécrit à chaque compilation Humalis (fichier \`${MARQUE_SERVEUR}\`).
`;
}

/**
 * « connexion google » : la fenêtre de Google rend un jeton d'identité ; le pack de sécurité le
 * vérifie (signature, émetteur, destinataire, nonce). Seul un compte déjà connu du serveur, dont
 * Google confirme l'adresse, ouvre sa session — la même que /auth/login (issueSession).
 */
/** « changer le mot de passe » : celui du compte connecté, après vérification de l'actuel. */
const routeMotDePasse = (serveur: ServeurRI, hybride = false) => {
  const magasinRevocations = avecMcpServeur(serveur) ? 'revocationsDesSessions' : 'revocations';
  const fermerSessions = `          // Dit avant ET après avoir coupé le renouvellement : avant, pour qu'une connexion en cours voie la marque ; après,
          // pour qu'un jeton d'accès rendu entre-temps soit plus ancien qu'elle.
          await ${magasinRevocations}.revokeAllForUser?.(String(compte.id), Date.now());
          await renouvellement.revokeAllForUser(String(compte.id));
          const avant = Date.now();
          await ${magasinRevocations}.revokeAllForUser?.(String(compte.id), avant);
${hybride ? '          await sessionsDuServeur?.deleteForUser(String(compte.id));\n' : ''}          // Le champ iat d'un jeton est en secondes entières : la nouvelle session naît à la seconde suivante pour ne pas être fermée avec les anciennes.
          const attenteSeconde = 1000 - (avant % 1000) + 2;
          await new Promise((ok) => setTimeout(ok, attenteSeconde));`;
  return `
      // « changer le mot de passe » : le compte connecté donne l'actuel ; un nouveau trop faible est refusé.
      // Le limiteur compte les essais comme pour la connexion : on devine un secret.
      const routeMotDePasse = express.Router();
      routeMotDePasse.post('/', createLoginLimiter() as unknown as RequestHandler, authMiddleware, csrfMiddleware, async (req, res, next) => {
        try {
          const corps = (req.body ?? {}) as { actuel?: unknown; nouveau?: unknown${serveur.codeMotDePasse ? '; code?: unknown' : ''} };
          const actuel = typeof corps.actuel === 'string' ? corps.actuel : '';
          const nouveau = typeof corps.nouveau === 'string' ? corps.nouveau : '';
          const id = (req as unknown as { user?: { id?: unknown } }).user?.id;
          const compte = typeof id === 'string' ? await usersStore.findById(id) : null;
          if (!compte) {
            res.status(401).json({ erreur: 'connecte-toi de nouveau' });
            return;
          }
          if (typeof compte.passwordHash !== 'string' || !(await verifyPasswordHash(actuel, compte.passwordHash))) {
            res.status(403).json({ erreur: 'le mot de passe actuel est incorrect' });
            return;
          }
          if (!isStrongPassword(nouveau)) {
            res.status(400).json({ erreur: 'le nouveau mot de passe est trop faible : au moins 8 caractères, avec une majuscule, une minuscule, un chiffre et un signe' });
            return;
          }
${serveur.codeMotDePasse ? `          // « code avant de changer le mot de passe » : sans code, il part ; avec, il est vérifié une seule fois.
          try {
            await securite.avantMotDePasse(compte as never, corps.code);
          } catch (refus) {
            if (!(refus instanceof RefusProtection)) throw refus;
            res.status(refus.statut).json({ erreur: refus.message, ...refus.plus });
            return;
          }
` : ''}          await usersStore.update(String(compte.id), { passwordHash: await hashPassword(nouveau) });
${avecSecurite(serveur) ? `          await securite.apresChangementMotDePasse(compte as never, ${serveur.codeMotDePasse ? 'true' : 'false'});
` : ''}          // Celui qui change son mot de passe ferme peut-être la porte à un voleur : toutes les sessions de ce compte s'arrêtent, celle-ci repart.
${avecNotifications(serveur) ? `          const garder = await notifications.garderCetAppareil(req, String(compte.id));
${fermerSessions}
          const neuve = await issueSession(res, compte);
          await garder(neuve);
          res.json({ change: true, ...neuve });` : `${fermerSessions}
          res.json({ change: true, ...(await issueSession(res, compte)) });`}
        } catch (erreur) {
          next(erreur);
        }
      });
      app.use('/auth/mot-de-passe', routeMotDePasse);
`;
};

/**
 * « telecharger bon de … » : les mêmes gardes que la lecture de la route, et jamais gardé en cache,
 * même sur une route publique : c'est un fichier nominatif.
 */
/**
 * Le temps réel : une page qui lit une route « en direct » apprend qu'elle a changé.
 * Aucune donnée ne passe par ce canal : la page relit par la route normale, avec ses droits.
 */
function routeDirect(variable: string, garde: string, cle: string, separee?: { separation: string; regles: string }): string {
  // Une donnée séparée : chacun n'écoute que son groupe ; un admin écoute tout.
  if (separee) {
    return `      ${variable}.get('/direct', ${garde}, (req, res) => {
        const portee = porteeDe(moiDe(req), ${separee.separation}, ${separee.regles});
        if (!portee) {
          res.status(403).json({ erreur: REFUS_FICHES });
          return;
        }
        const groupe = ${separee.separation} ? portee.egal[${separee.separation}.champ] : undefined;
        direct.ecouter(groupe === undefined ? ${JSON.stringify(cle)} : ${JSON.stringify(cle + '|')} + groupe, req, res);
      });
`;
  }
  return `      ${variable}.get('/direct', ${garde}, (req, res) => direct.ecouter(${JSON.stringify(cle)}, req, res));
`;
}

/** Les données dont une route est « en cache » : leurs écritures vident les copies. */
const donneesEnCache = (serveur: ServeurRI): Set<string> => new Set(serveur.routes.filter((r) => r.cache !== undefined).map((r) => r.donnee));

/** Ce qu'un envoi réussi sur cette route doit annoncer : sa donnée, et celles qu'elle crée au passage. */
function clesAnnoncees(serveur: ServeurRI, route: ServeurRI['routes'][number]): string[] {
  const ecoutees = new Set(serveur.routes.filter((r) => r.direct || r.cache !== undefined).map((r) => r.donnee));
  return [...new Set([route.donnee, ...(route.creations ?? []).map((c) => c.donnee)])].filter((d) => ecoutees.has(d));
}

/** humalis/direct.ts : un seul serveur en mémoire, plusieurs serveurs par PostgreSQL. */
const DIRECT = String.raw`import { randomUUID } from 'node:crypto';
import type { Request, RequestHandler, Response } from 'express';
import type pg from 'pg';

/**
 * Produit par Humalis : le temps réel des pages qui lisent « en direct ».
 * Ce canal annonce seulement qu'une donnée a changé ; la page relit ensuite la route
 * normale, avec ses droits. Avec DATABASE_URL, l'annonce passe par PostgreSQL
 * (NOTIFY) : tous les exemplaires du serveur la reçoivent.
 */
const CANAL = 'humalis_direct';
const MAXIMUM = Number(process.env.HUMALIS_DIRECT_MAX ?? 10000);
const TAMPON = 64 * 1024;
/** Personne ne prend les places des autres : trente écoutes par compte ; sans compte, un dixième des places par adresse. */
const PAR_COMPTE = 30;
const PAR_ADRESSE = Math.max(1, Math.floor(MAXIMUM / 10));
/** Une écoute finit au bout d'une heure : la page en rouvre une, et ses droits sont vérifiés de nouveau. */
const DUREE = 60 * 60 * 1000;

const ecoutes = new Map<string, Set<Response>>();
const parPersonne = new Map<string, number>();
let total = 0;
let pool: pg.Pool | null = null;
const enAttente = new Set<string>();
let minuteur: ReturnType<typeof setTimeout> | undefined;

/** Un client trop lent est fermé plutôt que de gonfler la mémoire : il se reconnectera et relira. */
function ecrire(res: Response, texte: string): void {
  if (res.writableLength > TAMPON) res.end();
  else res.write(texte);
}

/** Ce qui suit les annonces : le cache se vide (ici tout de suite, puis à la réception chez chacun). */
const suiveurs: { local: (cle: string) => void; distant: (cle: string) => void }[] = [];

/** Les pages ouvertes ici qui lisent cette donnée « en direct » : elles relisent la route. */
function prevenirLesPages(cle: string): void {
  for (const res of ecoutes.get(cle) ?? []) ecrire(res, 'data: change\n\n');
}

/** Une annonce reçue d'un autre exemplaire (Redis, PostgreSQL, la base) : le cache d'ici suit, et les pages relisent. */
function diffuser(cle: string): void {
  for (const suiveur of suiveurs) suiveur.distant(cle);
  prevenirLesPages(cle);
}

/** HUMALIS_CACHE_ADRESSE : Redis porte les annonces à tous les exemplaires ; s'il manque, la base reprend. */
let relais: { pret(): boolean; publier(canal: string, message: string): Promise<void> } | null = null;

function publier(): void {
  minuteur = undefined;
  const cles = [...enAttente];
  enAttente.clear();
  for (const cle of cles) {
    // Une annonce faite ici et livrée ici sans relais ne repasse pas par le cache : il a déjà été vidé (avant la réponse
    // d'une route, ou par « annoncer »). Le revider 100 ms plus tard faisait perdre la copie gardée entre-temps, selon
    // la charge de la machine.
    if (relais?.pret()) relais.publier(CANAL, cle).catch(() => (pool ? pool.query('SELECT pg_notify($1, $2)', [CANAL, cle]).catch(() => prevenirLesPages(cle)) : prevenirLesPages(cle)));
    else if (pool) pool.query('SELECT pg_notify($1, $2)', [CANAL, cle]).catch(() => prevenirLesPages(cle));
    else if (sonde) {
      // Ici tout de suite ; les autres exemplaires l'apprennent par la base, à leur prochain coup d'œil.
      prevenirLesPages(cle);
      sonde.publier(cle).catch(() => undefined);
    } else prevenirLesPages(cle);
  }
}

/** Une base sans écoute (MySQL, MariaDB, documents) : les annonces y sont écrites, et chacun les relit chaque seconde. */
export interface CanalSonde {
  publier(cle: string): Promise<void>;
  /** Les annonces des dernières secondes, chacune avec un numéro unique. */
  recentes(): Promise<{ numero: string; cle: string }[]>;
}
let sonde: CanalSonde | null = null;

/** Plusieurs envois rapprochés ne font qu'une annonce. */
/**
 * « parUneRoute » : l'écriture d'une route a déjà vidé le cache avant de répondre (cacheHumalis.ecriture). Le revider ici,
 * à « finish », arrivait parfois après la lecture suivante, qui ne gardait alors pas sa copie (essai instable, 1er déc.).
 */
function annoncer(cle: string, parUneRoute = false): void {
  if (!parUneRoute) for (const suiveur of suiveurs) suiveur.local(cle);
  enAttente.add(cle);
  minuteur ??= setTimeout(publier, 100);
}

// Un seul battement pour tout le monde : le navigateur sait ainsi que la liaison vit encore.
setInterval(() => {
  for (const liste of ecoutes.values()) for (const res of liste) ecrire(res, 'event: present\ndata: 1\n\n');
}, 25000).unref();

export const direct = {
  /** Une écriture faite ailleurs qu'une route (action, tâche). */
  annonce: (cle: string): void => annoncer(cle),

  /** Le cache suit les annonces : « local » pour celles faites ici, « distant » pour toutes celles reçues. */
  suivre(local: (cle: string) => void, distant: (cle: string) => void): void {
    suiveurs.push({ local, distant });
  },

  /** Redis (HUMALIS_CACHE_ADRESSE) : les annonces passent par lui, et celles qu'il apporte sont diffusées ici. */
  relayer(par: { pret(): boolean; publier(canal: string, message: string): Promise<void>; abonner(canal: string, faire: (message: string) => void): void }): void {
    relais = par;
    par.abonner(CANAL, diffuser);
  },

  ecouter(cle: string, req: Request, res: Response): void {
    if (total >= MAXIMUM) {
      res.status(503).end();
      return;
    }
    const compte = (req as unknown as { user?: { id?: unknown } }).user?.id;
    const personne = compte === undefined || compte === null ? 'adresse ' + String(req.ip ?? '') : 'compte ' + String(compte);
    const dejaOuvertes = parPersonne.get(personne) ?? 0;
    if (dejaOuvertes >= (personne.startsWith('compte ') ? PAR_COMPTE : PAR_ADRESSE)) {
      res.status(429).set('Retry-After', '60').end();
      return;
    }
    parPersonne.set(personne, dejaOuvertes + 1);
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no', Connection: 'keep-alive' });
    res.write(': ouvert\n\n');
    const fin = setTimeout(() => res.end(), DUREE);
    fin.unref();
    const liste = ecoutes.get(cle) ?? new Set<Response>();
    ecoutes.set(cle, liste);
    liste.add(res);
    total++;
    req.on('close', () => {
      clearTimeout(fin);
      if (liste.delete(res)) {
        total--;
        const restent = (parPersonne.get(personne) ?? 1) - 1;
        if (restent > 0) parPersonne.set(personne, restent);
        else parPersonne.delete(personne);
      }
      // Une clé par groupe : sans cela, chaque groupe déjà écouté laisserait une liste vide.
      if (liste.size === 0 && ecoutes.get(cle) === liste) ecoutes.delete(cle);
    });
  },

  /** Après un envoi réussi, annonce ces données. */
  apres(cles: string[]): RequestHandler {
    return (req, res, next) => {
      if (req.method !== 'GET') {
        res.on('finish', () => {
          if (res.statusCode >= 400) return;
          // Une donnée séparée : l'annonce va à son groupe et aux admins, jamais aux autres groupes.
          const groupe = res.locals.groupeDirect;
          for (const cle of cles) annoncer(typeof groupe === 'string' ? cle + '|' + groupe : cle, true);
          if (typeof groupe === 'string') for (const cle of cles) annoncer(cle, true);
        });
      }
      next();
    };
  },

  /** Plusieurs exemplaires du serveur : chacun écoute PostgreSQL. Une coupure fait relire tout le monde. */
  async brancher(base: pg.Pool): Promise<void> {
    pool = base;
    let dejaBranche = false;
    let essai: { jeton: string; recu: () => void } | null = null;
    const ecouterBase = async (): Promise<void> => {
      try {
        const client = await base.connect();
        client.on('notification', (message) => {
          if (essai !== null && message.payload === essai.jeton) return essai.recu();
          if (message.payload) diffuser(message.payload);
        });
        client.once('error', () => {
          client.release(true);
          setTimeout(() => void ecouterBase(), 2000);
        });
        await client.query('LISTEN ' + CANAL);
        if (dejaBranche) for (const cle of ecoutes.keys()) diffuser(cle);
        dejaBranche = true;
      } catch {
        setTimeout(() => void ecouterBase(), 2000);
      }
    };
    await ecouterBase();
    // Une annonce d'essai, sans retarder le démarrage : un relais de connexions en mode transaction l'avale sans
    // rien dire, et les autres exemplaires ne verraient jamais les changements.
    void (async () => {
      const jeton = 'humalis-essai-' + randomUUID();
      const revenue = await new Promise<boolean>((resoudre) => {
        const delai = setTimeout(() => resoudre(false), 5000);
        essai = { jeton, recu: () => { clearTimeout(delai); resoudre(true); } };
        base.query('SELECT pg_notify($1, $2)', [CANAL, jeton]).catch(() => { clearTimeout(delai); resoudre(false); });
      });
      essai = null;
      if (!revenue) {
        console.warn("Les annonces en direct ne reviennent pas de PostgreSQL : DATABASE_URL passe sans doute par un relais de connexions en mode transaction. Les autres exemplaires du serveur ne verront pas les changements en direct : donnez l'adresse directe de la base.");
      }
    })();
  },

  /** Plusieurs exemplaires sur une base sans écoute : chaque seconde, les annonces récentes sont relues. */
  sonder(canal: CanalSonde): void {
    sonde = canal;
    const vues = new Map<string, number>();
    const regarder = async (): Promise<void> => {
      try {
        const maintenant = Date.now();
        for (const { numero, cle } of await canal.recentes()) {
          if (vues.has(numero)) continue;
          vues.set(numero, maintenant);
          // Les annonces d'avant le démarrage ne concernent personne ici.
          if (premier) continue;
          diffuser(cle);
        }
        for (const [numero, quand] of vues) if (maintenant - quand > 60_000) vues.delete(numero);
        premier = false;
      } catch {
        // La base revient : on regardera au prochain coup.
      }
    };
    let premier = true;
    setInterval(() => void regarder(), 1000).unref();
    void regarder();
  },
};
`;

function routeBon(variable: string, route: ServeurRI['routes'][number], garde: string, schema: string, donnee: string, separee = false, voir = '', verifChemin = ''): string {
  const fichier = simplifier(route.donnee).replace(/_/g, '-');
  return `      ${variable}.get('/:id/bon', lecturePrivee, ${garde}, async (req, res, next) => {
        try {
${voir}          const trouve = ${separee ? 'visible' : `await stockages.${donnee}.trouver(String(req.params.id))`};
          if (!trouve) {
            res.status(404).json({ erreur: introuvable('${route.donnee}') });
            return;
          }
${verifChemin}          const fichier = await creerBon({ boutique: BOUTIQUE, donnee: '${route.donnee}', schema: ${schema}, fiche: trouve });
          // L'identifiant vient de la base : ses seuls lettres et chiffres vont dans le nom du fichier.
          const court = String(trouve.id).replace(/[^A-Za-z0-9]/g, '').slice(0, 8);
          res.set('Content-Type', 'application/pdf');
          res.set('Content-Disposition', \`attachment; filename="bon-de-${fichier}-\${court}.pdf"\`);
          res.send(fichier);
        } catch (erreur) {
          next(erreur);
        }
      });
`;
}

/**
 * « fidelite par telephone de commande » : une lecture réservée à l'admin, car la valeur est un numéro
 * de téléphone. Aucune écriture : seul GET existe, et sans valeur il n'y a pas de liste.
 */
function routeFidelite(fidelite: NonNullable<ServeurRI['fidelite']>): string {
  const egal = `{ ${camel('statut')}: ${JSON.stringify(fidelite.statut)} }`;
  return `      // « fidelite par ${fidelite.champ} de ${fidelite.donnee} » : seul l'admin lit une carte ; personne n'y écrit.
      const routeFidelite = express.Router();
      routeFidelite.get('/:valeur', lecturePrivee, ...acces.seulAdmin, async (req, res, next) => {
        try {
          const numero = sansSeparateurs(String(req.params.valeur));
          if (numero === '') {
            res.status(400).json({ erreur: 'la valeur « ${fidelite.champ} » est vide' });
            return;
          }
          // Le stockage filtre lui-même : seules les fiches de ce client avec ce statut reviennent.
          const fiches = await stockages.${camel(fidelite.donnee)}.lister({ egal: ${egal}, numero: { champ: ${JSON.stringify(camel(fidelite.champ))}, valeur: numero } });
          res.json(carteDeFidelite(fiches.length, { parFiche: ${fidelite.tampons}, objectif: ${fidelite.objectif}, recompense: ${JSON.stringify(fidelite.recompense)} }));
        } catch (erreur) {
          next(erreur);
        }
      });
      app.use('/api/fidelite', routeFidelite);

`;
}

/**
 * Le PDF d'une fiche : le nom de la boutique, le titre, puis chaque champ en clair (sauf les images),
 * dans un tableau du pack @astratra/pdf qui ne coupe jamais une rangée entre deux pages.
 */
const BON = `import { drawTable, line, type PdfDocumentLike } from '@astratra/pdf';
import PDFDocument from 'pdfkit';
import type { Enregistrement } from './stockage.js';
import type { Schema, TypeChamp } from './verifier.js';

const MOIS_LONG = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeZone: 'UTC' });
const INSTANT = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeStyle: 'short' });
/** Les polices de base du PDF n'ont pas les espaces fines de la mise en forme française. */
const espaces = (texte: string) => texte.replace(/[\\u00a0\\u202f]/g, ' ');

const majuscule = (texte: string) => texte.charAt(0).toUpperCase() + texte.slice(1);
/** « prix_avant » → « Prix avant » ; « prixAvant » (le nom gardé par le serveur) → pareil. */
const libelle = (nom: string) => majuscule(nom.replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, (_, a: string, b: string) => \`\${a} \${b.toLowerCase()}\`));

function dateEnClair(valeur: string): string {
  const date = new Date(valeur);
  if (Number.isNaN(date.getTime())) return valeur;
  // Un jour sans heure reste ce jour-là, quel que soit le fuseau du serveur.
  return espaces(/^\\d{4}-\\d{2}-\\d{2}$/.test(valeur) ? MOIS_LONG.format(date) : INSTANT.format(date));
}

/** Une valeur lisible sur le papier ; une liste, une ligne par élément. */
export function enClair(type: TypeChamp, valeur: unknown): string {
  if (valeur === null || valeur === undefined || valeur === '') return '-';
  if (typeof type === 'object') {
    if ('liste' in type) return Array.isArray(valeur) && valeur.length > 0 ? valeur.map((v) => enClair(type.liste, v)).join('\\n') : '-';
    if (typeof valeur !== 'object') return '-';
    const fiche = valeur as Record<string, unknown>;
    return Object.entries(type.fiche).map(([nom, champ]) => enClair(champ, fiche[nom])).join(' · ');
  }
  if (type === 'booleen') return valeur === true ? 'Oui' : 'Non';
  if (type === 'nombre' && typeof valeur === 'number') return espaces(valeur.toLocaleString('fr-FR'));
  if (type === 'date' && typeof valeur === 'string') return dateEnClair(valeur);
  // Un fichier : son nom, jamais sa clé de rangement.
  if (type === 'fichier') return typeof valeur === 'object' ? String((valeur as { nom?: unknown }).nom ?? '-') : '-';
  return String(valeur);
}

const estImage = (type: TypeChamp): boolean => (typeof type === 'object' ? 'liste' in type && estImage(type.liste) : type === 'image');

/** Le document complet, en mémoire : une fiche tient en quelques pages. */
export function creerBon({ boutique, donnee, schema, fiche }: { boutique: string; donnee: string; schema: Schema; fiche: Enregistrement }): Promise<Buffer> {
  return new Promise((resoudre, rejeter) => {
    const titre = \`Bon de \${libelle(donnee).toLowerCase()}\`;
    const doc = new PDFDocument({ size: 'A4', margin: 50, info: { Title: titre, Author: boutique } });
    const morceaux: Buffer[] = [];
    doc.on('data', (morceau: Buffer) => morceaux.push(morceau));
    doc.on('end', () => resoudre(Buffer.concat(morceaux)));
    doc.on('error', rejeter);

    const papier = doc as unknown as PdfDocumentLike;
    const largeur = doc.page.width - 100;
    doc.font('Helvetica').fontSize(11).fillColor('#555555');
    line(papier, boutique, 50, 50, largeur);
    doc.font('Helvetica-Bold').fontSize(20).fillColor('#111111');
    line(papier, titre, 50, 68, largeur);
    doc.font('Helvetica').fontSize(10).fillColor('#555555');
    line(papier, \`N° \${String(fiche.id).slice(0, 8)}\`, 50, 96, largeur);

    const rangees = Object.entries(schema)
      .filter(([, type]) => !estImage(type))
      .map(([champ, type]) => ({ champ: libelle(champ), valeur: enClair(type, fiche[champ]) }));
    drawTable(papier, {
      x: 50,
      y: 122,
      width: largeur,
      columns: [
        { key: 'champ', label: 'Champ', width: 150 },
        { key: 'valeur', label: 'Valeur', wrap: true },
      ],
      rows: rangees,
      fontSize: 10,
      headerFontSize: 9,
      zebra: '#F7F7F7',
    });
    doc.end();
  });
}
`;

/**
 * La carte à tampons : le pack @astratra/loyalty compte le cycle en cours. La phrase ne fixe aucune durée :
 * aucun tampon ne se perd, tous les tampons du cycle portent donc le même jour.
 */
const FIDELITE = `import { createStampCard } from '@astratra/loyalty';

/** Produit par Humalis : la carte d'un client, recalculée à chaque lecture depuis ses fiches ; rien n'est stocké. */
const SANS_DUREE = '2000-01-01';

export interface RegleFidelite {
  parFiche: number;
  objectif: number;
  recompense: string;
}

export function carteDeFidelite(fiches: number, { parFiche, objectif, recompense }: RegleFidelite) {
  const total = fiches * parFiche;
  // Chaque récompense gagnée ferme un cycle : seul le reste compte sur la carte en cours.
  const reste = total % objectif;
  const etat = createStampCard({ threshold: objectif }).evaluate({ visits: Array.from({ length: reste }, () => ({ date: SANS_DUREE })) });
  return { tampons: etat.count, objectif, restant: etat.remaining, recompenses: Math.floor(total / objectif), recompense };
}
`;

/** Une fiche d'exemple, avec les valeurs valides de chaque champ. */
function ficheExemple(serveur: ServeurRI, nom: string): string {
  const donnee = serveur.donnees.find((d) => d.nom === nom)!;
  return `{ ${donnee.champs.map((c) => `${camel(c.nom)}: ${exempleDansLesBornes(c.type, c.bornes) ?? exempleChamp(c.type)}`).join(', ')} }`;
}

const ENTETE_TESTS = (stockages: string) => `import { beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createMemoryUsersStore, type UsersStore } from '@astratra/saas-kit';
import { hashPassword } from '@astratra/security';
import { creerServeur } from '../src/serveur.js';
import { creerStockageMemoire } from '../src/humalis/stockage.js';

const MOT_DE_PASSE = 'Essai-Solide-2026!';
const stockages = {
${stockages}
};
let app: Parameters<typeof request>[0];
let jetonAdmin = '';
let jetonUtilisateur = '';
const avec = (jeton: string) => ({ authorization: \`Bearer \${jeton}\` });

async function connecter(email: string): Promise<string> {
  const reponse = await request(app).post('/auth/login').send({ email, password: MOT_DE_PASSE }).expect(200);
  return reponse.body.data.token;
}

beforeAll(async () => {
  const usersStore = createMemoryUsersStore() as UsersStore;
  const passwordHash = await hashPassword(MOT_DE_PASSE);
  await usersStore.create({ email: 'admin@exemple.cd', role: 'admin', passwordHash });
  await usersStore.create({ email: 'awa@exemple.cd', role: 'utilisateur', passwordHash });
  app = creerServeur({ jwtSecret: 'secret-de-test-assez-long-pour-les-sessions', usersStore, stockages }) as never;
  jetonAdmin = await connecter('admin@exemple.cd');
  jetonUtilisateur = await connecter('awa@exemple.cd');
});
`;

/** Les tests produits du bon : les mêmes refus que la lecture de sa route, un vrai PDF, et un 404. */
function testsBon(serveur: ServeurRI): string {
  const stockages = serveur.donnees.map((d) => `  ${camel(d.nom)}: creerStockageMemoire(),`).join('\n');
  const blocs = serveur.routes.filter((r) => r.bon).map((route) => {
    const adresse = cheminDeRoute(route);
    const droitLecture = route.droits.lireUn ?? route.droits.lire;
    const refus = droitLecture === 'admin' || droitLecture?.startsWith('role:') ? [401, 403] : droitLecture === 'connecte' ? [401, 200] : [200, 200];
    return `describe('le bon de « ${route.donnee} »', () => {
  it('suit les droits de la lecture : visiteur ${refus[0]}, utilisateur ${refus[1]}', async () => {
    const fiche = await stockages.${camel(route.donnee)}.creer(${ficheExemple(serveur, route.donnee)});
    await request(app).get(\`${adresse}/\${fiche.id}/bon\`).expect(${refus[0]});
    await request(app).get(\`${adresse}/\${fiche.id}/bon\`).set(avec(jetonUtilisateur)).expect(${refus[1]});
  });

  it('rend un PDF à télécharger, jamais gardé en cache', async () => {
    const fiche = await stockages.${camel(route.donnee)}.creer(${ficheExemple(serveur, route.donnee)});
    const reponse = await request(app).get(\`${adresse}/\${fiche.id}/bon\`).set(avec(jetonAdmin)).buffer(true).parse((res, fin) => {
      const morceaux: Buffer[] = [];
      res.on('data', (m: Buffer) => morceaux.push(m));
      res.on('end', () => fin(null, Buffer.concat(morceaux)));
    }).expect(200);
    expect((reponse.body as Buffer).subarray(0, 4).toString()).toBe('%PDF');
    expect(reponse.headers['content-type']).toContain('application/pdf');
    expect(reponse.headers['content-disposition']).toMatch(/^attachment; filename="bon-de-[a-z0-9-]+-[A-Za-z0-9]{1,8}\\.pdf"$/);
    expect(reponse.headers['cache-control']).toBe('private, no-store');
  });

  it('404 pour une fiche qui n\\'existe pas', async () => {
    await request(app).get('${adresse}/inconnue/bon').set(avec(jetonAdmin)).expect(404);
  });
});`;
  });
  return `// Produit par Humalis : « telecharger bon de … » du serveur « ${serveur.nom} ».
${ENTETE_TESTS(stockages)}
${blocs.join('\n\n')}
`;
}

/** Les tests produits de la carte : lecture réservée à l'admin, écritures impossibles, calcul sur de vraies fiches. */
function testsFidelite(serveur: ServeurRI): string {
  const fidelite = serveur.fidelite!;
  const stockages = serveur.donnees.map((d) => `  ${camel(d.nom)}: creerStockageMemoire(),`).join('\n');
  const stockage = `stockages.${camel(fidelite.donnee)}`;
  const fiche = (numero: string, statut: string) => `{ ...${ficheExemple(serveur, fidelite.donnee)}, ${camel(fidelite.champ)}: ${JSON.stringify(numero)}, statut: ${JSON.stringify(statut)} }`;
  const compte = fidelite.tampons * 2;
  const reste = compte % fidelite.objectif;
  return `// Produit par Humalis : « fidelite par ${fidelite.champ} de ${fidelite.donnee} » du serveur « ${serveur.nom} ».
${ENTETE_TESTS(stockages)}
describe('la carte de fidélité', () => {
  it('seul l\\'admin la lit : visiteur 401, utilisateur 403', async () => {
    await request(app).get('/api/fidelite/111').expect(401);
    await request(app).get('/api/fidelite/111').set(avec(jetonUtilisateur)).expect(403);
    await request(app).get('/api/fidelite/111').set(avec(jetonAdmin)).expect(200);
  });

  it('jamais gardée en cache, et personne n\\'y écrit', async () => {
    const reponse = await request(app).get('/api/fidelite/111').set(avec(jetonAdmin));
    expect(reponse.headers['cache-control']).toBe('private, no-store');
    for (const methode of ['post', 'patch', 'put', 'delete'] as const) {
      const ecriture = await request(app)[methode]('/api/fidelite/111').set(avec(jetonAdmin)).send({});
      expect(ecriture.status).toBeGreaterThanOrEqual(400);
    }
  });

  it('compte les fiches de ce statut, quelle que soit l\\'écriture du numéro', async () => {
    await ${stockage}.creer(${fiche('+243 848-000', fidelite.statut)});
    await ${stockage}.creer(${fiche('243848000', fidelite.statut)});
    await ${stockage}.creer(${fiche('243848000', `pas-${fidelite.statut}`)});
    await ${stockage}.creer(${fiche('999', fidelite.statut)});
    const reponse = await request(app).get('/api/fidelite/' + encodeURIComponent('+243 848 000')).set(avec(jetonAdmin)).expect(200);
    expect(reponse.body).toEqual({
      tampons: ${reste},
      objectif: ${fidelite.objectif},
      restant: ${fidelite.objectif - reste},
      recompenses: ${Math.floor(compte / fidelite.objectif)},
      recompense: ${JSON.stringify(fidelite.recompense)},
    });
  });
});
`;
}

const ROUTE_APPLE = `
      // « connexion apple » : un compte déjà connu du serveur, dont Apple confirme l'adresse, ouvre sa session.
      // La première connexion lie le compte à cet identifiant Apple ; un autre compte Apple portant la même adresse est refusé.
      let verificateurApple: { cle: string; verifier: ReturnType<typeof createAppleIdTokenVerifier> } | null = null;
      const appleDuServeur = () => {
        const { application, site } = identifiantsApple();
        const audiences = [application, site].filter((id): id is string => Boolean(id));
        if (audiences.length === 0) return null;
        const cle = audiences.join('|');
        if (verificateurApple?.cle !== cle) verificateurApple = { cle, verifier: createAppleIdTokenVerifier({ audiences }) };
        return verificateurApple.verifier;
      };
      const routeApple = express.Router();
      routeApple.get('/', (_req, res) => {
        res.json({ clientId: identifiantsApple().site ?? null });
      });
      // Sur Android, Apple renvoie la personne ici (« form_post ») ; le serveur la renvoie dans l'application
      // par son lien profond, réglé dans APPLE_RETOUR_ANDROID. Rien n'est ouvert ici : l'application vérifie
      // son « state », puis envoie le jeton à POST /auth/apple, qui le vérifie comme les autres.
      routeApple.post('/retour', express.urlencoded({ extended: false, limit: '16kb' }) as unknown as RequestHandler, (req, res) => {
        const retour = process.env.APPLE_RETOUR_ANDROID ?? '';
        const schema = retour.split(':')[0] ?? '';
        if (!/^[a-z][a-z0-9+.-]*$/i.test(schema) || retour !== schema + '://connexion-apple' || /^(https?|javascript|data|file|content|intent)$/i.test(schema)) {
          res.status(404).json({ erreur: "le retour vers l'application Android n'est pas réglé sur ce serveur (APPLE_RETOUR_ANDROID)" });
          return;
        }
        const corps = (req.body ?? {}) as { id_token?: unknown; state?: unknown };
        const etat = typeof corps.state === 'string' ? corps.state.slice(0, 200) : '';
        const jeton = typeof corps.id_token === 'string' ? corps.id_token.slice(0, 8000) : '';
        res.redirect(303, retour + '?etat=' + encodeURIComponent(etat) + '#jeton=' + encodeURIComponent(jeton));
      });
      routeApple.post('/', createLoginLimiter() as unknown as RequestHandler, csrfMiddleware, async (req, res, next) => {
        const apple = appleDuServeur();
        if (!apple) {
          res.status(503).json({ erreur: "la connexion avec Apple n'est pas réglée sur ce serveur (APPLE_APP_ID ou APPLE_SERVICE_ID)" });
          return;
        }
        try {
          const corps = (req.body ?? {}) as { idToken?: unknown; nonce?: unknown };
          const profil = await apple(String(corps.idToken ?? ''), typeof corps.nonce === 'string' ? { nonce: corps.nonce } : undefined);
          if (!profil.email || !profil.emailVerified) {
            res.status(403).json({ erreur: "Apple n'a pas confirmé l'adresse de ce compte" });
            return;
          }
          const compte = await usersStore.findByEmail(profil.email);
          if (!compte) {
            res.status(403).json({ erreur: profil.relayEmail ? "Apple a masqué votre adresse : reconnectez-vous en partageant votre adresse réelle" : "ce compte Apple n'a pas accès à l'application" });
            return;
          }
          const lieA = (compte as Record<string, unknown>).appleSubject;
          if (typeof lieA === 'string' && lieA !== profil.subject) {
            res.status(403).json({ erreur: 'cette adresse est déjà liée à un autre compte Apple' });
            return;
          }
          const lie = lieA === profil.subject ? compte : ((await usersStore.update(String(compte.id), { appleSubject: profil.subject } as never)) ?? compte);
          res.json(await issueSession(res, lie));
        } catch (erreur) {
          if (erreur instanceof IdTokenError) {
            console.warn("Connexion Apple : le jeton d'identité n'a pas passé le contrôle (" + erreur.code + ').');
            res.status(401).json({ erreur: "la connexion avec Apple n'a pas pu être vérifiée" });
            return;
          }
          next(erreur);
        }
      });
      app.use('/auth/apple', routeApple);
`;

/**
 * « inscription libre » avec « connexion google » ou « connexion apple » : une adresse inconnue que le fournisseur
 * confirme crée un compte au rôle de la phrase ; une inscription en attente s'ouvre, sans le mot de passe choisi.
 */
function avecInscriptionParFournisseur(serveur: ServeurRI, code: string): string {
  if (!serveur.inscriptionLibre || !code) return code;
  let resultat = code;
  for (const [fournisseur, lien] of [['Google', 'googleSubject'], ['Apple', 'appleSubject']] as const) {
    const lecture = `          const compte = await usersStore.findByEmail(profil.email);\n          if (!compte) {\n            res.status(403).json({ erreur: ${fournisseur === 'Google' ? '"ce compte Google' : 'profil.relayEmail'}`;
    if (!resultat.includes(lecture)) continue;
    resultat = resultat.replace(lecture, lecture.replace('const compte = await usersStore.findByEmail(profil.email);', `const trouve = (await usersStore.findByEmail(profil.email)) ?? (await comptes.compteParFournisseur(profil.email, '${lien}', profil.subject));\n          const compte = trouve ? await comptes.ouvrirParFournisseur(trouve) : null;`));
  }
  return resultat;
}

/** « double authentification » avec « connexion google » ou « connexion apple » : le compte garde sa deuxième étape, et ne se lie qu'après elle. */
function avecEtapeApresFournisseur(serveur: ServeurRI, code: string): string {
  if (!serveur.doubleAuthentification) return code;
  let resultat = code;
  for (const [present, debut, lien] of [[serveur.connexionGoogle, '          const lie = compte.googleSubject ===', 'googleSubject'], [serveur.connexionApple, '          const lie = lieA ===', 'appleSubject']] as const) {
    if (!present) continue;
    const parties = resultat.split(debut);
    if (parties.length !== 2) throw new Error(`La route de connexion n'a plus l'endroit où demander la deuxième étape (${lien}).`);
    resultat = parties.join(`          // Un compte qui a le code le donne aussi après ${lien === 'googleSubject' ? 'Google' : 'Apple'}.\n          if (await securite.apresFournisseur(res.req as never, res as never, compte as never, ['${lien}', profil.subject])) return;\n${debut}`);
  }
  return resultat;
}

const ROUTE_GOOGLE = `
      // « connexion google » : un compte déjà connu du serveur, dont Google confirme l'adresse, ouvre sa session.
      // La première connexion lie le compte à cet identifiant Google (le « sub »),
      // et un autre compte Google portant la même adresse est ensuite refusé.
      // L'ID client se relit à chaque demande : le changer dans le coffre sert aussitôt, sans redémarrer.
      const idGoogle = () => (typeof googleClientId === 'function' ? googleClientId() : googleClientId) || null;
      let verificateur: { id: string; verifier: ReturnType<typeof createGoogleIdTokenVerifier> } | null = null;
      const verificateurGoogle = () => {
        const audiences = [idGoogle(), googleClientIdApple(), googleBureau().id].filter((id): id is string => Boolean(id));
        if (audiences.length === 0) return null;
        const id = audiences.join('|');
        if (verificateur?.id !== id) verificateur = { id, verifier: createGoogleIdTokenVerifier({ audiences }) };
        return verificateur.verifier;
      };
      const routeGoogle = express.Router();
      routeGoogle.get('/', (_req, res) => {
        const bureau = googleBureau();
        res.json({ clientId: idGoogle(), clientIdApple: googleClientIdApple() ?? null, clientIdBureau: bureau.id && bureau.secret ? bureau.id : null });
      });
      const entrerAvecGoogle = async (idToken: string, nonce: string | undefined, res: Response, next: (erreur?: unknown) => void): Promise<void> => {
        const google = verificateurGoogle();
        if (!google) {
          res.status(503).json({ erreur: "la connexion avec Google n'est pas réglée sur ce serveur (GOOGLE_CLIENT_ID)" });
          return;
        }
        try {
          const profil = await google(idToken, nonce !== undefined ? { nonce } : undefined);
          if (!profil.email || !profil.emailVerified) {
            res.status(403).json({ erreur: "Google n'a pas confirmé l'adresse de ce compte" });
            return;
          }
          const compte = await usersStore.findByEmail(profil.email);
          if (!compte) {
            res.status(403).json({ erreur: "ce compte Google n'a pas accès à l'application" });
            return;
          }
          if (typeof compte.googleSubject === 'string' && compte.googleSubject !== profil.subject) {
            res.status(403).json({ erreur: 'cette adresse est déjà liée à un autre compte Google' });
            return;
          }
          const lie = compte.googleSubject === profil.subject ? compte : ((await usersStore.update(String(compte.id), { googleSubject: profil.subject })) ?? compte);
          res.json(await issueSession(res, lie));
        } catch (erreur) {
          if (erreur instanceof IdTokenError) {
            console.warn("Connexion Google : le jeton d'identité n'a pas passé le contrôle (" + erreur.code + ').');
            res.status(401).json({ erreur: "la connexion avec Google n'a pas pu être vérifiée" });
            return;
          }
          next(erreur);
        }
      };
      routeGoogle.post('/', createLoginLimiter() as unknown as RequestHandler, csrfMiddleware, async (req, res, next) => {
        const corps = (req.body ?? {}) as { idToken?: unknown; nonce?: unknown };
        await entrerAvecGoogle(String(corps.idToken ?? ''), typeof corps.nonce === 'string' ? corps.nonce : undefined, res, next);
      });
      // Une application Windows ou Mac : le navigateur du système lui a rendu un code sur 127.0.0.1. Google ne l'échange qu'avec
      // la preuve de celle qui l'a demandé (PKCE) et le secret du client, gardé ici ; le jeton suit ensuite le même contrôle.
      routeGoogle.post('/echange', createLoginLimiter() as unknown as RequestHandler, csrfMiddleware, async (req, res, next) => {
        const { id, secret } = googleBureau();
        if (!id || !secret) {
          res.status(503).json({ erreur: "la connexion avec Google n'est pas réglée pour les applications de bureau (GOOGLE_CLIENT_ID_BUREAU)" });
          return;
        }
        const corps = (req.body ?? {}) as { code?: unknown; codeVerifier?: unknown; redirectUri?: unknown; nonce?: unknown };
        const { code, codeVerifier, redirectUri, nonce } = corps;
        if (typeof code !== 'string' || !code || code.length > 2048 || typeof codeVerifier !== 'string' || !/^[A-Za-z0-9._~-]{43,128}$/.test(codeVerifier) || typeof redirectUri !== 'string' || !/^http:\\/\\/127\\.0\\.0\\.1:[0-9]{1,5}$/.test(redirectUri) || typeof nonce !== 'string' || nonce.length < 16 || nonce.length > 256) {
          res.status(400).json({ erreur: 'cette demande de connexion avec Google est incomplète' });
          return;
        }
        let jeton = '';
        const muet = (): void => { res.status(502).json({ erreur: "Google n'a pas répondu. Réessayez dans un instant" }); };
        try {
          const reponse = await fetch('https://oauth2.googleapis.com/token', {
            method: 'POST',
            headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
            body: new URLSearchParams({ client_id: id, client_secret: secret, code, code_verifier: codeVerifier, redirect_uri: redirectUri, grant_type: 'authorization_code' }).toString(),
            redirect: 'error',
            signal: AbortSignal.timeout(10_000),
          });
          const lu = (await reponse.json().catch(() => null)) as { id_token?: unknown; error?: unknown; error_description?: unknown } | null;
          if (reponse.ok && typeof lu?.id_token === 'string') jeton = lu.id_token;
          else {
            // La raison de Google va au journal : la personne ne voit qu'un refus, et ce qui est secret n'est jamais écrit.
            const dire = (valeur: unknown) => [secret, code, codeVerifier].reduce((texte, cache) => texte.replaceAll(cache, '…'), typeof valeur === 'string' ? valeur : '').replace(/[\\p{Cc}\\u2028\\u2029]+/gu, ' ').trim().slice(0, 200);
            const aide = lu?.error === 'invalid_client' ? ' Vérifiez GOOGLE_CLIENT_ID_BUREAU et GOOGLE_CLIENT_SECRET_BUREAU.' : '';
            console.warn(\`Connexion Google : l'échange du code a été refusé (\${[reponse.status, dire(lu?.error)].filter(Boolean).join(' ')}). \${dire(lu?.error_description)}\`.trim() + aide);
          }
          if (reponse.status >= 500) return muet();
        } catch (erreur) {
          console.warn("Connexion Google : Google n'a pas répondu à l'échange du code (" + (erreur instanceof Error ? erreur.name : 'erreur') + ').');
          return muet();
        }
        if (!jeton) {
          res.status(401).json({ erreur: "la connexion avec Google n'a pas pu être vérifiée" });
          return;
        }
        await entrerAvecGoogle(jeton, nonce, res, next);
      });
      app.use('/auth/google', routeGoogle);
`;

interface EntreeDePasserelle { chemin: string; methode: 'get' | 'post' | 'put' | 'patch' | 'delete' | 'all'; qui: QuiPeut | null; /** Déduite d'une route (« /:id » ajouté ou retiré), et non écrite telle quelle. */ deduite: boolean }

/**
 * Les routes Express d'une passerelle. Une adresse peut convenir à deux routes (« objets/:objet » et « objets/prives ») :
 * la plus précise passe d'abord, et refuse ce qu'elle ne permet pas, au lieu de laisser la suivante répondre à sa place.
 */
function entreesDePasserelle(passerelle: PasserelleRI): { entrees: EntreeDePasserelle[]; ecrites: string[] } {
  const ecrites = new Set<string>();
  // Une partie écrite en entier : encodée comme dans une adresse, et sans les signes qui ont un sens pour Express.
  const pourExpress = (partie: string): string => {
    if (/^:[\p{L}_][\p{L}\p{N}_]*$/u.test(partie)) return partie;
    const encodee = encodeURI(partie);
    ecrites.add(partie.toLowerCase());
    return encodee.replace(/[{}()[\]+?!*:\\]/g, '\\$&');
  };
  const entrees: EntreeDePasserelle[] = [];
  for (const { adresse, droits, objetUnique, seuls, remplacement } of passerelle.routes) {
    const parties = adresse.replace(/^\/+|\/+$/g, '').split('/');
    const derniere = parties.at(-1)!;
    const chemin = (liste: string[]) => `/${liste.map(pourExpress).join('/')}`;
    const avecId = parties.includes(':id');
    const route = chemin(parties);
    const element = { chemin: avecId ? route : chemin([...parties, ':id']), deduite: !avecId };
    const collection = { chemin: derniere === ':id' ? chemin(parties.slice(0, -1)) : route, deduite: derniere === ':id' };
    const finitParUneValeur = derniere.startsWith(':') && derniere !== ':id';
    // « modifier moi dans "profil" », « supprimer r de "…/regles/{r.type}" » : l'adresse de la route, sans identifiant.
    const vise = (action: string) => (seuls?.includes(action) ? { chemin: route, deduite: false } : element);
    entrees.push(
      { ...collection, methode: 'get', qui: droits.lire ?? (finitParUneValeur || objetUnique ? droits.lireUn : null) },
      { ...element, methode: 'get', qui: droits.lireUn },
      { ...collection, methode: 'post', qui: droits.creer },
      { ...vise('modifier'), methode: remplacement ? 'put' : 'patch', qui: droits.modifier },
      { ...vise('supprimer'), methode: 'delete', qui: droits.supprimer },
      { chemin: route, deduite: false, methode: 'all', qui: null },
    );
  }
  // Une seule entrée par adresse et par méthode : la règle écrite pour cette adresse, sinon celle qu'on en déduit.
  const gardees = new Map<string, EntreeDePasserelle>();
  for (const entree of entrees) {
    const cle = `${entree.methode} ${formeDeRoute(entree.chemin)}`;
    const deja = gardees.get(cle);
    if (!deja || (entree.qui !== null && (deja.qui === null || (deja.deduite && !entree.deduite)))) gardees.set(cle, entree);
  }
  const rang = (e: EntreeDePasserelle) => Number(e.methode === 'all');
  // Le « tout le reste est refusé » d'une adresse vient juste après ses règles : les adresses de même forme restent ensemble.
  const forme = (e: EntreeDePasserelle) => formeDeRoute(e.chemin);
  return {
    entrees: [...gardees.values()].sort((a, b) => comparerRoutes(a.chemin, b.chemin) || (forme(a) < forme(b) ? -1 : forme(a) > forme(b) ? 1 : 0) || rang(a) - rang(b)),
    ecrites: [...ecrites],
  };
}

/**
 * Les passerelles des sources à jeton secret : le navigateur appelle « /api/passerelle/<source>/… »,
 * le serveur vérifie qui peut, ajoute le secret lu dans l'environnement, puis appelle l'API.
 * Le secret n'est écrit nulle part dans le code produit.
 */
function codePasserelles(serveur: ServeurRI): string {
  const passerelles = serveur.passerelles ?? [];
  if (passerelles.length === 0) return '';
  const blocs = passerelles.map((p) => {
    const variable = `passerelle${pascal(p.source)}`;
    const relais = `relais${pascal(p.source)}`;
    const base = `process.env.HUMALIS_SOURCE_${simplifier(p.source).toUpperCase()} ?? ${JSON.stringify(p.adresse.replace(/\/+$/, ''))}`;
    const garde = (qui: QuiPeut | null) => (qui === null ? 'refuse' : `...acces.${gardeDe(qui)}`);
    const { entrees, ecrites } = entreesDePasserelle(p);
    const lignes = entrees.map((e) => {
      const debut = `      ${variable}.${e.methode}(${JSON.stringify(e.chemin)}, `;
      if (e.methode === 'all') return `${debut}refuse);`;
      return e.methode === 'get' ? `${debut}lecturePrivee, ${garde(e.qui)}, ${relais});` : `${debut}${garde(e.qui)}, csrfMiddleware, ${relais});`;
    });
    return `      // La passerelle de la source « ${p.source} » : le secret ${p.variable} reste sur le serveur.
      const ${variable} = express.Router();
      ${variable}.use(ecrireEnClair(${JSON.stringify(ecrites)}));
      const ${relais} = relayerVersSource({ base: ${base}, variable: ${JSON.stringify(p.variable)}, place: ${JSON.stringify(p.place)}, entetes: ${JSON.stringify(Object.fromEntries(p.entetes.map((e) => [e.nom, e.valeur])))}${p.cache !== undefined ? `, cache: { espace: ${JSON.stringify('source:' + p.source)}, secondes: ${p.cache} }` : ''} });
${lignes.join('\n')}
      app.use(${JSON.stringify(`/api/passerelle/${encodeURIComponent(p.source)}`)}, ${variable});`;
  });
  return `
      // « %70rives » et « prives » sont la même adresse pour l'API : écrite autrement, une route réservée passerait pour la
      // valeur d'une route ouverte (« objets/:objet »), et partirait avec la clé. Chaque partie connue reprend son écriture
      // avant le choix de la route ; une partie qui ne deviendrait connue que plus loin (décodée deux fois, sans ce qui
      // suit « ; », sans ses espaces) est refusée, car l'API peut la lire ainsi.
      function ecrireEnClair(ecrites: string[]): RequestHandler {
        const connues = new Set(ecrites);
        const refuser = (res: express.Response) => void res.status(400).json({ erreur: "Cette adresse n'est pas permise." });
        /** Ce qu'une API peut lire au bout du compte : décodé tant qu'il reste à décoder, morceau par morceau (un « % » seul reste). */
        const jusquAuBout = (partie: string): string => {
          for (let lue = partie; ; ) {
            const suite = lue.replace(/(?:%[0-9a-f]{2})+/gi, (code) => { try { return decodeURIComponent(code); } catch { return code.replace(/%[2-7][0-9a-f]/gi, unescape); } });
            if (suite === lue) return lue;
            lue = suite;
          }
        };
        const simplifiee = (partie: string) => partie.normalize('NFKC').replace(/[\\u0000-\\u001f\\u007f].*$/s, '').replace(/;.*$/s, '').replace(/^[\\s+]+|[\\s+.]+$/g, '').toLowerCase();
        return (req, res, next) => {
          // Express lit « # » et la barre inversée à sa façon, l'API à la sienne. Un client écrit une adresse encodée : seulement des
          // caractères visibles de l'ASCII, sans ces deux-là.
          if (/[^\\x21-\\x7e]|[#\\\\]/.test(req.originalUrl) || /[^\\x21-\\x7e]|[#\\\\]/.test(req.url)) return refuser(res);
          const [chemin = '', ...reste] = req.url.split('?');
          const parties: string[] = [];
          for (const partie of chemin.split('/')) {
            let lue: string;
            try { lue = decodeURIComponent(partie); } catch { return refuser(res); }
            if (partie.includes(';') || /[\\u0000-\\u001f\\u007f]/.test(lue)) return refuser(res);
            const fond = jusquAuBout(lue);
            // « . » et « .. » mènent ailleurs, même encodés deux fois ou après une barre encodée deux fois.
            if (fond.split(/[\\\\/\\\\\\\\]/).some((x) => /^\\s*\\.\\.?\\s*$/.test(x.replace(/;.*$/s, '')))) return refuser(res);
            const connue = connues.has(lue.toLowerCase());
            if (!connue && [lue, fond, ...fond.split(/[\\\\/\\\\\\\\]/)].some((x) => connues.has(simplifiee(x)))) return refuser(res);
            parties.push(connue ? encodeURI(lue) : partie);
          }
          req.url = [parties.join('/'), ...reste].join('?');
          next();
        };
      }

      // Relaie un appel vers une API, avec le secret lu dans l'environnement du serveur.
      const REPONSE_SOURCE_MAX = 5 * 1024 * 1024;
      async function lireReponseSourceBornee(reponse: globalThis.Response): Promise<string | null> {
        if (Number(reponse.headers.get('content-length')) > REPONSE_SOURCE_MAX) {
          await reponse.body?.cancel().catch(() => undefined);
          return null;
        }
        const lecteur = reponse.body?.getReader();
        if (!lecteur) return '';
        const morceaux: Uint8Array[] = [];
        let total = 0;
        for (;;) {
          const { done, value } = await lecteur.read();
          if (done) break;
          total += value.byteLength;
          if (total > REPONSE_SOURCE_MAX) {
            await lecteur.cancel().catch(() => undefined);
            return null;
          }
          morceaux.push(value);
        }
        return Buffer.concat(morceaux).toString('utf8');
      }

      function relayerVersSource(config: { base: string; variable: string; place: { genre: 'autorisation' } | { genre: 'entete' | 'parametre'; nom: string }; entetes: Record<string, string>${passerelles.some((p) => p.cache !== undefined) ? '; cache?: { espace: string; secondes: number }' : ''} }): RequestHandler {
        function lireJson(texte: string): { valeur: unknown } | undefined {
          try { return { valeur: JSON.parse(texte) }; }
          catch { return undefined; }
        }

        return async (req, res, next) => {
          try {
            const secret = process.env[config.variable];
            if (!secret) {
              res.status(503).json({ erreur: "Ce service n'est pas encore réglé sur le serveur." });
              return;
            }
            const url = URL.parse(config.base);
            const boucleLocale = url && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
            if (!url || url.username || url.password || (url.protocol !== 'https:' && !(boucleLocale && url.protocol === 'http:'))) {
              res.status(503).json({ erreur: "L'adresse de ce service doit être en HTTPS (HTTP est permis sur la boucle locale)." });
              return;
            }
            const contientSecret = (texte: string) => secret.length >= 8 && texte.includes(secret);
            const lectureSeule = req.method === 'GET' || req.method === 'HEAD';${passerelles.some((p) => p.cache !== undefined) ? `
            // Les anciennes entrées peuvent porter un type fourni par l'API : seul leur JSON est relu.
            const lecture = config.cache && req.method === 'GET' ? await cacheHumalis.relire(config.cache.espace, req.originalUrl) : undefined;
            if (lecture?.copie !== undefined) {
              const copie = lireJson(lecture.copie)?.valeur as { corps?: unknown } | undefined;
              const corps = typeof copie?.corps === 'string' ? copie.corps : undefined;
              const json = corps === undefined ? undefined : lireJson(corps);
              if (json && corps !== undefined && !contientSecret(corps) && !contientSecret(JSON.stringify(json.valeur))) {
                res.status(200).set('X-Humalis-Cache', 'garde').json(json.valeur);
                return;
              }
            }` : ''}
            // L'identifiant de l'adresse part dans le chemin de l'API, avec la clé : « .. » ou « . » (écrits tels quels ou
            // encodés, « %2e%2e ») y désigneraient une autre adresse que celle de la route, et une barre encodée aussi.
            for (const morceau of req.path.split('/')) {
              let lu = '..';
              try { lu = decodeURIComponent(morceau); }
              catch { /* Un encodage illisible : refusé comme « .. ». */ }
              if (lu === '.' || lu === '..' || /[\\/\\\\]/.test(lu)) {
                res.status(400).json({ erreur: "Cette adresse n'est pas permise." });
                return;
              }
            }
            url.pathname = url.pathname.replace(/\\/+$/, '') + req.path;
            for (const [cle, valeur] of Object.entries(req.query)) if (typeof valeur === 'string') url.searchParams.set(cle, valeur);
            const entetes = new Headers({ accept: 'application/json', ...config.entetes });
            if (config.place.genre === 'autorisation') entetes.set('authorization', \`Bearer \${secret}\`);
            else if (config.place.genre === 'entete') entetes.set(config.place.nom, secret);
            else url.searchParams.set(config.place.nom, secret);
            // Une suppression ne porte un corps que si la page en a écrit un (« avec confirmation = … »).
            const avecCorps = !lectureSeule && (req.method !== 'DELETE' || (typeof req.body === 'object' && req.body !== null && Object.keys(req.body).length > 0));
            if (avecCorps) entetes.set('content-type', 'application/json');
            const reponse = await fetch(url, { method: req.method, headers: entetes, body: avecCorps ? JSON.stringify(req.body ?? {}) : undefined, redirect: 'manual', signal: AbortSignal.timeout(15000) });${passerelles.some((p) => p.cache !== undefined) ? `
            // L'écriture peut avoir abouti même si la réponse est inutilisable.
            if (config.cache && !lectureSeule) await cacheHumalis.viderPartout(config.cache.espace);` : ''}
            if (reponse.status >= 300 && reponse.status < 400 && reponse.status !== 304) {
              void reponse.body?.cancel().catch(() => undefined);
              res.status(502).json({ erreur: "L'API a répondu par une redirection. Configurez son adresse finale." });
              return;
            }
            const texte = await lireReponseSourceBornee(reponse);
            if (texte === null) {
              res.status(502).json({ erreur: "La réponse de l'API dépasse 5 Mo." });
              return;
            }
            if (texte === '') {
              res.status(reponse.status).end();
              return;
            }
            const json = lireJson(texte);
            // Une API qui renvoie sa clé dans sa réponse : la réponse ne part pas, et ne se garde pas.
            if (contientSecret(texte) || (json && contientSecret(JSON.stringify(json.valeur)))) {
              res.status(502).json({ erreur: "La réponse de l'API contenait sa clé : elle n'est pas transmise." });
              return;
            }
            if (!json) {
              res.status(502).json({ erreur: "La réponse de l'API n'est pas du JSON valide." });
              return;
            }${passerelles.some((p) => p.cache !== undefined) ? `
            if (config.cache && lecture?.lue && reponse.status === 200) void cacheHumalis.garder(config.cache.espace, req.originalUrl, JSON.stringify({ type: 'application/json', corps: JSON.stringify(json.valeur) }), config.cache.secondes, lecture.lue);` : ''}
            res.status(reponse.status).json(json.valeur);
          } catch (erreur) {
            next(erreur);
          }
        };
      }

${blocs.join('\n\n')}
`;
}

/**
 * Au démarrage : les fiches déjà écrites suivent la donnée telle qu'elle est déclarée aujourd'hui
 * (un champ ajouté reçoit sa valeur « au depart », un champ renommé garde sa valeur), puis
 * « donnees de depart pour … » remplit une table vide. Rien n'est jamais effacé.
 */
function codeEvolutionEtDeparts(serveur: ServeurRI): string {
  const lignes: string[] = [];
  for (const d of serveur.donnees) {
    if (d.table) continue;
    const table = nomTable(d.nom);
    const renommes = d.champs.filter((c) => c.avant !== undefined).map((c) => [camel(c.nom), camel(c.avant!)] as const);
    const defauts = d.champs.flatMap((c) => ((c.regle?.genre === 'depart' || c.regle?.genre === 'defaut') && c.regle.valeur.genre === 'valeur' ? [[camel(c.nom), c.regle.valeur.valeur] as const] : []));
    if (renommes.length === 0 && defauts.length === 0) continue;
    const requetes = [
      `CREATE TABLE IF NOT EXISTS ${table} (id TEXT PRIMARY KEY, data JSONB NOT NULL, cree_le TIMESTAMPTZ NOT NULL DEFAULT now())`,
      ...renommes.map(([nouveau, ancien]) => `UPDATE ${table} SET data = (data - '${ancien}') || jsonb_build_object('${nouveau}', data->'${ancien}') WHERE data ? '${ancien}' AND NOT data ? '${nouveau}'`),
      ...defauts.map(([champ, valeur]) => `UPDATE ${table} SET data = data || '${JSON.stringify({ [champ]: valeur }).replace(/'/g, "''")}'::jsonb WHERE NOT data ? '${champ}'`),
    ];
    const chemin = (champ: string) => `'$."${champ.replace(/["'\\]/g, '')}"'`;
    const pourSqlite = [
      ...renommes.map(([nouveau, ancien]) => `  await sqlite.query(${JSON.stringify(`UPDATE ${table} SET data = json_remove(json_set(data, ${chemin(nouveau)}, json(data -> ${chemin(ancien)})), ${chemin(ancien)}) WHERE json_type(data, ${chemin(ancien)}) IS NOT NULL AND json_type(data, ${chemin(nouveau)}) IS NULL`)});`),
      ...defauts.map(([champ, valeur]) => `  await sqlite.query(${JSON.stringify(`UPDATE ${table} SET data = json_set(data, ${chemin(champ)}, json($1)) WHERE json_type(data, ${chemin(champ)}) IS NULL`)}, [${JSON.stringify(JSON.stringify(valeur))}]);`),
    ];
    // MySQL et MariaDB : JSON_SET reçoit la valeur lue (ou donnée) en JSON, jamais en texte.
    const pourMysql = [
      ...renommes.map(([nouveau, ancien]) => `  await mysql.natif(${JSON.stringify(`UPDATE ${table} SET data = JSON_REMOVE(JSON_SET(data, ?, JSON_EXTRACT(data, ?)), ?) WHERE JSON_CONTAINS_PATH(data, 'one', ?) AND NOT JSON_CONTAINS_PATH(data, 'one', ?)`)}, [cheminJson(${JSON.stringify(nouveau)}), cheminJson(${JSON.stringify(ancien)}), cheminJson(${JSON.stringify(ancien)}), cheminJson(${JSON.stringify(ancien)}), cheminJson(${JSON.stringify(nouveau)})]);`),
      ...defauts.map(([champ, valeur]) => `  await mysql.natif(${JSON.stringify(`UPDATE ${table} SET data = JSON_SET(data, ?, JSON_EXTRACT(?, '$')) WHERE NOT JSON_CONTAINS_PATH(data, 'one', ?)`)}, [cheminJson(${JSON.stringify(champ)}), ${JSON.stringify(JSON.stringify(valeur))}, cheminJson(${JSON.stringify(champ)})]);`),
    ];
    // Une base de documents : $rename garde la valeur telle quelle, $set donne la valeur de départ aux fiches qui n'ont pas le champ.
    const pourDocuments = [
      ...renommes.map(([nouveau, ancien]) => `  await documents.collection('${table}').updateMany(${JSON.stringify({ [`data.${ancien}`]: { $exists: true }, [`data.${nouveau}`]: { $exists: false } })}, ${JSON.stringify({ $rename: { [`data.${ancien}`]: `data.${nouveau}` } })});`),
      ...defauts.map(([champ, valeur]) => `  await documents.collection('${table}').updateMany(${JSON.stringify({ [`data.${champ}`]: { $exists: false } })}, ${JSON.stringify({ $set: { [`data.${champ}`]: valeur } })});`),
    ];
    lignes.push(`// « ${d.nom} » : les fiches déjà écrites suivent la donnée d'aujourd'hui (champ renommé, champ ajouté).
if (pool) {
${requetes.map((r) => `  await pool.query(${JSON.stringify(r)});`).join('\n')}
} else if (sqlite) {
  await preparerTableSqlite(sqlite, '${table}');
${pourSqlite.join('\n')}
} else if (mysql) {
  await preparerTableMysql(mysql, '${table}');
${pourMysql.join('\n')}
} else if (documents) {
  await preparerCollection(documents, '${table}')();
${pourDocuments.join('\n')}
}`);
  }
  for (const depart of serveur.departs ?? []) {
    // Les champs « au depart » non donnés prennent leur valeur de départ, comme à une création.
    const donnee = serveur.donnees.find((d) => d.nom === depart.donnee);
    const defauts = Object.fromEntries((donnee?.champs ?? []).flatMap((c) => ((c.regle?.genre === 'depart' || c.regle?.genre === 'defaut') && c.regle.valeur.genre === 'valeur' ? [[camel(c.nom), c.regle.valeur.valeur]] : [])));
    const fiches = depart.fiches.map((f) => ({ ...defauts, ...Object.fromEntries(Object.entries(f).map(([k, v]) => [camel(k), v])) }));
    lignes.push(`// « donnees de depart pour ${depart.donnee} » : seulement si la table est vide.
if ((await stockages.${camel(depart.donnee)}.lister({ egal: {}, limite: 1 })).length === 0) {
  for (const fiche of ${JSON.stringify(fiches)}) await stockages.${camel(depart.donnee)}.creer(fiche);
}`);
  }
  return lignes.length ? `\n${lignes.join('\n\n')}\n` : '';
}
