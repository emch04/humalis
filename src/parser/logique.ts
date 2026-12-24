import { analyserArchive } from './xml-archives.js';
import { analyserEnregistrerImage, analyserEtalonnerCamera, estEnregistrerImage, estEtalonnerCamera } from './vision.js';
/**
 * Ce qui s'exécute sur le serveur : « seul gerant peut faire "rembourser" sur commande : »,
 * « tous les jours a 7 h : », et les instructions écrites dedans.
 */
import { estMot } from './miseEnPage.js';
import { FluxTokens } from './fluxTokens.js';
import { ErreurSyntaxique } from './erreurs.js';
import { chaqueLigne, commenceUneValeur, estLeMot, analyserIntervalle, analyserOperande, analyserExpression, analyserFacteurSeul, analyserTestCombine, analyserCreationLiee, analyserEnvoiEmail, analyserEnvoiNotification, analyserTypeChamp, estDecomposition, analyserDecomposition, analyserDemandeIa, analyserDemandeAgent, estClassementIa, analyserClassementIa, estTranscription, analyserTranscription, estLectureVoix, refuserUnAutreSinon } from './parser.js';
import { analyserEnvoiWebsocket } from './reseau.js';
import { analyserEnvoiEvenementServeur } from './salons.js';
import { analyserJournal, estJournal } from './journal.js';
import { analyserInstructionSymbole } from './symbolique.js';
import type { ActionServeur, DocumentServeur, Expression, FiltreServeur, FrequenceTache, InstructionServeur, OperationCalcul, Qui, ResumeServeur, TableServeur, TachePlanifiee, TypeChamp } from './ast.js';

/** « faire "rembourser" sur commande : » (le « qui » et « peut » sont déjà lus). */
export function analyserActionServeur(flux: FluxTokens, qui: Qui, ligne: number): ActionServeur {
  flux.avancer();
  const nom = flux.attendre('CHAINE', undefined, 'le nom de l’action entre guillemets').valeur;
  if (!estLeMot(flux.actuel(), 'sur')) throw new ErreurSyntaxique(`on écrit : seul gerant peut faire "${nom}" sur commande :`, ligne);
  flux.avancer();
  const donnee = flux.attendreNom('la donnée sur laquelle agit cette action').nom;
  const parametres: { nom: string; type: TypeChamp; ligne: number }[] = [];
  if (estLeMot(flux.actuel(), 'avec')) {
    flux.avancer();
    do {
      const champ = flux.attendreNom('le nom de la valeur attendue');
      flux.attendre('PONCTUATION', ':', 'deux-points entre le nom de la valeur et son type (montant : nombre)');
      parametres.push({ nom: champ.nom, type: analyserTypeChamp(flux), ligne: champ.ligne });
    } while (flux.accepter('MOT_CLE', 'et'));
  }
  flux.attendre('PONCTUATION', ':', 'deux-points à la fin de l’action');
  return { type: 'ActionServeur', nom, qui, donnee, ...(parametres.length ? { parametres } : {}), corps: analyserCorpsServeur(flux), ligne };
}

/** « statut est "ouverte" et total est superieur a 100 », après « ou ». */
export function analyserFiltres(flux: FluxTokens): FiltreServeur[] {
  const filtres: FiltreServeur[] = [];
  do {
    const champ = flux.attendreNom('le champ à comparer').nom;
    const contientOuBord = estLeMot(flux.actuel(), 'contient') || ((estLeMot(flux.actuel(), 'commence') || estLeMot(flux.actuel(), 'finit')) && flux.regarder(1).valeur === 'par');
    if (!contientOuBord && !estLeMot(flux.actuel(), 'est')) throw new ErreurSyntaxique(`on écrit : ${champ} est "valeur", ou ${champ} est superieur a 10`, flux.actuel().ligne);
    if (!contientOuBord) flux.avancer();
    let operateur: FiltreServeur['operateur'] = 'egal';
    // « titre contient "a" », « cle commence par "x" », « nom finit par "z" » : comme un « dont » des pages.
    if (estLeMot(flux.actuel(), 'contient')) {
      flux.avancer();
      filtres.push({ champ, operateur: 'contient', valeur: analyserOperande(flux) });
      continue;
    }
    const debutOuFin = estLeMot(flux.actuel(), 'commence') ? 'commencePar' : estLeMot(flux.actuel(), 'finit') ? 'finitPar' : undefined;
    if (debutOuFin && flux.regarder(1).type === 'MOT_CLE' && flux.regarder(1).valeur === 'par') {
      flux.avancer();
      flux.avancer();
      filtres.push({ champ, operateur: debutOuFin, valeur: analyserOperande(flux) });
      continue;
    }
    for (const mot of ['superieur', 'inferieur', 'different', 'egal'] as const) {
      if (estLeMot(flux.actuel(), mot)) {
        operateur = mot;
        flux.avancer();
        break;
      }
    }
    const valeur: Expression = analyserOperande(flux);
    filtres.push({ champ, operateur, valeur });
  } while (flux.accepter('MOT_CLE', 'et'));
  return filtres;
}

const filtresOptionnels = (flux: FluxTokens): FiltreServeur[] => {
  if (!estLeMot(flux.actuel(), 'ou')) return [];
  flux.avancer();
  return analyserFiltres(flux);
};

const OPERATIONS: OperationCalcul[] = ['somme', 'moyenne', 'minimum', 'maximum', 'nombre'];

/** « calcul recette = somme de … » : le nom, puis l'opération (dans un résumé, seuls les agrégats ont un sens). */
function lireOperation(flux: FluxTokens): { nom: string; operation: OperationCalcul; ligne: number } {
  const exemple = 'calcul recette = somme de commande.total';
  const debut = flux.avancer();
  const nom = flux.attendreNom('le nom du calcul').nom;
  flux.attendre('PONCTUATION', '=', `« = » après le nom du calcul : ${exemple}`);
  const operation = OPERATIONS.find((o) => estLeMot(flux.actuel(), o));
  if (!operation) throw new ErreurSyntaxique(`sur le serveur, un calcul est une somme, une moyenne, un minimum, un maximum ou un nombre : ${exemple}`, debut.ligne);
  flux.avancer();
  return { nom, operation, ligne: debut.ligne };
}

/** La fin de la ligne : rien d'autre n'y suit. */
const finDeLigne = (flux: FluxTokens) => flux.actuel().type === 'FIN_LIGNE' || flux.actuel().type === 'FIN_FICHIER' || flux.actuel().type === 'DEDENT';

const estNomJeton = (t: { type: string; reserve?: boolean }) => t.type === 'IDENTIFIANT' || (t.type === 'MOT_CLE' && !t.reserve);

/** Les mots qui commencent une valeur des pages : jamais le nom d'une table. */
const MOTS_DE_VALEUR = new Set(['enfants', 'octets', 'texte', 'empreinte', 'simplifie', 'premier', 'premiers', 'dernier', 'nombre', 'somme', 'moyenne', 'minimum', 'maximum', 'majuscules', 'minuscules', 'longueur', 'initiales', 'arrondi', 'remplacer', 'trier', 'grouper', 'jour', 'jours', 'heure', 'sans', 'hasard', 'fichier', 'element', 'liste', 'racine', 'reste', 'quotient', 'niveaux', 'flou', 'bords', 'taches', 'lignes', 'codes', 'pixel', 'la', 'derivee', 'gradient', 'primitive', 'integrale', 'serie', 'limite', 'valeur', 'en', 'lire', 'developper', 'simplifier', 'factoriser', 'substituer', 'evaluer', 'resoudre', 'constante']);

/**
 * « calcul … = » sur le serveur : un agrégat d'une donnée (« somme de commande.total ou statut est "payee" »),
 * sa première fiche (« premier de serie ou anilist est m.id »), ou n'importe quelle valeur, au besoin choisie
 * (« … si … sinon … ») ou de secours (« … sinon 0 »). L'agrégat garde aussi la ligne lue comme une valeur : si le nom
 * n'est pas une donnée (« premier de reponse.liste »), l'analyse prend la valeur.
 */
function analyserCalculServeur(flux: FluxTokens, ligne: number): InstructionServeur {
  flux.avancer();
  const nom = flux.attendreNom('le nom du calcul').nom;
  flux.attendre('PONCTUATION', '=', '« = » après le nom du calcul : calcul recette = somme de commande.total');
  const depart = flux.marque();
  let agregat: Extract<InstructionServeur, { type: 'CalculServeur' }> | undefined;
  const operation = [...OPERATIONS, 'premier' as const].find((o) => estLeMot(flux.actuel(), o));
  if (operation && estNomJeton(flux.regarder(1))) {
    try {
      flux.avancer();
      const donnee = flux.attendreNom('la donnée à calculer').nom;
      let champ: string | undefined;
      if (flux.actuel().valeur === '.') {
        flux.avancer();
        champ = flux.avancer().valeur;
      }
      const filtres = filtresOptionnels(flux);
      if (finDeLigne(flux)) agregat = { type: 'CalculServeur', nom, operation, donnee, ...(champ !== undefined ? { champ } : {}), filtres, ligne };
    } catch {
      agregat = undefined;
    }
  }
  flux.revenir(depart);
  let valeur: Expression | undefined;
  try {
    valeur = analyserValeurServeur(flux);
  } catch (erreur) {
    if (!agregat) throw erreur;
  }
  if (agregat) {
    flux.revenir(depart);
    // La ligne entière, déjà lue comme agrégat : on la passe.
    while (!finDeLigne(flux)) flux.avancer();
    if (agregat.operation !== 'nombre' && agregat.operation !== 'premier' && agregat.champ === undefined && !valeur) throw new ErreurSyntaxique(`quel champ ? On écrit : calcul ${nom} = ${agregat.operation} de ${agregat.donnee}.total`, ligne);
    return { ...agregat, ...(valeur ? { valeur } : {}) };
  }
  return { type: 'ValeurServeur', nom, valeur: valeur!, ligne };
}

/** Une valeur du serveur : la lecture d'une table (« statuts de m.status »), puis « si … sinon … » ou « sinon … ». */
function analyserValeurServeur(flux: FluxTokens): Expression {
  const jeton = flux.actuel();
  let valeur: Expression;
  if (jeton.type === 'IDENTIFIANT' && !MOTS_DE_VALEUR.has(jeton.valeur) && flux.liaisonA(1)?.valeur === 'de' && commenceUneValeur(flux.regarder(1))) {
    flux.avancer();
    valeur = { type: 'TableLue', table: jeton.original ?? jeton.valeur, cle: analyserExpression(flux), ligne: jeton.ligne };
  } else valeur = analyserExpression(flux);
  if (valeur.type === 'OperationOptim' && valeur.operation !== 'fichierModele') return valeur;
  if (estLeMot(flux.actuel(), 'si')) {
    flux.avancer();
    const test = analyserTestCombine(flux);
    if (!estLeMot(flux.actuel(), 'sinon')) throw new ErreurSyntaxique('une valeur au choix dit aussi l’autre valeur : calcul statut = "termine" si m.status est "FINISHED" sinon "en_cours"', jeton.ligne);
    flux.avancer();
    return { type: 'ValeurAuChoix', alors: valeur, test, sinon: analyserValeurServeur(flux), ligne: jeton.ligne };
  }
  if (estLeMot(flux.actuel(), 'sinon')) {
    flux.avancer();
    return { type: 'ValeurDeSecours', valeur, secours: analyserValeurServeur(flux), ligne: jeton.ligne };
  }
  if (!finDeLigne(flux)) {
    const t = flux.actuel();
    throw new ErreurSyntaxique(`la valeur du calcul est finie, mais « ${t.original ?? t.valeur} » suit. Pour choisir une valeur : calcul statut = "termine" si m.status est "FINISHED" sinon "en_cours".`, jeton.ligne);
  }
  return valeur;
}

/** « table statuts : » puis une ligne par correspondance : « "FINISHED" donne "termine" ». */
export function analyserTable(flux: FluxTokens): TableServeur {
  const debut = flux.avancer();
  const nom = flux.attendreNom('le nom de la table : table statuts :').nom;
  flux.attendre('PONCTUATION', ':', 'deux-points après le nom de la table');
  const lignes: TableServeur['lignes'] = [];
  const exemple = '"FINISHED" donne "termine"';
  const litterale = (quoi: string): string | number | boolean => {
    const t = flux.actuel();
    if (t.type === 'CHAINE') {
      if (t.parties?.some((p) => p.type !== 'texte')) throw new ErreurSyntaxique(`une ligne de table s'écrit avec des valeurs fixes : ${exemple}`, t.ligne);
      flux.avancer();
      return t.valeur;
    }
    if (t.type === 'NOMBRE') { flux.avancer(); return Number(t.valeur); }
    if (quoi === 'valeur' && (estLeMot(t, 'vrai') || estLeMot(t, 'faux'))) { flux.avancer(); return estLeMot(t, 'vrai'); }
    throw new ErreurSyntaxique(`une ligne de table s'écrit : ${exemple} (la ${quoi} est un texte entre guillemets ou un nombre).`, t.ligne);
  };
  chaqueLigne(flux, () => {
    const ligne = flux.actuel().ligne;
    const cle = litterale('clé') as string | number;
    if (!estLeMot(flux.actuel(), 'donne')) throw new ErreurSyntaxique(`« donne » entre la clé et sa valeur : ${exemple}`, ligne);
    flux.avancer();
    lignes.push({ cle, valeur: litterale('valeur'), ligne });
  });
  return { nom, lignes, ligne: debut.ligne };
}

/** « lire "resume" de commande ou statut est "payee" : » (le « qui » et « peut » sont déjà lus). */
export function analyserResume(flux: FluxTokens, qui: Qui, ligne: number): ResumeServeur {
  flux.avancer();
  const nom = flux.attendre('CHAINE', undefined, 'le nom du résumé entre guillemets').valeur;
  const donnee = flux.attendreNom('la donnée à résumer').nom;
  const filtres = filtresOptionnels(flux);
  flux.attendre('PONCTUATION', ':', 'deux-points à la fin du résumé');
  const resume: ResumeServeur = { type: 'ResumeServeur', nom, qui, donnee, filtres, calculs: [], ligne };
  chaqueLigne(flux, () => {
    if (estLeMot(flux.actuel(), 'regroupe')) {
      flux.avancer();
      flux.avancer();
      resume.regroupePar = flux.attendreNom('le champ qui regroupe les lignes').nom;
      return;
    }
    if (!estLeMot(flux.actuel(), 'calcul')) throw new ErreurSyntaxique('dans un résumé, on écrit « calcul recette = somme de total » ou « regroupe par statut ».', flux.actuel().ligne);
    const { nom: calcul, operation, ligne: ligneCalcul } = lireOperation(flux);
    const champ = flux.attendreNom('le champ à calculer').nom;
    resume.calculs.push({ nom: calcul, operation, ...(operation === 'nombre' ? {} : { champ }), ligne: ligneCalcul });
  });
  return resume;
}

const estFrequence = (flux: FluxTokens) => {
  const mot = flux.actuel();
  return estLeMot(mot, 'chaque') || estLeMot(mot, 'tous') || estLeMot(mot, 'toutes') || estLeMot(mot, 'tout');
};

const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];

/** « a 7 h », « a 7 h 30 » (« a » est déjà sauté par le lexer). */
function lireHeure(flux: FluxTokens): { heure: number; minute: number } {
  const exemple = 'tous les jours a 7 h :';
  if (flux.actuel().type !== 'NOMBRE') throw new ErreurSyntaxique(`à quelle heure ? Écrivez par exemple : ${exemple}`, flux.actuel().ligne);
  const jeton = flux.avancer();
  const heure = Number(jeton.valeur);
  if (!Number.isInteger(heure) || heure < 0 || heure > 23) throw new ErreurSyntaxique(`« ${heure} h » n'est pas une heure : écrivez un nombre entre 0 et 23.`, jeton.ligne);
  if (!estLeMot(flux.actuel(), 'h')) throw new ErreurSyntaxique(`après le nombre, écrivez « h » : ${exemple}`, jeton.ligne);
  flux.avancer();
  if (flux.actuel().type !== 'NOMBRE') return { heure, minute: 0 };
  const minute = Number(flux.avancer().valeur);
  if (!Number.isInteger(minute) || minute < 0 || minute > 59) throw new ErreurSyntaxique(`« ${minute} » n'est pas un nombre de minutes : écrivez un nombre entre 0 et 59.`, jeton.ligne);
  return { heure, minute };
}

/** La ligne commence-t-elle une tâche planifiée ? */
export const estTache = estFrequence;

export function analyserTache(flux: FluxTokens): TachePlanifiee {
  const debut = flux.avancer();
  const chaque = estLeMot(debut, 'chaque');
  const unite = flux.actuel();
  let frequence: FrequenceTache;
  const jour = JOURS.findIndex((j) => estLeMot(unite, j));
  if (chaque && jour >= 0) {
    flux.avancer();
    frequence = { genre: 'semaine', jour, ...lireHeure(flux) };
  } else if (!chaque && (estLeMot(unite, 'jours') || estLeMot(unite, 'jour'))) {
    flux.avancer();
    frequence = { genre: 'jour', ...lireHeure(flux) };
  } else if (!chaque && (estLeMot(unite, 'heures') || estLeMot(unite, 'heure'))) {
    flux.avancer();
    frequence = { genre: 'heure' };
  } else {
    throw new ErreurSyntaxique('on écrit : tous les jours a 7 h :, toutes les heures : ou chaque lundi a 8 h :', debut.ligne);
  }
  flux.attendre('PONCTUATION', ':', 'deux-points à la fin de la tâche');
  return { type: 'TachePlanifiee', frequence, corps: analyserCorpsServeur(flux), ligne: debut.ligne };
}

/** « document "facture" de commande : » (« de » est déjà sauté par le lexer). */
export function analyserDocument(flux: FluxTokens): DocumentServeur {
  const debut = flux.avancer();
  const nom = flux.attendre('CHAINE', undefined, 'le nom du document entre guillemets').valeur;
  const donnee = flux.attendreNom('la donnée que montre ce document').nom;
  flux.attendre('PONCTUATION', ':', 'deux-points à la fin de « document »');
  const lignes: DocumentServeur['lignes'] = [];
  chaqueLigne(flux, () => {
    const mot = flux.actuel();
    if (estLeMot(mot, 'tableau')) {
      flux.avancer();
      const liee = flux.attendreNom('la donnée dont viennent les lignes').nom;
      const filtres = filtresOptionnels(flux);
      if (!estLeMot(flux.actuel(), 'avec') || !estLeMot(flux.regarder(1), 'colonnes')) throw new ErreurSyntaxique('on écrit : tableau de ligne ou commande est commande.id avec colonnes produit, quantite et prix', mot.ligne);
      flux.avancer();
      flux.avancer();
      const colonnes: string[] = [];
      while (!flux.verifier('FIN_LIGNE') && !flux.estFini()) {
        const jeton = flux.avancer();
        if (jeton.valeur !== ',' && !estLeMot(jeton, 'et')) colonnes.push(jeton.valeur);
      }
      lignes.push({ genre: 'tableau', donnee: liee, filtres, colonnes, ligne: mot.ligne });
      return;
    }
    const genre = estLeMot(mot, 'titre') ? 'titre' : estLeMot(mot, 'texte') ? 'texte' : null;
    if (genre === null || flux.regarder(1).type !== 'CHAINE') throw new ErreurSyntaxique('dans un document, on écrit « titre "…" » ou « texte "…" ».', mot.ligne);
    flux.avancer();
    const chaine = flux.avancer();
    lignes.push({ genre, parties: chaine.parties ?? [{ type: 'texte', valeur: chaine.valeur }], ligne: mot.ligne });
  });
  return { type: 'DocumentServeur', nom, donnee, lignes, ligne: debut.ligne };
}

/** Le bloc d'instructions d'une action ou d'une tâche. */
export function analyserCorpsServeur(flux: FluxTokens, intercepter?: (flux: FluxTokens) => boolean): InstructionServeur[] {
  const corps: InstructionServeur[] = [];
  chaqueLigne(flux, () => {
    if (intercepter?.(flux)) return;
    const declSym = analyserInstructionSymbole(flux);
    if (declSym) {
      for (const nom of declSym.noms) {
        corps.push({
          type: 'ValeurServeur',
          nom,
          valeur: { type: 'OperationSymbolique', operation: 'lireFormule', texte: { type: 'Chaine', parties: [{ type: 'texte', valeur: nom }], ligne: declSym.ligne }, ligne: declSym.ligne },
          ligne: declSym.ligne,
          estSymbole: true,
        });
      }
      return;
    }
    if (estDecomposition(flux)) {
      for (const { nom, valeur, ligne, tailleTuple } of analyserDecomposition(flux)) {
        corps.push({ type: 'ValeurServeur', nom, valeur, ligne, tailleTuple });
      }
    } else corps.push(analyserInstructionServeur(flux));
  });
  return corps;
}

/** Les champs nommés et leurs expressions après « avec ». */
function champsAvec(flux: FluxTokens): { nom: string; valeur: Expression; texteImbrique?: string }[] {
  flux.avancer();
  const champs: ReturnType<typeof champsAvec> = [];
  do {
    // Avant « = », un mot du langage reste un nom : « page = erreur.page ».
    const jeton = flux.actuel();
    const nom = estMot(jeton) ? (flux.avancer(), jeton.original ?? jeton.valeur) : flux.attendreNom('le nom du champ envoyé').nom;
    flux.attendre('PONCTUATION', '=', '« = » après le nom du champ envoyé');
    const jetonValeur = flux.actuel();
    const valeur = analyserExpression(flux);
    // Une chaîne comme « query { Page { media } } » peut être envoyée telle quelle à une API.
    const texteImbrique = jetonValeur.type === 'CHAINE' && valeur.type === 'Chaine' && valeur.parties.some((p) => p.type === 'variable' && p.valeur.includes('{'))
      ? jetonValeur.valeur : undefined;
    champs.push({ nom, valeur, ...(texteImbrique !== undefined ? { texteImbrique } : {}) });
  } while (estLeMot(flux.actuel(), 'et') && flux.avancer());
  return champs;
}

/** « jeton public "…" » ou « jeton secret … » en tête de ligne, dans « quand une erreur arrive ». */
export function estJetonCapture(flux: FluxTokens): boolean {
  return estLeMot(flux.actuel(), 'jeton') && (estLeMot(flux.regarder(1), 'secret') || estLeMot(flux.regarder(1), 'public'));
}

/** La forme historique sans « = » sert aussi à lier la fiche à sa parente. */
export function estCreationAvecExpressions(flux: FluxTokens): boolean {
  return estLeMot(flux.regarder(2), 'avec') && flux.regarder(4).valeur === '=';
}

function analyserInstructionServeur(flux: FluxTokens): InstructionServeur {
  const debut = flux.actuel();
  const { ligne } = debut;
  const archive = analyserArchive(flux, analyserExpression);
  if (archive) return archive;
  if (estEnregistrerImage(flux)) return analyserEnregistrerImage(flux, analyserExpression);
  if (estEtalonnerCamera(flux)) return analyserEtalonnerCamera(flux, analyserFacteurSeul);
  // Les outils IA sur le serveur et les agents à heure fixe.
  if (estLeMot(debut, 'demander') && estLeMot(flux.regarder(1), 'ia')) return analyserDemandeIa(flux);
  if (estLeMot(debut, 'demander') && estLeMot(flux.regarder(1), 'agent')) return analyserDemandeAgent(flux);
  if (estLeMot(debut, 'parler') && estLeMot(flux.regarder(1), 'agent')) {
    throw new ErreurSyntaxique('« parler a agent » s’écrit dans une page (quand l’utilisateur clique sur … :), pas sur le serveur : dans une tâche planifiée, écrivez « demander a agent "…" "…" dans … ».', debut.ligne);
  }
  if (estClassementIa(flux)) return analyserClassementIa(flux);
  // La parole : « transcrire » le fichier d'une fiche passe par le service réglé dans le .env
  // (HUMALIS_TRANSCRIPTION_ADRESSE) ; « lire a voix haute » se fait sur l'appareil de la personne.
  if (estTranscription(flux)) return analyserTranscription(flux);
  if (estLectureVoix(flux)) {
    throw new ErreurSyntaxique('« lire a voix haute » se fait sur l’appareil de la personne, dans une page (quand l’utilisateur clique sur … :) : le serveur n’a pas de haut-parleur.', debut.ligne);
  }
  if (estLeMot(debut, 'ajouter')) {
    flux.avancer();
    const enfant = analyserOperande(flux);
    if (!flux.accepterLiaison('a')) throw new ErreurSyntaxique('écrivez « ajouter enfant a parent » pour ajouter un élément XML.', ligne);
    const { nom } = flux.attendreNom('le nom de l’élément XML parent');
    return { type: 'AjoutXmlServeur', enfant, parent: { type: 'Reference', nom, ligne }, ligne };
  }
  // « vider le cache de "livres" » : une route ou une source en cache, quand ses données ont changé ailleurs.
  if (estLeMot(debut, 'vider')) {
    const exemple = 'vider le cache de "livres"';
    flux.avancer();
    // « le » et « de » sont des liaisons : le flux les passe.
    if (!estLeMot(flux.actuel(), 'cache')) throw new ErreurSyntaxique(`on écrit : ${exemple}`, ligne);
    flux.avancer();
    const cible = flux.attendre('CHAINE', undefined, `l'adresse de la route, ou le nom de la source, entre guillemets : ${exemple}`).valeur;
    return { type: 'ViderCache', cible, ligne };
  }
  if (estLeMot(debut, 'envoyer') && estLeMot(flux.regarder(1), 'requete')) {
    flux.avancer(); flux.avancer();
    if (!estLeMot(flux.actuel(), 'vers')) throw new ErreurSyntaxique('on écrit : envoyer requete vers "https://…" avec message = erreur.message', ligne);
    flux.avancer();
    // « vers l'environnement "ERREURS_ADRESSE" » : l'adresse est lue dans le .env, au démarrage.
    const enEnv = estLeMot(flux.actuel(), 'environnement');
    if (enEnv) flux.avancer();
    const destination = flux.attendre('CHAINE', undefined, enEnv ? "le nom de la variable d'environnement entre guillemets" : 'l’adresse HTTPS de la requête entre guillemets');
    const adresse = enEnv ? '' : destination.valeur;
    // « envoyer requete vers "produits" du serveur "catalogue" avec id commande.produit dans produit » : un autre service du projet.
    if (!enEnv && estLeMot(flux.actuel(), 'serveur') && flux.regarder(1).type === 'CHAINE') {
      const exemple = `envoyer requete vers "${adresse}" du serveur "catalogue" avec id commande.produit dans produit`;
      flux.avancer();
      const serveur = flux.avancer().valeur;
      const suivant = flux.regarder(1);
      if (!estLeMot(flux.actuel(), 'avec') || (suivant.original ?? suivant.valeur).toLowerCase() !== 'id') throw new ErreurSyntaxique(`un serveur lit une fiche d'un autre service par son identifiant : ${exemple}`, ligne);
      flux.avancer();
      flux.avancer();
      const id = analyserOperande(flux);
      if (!estLeMot(flux.actuel(), 'dans')) throw new ErreurSyntaxique(`« dans » et le nom de la fiche lue : ${exemple}`, ligne);
      flux.avancer();
      const variable = flux.attendreNom(`le nom de la fiche lue : ${exemple}`).nom;
      return { type: 'AppelService', serveur, route: adresse, id, variable, ligne };
    }
    // « vers "translate" de la source "deepl" » : une route d'une source du projet ; sa clé secrète reste dans le .env.
    let source: string | undefined;
    if (!enEnv && estLeMot(flux.actuel(), 'source') && flux.regarder(1).type === 'CHAINE') {
      flux.avancer();
      source = flux.avancer().valeur;
    }
    // « vers "https://api.x.org/manga?title={titre}" » : des valeurs après l'hôte, chacune encodée ; l'hôte reste écrit en dur.
    let morceaux: ({ texte: string } | { valeur: Expression })[] | undefined;
    if (!enEnv && destination.parties?.some((p) => p.type === 'variable')) {
      const parties = destination.parties;
      const avant = parties[0]?.type === 'texte' ? parties[0].valeur : '';
      // Vers une source, la route de la source décide (vérifiée à l'analyse) ; l'hôte est le sien.
      if (source === undefined && !/^https:\/\/[^\s/?#@]+[/?#]/i.test(avant)) throw new ErreurSyntaxique('une requête du serveur exige une adresse HTTPS complète ; les valeurs « {…} » viennent après l\'hôte : "https://api.exemple.org/manga?title={titre}".', ligne);
      morceaux = parties.map((p) => {
        if (p.type !== 'variable') return { texte: p.valeur };
        const [racine, ...champs] = p.valeur.split('.');
        let valeur: Expression = { type: 'Reference', nom: racine.trim(), ligne };
        for (const champ of champs) valeur = { type: 'AccesChamp', objet: valeur, champ: champ.trim(), ligne };
        return { valeur };
      });
    }
    if (!enEnv && source === undefined && morceaux === undefined && !/^https:\/\/[^\s/?#]+(?:[/?#][^\s]*)?$/i.test(adresse)) throw new ErreurSyntaxique('une requête du serveur exige une adresse HTTPS complète.', ligne);
    const champs = estLeMot(flux.actuel(), 'avec') ? champsAvec(flux) : [];
    let dans: string | undefined;
    if (flux.accepter('MOT_CLE', 'dans')) dans = flux.attendreNom('le nom de la réponse après « dans »').nom;
    if (!champs.length && dans === undefined) throw new ErreurSyntaxique('une requête du serveur demande des champs : avec message = erreur.message', ligne);
    if (dans !== undefined && !enEnv && source === undefined && morceaux === undefined) {
      let url: URL | undefined;
      try { url = new URL(adresse); } catch { /* L'adresse invalide est signalée ci-dessous. */ }
      if (!url || url.username || url.password) throw new ErreurSyntaxique('une requête du serveur exige une adresse HTTPS complète.', ligne);
    }
    if ((morceaux !== undefined || source !== undefined) && dans === undefined) throw new ErreurSyntaxique('cette requête attend sa réponse : ajoutez « dans reponse » à la fin.', ligne);
    const envois = champs.map(({ nom, valeur, texteImbrique }) => ({
      nom,
      valeur: dans === undefined || texteImbrique === undefined ? valeur : {
        type: 'Chaine' as const, parties: [{ type: 'texte' as const, valeur: texteImbrique }], ligne: valeur.ligne,
      },
    }));
    return { type: 'RequeteServeur', adresse, ...(enEnv ? { adresseEnvironnement: destination.valeur } : {}), ...(morceaux ? { morceaux } : {}), ...(source !== undefined ? { source } : {}), champs: envois, ...(dans !== undefined ? { dans } : {}), ligne };
  }
  // « faire "reserver" sur produit du serveur "catalogue" avec quantite = 2 » : une action d'un autre service du projet.
  if (estLeMot(debut, 'faire') && flux.regarder(1).type === 'CHAINE') {
    flux.avancer();
    const action = flux.avancer().valeur;
    const exemple = `faire "${action}" sur produit du serveur "catalogue" avec quantite = 2`;
    if (!estLeMot(flux.actuel(), 'sur')) throw new ErreurSyntaxique(`on écrit : ${exemple}`, ligne);
    flux.avancer();
    const cible = flux.attendreNom(`la fiche visée : ${exemple}`).nom;
    if (!estLeMot(flux.actuel(), 'serveur') || flux.regarder(1).type !== 'CHAINE') throw new ErreurSyntaxique(`sur le serveur, « faire » vise une action d'un autre service : ${exemple}`, ligne);
    flux.avancer();
    const serveur = flux.avancer().valeur;
    const valeurs: { nom: string; valeur: Expression }[] = [];
    if (estLeMot(flux.actuel(), 'avec')) {
      flux.avancer();
      do {
        const nom = flux.attendreNom('le nom de la valeur envoyée').nom;
        flux.attendre('PONCTUATION', '=', '« = » après le nom de la valeur (quantite = 2)');
        valeurs.push({ nom, valeur: analyserExpression(flux) });
      } while (flux.accepter('MOT_CLE', 'et'));
    }
    return { type: 'FaireService', serveur, action, cible, valeurs, ligne };
  }
  // « signaler "commande-validee" avec commande » : un message aux services qui l'écoutent.
  if (estLeMot(debut, 'signaler')) {
    const exemple = 'signaler "commande-validee" avec commande';
    flux.avancer();
    const message = flux.attendre('CHAINE', undefined, `le nom du message entre guillemets : ${exemple}`).valeur;
    if (!estLeMot(flux.actuel(), 'avec')) throw new ErreurSyntaxique(`« avec » et la fiche envoyée : ${exemple}`, ligne);
    flux.avancer();
    const fiche = flux.attendreNom(`la fiche envoyée : ${exemple}`).nom;
    return { type: 'Signaler', message, fiche, ligne };
  }
  if (estLeMot(debut, 'si')) {
    flux.avancer();
    const test = analyserTestCombine(flux);
    flux.attendre('PONCTUATION', ':', 'deux-points à la fin de la condition');
    const alors = analyserCorpsServeur(flux);
    flux.sauterFinsDeLigne();
    let sinon: InstructionServeur[] = [];
    if (estLeMot(flux.actuel(), 'sinon')) {
      flux.avancer();
      // « sinon si … : » : le cas suivant.
      if (estLeMot(flux.actuel(), 'si')) sinon = [analyserInstructionServeur(flux)];
      else {
        flux.attendre('PONCTUATION', ':', 'deux-points après « sinon »');
        sinon = analyserCorpsServeur(flux);
        refuserUnAutreSinon(flux);
      }
    }
    return { type: 'SiServeur', test, alors, sinon, ligne };
  }
  if (estLeMot(debut, 'pour')) {
    const exemple = 'pour chaque c dans commande ou statut est "en_attente" :';
    flux.avancer();
    if (!estLeMot(flux.actuel(), 'chaque')) throw new ErreurSyntaxique(`on écrit : ${exemple}`, ligne);
    flux.avancer();
    const variable = flux.attendreNom('le nom de chaque élément').nom;
    // « pour chaque n de 1 a 3 : » : les entiers de 1 à 3.
    const intervalle = flux.liaisonA(0)?.valeur === 'de' && !estLeMot(flux.actuel(), 'dans');
    if (!intervalle && !estLeMot(flux.actuel(), 'dans')) throw new ErreurSyntaxique(`on écrit : ${exemple}`, ligne);
    if (!intervalle) flux.avancer();
    const parcours = intervalle ? analyserIntervalle(flux) : analyserExpression(flux);
    const filtres = intervalle ? [] : filtresOptionnels(flux);
    // « …, une par une : » : chaque tour est écrit dès qu'il est fini.
    let uneParUne = false;
    if (flux.accepter('PONCTUATION', ',')) {
      // « une » est un petit mot : le flux peut l'avoir écarté.
      const une = () => (estLeMot(flux.actuel(), 'une') ? (flux.avancer(), true) : flux.liaisonA(0)?.valeur === 'une');
      const lu = une() && estLeMot(flux.actuel(), 'par') && (flux.avancer(), une());
      if (!lu) throw new ErreurSyntaxique('après la virgule, on écrit « une par une » : pour chaque s dans serie ou a_traduire est vrai, une par une :', ligne);
      uneParUne = true;
    }
    flux.attendre('PONCTUATION', ':', 'deux-points à la fin de « pour chaque »');
    return { type: 'PourChaqueServeur', variable, parcours, filtres, corps: analyserCorpsServeur(flux), ...(uneParUne ? { uneParUne: true as const } : {}), ligne };
  }
  if (estLeMot(debut, 'calcul')) return analyserCalculServeur(flux, ligne);
  if (estLeMot(debut, 'changer')) {
    flux.avancer();
    const cible = flux.attendreNom('la fiche à changer').nom;
    if (flux.actuel().valeur !== '.') throw new ErreurSyntaxique('on écrit : changer commande.statut par "remboursee"', ligne);
    flux.avancer();
    const champ = flux.avancer().valeur;
    if (!estLeMot(flux.actuel(), 'par')) throw new ErreurSyntaxique('on écrit : changer commande.statut par "remboursee"', ligne);
    flux.avancer();
    return { type: 'ChangerChamp', cible, champ, valeur: analyserExpression(flux), ligne };
  }
  if (estLeMot(debut, 'supprimer')) {
    flux.avancer();
    return { type: 'SupprimerFiche', cible: flux.attendreNom('la fiche à supprimer').nom, ligne };
  }
  if (estLeMot(debut, 'en') && estLeMot(flux.regarder(1), 'file') && estLeMot(flux.regarder(2), 'attente')) {
    const exemple = 'en file d\'attente avec 3 essais :';
    flux.avancer();
    flux.avancer();
    flux.avancer();
    if (!estLeMot(flux.actuel(), 'avec')) throw new ErreurSyntaxique(`on écrit : ${exemple}`, ligne);
    flux.avancer();
    let signe = 1;
    if (flux.accepter('PONCTUATION', '-')) signe = -1;
    const nombre = flux.attendre('NOMBRE', undefined, `le nombre d'essais : ${exemple}`);
    const essais = signe * Number(nombre.valeur);
    if (!estLeMot(flux.actuel(), 'essais') && !estLeMot(flux.actuel(), 'essai')) {
      throw new ErreurSyntaxique(`« essais » après le nombre : ${exemple}`, flux.actuel().ligne);
    }
    flux.avancer();
    flux.attendre('PONCTUATION', ':', `deux-points à la fin de la ligne : ${exemple}`);
    return { type: 'FileAttente', essais, corps: analyserCorpsServeur(flux), ligne };
  }
  if (estLeMot(debut, 'refuser')) {
    flux.avancer();
    if (estLeMot(flux.actuel(), 'avec') && flux.regarder(1).type === 'NOMBRE') {
      flux.avancer();
      const statut = Number(flux.avancer().valeur);
      return { type: 'Refuser', statut, message: analyserExpression(flux), ligne };
    }
    if (flux.actuel().type === 'NOMBRE') {
      const statut = Number(flux.avancer().valeur);
      return { type: 'Refuser', statut, message: analyserExpression(flux), ligne };
    }
    return { type: 'Refuser', message: analyserExpression(flux), ligne };
  }
  if (estLeMot(debut, 'repondre')) {
    flux.avancer();
    let statut = 200;
    if (flux.actuel().type === 'NOMBRE') {
      statut = Number(flux.avancer().valeur);
    }
    if (estLeMot(flux.actuel(), 'avec')) {
      flux.avancer();
      return { type: 'RepondreServeur', statut, valeur: analyserExpression(flux), ligne };
    }
    if (flux.verifier('FIN_LIGNE') || flux.estFini()) {
      return { type: 'RepondreServeur', statut, ligne };
    }
    throw new ErreurSyntaxique('on écrit : repondre 202 avec … (ou repondre 204)', ligne);
  }
  if (estJournal(flux)) {
    const lu = analyserJournal(flux, analyserExpression);
    if (lu.type === 'regler') throw new ErreurSyntaxique('le seuil et le format du journal se règlent une fois, dans le bloc du serveur (juste sous « serveur … : »), pas dans une action.', ligne);
    return { type: 'NoterServeur', valeurs: lu.valeurs, niveau: lu.niveau, ligne };
  }
  if (estLeMot(debut, 'noter')) {
    flux.avancer();
    const valeurs: { expression: Expression; libelle: string }[] = [];
    do {
      const marque = flux.marque();
      const expression = analyserExpression(flux);
      valeurs.push({ expression, libelle: flux.texteDepuis(marque) });
    } while (flux.accepter('MOT_CLE', 'et'));
    return { type: 'NoterServeur', valeurs, ligne };
  }
  if (estLeMot(debut, 'creer')) {
    if (!estCreationAvecExpressions(flux)) return { type: 'CreerFiche', creation: analyserCreationLiee(flux), ligne };
    flux.avancer();
    const donnee = flux.attendreNom('la donnée à créer').nom;
    return { type: 'CreerFiche', creation: { donnee, expressions: champsAvec(flux).map(({ nom, valeur }) => ({ nom, valeur })) }, ligne };
  }
  if (estLeMot(debut, 'envoyer') && estLeMot(flux.regarder(1), 'notification')) return { type: 'NotificationServeur', envoi: analyserEnvoiNotification(flux), ligne };
  // « envoyer "bienvenue" au client », « envoyer message.texte a tous » : dans un websocket (reseau.ts).
  // « envoyer evenement "…" avec … au salon » : dans un bloc de salon (salons.ts).
  const envoiEvenement = analyserEnvoiEvenementServeur(flux, analyserExpression);
  if (envoiEvenement) return envoiEvenement;
  const envoiWebsocket = analyserEnvoiWebsocket(flux);
  if (envoiWebsocket) return envoiWebsocket;
  // « mettre a jour activite "livraison" pour commande.client » : l'activité en direct, application fermée.
  if (estLeMot(debut, 'mettre') && estLeMot(flux.regarder(1), 'jour') && estLeMot(flux.regarder(2), 'activite')) {
    const exemple = 'mettre a jour activite "livraison" pour commande.client';
    flux.avancer();
    flux.avancer();
    flux.avancer();
    const nom = flux.attendre('CHAINE', undefined, `le nom de l’activité entre guillemets : ${exemple}`).valeur;
    flux.attendre('MOT_CLE', 'pour', `« pour » et la personne : ${exemple}`);
    const donnee = flux.attendreNom(`la fiche et son champ compte : ${exemple}`).nom;
    let pour: { genre: 'roles'; roles: string[] } | { genre: 'compte'; donnee: string; champ: string };
    if (flux.accepter('PONCTUATION', '.')) pour = { genre: 'compte', donnee, champ: flux.attendreNom(`le champ qui désigne le compte : ${exemple}`).nom };
    else pour = { genre: 'roles', roles: [donnee] };
    return { type: 'MiseAJourActivite', nom, pour, ligne };
  }
  if (estLeMot(debut, 'envoyer')) return { type: 'EmailServeur', envoi: analyserEnvoiEmail(flux), ligne };
  throw new ErreurSyntaxique(`sur le serveur, on écrit « si », « pour chaque », « calcul », « changer … par », « creer », « supprimer », « refuser », « noter », « signaler », « faire … du serveur … » ou « envoyer … », mais « ${debut.original ?? debut.valeur} » a été trouvé`, ligne);
}
