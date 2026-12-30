import { experiencesProgrammeJs } from '../commun/experiences-js.js';
import { enCommentaire } from '../commun/commentaire.js';
import { IMPORTS_TABLEAUX, TABLEAUX_JS, TABLEAUX_NODE_JS, avecPlansDeTableaux, utiliseTableaux } from '../commun/tableaux-js.js';
import { IMPORTS_OPTIM, OPTIM_NODE_JS } from '../commun/optim-js.js';
import { IMPORTS_SYMBOLIQUE_NODE, SYMBOLIQUE_NODE_JS } from '../commun/symbolique-js.js';
import { licencesTiercesHighs } from '../commun/optim-natif.js';
import { licencesTiercesOrTools } from '../commun/optim-ortools-natif.js';
import { licencesTiercesSymbolique } from '../commun/symbolique-natif.js';
import { utiliseHighs, utiliseOptim, utiliseOrTools } from '../../ri/optim.js';
import { utiliseSymbolique } from '../../ri/symbolique.js';
import { archivesProgrammeJs, IMPORTS_ARCHIVES_JS } from '../commun/archives-js.js';
import { PERSISTANCE_NODE_JS } from '../commun/persistance-js.js';
/**
 * La cible « programme » : un programme en ligne de commande pour Node (programme.mjs), produit depuis le bloc
 * « programme : » et les fonctions du fichier. Les valeurs et les actions sont celles du site statique ; s'y ajoutent
 * le terminal (« afficher »), « arguments », les fichiers et « quitter avec le code … ».
 *
 * Le programme ne dépend de rien d'autre que Node : `node programme.mjs …` le lance, sans `npm install`.
 */
import type { Action, Application, ComposantHumalis, FonctionRI } from '../../ri/types.js';
import type { Diagnostic } from '../../analyse/erreurs.js';
import { refusAgentsAppareil } from '../commun/agents-appareil.js';
import { sousActions, utiliseArchives, utiliseVision, utiliseVisionDnn } from '../../ri/actions.js';
import { contenuBinaire } from '../binaire.js';
import { IMPORTS_VISION_NODE, NOMS_VISION_JS, visionNodeJs } from '../commun/vision-js.js';
import { fichiersAttendusVisionWeb, lireVisionWeb } from '../commun/vision-natif.js';
import { GenerateurPage, type ContexteSite } from '../statique/page.js';
import { LISTES_JS } from '../statique/projet.js';
import { expressionJs, nomJs } from '../statique/valeurs.js';
import { adresseAvecParametres } from '../web/lectures.js';
import { ADRESSES_JS, adresseJs } from '../commun/adresses.js';
import { GENERALISTE_JS } from '../web/generaliste.js';
import { FORMAT_JS, TAILLE_JS, DATES_JS, FORMES_TEXTE_JS } from '../format.js';
import type { Ecrivain } from '../web/ecrivain.js';
import { APERCU_NOTE_JS, lieuNote } from '../commun/noter.js';
import { NOMS_DE_CHAMPS_JS, nomsEcritsTraduits, type NomDeChamp } from '../commun/noms-de-champs.js';
import { JOURNAL_PROGRAMME_JS } from '../commun/journal.js';
import { camel, chaine } from '../web/noms.js';
import { avecReseau, ecrireActionReseau, IMPORTS_RESEAU, RESEAU_JS } from './reseau.js';
import { IMPORTS_PARALLELE, PARALLELE_JS, blocParalleleProgramme } from './parallele.js';
import { CARTE_JS } from '../commun/gpu-web.js';

/** Les actions qu'un programme sait faire aujourd'hui ; les autres (pages, serveur, appareil) sont refusées avec leur ligne. */
const PERMISES = new Set<Action['type']>(['reussiteExperience', 'produire', 'persistance', 'xml', 'archive', 'parallele', 'lancementTache', 'finDeTache', 'canal', 'locale', 'affectation', 'ajout', 'retrait', 'si', 'selon', 'repetition', 'tantQue', 'repeter', 'arreter', 'passer', 'message', 'fichier', 'enregistrerImage', 'etalonnerCamera', 'quitter', 'essayer', 'rendre', 'refus', 'attente', 'enMemeTemps', 'systeme', 'requete', 'note', 'reseau']);

/** Le nom du programme lui-même, en Humalis (« programme_humalis ») ; dans le code produit, nomJs l'écrit programmeHumalis. */
const PRINCIPAL = 'programme_humalis';

/** Ce qu'un programme ne sait pas encore faire : une erreur par action, avec sa ligne. */
export function verifierPourLeProgramme(application: Application): Diagnostic[] {
  if (!application.programme) {
    return [...refusAgentsAppareil(application, 'dans un programme en ligne de commande'), { gravite: 'erreur', ligne: 1, message: 'ce fichier n\'a pas de bloc « programme : » : la cible « programme » produit un programme en ligne de commande depuis ce bloc (programme : puis ses actions, décalées).' }];
  }
  const diagnostics: Diagnostic[] = [...refusAgentsAppareil(application, 'dans un programme en ligne de commande')];
  // Un programme n'a ni serveur ni source : il tire avec les poids écrits, et n'envoie aucune mesure.
  for (const e of application.experiences ?? []) {
    if (e.source !== undefined) diagnostics.push({ gravite: 'avertissement', ligne: e.ligne, message: `l'expérience « ${e.nom} » est reliée à la source « ${e.source} » : un programme en ligne de commande tire avec les poids écrits dans le fichier, sans lire la source ni lui envoyer de mesures.` });
  }
  for (const ia of application.iasAppareil ?? []) {
    diagnostics.push({
      gravite: 'erreur',
      ligne: ia.ligne,
      message: `« ia "${ia.nom}" sur l'appareil » n'est pas encore disponible dans un programme en ligne de commande.`,
    });
  }
  // « utiliser bibliotheque » : des fonctions C, que seule la cible C sait appeler.
  for (const f of application.fonctions) {
    if (f.externe?.web !== undefined) diagnostics.push({ gravite: 'erreur', ligne: f.ligne, message: `la fonction « ${f.nom} » vient de la bibliothèque web « ${f.externe.bibliotheque} » : une bibliothèque JavaScript se charge dans une page (--cible web, --cible web --statique ou --cible linux), pas dans un programme.` });
    else if (f.externe?.fichier) diagnostics.push({ gravite: 'erreur', ligne: f.ligne, message: `la fonction « ${f.nom} » vient de « utiliser code c » : compilez avec --cible programme --natif ou --cible carte.` });
    else if (f.externe) diagnostics.push({ gravite: 'erreur', ligne: f.ligne, message: `la fonction « ${f.nom} » vient de la bibliothèque C « ${f.externe.bibliotheque} » (${f.externe.symbole}) : elle n'existe que dans un programme natif. Compilez avec --cible programme --natif.` });
  }
  const parcourir = (actions: Action[], ou: string) => {
    for (const action of actions) {
      if (!PERMISES.has(action.type)) {
        diagnostics.push({ gravite: 'erreur', ligne: action.ligne ?? application.programme!.ligne, message: `${ou} : cette action n'existe pas encore dans un programme en ligne de commande (il sait calculer, afficher, lire et écrire des fichiers, envoyer des requêtes, attendre, lancer des commandes et quitter).` });
        continue;
      }
      // Une requête d'un programme vise une adresse complète, sans source ni lecture en direct.
      if (action.type === 'requete' && (action.source !== undefined || action.direct || action.enAttente || action.suite)) {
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
/** La réponse d'une API garde ses noms de champs : « creeLe » s'y lit comme il est écrit. */
function programmeJs(noms: NomDeChamp[] = []): string {
  return PROGRAMME_JS.replace('RECEVOIR_HUMALIS', () => (noms.length ? `${NOMS_DE_CHAMPS_JS}\nconst recevoirHumalis = nomsDeSource(${JSON.stringify(noms)}).recus;` : 'const recevoirHumalis = (valeur) => valeur;'));
}

const PROGRAMME_JS = `// ─── Le terminal, les fichiers, quitter ──────────────────────────────────

${APERCU_NOTE_JS}
${JOURNAL_PROGRAMME_JS}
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
${ADRESSES_JS.replace(/^export /gm, '')}
RECEVOIR_HUMALIS
async function requeteHumalis(methode, adresse, corps) {
  adresseSure(adresse);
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
    return recevoirHumalis(JSON.parse(texte));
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

/**
 * « lignes du fichier "x" » : une suite, lue par morceaux de 64 Ko ; une ligne n'est lue qu'au moment où on la demande, et
 * « arreter » ferme le fichier. Les fins de ligne « \\r\\n » comptent comme « \\n ».
 */
function* lignesDuFichierHumalis(chemin) {
  let fd;
  try {
    fd = openSync(String(chemin), 'r');
  } catch (erreur) {
    throw new Error(\`« lignes du fichier » : impossible de lire « \${chemin} » (\${raisonFichierHumalis(erreur)}).\`);
  }
  const decodeur = new TextDecoder('utf-8');
  const tampon = Buffer.alloc(65536);
  let reste = '';
  try {
    for (;;) {
      const lus = readSync(fd, tampon, 0, tampon.length, null);
      if (lus === 0) break;
      reste += decodeur.decode(tampon.subarray(0, lus), { stream: true });
      let fin;
      while ((fin = reste.indexOf('\\n')) >= 0) {
        yield reste.slice(0, fin).replace(/\\r$/, '');
        reste = reste.slice(fin + 1);
      }
    }
    reste += decodeur.decode();
    if (reste.length > 0) yield reste.replace(/\\r$/, '');
  } finally {
    closeSync(fd);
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

/** À la fin du programme : l'erreur d'une tâche que personne n'a attendue est dite, et le programme échoue. */
process.on('exit', () => {
  for (const tache of tachesHumalis) {
    if (tache.erreur === undefined || tache.attendue || tache.erreur instanceof QuitterHumalis) continue;
    process.stderr.write('Erreur dans la tâche « ' + tache.nom + ' » (lancée ligne ' + tache.ligne + ') : ' + raisonHumalis(tache.erreur) + '\\n');
    process.exitCode = 1;
  }
});

/** « afficher » : un vrai ou faux s'écrit en français, seul ou dans une liste ou une fiche (la cible C écrit de même). */
function afficherHumalis(valeur) {
  const francais = (v) => {
    if (Object.is(v, -0)) return 0;
    if (estDecimalHumalis(v) || typeof v === 'boolean' || (typeof estFormuleHumalis === 'function' && estFormuleHumalis(v))) {
      return { [Symbol.for('nodejs.util.inspect.custom')]: () => typeof v === 'boolean' ? (v ? 'vrai' : 'faux') : String(v) };
    }
    if (v instanceof Uint8Array) return Array.from(v);
    if (Array.isArray(v)) return v.map(francais);
    if (v !== null && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype) {
      return Object.fromEntries(Object.entries(v).map(([cle, x]) => [cle, francais(x)]));
    }
    return v;
  };
  if (Object.is(valeur, -0)) return 0;
  if (typeof valeur === 'boolean') return valeur ? 'vrai' : 'faux';
  if (estDecimalHumalis(valeur)) return String(valeur);
  // Un tableau de données : ses premières lignes en colonnes (commun/tableaux-js.ts).
  if (typeof valeur?.enTexteHumalis === 'function') return valeur.enTexteHumalis();
  return valeur !== null && typeof valeur === 'object' ? francais(valeur) : valeur;
}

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
function lireFichierHumalis(chemin, binaire = false) {
  const mot = binaire ? 'lire les octets du fichier' : 'lire le fichier';
  try {
    return binaire ? octetsHumalis(readFileSync(String(chemin))) : readFileSync(String(chemin), 'utf8');
  } catch (erreur) {
    throw new Error(\`« \${mot} » : impossible de lire « \${chemin} » (\${raisonFichierHumalis(erreur)}).\`);
  }
}

/** « ecrire texte dans le fichier chemin » : le fichier est créé, ou remplacé. */
function ecrireFichierHumalis(chemin, texte) {
  // Un tableau de données s'écrit dans le format de l'extension (CSV, JSON, Parquet) : commun/tableaux-js.ts.
  if (typeof texte?.ecrireHumalis === 'function') return texte.ecrireHumalis(String(chemin));
  try {
    writeFileSync(String(chemin), texte instanceof Uint8Array ? texte : texte === null || texte === undefined ? '' : String(texte));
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
    if ((a.type === 'fichier' || a.type === 'archive' || a.type === 'etalonnerCamera') && a.variable !== undefined) lues.add(a.variable);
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
  protected override calculNatifWeb = false;
  /** Le contexte des valeurs, pour écrire celles des essais de fonctions. */
  contexteDesEssais() {
    return this.contexte;
  }

  constructor(...recus: ConstructorParameters<typeof GenerateurPage>) {
    super(...recus);
    this.contexte.uneLangue = true;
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
          // « journal … » : la sortie standard ou d'erreur selon le niveau, aussi en production.
          e.repere(action.ligne);
          const valeurs = action.valeurs.map((v) => `[${chaine(v.libelle)}, ${x(v.valeur)}${v.titre ? ', true' : ''}]`);
          if (action.niveau) e.ligne(`journalHumalis(${chaine(action.niveau)}, ${chaine(lieuNote(action.ligne))}, [${valeurs.join(', ')}]);`);
          else e.ligne(`noterHumalis(${chaine(lieuNote(action.ligne))}, [${valeurs.join(', ')}]);`);
          break;
        }
        case 'reglageJournal':
          e.ligne(`reglerJournalHumalis({ ${[action.seuil ? `seuil: ${chaine(action.seuil)}` : '', action.json ? 'json: true' : ''].filter(Boolean).join(', ')} });`);
          break;
        case 'message':
          // « afficher "…" » : une ligne dans le terminal ; « afficher erreur "…" » : sur la sortie d'erreur.
          e.repere(action.ligne);
          e.ligne(`${action.genre === 'erreur' ? 'console.error' : 'console.log'}(afficherHumalis(${x(action.texte)}));`);
          break;
        case 'xml':
          e.repere(action.ligne);
          e.ligne(`${x(action.valeur)};`);
          break;
        case 'archive': {
          e.repere(action.ligne);
          const archive = x(action.archive);
          const ligne = x({ type: 'nombre', valeur: action.ligne ?? 1 });
          if (action.operation === 'lister') e.ligne(`${nomJs(action.variable!)} = lireArchiveHumalis(${archive}, ${ligne});`);
          else if (action.operation === 'lire' || action.operation === 'lireOctets') e.ligne(`${nomJs(action.variable!)} = lireFichierArchiveHumalis(${x(action.autre!)}, ${archive}, ${action.operation === 'lireOctets'}, ${ligne});`);
          else if (action.operation === 'extraire') e.ligne(`extraireArchiveHumalis(${archive}, ${x(action.autre!)}, ${ligne});`);
          else e.ligne(`creerArchiveHumalis(${archive}, ${x(action.autre!)}, ${action.operation === 'creerDossier'}, ${ligne});`);
          break;
        }
        case 'fichier':
          e.repere(action.ligne);
          if (action.operation === 'lire' || action.operation === 'lireOctets') e.ligne(`${nomJs(action.variable!)} = lireFichierHumalis(${x(action.chemin)}${action.operation === 'lireOctets' ? ', true' : ''});`);
          else e.ligne(`${action.operation === 'ecrire' ? 'ecrireFichierHumalis' : 'ajouterFichierHumalis'}(${x(action.chemin)}, ${x(action.valeur!)});`);
          break;
        case 'quitter':
          e.repere(action.ligne);
          e.ligne(`throw new QuitterHumalis(Math.trunc(Number(${x(action.code)})));`);
          break;
        // « envoyer requete vers "https://…" » : fetch, la réponse dans la variable ; une erreur arrête (ou « essayer »).
        case 'requete': {
          e.repere(action.ligne);
          const adresse = action.filtrant?.length ? adresseAvecParametres(action.adresse, action.filtrant, x) : adresseJs(action, x, chaine);
          const appel =
            action.mode === 'envoyer'
              ? `await requeteHumalis('POST', ${adresse}, ${this.donnees(action.donnees, action.cles, true)})`
              : action.mode === 'lireUn'
                ? `await requeteHumalis('GET', avecId(${adresse}, ${x(action.donnees[0]!)}))`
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
  return application.fonctions.map((f) => generateur.fonctionGlobale(f)).join('\n');
}

/**
 * Le programme Node. `plansTableaux` (pour les essais des exécuteurs natifs) : chaque descripteur de tableau porte son
 * plan en données, que la variable HUMALIS_PLANS relève à l'exécution.
 */
export function genererProgramme(application: Application, options: { nom: string; source: string; plansTableaux?: boolean; visionWeb?: Map<string, Buffer> }): Map<string, string> {
  return avecPlansDeTableaux(options.plansTableaux === true, () => genererLeProgramme(application, options));
}

function genererLeProgramme(application: Application, options: { nom: string; source: string; visionWeb?: Map<string, Buffer> }): Map<string, string> {
  const programme = application.programme!;
  const vide: ComposantHumalis = { nom: 'programme', etat: [], calculs: [], vue: [], gestionnaires: [], parametres: [], ligne: 0 };
  const site: ContexteSite = { partages: [], cle: `humalis:${options.nom}`, fichiers: new Map(), composants: new Map() };
  const generateur = new GenerateurProgramme(vide, site, '', []);
  const paralleles: { cle: string; fabrique: string }[] = [];
  generateur.contexteDesEssais().paralleles = paralleles;
  const fonctions = fonctionsDuProgramme(application, generateur);
  const principal: FonctionRI = { nom: PRINCIPAL, parametres: [], retour: { genre: 'inconnu' }, corps: programme.corps, ligne: programme.ligne };
  const { declarees, lues } = lectures(programme.corps);
  const reseau = avecReseau([programme.corps, ...application.fonctions.map((f) => f.corps)]);
  const cibleVision = [application.programme, application.fonctions];
  const avecVision = utiliseVision(cibleVision);
  const avecVisionDnn = avecVision && utiliseVisionDnn(cibleVision);
  const avecSymbolique = utiliseSymbolique(cibleVision);
  const enTete = [
    ...(avecVision ? ['  await initialiserVisionHumalis();'] : []),
    ...(avecSymbolique ? ['  await initialiserSymboliqueHumalis();'] : []),
    // « changer arguments par … » (les options de la ligne de commande la réduisent à ce qui reste) : une variable.
    `  let ${nomJs('arguments')} = process.argv.slice(2);`,
    ...[...lues].filter((nom) => !declarees.has(nom)).map((nom) => `  let ${nomJs(nom)} = '';`),
  ].join('\n');
  // Les déclarations du programme vont juste après son en-tête (« function programmeHumalis() { »).
  // Le programme attend ses requêtes et ses « attendre » : une fonction « async », attendue en bas du fichier.
  const corps = generateur.fonctionGlobale(principal).replace(new RegExp(`function (${nomJs(PRINCIPAL)}\\(\\) \\{\\n)`), `async function $1${enTete}\n`);
  const avecParallele = paralleles.length > 0;
  const avecArchives = utiliseArchives([application.programme, application.fonctions]);
  const avecTableaux = utiliseTableaux([application.programme, application.fonctions]);
  const avecHighs = utiliseHighs([application.programme, application.fonctions]);
  const avecOrTools = utiliseOrTools([application.programme, application.fonctions]);
  const avecOptim = avecHighs || avecOrTools;
  const lancementPrincipal = `// Le programme attend encore quand plus rien ne peut arriver (un canal vide que personne ne remplit) : il le dit.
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
});`;
  const generalisteProgramme = avecSymbolique
    ? sansRetrait(GENERALISTE_JS).replace(
        "typeof v === 'object' ? JSON.stringify(v) : String(v)",
        "typeof v === 'object' ? (estFormuleHumalis(v) ? String(v) : JSON.stringify(v)) : String(v)",
      )
    : sansRetrait(GENERALISTE_JS);
  const code = `#!/usr/bin/env node
// Produit par Humalis depuis ${enCommentaire(options.source)} : un programme en ligne de commande.
// Lancez-le avec : node programme.mjs (puis ses arguments). Il ne dépend que de Node.
import { readFileSync, writeFileSync, appendFileSync, readdirSync, existsSync, mkdirSync, unlinkSync, openSync, readSync, closeSync, fsyncSync, renameSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
${avecParallele ? IMPORTS_PARALLELE : ''}${reseau ? IMPORTS_RESEAU : ''}${avecArchives ? IMPORTS_ARCHIVES_JS + archivesProgrammeJs() : ''}${avecTableaux ? IMPORTS_TABLEAUX : ''}${avecOptim ? IMPORTS_OPTIM : ''}${avecSymbolique ? IMPORTS_SYMBOLIQUE_NODE : ''}${avecVision ? IMPORTS_VISION_NODE : ''}
${sansRetrait(FORMAT_JS)}${sansRetrait(TAILLE_JS)}${sansRetrait(DATES_JS)}${sansRetrait(FORMES_TEXTE_JS)}
${sansRetrait(LISTES_JS)}${generalisteProgramme}${programmeJs(/\brequeteHumalis\(/.test(fonctions + corps) ? nomsEcritsTraduits(application, camel) : [])}${PERSISTANCE_NODE_JS}${application.experiences?.length ? experiencesProgrammeJs(application.experiences) : ''}${avecVision ? visionNodeJs(avecVisionDnn) : ''}${avecTableaux ? TABLEAUX_JS + TABLEAUX_NODE_JS : ''}${avecOptim ? OPTIM_NODE_JS : ''}${avecSymbolique ? SYMBOLIQUE_NODE_JS : ''}${avecParallele ? PARALLELE_JS : ''}${reseau ? RESEAU_JS : ''}${/\b(noyauHumalis|sommeCarteHumalis|produitCarteHumalis|transformerCarteHumalis)\(/.test(fonctions + corps) ? CARTE_JS : ''}
// ─── Les fonctions du fichier ────────────────────────────────────────────

${fonctions}
${avecParallele ? blocParalleleProgramme(paralleles) : ''}
// ─── Le programme ────────────────────────────────────────────────────────

${corps}

${avecParallele ? `if (!isMainThread && workerData?.humalisParallele) {\n  executerTravailleurParalleleHumalis();\n} else {\n${lancementPrincipal}\n}` : lancementPrincipal}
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
${avecTableaux ? `
Ses tableaux de données se calculent en mémoire. Pour de gros fichiers, et pour lire ou écrire du Parquet, installez
DuckDB à côté du programme : il fait alors le calcul, avec les mêmes résultats.

\`\`\`sh
npm install @duckdb/node-api
\`\`\`

\`HUMALIS_DONNEES=repli\` fait calculer sans DuckDB, même s'il est installé.
` : ''}`;
  const sorties = new Map<string, string>([
    ['programme.mjs', code],
    ['LISEZMOI.md', lisezmoi],
    ...(avecOptim
      ? [['LICENCES-TIERCES-OPTIM.md', [avecHighs ? licencesTiercesHighs('node') : '', avecOrTools ? licencesTiercesOrTools() : ''].filter(Boolean).join('\n\n')] as [string, string]]
      : []),
    ...(avecSymbolique
      ? [['LICENCES-TIERCES-SYMBOLIQUE.md', licencesTiercesSymbolique('node')] as [string, string]]
      : []),
  ]);
  if (avecVision) {
    const variante = avecVisionDnn ? 'dnn' : 'noyau';
    const attendus = fichiersAttendusVisionWeb(variante);
    const visionWeb = options.visionWeb ?? lireVisionWeb(variante);
    for (const [nom, contenu] of visionWeb) {
      if (!(nom in attendus)) continue;
      sorties.set(`vision/${nom}`, nom.endsWith('.wasm') ? contenuBinaire(contenu.toString('base64')) : contenu.toString('utf8'));
    }
  }
  return sorties;
}

/** Les corps Humalis des fonctions appelées par le serveur, sans nuanceur ni lancement de programme. */
export function genererCalculsServeur(fonctions: FonctionRI[], options: { nom: string; source: string }): string {
  const vide: ComposantHumalis = { nom: 'calculs', etat: [], calculs: [], vue: [], gestionnaires: [], parametres: [], ligne: 0 };
  const site: ContexteSite = { partages: [], cle: `humalis:${options.nom}`, fichiers: new Map(), composants: new Map() };
  const generateur = new GenerateurProgramme(vide, site, '', []);
  const corps = fonctions.map((f) => generateur.fonctionGlobale(f)).join('\n');
  const avecVision = utiliseVision(fonctions);
  return `// Produit par Humalis depuis ${enCommentaire(options.source)} : les calculs du serveur.
${avecVision ? `import { ${NOMS_VISION_JS.filter((n) => n !== 'initialiserVisionHumalis').join(', ')} } from './vision.js';\n` : ''}${sansRetrait(FORMAT_JS)}${sansRetrait(TAILLE_JS)}${sansRetrait(DATES_JS)}${sansRetrait(FORMES_TEXTE_JS)}
${sansRetrait(LISTES_JS)}${sansRetrait(GENERALISTE_JS)}${programmeJs()}${/\b(noyauHumalis|sommeCarteHumalis|produitCarteHumalis|transformerCarteHumalis)\(/.test(corps) ? CARTE_JS : ''}
${corps}
export { ${fonctions.map((f) => nomJs(f.nom)).join(', ')} };
`;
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
  const avecArchives = utiliseArchives([application.essais, application.fonctions]);
  const avecOptim = utiliseOptim([application.essais, application.fonctions]);
  const avecSymbolique = utiliseSymbolique([application.essais, application.fonctions]);
  const x = (v: Parameters<typeof expressionJs>[0]) => expressionJs(v, generateur.contexteDesEssais());
  const verifications = (application.essais ?? []).flatMap((essai) =>
    essai.verifications.map((v) => `await verifierHumalis(${JSON.stringify(essai.nom)}, ${v.ligne}, async () => ${x(v.valeur)}, ${v.attendu ? `async () => ${x(v.attendu)}` : 'undefined'}, ${v.refus !== undefined ? JSON.stringify(v.refus) : 'undefined'});`),
  );
  return `// Produit par Humalis depuis ${enCommentaire(options.source)} : les essais de fonctions (humalis tester).
import { readFileSync, writeFileSync, appendFileSync, readdirSync, existsSync, mkdirSync, unlinkSync, openSync, readSync, closeSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
${avecArchives ? IMPORTS_ARCHIVES_JS + archivesProgrammeJs() : ''}${avecOptim ? IMPORTS_OPTIM : ''}${avecSymbolique ? IMPORTS_SYMBOLIQUE_NODE : ''}
${sansRetrait(FORMAT_JS)}${sansRetrait(TAILLE_JS)}${sansRetrait(DATES_JS)}${sansRetrait(FORMES_TEXTE_JS)}
${sansRetrait(LISTES_JS)}${sansRetrait(GENERALISTE_JS)}${programmeJs()}${avecOptim ? OPTIM_NODE_JS : ''}${avecSymbolique ? SYMBOLIQUE_NODE_JS : ''}${/\b(noyauHumalis|sommeCarteHumalis|produitCarteHumalis|transformerCarteHumalis)\(/.test(fonctions) ? CARTE_JS : ''}
${fonctions}

/** Une vérification : la valeur obtenue, comparée en JSON à l'attendue ; ou une erreur dont le message contient le refus. */
async function verifierHumalis(essai, ligne, calcul, attendu, refus) {
  ${avecSymbolique ? 'await initialiserSymboliqueHumalis();\n  ' : ''}const ecrire = (reussie, message) => console.log(JSON.stringify({ essai, ligne, reussie, message }));
  let obtenu;
  try {
    obtenu = await calcul();
  } catch (erreur) {
    const raison = raisonHumalis(erreur);
    if (refus === undefined) return ecrire(false, \`erreur : \${raison}\`);
    return raison.includes(refus) ? ecrire(true, \`refuse « \${refus} »\`) : ecrire(false, \`le refus attendu contient « \${refus} », le message est « \${raison} »\`);
  }
  if (refus !== undefined) return ecrire(false, \`le refus « \${refus} » est attendu, la valeur est \${enJsonHumalis(obtenu)}\`);
  let voulu;
  try {
    voulu = await attendu();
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
