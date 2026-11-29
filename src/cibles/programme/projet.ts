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
import { GENERALISTE_JS } from '../web/generaliste.js';
import { FORMAT_JS, TAILLE_JS, DATES_JS, FORMES_TEXTE_JS } from '../format.js';
import type { Ecrivain } from '../web/ecrivain.js';

/** Les actions qu'un programme sait faire aujourd'hui ; les autres (pages, serveur, appareil) sont refusées avec leur ligne. */
const PERMISES = new Set<Action['type']>(['locale', 'affectation', 'ajout', 'retrait', 'si', 'selon', 'repetition', 'tantQue', 'repeter', 'arreter', 'passer', 'message', 'fichier', 'quitter', 'essayer', 'rendre', 'refus']);

/** Le nom du programme lui-même, en Humalis (« programme_humalis ») ; dans le code produit, nomJs l'écrit programmeHumalis. */
const PRINCIPAL = 'programme_humalis';

/** Ce qu'un programme ne sait pas encore faire : une erreur par action, avec sa ligne. */
export function verifierPourLeProgramme(application: Application): Diagnostic[] {
  if (!application.programme) {
    return [{ gravite: 'erreur', ligne: 1, message: 'ce fichier n\'a pas de bloc « programme : » : la cible « programme » produit un programme en ligne de commande depuis ce bloc (programme : puis ses actions, décalées).' }];
  }
  const diagnostics: Diagnostic[] = [];
  const parcourir = (actions: Action[], ou: string) => {
    for (const action of actions) {
      if (!PERMISES.has(action.type)) {
        diagnostics.push({ gravite: 'erreur', ligne: action.ligne ?? application.programme!.ligne, message: `${ou} : cette action n'existe pas encore dans un programme en ligne de commande (il sait calculer, afficher, lire et écrire des fichiers, et quitter).` });
        continue;
      }
      for (const liste of sousActions(action)) parcourir(liste, ou);
    }
  };
  parcourir(application.programme.corps, 'dans « programme : »');
  for (const f of application.fonctions) parcourir(f.corps, `dans la fonction « ${f.nom} »`);
  return diagnostics;
}

/** Les outils des fichiers et de « quitter » : ils disent l'erreur en français. */
const PROGRAMME_JS = `// ─── Le terminal, les fichiers, quitter ──────────────────────────────────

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
    for (const liste of sousActions(a)) lectures(liste, declarees, lues);
  }
  return { declarees, lues };
}

/** Le générateur du site statique, avec ce qui est propre au terminal. */
class GenerateurProgramme extends GenerateurPage {
  /** « quitter avec le code … » dans un « essayer » arrête quand même le programme. */
  protected override erreursARelancer(): string {
    return 'erreur instanceof QuitterHumalis';
  }

  protected override ecrireActions(e: Ecrivain, actions: Action[], locales: Set<string>, modifiees: Set<string>): void {
    const x = (v: Parameters<typeof expressionJs>[0]) => expressionJs(v, this.contexte);
    for (const action of actions) {
      switch (action.type) {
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
        default:
          super.ecrireActions(e, [action], locales, modifiees);
      }
    }
  }
}

/** Retire l'indentation des outils de humalis.js (écrits pour une fonction englobante). */
const sansRetrait = (code: string) => code.replace(/^ {2}/gm, '');

export function genererProgramme(application: Application, options: { nom: string; source: string }): Map<string, string> {
  const programme = application.programme!;
  const vide: ComposantHumalis = { nom: 'programme', etat: [], calculs: [], vue: [], gestionnaires: [], parametres: [], ligne: 0 };
  const site: ContexteSite = { partages: [], cle: `humalis:${options.nom}`, fichiers: new Map(), composants: new Map() };
  const generateur = new GenerateurProgramme(vide, site, '', []);
  const fonctions = application.fonctions.map((f) => generateur.fonctionGlobale(f)).join('\n');
  const principal: FonctionRI = { nom: PRINCIPAL, parametres: [], retour: { genre: 'inconnu' }, corps: programme.corps, ligne: programme.ligne };
  const { declarees, lues } = lectures(programme.corps);
  const enTete = [
    `  const ${nomJs('arguments')} = process.argv.slice(2);`,
    ...[...lues].filter((nom) => !declarees.has(nom)).map((nom) => `  let ${nomJs(nom)} = '';`),
  ].join('\n');
  // Les déclarations du programme vont juste après son en-tête (« function programmeHumalis() { »).
  const corps = generateur.fonctionGlobale(principal).replace(new RegExp(`(function ${nomJs(PRINCIPAL)}\\(\\) \\{\\n)`), `$1${enTete}\n`);
  const code = `#!/usr/bin/env node
// Produit par Humalis depuis ${options.source} : un programme en ligne de commande.
// Lancez-le avec : node programme.mjs (puis ses arguments). Il ne dépend que de Node.
import { readFileSync, writeFileSync, appendFileSync } from 'node:fs';

${sansRetrait(FORMAT_JS)}${sansRetrait(TAILLE_JS)}${sansRetrait(DATES_JS)}${sansRetrait(FORMES_TEXTE_JS)}
${sansRetrait(LISTES_JS)}${sansRetrait(GENERALISTE_JS)}${PROGRAMME_JS}
// ─── Les fonctions du fichier ────────────────────────────────────────────

${fonctions}

// ─── Le programme ────────────────────────────────────────────────────────

${corps}

try {
  ${nomJs(PRINCIPAL)}();
} catch (erreur) {
  if (erreur instanceof QuitterHumalis) {
    process.exitCode = erreur.code;
  } else {
    console.error(\`Erreur : \${erreur instanceof Error ? erreur.message : erreur}\`);
    process.exitCode = 1;
  }
}
`;
  const lisezmoi = `# ${options.nom}

Un programme en ligne de commande, produit par Humalis depuis \`${options.source}\`.

\`\`\`sh
node programme.mjs premier-argument deuxieme-argument
\`\`\`

Il ne dépend que de Node (24 ou plus récent) : pas de \`npm install\`. Avec \`node --enable-source-maps programme.mjs\`,
une erreur montre sa ligne dans \`${options.source}\`.

Le code de sortie est celui de \`quitter avec le code …\`, 0 quand le programme va jusqu'au bout, et 1 quand une
erreur l'arrête (le message est écrit sur la sortie d'erreur).
`;
  return new Map([
    ['programme.mjs', code],
    ['LISEZMOI.md', lisezmoi],
  ]);
}
