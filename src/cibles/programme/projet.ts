/**
 * La cible « programme » : un programme en ligne de commande pour Node (programme.mjs), produit depuis le bloc
 * « programme : » et les fonctions du fichier. Les valeurs et les actions sont celles du site statique ; s'y ajoutent
 * le terminal (« afficher »), « arguments », les fichiers et « quitter avec le code … ».
 *
 * Le programme ne dépend de rien d'autre que Node : `node programme.mjs …` le lance, sans `npm install`.
 */
import type { Action, Application, ComposantHumalis, FonctionRI } from '../../ri/types.js';
import type { Diagnostic } from '../../analyse/erreurs.js';
import { sousActions } from '../../ri/actions.js';
import { GenerateurPage, type ContexteSite } from '../statique/page.js';
import { LISTES_JS } from '../statique/projet.js';
import { expressionJs, nomJs } from '../statique/valeurs.js';
import { adresseAvecParametres } from '../web/lectures.js';
import { GENERALISTE_JS } from '../web/generaliste.js';
import { FORMAT_JS, TAILLE_JS, DATES_JS, FORMES_TEXTE_JS } from '../format.js';
import type { Ecrivain } from '../web/ecrivain.js';
import { APERCU_NOTE_JS, lieuNote } from '../commun/noter.js';
import { chaine } from '../web/noms.js';
import { avecReseau, ecrireActionReseau, IMPORTS_RESEAU, RESEAU_JS } from './reseau.js';

/** Les actions qu'un programme sait faire aujourd'hui ; les autres (pages, serveur, appareil) sont refusées avec leur ligne. */
const PERMISES = new Set<Action['type']>(['lancementTache', 'finDeTache', 'canal', 'locale', 'affectation', 'ajout', 'retrait', 'si', 'selon', 'repetition', 'tantQue', 'repeter', 'arreter', 'passer', 'message', 'fichier', 'quitter', 'essayer', 'rendre', 'refus', 'attente', 'enMemeTemps', 'systeme', 'requete', 'note', 'reseau']);

/** Le nom du programme lui-même, en Humalis (« programme_humalis ») ; dans le code produit, nomJs l'écrit programmeHumalis. */
const PRINCIPAL = 'programme_humalis';

/** Ce qu'un programme ne sait pas encore faire : une erreur par action, avec sa ligne. */
export function verifierPourLeProgramme(application: Application): Diagnostic[] {
  if (!application.programme) {
    return [{ gravite: 'erreur', ligne: 1, message: 'ce fichier n\'a pas de bloc « programme : » : la cible « programme » produit un programme en ligne de commande depuis ce bloc (programme : puis ses actions, décalées).' }];
  }
  const diagnostics: Diagnostic[] = [];
  // « utiliser bibliotheque » : des fonctions C, que seule la cible C sait appeler.
  for (const f of application.fonctions) {
    if (f.externe) diagnostics.push({ gravite: 'erreur', ligne: f.ligne, message: `la fonction « ${f.nom} » vient de la bibliothèque C « ${f.externe.bibliotheque} » (${f.externe.symbole}) : elle n'existe que dans la cible C. Compilez avec --cible c.` });
  }
  const parcourir = (actions: Action[], ou: string) => {
    for (const action of actions) {
      if (!PERMISES.has(action.type)) {
        diagnostics.push({ gravite: 'erreur', ligne: action.ligne ?? application.programme!.ligne, message: `${ou} : cette action n'existe pas encore dans un programme en ligne de commande (il sait calculer, afficher, lire et écrire des fichiers, envoyer des requêtes, attendre, lancer des commandes et quitter).` });
        continue;
      }
      // Une requête d'un programme vise une adresse complète, sans source ni lecture en direct.
      if (action.type === 'requete' && (action.source !== undefined || action.direct || action.enAttente || action.suite || action.adresseEnvironnement !== undefined)) {
        diagnostics.push({ gravite: 'erreur', ligne: action.ligne ?? application.programme!.ligne, message: `${ou} : dans un programme, « envoyer requete » vise une adresse complète (https://…), sans source, sans « en direct » ni « hors ligne ».` });
        continue;
      }
      for (const liste of sousActions(action)) parcourir(liste, ou);
    }
  };
  parcourir(application.programme.corps, 'dans « programme : »');
  for (const f of application.fonctions) parcourir(f.corps, `dans la fonction « ${f.nom} »`);
  return diagnostics;
}

/** Les outils des fichiers, des requêtes, du système et de « quitter » : ils disent l'erreur en français. */
const PROGRAMME_JS = `// ─── Le terminal, les fichiers, quitter ──────────────────────────────────

${APERCU_NOTE_JS}
/** « noter … » : la sortie d'erreur, avec la ligne Humalis ; rien quand NODE_ENV vaut production. */
function noterHumalis(lieu, valeurs) {
  if (process.env.NODE_ENV === 'production') return;
  console.error(texteNote(lieu, valeurs));
}

/** La ligne du fichier Humalis où une erreur est née : par la pile (node --enable-source-maps), sinon par la carte .map. */
async function ligneHumalis(erreur) {
  const pile = erreur instanceof Error ? String(erreur.stack ?? '') : '';
  const directe = /\\.humalis:(\\d+):\\d+/.exec(pile);
  if (directe) return Number(directe[1]);
  try {
    const { SourceMap } = await import('node:module');
    const { fileURLToPath } = await import('node:url');
    const ici = fileURLToPath(import.meta.url);
    const carte = new SourceMap(JSON.parse(readFileSync(ici + '.map', 'utf8')));
    const nom = ici.split(/[\\\\/]/).pop();
    for (const ligne of pile.split('\\n')) {
      const position = ligne.includes(nom) ? /:(\\d+):(\\d+)\\)?\\s*$/.exec(ligne) : null;
      if (!position) continue;
      const trouve = carte.findEntry(Number(position[1]) - 1, Number(position[2]) - 1);
      if (trouve && trouve.originalSource) return trouve.originalLine + 1;
    }
  } catch {
    // Pas de carte à côté du programme : le message suffit.
  }
  return undefined;
}

/** « envoyer requete vers "https://…" » : la réponse en JSON (ou en texte), une erreur en français sinon. */
async function requeteHumalis(methode, adresse, corps) {
  if (!/^https?:\\/\\//.test(String(adresse))) throw new Error(\`« envoyer requete » : dans un programme, l'adresse est complète (https://…) ; « \${adresse} » ne l'est pas.\`);
  let reponse;
  try {
    reponse = await fetch(String(adresse), {
      method: methode,
      headers: corps === undefined ? { accept: 'application/json' } : { 'content-type': 'application/json', accept: 'application/json' },
      body: corps === undefined ? undefined : JSON.stringify(corps),
    });
  } catch (erreur) {
    throw new Error(\`« envoyer requete » : « \${adresse} » ne répond pas (\${erreur?.cause?.code ?? erreur?.message ?? erreur}).\`);
  }
  const texte = await reponse.text();
  if (!reponse.ok) throw new Error(\`« envoyer requete » : « \${adresse} » a répondu \${reponse.status}\${texte ? \` (\${texte.slice(0, 120)})\` : ''}.\`);
  if (texte === '') return null;
  try {
    return JSON.parse(texte);
  } catch {
    return texte;
  }
}

/** « fichiers du dossier "x" » : les noms, dans l'ordre alphabétique. */
function fichiersDuDossierHumalis(chemin) {
  try {
    return readdirSync(String(chemin)).sort();
  } catch (erreur) {
    throw new Error(\`« fichiers du dossier » : impossible de lire « \${chemin} » (\${raisonFichierHumalis(erreur)}).\`);
  }
}

/** « le fichier "x" existe » (un dossier aussi). */
function fichierExisteHumalis(chemin) {
  return existsSync(String(chemin));
}

/** « environnement "PORT" » : la valeur, ou rien. */
function environnementHumalis(nom) {
  return process.env[String(nom)] ?? null;
}

/** « creer le dossier "x" » : avec ses dossiers parents ; rien ne change s'il existe déjà. */
function creerDossierHumalis(chemin) {
  try {
    mkdirSync(String(chemin), { recursive: true });
  } catch (erreur) {
    throw new Error(\`« creer le dossier » : impossible de créer « \${chemin} » (\${raisonFichierHumalis(erreur)}).\`);
  }
}

/** « supprimer le fichier "x" » : un fichier, jamais un dossier. */
function supprimerFichierHumalis(chemin) {
  try {
    unlinkSync(String(chemin));
  } catch (erreur) {
    throw new Error(\`« supprimer le fichier » : impossible de supprimer « \${chemin} » (\${raisonFichierHumalis(erreur)}).\`);
  }
}

/** « lancer la commande "git" avec ["status"] dans r » : sans shell ; r.sortie, r.erreur, r.code. */
function lancerCommandeHumalis(commande, arguments_) {
  const args = arguments_ === undefined ? [] : Array.isArray(arguments_) ? arguments_.map((a) => String(a)) : null;
  if (args === null) throw new Error(\`« lancer la commande … avec » : les arguments sont une liste (avec ["status", "--short"]).\`);
  const fini = spawnSync(String(commande), args, { encoding: 'utf8', shell: false, maxBuffer: 64 * 1024 * 1024 });
  if (fini.error) {
    const raison = fini.error.code === 'ENOENT' ? 'elle est introuvable' : fini.error.message;
    throw new Error(\`« lancer la commande » : impossible de lancer « \${commande} » (\${raison}).\`);
  }
  return { sortie: fini.stdout ?? '', erreur: fini.stderr ?? '', code: fini.status ?? 1 };
}

// ─── Les tâches et les canaux (niveau 5) ──────────────────────────────────
// Une tâche est une fonction qui travaille à côté : elle avance chaque fois que les autres attendent (un canal, une
// durée, une autre tâche). « arreter t » l'arrête à sa prochaine attente.

/** « arreter t » : levée dans la tâche à sa prochaine attente ; elle finit sans erreur. */
class ArretTacheHumalis {}

const tacheEnCoursHumalis = new AsyncLocalStorage();
const tachesHumalis = [];

/** Une attente dans une tâche arrêtée l'arrête. */
function verifierArretHumalis() {
  const tache = tacheEnCoursHumalis.getStore();
  if (tache && tache.arretee) throw new ArretTacheHumalis();
}

/** « lancer tache f(x) dans t avec relance 3 fois » : f travaille à côté ; une erreur la relance, au plus « relances » fois. */
function lancerTacheHumalis(nom, ligne, relances, travail) {
  const tache = { nom, ligne, arretee: false, attendue: false, erreur: undefined, reveiller: undefined };
  tache.promesse = tacheEnCoursHumalis.run(tache, async () => {
    for (let essai = 0; ; essai++) {
      await Promise.resolve();
      try {
        verifierArretHumalis();
        return await travail();
      } catch (erreur) {
        if (erreur instanceof ArretTacheHumalis || tache.arretee) return undefined;
        if (erreur instanceof QuitterHumalis || essai >= relances) {
          tache.erreur = erreur;
          throw erreur;
        }
      }
    }
  });
  // Une erreur que personne n'attend est dite à la fin du programme (voir plus bas), jamais perdue.
  tache.promesse.catch(() => {});
  tachesHumalis.push(tache);
  return tache;
}

function tacheLueHumalis(mot, tache) {
  if (!tache || typeof tache !== 'object' || !tache.promesse) throw new TypeError('« ' + mot + ' » attend une tâche (lancer tache compter(10) dans t) ; ' + extraitHumalis(tache) + " n'en est pas une.");
  return tache;
}

/** « attendre t » : la suite attend que la tâche finisse ; son erreur remonte ici (« essayer » la rattrape). */
async function attendreTacheHumalis(tache) {
  const t = tacheLueHumalis('attendre', tache);
  t.attendue = true;
  verifierArretHumalis();
  await t.promesse;
  verifierArretHumalis();
}

/** « arreter t » : la tâche s'arrête à sa prochaine attente (elle est réveillée si elle attend un canal). */
function arreterTacheHumalis(tache) {
  const t = tacheLueHumalis('arreter', tache);
  t.arretee = true;
  if (t.reveiller) t.reveiller();
}

/** « variable m = canal » : une file de valeurs ; « envoyer » ne fait jamais attendre, « recevoir » attend une valeur. */
class CanalHumalis {
  constructor() {
    this.valeurs = [];
    this.attentes = [];
    this.ferme = false;
  }
  [Symbol.iterator]() {
    throw new TypeError("« pour chaque … dans » un canal attend chaque valeur : il s'écrit dans le programme, ou dans une fonction lancée avec « lancer tache ».");
  }
}

function canalLuHumalis(mot, canal) {
  if (!(canal instanceof CanalHumalis)) throw new TypeError('« ' + mot + ' » attend un canal (variable m = canal) ; ' + extraitHumalis(canal) + " n'en est pas un.");
  return canal;
}

/** « envoyer v dans m ». */
function envoyerCanalHumalis(canal, valeur) {
  const c = canalLuHumalis('envoyer … dans', canal);
  if (c.ferme) throw new Error("« envoyer … dans » : ce canal est fermé, il ne reçoit plus rien.");
  verifierArretHumalis();
  const attente = c.attentes.shift();
  if (attente) attente.recevoir({ valeur });
  else c.valeurs.push(valeur);
}

/** La prochaine valeur, ou { fini: true } quand le canal est fermé et vide. */
function prochaineValeurHumalis(c) {
  verifierArretHumalis();
  if (c.valeurs.length) return Promise.resolve({ valeur: c.valeurs.shift() });
  if (c.ferme) return Promise.resolve({ fini: true });
  const tache = tacheEnCoursHumalis.getStore();
  return new Promise((recevoir) => {
    const attente = { recevoir };
    c.attentes.push(attente);
    // « arreter t » pendant que la tâche attend : elle se réveille, et s'arrête.
    if (tache) tache.reveiller = () => {
      c.attentes.splice(c.attentes.indexOf(attente), 1);
      recevoir({ arret: true });
    };
  }).then((lu) => {
    if (tache) tache.reveiller = undefined;
    if (lu.arret) throw new ArretTacheHumalis();
    return lu;
  });
}

/** « recevoir v depuis m » : attend une valeur ; une erreur si le canal est fermé et vide. */
async function recevoirCanalHumalis(canal) {
  const lu = await prochaineValeurHumalis(canalLuHumalis('recevoir … depuis', canal));
  if (lu.fini) throw new Error("« recevoir … depuis » : ce canal est fermé et vide, plus rien n'y arrivera.");
  return lu.valeur;
}

/** « pour chaque v dans m » : chaque valeur, jusqu'à ce que le canal soit fermé et vide. */
async function* valeursDuCanalHumalis(canal) {
  if (!(canal instanceof CanalHumalis)) {
    yield* canal;
    return;
  }
  for (;;) {
    const lu = await prochaineValeurHumalis(canal);
    if (lu.fini) return;
    yield lu.valeur;
  }
}

/** « fermer m » : plus rien n'y entre ; ceux qui attendent finissent leur « pour chaque ». */
function fermerCanalHumalis(canal) {
  const c = canalLuHumalis('fermer', canal);
  c.ferme = true;
  for (const attente of c.attentes.splice(0)) attente.recevoir({ fini: true });
}

/** À la fin du programme : l'erreur d'une tâche que personne n'a attendue est dite, et le programme échoue. */
process.on('exit', () => {
  for (const tache of tachesHumalis) {
    if (tache.erreur === undefined || tache.attendue || tache.erreur instanceof QuitterHumalis) continue;
    process.stderr.write('Erreur dans la tâche « ' + tache.nom + ' » (lancée ligne ' + tache.ligne + ') : ' + raisonHumalis(tache.erreur) + '\\n');
    process.exitCode = 1;
  }
});

/** « quitter avec le code n » : levée, puis rattrapée en bas du programme, qui s'arrête après avoir tout écrit. */
class QuitterHumalis {
  constructor(code) {
    this.code = code;
  }
}

/** Pourquoi un fichier ne se lit pas ou ne s'écrit pas, en français. */
function raisonFichierHumalis(erreur) {
  const raisons = { ENOENT: "il n'existe pas", EACCES: "l'accès est refusé", EISDIR: "c'est un dossier", ENOTDIR: "un dossier du chemin n'existe pas" };
  return raisons[erreur?.code] ?? (erreur instanceof Error ? erreur.message : String(erreur));
}

/** « lire le fichier chemin dans contenu » : tout le fichier, en texte (UTF-8). */
function lireFichierHumalis(chemin) {
  try {
    return readFileSync(String(chemin), 'utf8');
  } catch (erreur) {
    throw new Error(\`« lire le fichier » : impossible de lire « \${chemin} » (\${raisonFichierHumalis(erreur)}).\`);
  }
}

/** « ecrire texte dans le fichier chemin » : le fichier est créé, ou remplacé. */
function ecrireFichierHumalis(chemin, texte) {
  try {
    writeFileSync(String(chemin), texte === null || texte === undefined ? '' : String(texte));
  } catch (erreur) {
    throw new Error(\`« ecrire … dans le fichier » : impossible d'écrire « \${chemin} » (\${raisonFichierHumalis(erreur)}).\`);
  }
}

/** « ajouter texte au fichier chemin » : à la fin du fichier, sur une nouvelle ligne ; le fichier est créé s'il manque. */
function ajouterFichierHumalis(chemin, texte) {
  try {
    appendFileSync(String(chemin), (texte === null || texte === undefined ? '' : String(texte)) + '\\n');
  } catch (erreur) {
    throw new Error(\`« ajouter … au fichier » : impossible d'écrire « \${chemin} » (\${raisonFichierHumalis(erreur)}).\`);
  }
}
`;

/** Les variables remplies par « lire le fichier … dans x » qu'aucune « variable x = … » ne déclare : déclarées en tête. */
function lectures(actions: Action[], declarees = new Set<string>(), lues = new Set<string>()): { declarees: Set<string>; lues: Set<string> } {
  for (const a of actions) {
    if (a.type === 'locale') declarees.add(a.nom);
    if (a.type === 'fichier' && a.variable !== undefined) lues.add(a.variable);
    if (a.type === 'systeme' && a.variable !== undefined) lues.add(a.variable);
    // Un bloc « ecouter » déclare lui-même ce que le réseau y remplit : chaque client a les siens.
    if (a.type === 'reseau') {
      if (a.variable !== undefined) lues.add(a.variable);
      if (a.operation === 'ecouter') continue;
    }
    for (const liste of sousActions(a)) lectures(liste, declarees, lues);
  }
  return { declarees, lues };
}

/** Le générateur du site statique, avec ce qui est propre au terminal. */
class GenerateurProgramme extends GenerateurPage {
  /** Le contexte des valeurs, pour écrire celles des essais de fonctions. */
  contexteDesEssais() {
    return this.contexte;
  }

  /** Les fonctions qui attendent : leurs appels sont écrits « await f(…) ». */
  fonctionsQuiAttendent(noms: Set<string>): void {
    this.contexte.fonctionsQuiAttendent = noms;
  }

  /** « recevoir v depuis m », « lancer tache … dans t » : la variable est déclarée la première fois (« let »). */
  private declaree(nom: string, locales: Set<string>): string {
    if (locales.has(nom)) return nomJs(nom);
    locales.add(nom);
    return `let ${nomJs(nom)}`;
  }

  /** Une requête lève son erreur elle-même : « essayer » est un « try » ordinaire. */
  protected override requetesDirectes = true;

  /** « quitter avec le code … » dans un « essayer » arrête quand même le programme. */
  protected override erreursARelancer(): string {
    return 'erreur instanceof QuitterHumalis';
  }

  protected override ecrireActions(e: Ecrivain, actions: Action[], locales: Set<string>, modifiees: Set<string>): void {
    const x = (v: Parameters<typeof expressionJs>[0]) => expressionJs(v, this.contexte);
    for (const action of actions) {
      switch (action.type) {
        case 'note': {
          // « noter … » : la sortie d'erreur, avec la ligne Humalis ; rien quand NODE_ENV vaut production.
          e.repere(action.ligne);
          const valeurs = action.valeurs.map((v) => `[${chaine(v.libelle)}, ${x(v.valeur)}${v.titre ? ', true' : ''}]`);
          e.ligne(`noterHumalis(${chaine(lieuNote(action.ligne))}, [${valeurs.join(', ')}]);`);
          break;
        }
        case 'message':
          // « afficher "…" » : une ligne dans le terminal ; « afficher erreur "…" » : sur la sortie d'erreur.
          e.repere(action.ligne);
          e.ligne(`${action.genre === 'erreur' ? 'console.error' : 'console.log'}(${x(action.texte)});`);
          break;
        case 'fichier':
          e.repere(action.ligne);
          if (action.operation === 'lire') e.ligne(`${nomJs(action.variable!)} = lireFichierHumalis(${x(action.chemin)});`);
          else e.ligne(`${action.operation === 'ecrire' ? 'ecrireFichierHumalis' : 'ajouterFichierHumalis'}(${x(action.chemin)}, ${x(action.valeur!)});`);
          break;
        case 'quitter':
          e.repere(action.ligne);
          e.ligne(`throw new QuitterHumalis(Math.trunc(Number(${x(action.code)})));`);
          break;
        // Les tâches et les canaux (niveau 5).
        case 'lancementTache': {
          e.repere(action.ligne);
          const appel = `${nomJs(action.fonction)}(${action.arguments.map(x).join(', ')})`;
          const lancement = `lancerTacheHumalis(${chaine(action.fonction)}, ${action.ligne ?? 0}, ${action.relances}, async () => ${appel})`;
          e.ligne(action.variable !== undefined ? `${this.declaree(action.variable, locales)} = ${lancement};` : `${lancement};`);
          break;
        }
        case 'finDeTache':
          e.repere(action.ligne);
          e.ligne(action.operation === 'attendre' ? `await attendreTacheHumalis(${x(action.tache)});` : `arreterTacheHumalis(${x(action.tache)});`);
          break;
        case 'canal':
          e.repere(action.ligne);
          if (action.operation === 'envoyer') e.ligne(`envoyerCanalHumalis(${x(action.canal)}, ${x(action.valeur!)});`);
          else if (action.operation === 'recevoir') e.ligne(`${this.declaree(action.variable!, locales)} = await recevoirCanalHumalis(${x(action.canal)});`);
          else e.ligne(`fermerCanalHumalis(${x(action.canal)});`);
          break;
        // « envoyer requete vers "https://…" » : fetch, la réponse dans la variable ; une erreur arrête (ou « essayer »).
        case 'requete': {
          e.repere(action.ligne);
          const adresse = action.filtrant?.length ? adresseAvecParametres(action.adresse, action.filtrant, x) : JSON.stringify(action.adresse);
          const appel =
            action.mode === 'envoyer'
              ? `await requeteHumalis('POST', ${adresse}, ${this.donnees(action.donnees, action.cles, true)})`
              : action.mode === 'lireUn'
                ? `await requeteHumalis('GET', ${adresse} + '/' + encodeURIComponent(String(${x(action.donnees[0]!)})))`
                : `await requeteHumalis('GET', ${adresse})`;
          e.ligne(action.resultat !== undefined ? `${nomJs(action.resultat)} = ${appel};` : `${appel};`);
          break;
        }
        // Le réseau : TCP, UDP, le client WebSocket (reseau.ts).
        case 'reseau':
          e.repere(action.ligne);
          ecrireActionReseau(e, action, x, (corps) => this.ecrireActions(e, corps, new Set(locales), modifiees));
          break;
        case 'systeme':
          e.repere(action.ligne);
          if (action.operation === 'creerDossier') e.ligne(`creerDossierHumalis(${x(action.chemin)});`);
          else if (action.operation === 'supprimerFichier') e.ligne(`supprimerFichierHumalis(${x(action.chemin)});`);
          else e.ligne(`${nomJs(action.variable!)} = lancerCommandeHumalis(${x(action.chemin)}${action.arguments ? `, ${x(action.arguments)}` : ''});`);
          break;
        default:
          super.ecrireActions(e, [action], locales, modifiees);
      }
    }
  }
}

/** Retire l'indentation des outils de humalis.js (écrits pour une fonction englobante). */
const sansRetrait = (code: string) => code.replace(/^ {2}/gm, '');

/** Les fonctions du fichier ; celles qui attendent (un canal, une tâche, une durée) sont « async », et leurs appels attendus. */
function fonctionsDuProgramme(application: Application, generateur: GenerateurProgramme): string {
  const attendent = new Set(application.fonctions.filter((f) => f.attend).map((f) => f.nom));
  generateur.fonctionsQuiAttendent(attendent);
  return application.fonctions.map((f) => (attendent.has(f.nom) ? generateur.fonctionGlobale(f).replace(/^((?:\s*\/\/[^\n]*\n)*\s*(?:\/\*@humalis-[^*]*\*\/)*)function /, '$1async function ') : generateur.fonctionGlobale(f))).join('\n');
}

export function genererProgramme(application: Application, options: { nom: string; source: string }): Map<string, string> {
  const programme = application.programme!;
  const vide: ComposantHumalis = { nom: 'programme', etat: [], calculs: [], vue: [], gestionnaires: [], parametres: [], ligne: 0 };
  const site: ContexteSite = { partages: [], cle: `humalis:${options.nom}`, fichiers: new Map(), composants: new Map() };
  const generateur = new GenerateurProgramme(vide, site, '', []);
  const fonctions = fonctionsDuProgramme(application, generateur);
  const principal: FonctionRI = { nom: PRINCIPAL, parametres: [], retour: { genre: 'inconnu' }, corps: programme.corps, ligne: programme.ligne };
  const { declarees, lues } = lectures(programme.corps);
  const reseau = avecReseau([programme.corps, ...application.fonctions.map((f) => f.corps)]);
  const enTete = [
    `  const ${nomJs('arguments')} = process.argv.slice(2);`,
    ...[...lues].filter((nom) => !declarees.has(nom)).map((nom) => `  let ${nomJs(nom)} = '';`),
  ].join('\n');
  // Les déclarations du programme vont juste après son en-tête (« function programmeHumalis() { »).
  // Le programme attend ses requêtes et ses « attendre » : une fonction « async », attendue en bas du fichier.
  const corps = generateur.fonctionGlobale(principal).replace(new RegExp(`function (${nomJs(PRINCIPAL)}\\(\\) \\{\\n)`), `async function $1${enTete}\n`);
  const code = `#!/usr/bin/env node
// Produit par Humalis depuis ${options.source} : un programme en ligne de commande.
// Lancez-le avec : node programme.mjs (puis ses arguments). Il ne dépend que de Node.
import { readFileSync, writeFileSync, appendFileSync, readdirSync, existsSync, mkdirSync, unlinkSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { AsyncLocalStorage } from 'node:async_hooks';
${reseau ? IMPORTS_RESEAU : ''}
${sansRetrait(FORMAT_JS)}${sansRetrait(TAILLE_JS)}${sansRetrait(DATES_JS)}${sansRetrait(FORMES_TEXTE_JS)}
${sansRetrait(LISTES_JS)}${sansRetrait(GENERALISTE_JS)}${PROGRAMME_JS}${reseau ? RESEAU_JS : ''}
// ─── Les fonctions du fichier ────────────────────────────────────────────

${fonctions}

// ─── Le programme ────────────────────────────────────────────────────────

${corps}

// Le programme attend encore quand plus rien ne peut arriver (un canal vide que personne ne remplit) : il le dit.
let programmeFiniHumalis = false;
process.on('exit', () => {
  if (programmeFiniHumalis) return;
  process.stderr.write("Erreur : le programme attend encore, et plus rien ne peut arriver (un canal vide que personne ne remplit, une tâche qui ne finit pas). Fermez le canal avec « fermer », ou envoyez-y ce qui est attendu.\\n");
  process.exitCode = 1;
});
${nomJs(PRINCIPAL)}().then(() => {
  programmeFiniHumalis = true;
}, async (erreur) => {
  programmeFiniHumalis = true;
  if (erreur instanceof QuitterHumalis) {
    process.exitCode = erreur.code;${reseau ? '\n    fermerToutHumalis();' : ''}
  } else {${reseau ? '\n    // Une erreur arrête le programme : ses ports et ses connexions se ferment.\n    fermerToutHumalis();' : ''}
    const ligne = await ligneHumalis(erreur);
    console.error(\`Erreur\${ligne ? \`, ligne \${ligne}\` : ''} : \${raisonHumalis(erreur)}\`);
    process.exitCode = 1;
  }
});
`;
  const lisezmoi = `# ${options.nom}

Un programme en ligne de commande, produit par Humalis depuis \`${options.source}\`.

\`\`\`sh
node programme.mjs premier-argument deuxieme-argument
\`\`\`

Il ne dépend que de Node (24 ou plus récent) : pas de \`npm install\`. Une erreur montre sa ligne dans
\`${options.source}\`, tant que \`programme.mjs.map\` reste à côté du programme.

Le code de sortie est celui de \`quitter avec le code …\`, 0 quand le programme va jusqu'au bout, et 1 quand une
erreur l'arrête (le message est écrit sur la sortie d'erreur).
`;
  return new Map([
    ['programme.mjs', code],
    ['LISEZMOI.md', lisezmoi],
  ]);
}

/**
 * « test "double" : » : les essais de fonctions, en un script Node. Chaque vérification écrit une ligne JSON
 * (essai, ligne, réussie, message) ; une valeur attendue est comparée en JSON (les listes et les fiches aussi).
 */
export function genererEssais(application: Application, options: { nom: string; source: string }): string {
  const vide: ComposantHumalis = { nom: 'essais', etat: [], calculs: [], vue: [], gestionnaires: [], parametres: [], ligne: 0 };
  const site: ContexteSite = { partages: [], cle: `humalis:${options.nom}`, fichiers: new Map(), composants: new Map() };
  const generateur = new GenerateurProgramme(vide, site, '', []);
  const fonctions = fonctionsDuProgramme(application, generateur);
  const x = (v: Parameters<typeof expressionJs>[0]) => expressionJs(v, generateur.contexteDesEssais());
  const verifications = (application.essais ?? []).flatMap((essai) =>
    essai.verifications.map((v) => `verifierHumalis(${JSON.stringify(essai.nom)}, ${v.ligne}, () => ${x(v.valeur)}, ${v.attendu ? `() => ${x(v.attendu)}` : 'undefined'}, ${v.refus !== undefined ? JSON.stringify(v.refus) : 'undefined'});`),
  );
  return `// Produit par Humalis depuis ${options.source} : les essais de fonctions (humalis tester).
import { readFileSync, writeFileSync, appendFileSync, readdirSync, existsSync, mkdirSync, unlinkSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { AsyncLocalStorage } from 'node:async_hooks';

${sansRetrait(FORMAT_JS)}${sansRetrait(TAILLE_JS)}${sansRetrait(DATES_JS)}${sansRetrait(FORMES_TEXTE_JS)}
${sansRetrait(LISTES_JS)}${sansRetrait(GENERALISTE_JS)}${PROGRAMME_JS}
${fonctions}

/** Une vérification : la valeur obtenue, comparée en JSON à l'attendue ; ou une erreur dont le message contient le refus. */
function verifierHumalis(essai, ligne, calcul, attendu, refus) {
  const ecrire = (reussie, message) => console.log(JSON.stringify({ essai, ligne, reussie, message }));
  let obtenu;
  try {
    obtenu = calcul();
  } catch (erreur) {
    const raison = raisonHumalis(erreur);
    if (refus === undefined) return ecrire(false, \`erreur : \${raison}\`);
    return raison.includes(refus) ? ecrire(true, \`refuse « \${refus} »\`) : ecrire(false, \`le refus attendu contient « \${refus} », le message est « \${raison} »\`);
  }
  if (refus !== undefined) return ecrire(false, \`le refus « \${refus} » est attendu, la valeur est \${enJsonHumalis(obtenu)}\`);
  let voulu;
  try {
    voulu = attendu();
  } catch (erreur) {
    return ecrire(false, \`la valeur attendue n'a pas pu être calculée : \${erreur instanceof Error ? erreur.message : erreur}\`);
  }
  const a = enJsonHumalis(voulu);
  const o = enJsonHumalis(obtenu);
  return a === o ? ecrire(true, \`vaut \${o}\`) : ecrire(false, \`attendu \${a}, obtenu \${o}\`);
}

${verifications.join('\n')}
`;
}
