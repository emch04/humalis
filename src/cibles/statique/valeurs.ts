/**
 * Les valeurs de la cible statique, traduites deux fois, côte à côte :
 *
 * - en **expression JavaScript**, pour le script de la page (`dessiner()`
 *   et les événements) ;
 * - en **valeur calculée à la compilation**, pour le contenu de départ
 *   écrit dans le HTML.
 *
 * Les deux suivent les mêmes règles que JavaScript (`===`, `+`, gabarits),
 * pour que le HTML de départ et le premier dessin soient identiques.
 */
import { valeurVoixJs } from '../commun/voix-web.js';
import { lectureTableauJs, tableauJs } from '../commun/tableaux-js.js';
import { affecterJs, emploiDuTempsJs, fichierModeleJs, optimiserJs, tourneesJs } from '../commun/optim-js.js';
import { symboliqueJs } from '../commun/symbolique-js.js';
import { estCombine, type Valeur, type Test, type TypeValeur, type Action, type FonctionRI, type PartiesTexte } from '../../ri/types.js';
import { camel, chaine } from '../web/noms.js';
import { valeurJeuJs, valeurJeuInitiale } from '../commun/jeux-web.js';
import { valeurSalonJs, valeurSalonInitiale } from '../commun/salons-js.js';
import { valeurGpuJs } from '../commun/gpu-web.js';
import { typeDe, dateEnCode, combiner, aParentheser, calculDeListe, operationDeListe, operationDeNombres, operationDeTexte, habillage, trierNombres } from '../web/valeurs.js';
import { arrondirNombre, contientEgal, egauxHumalis, evaluerGeneraliste, operationGeneraliste, NOMS_GENERALISTE, appelDeValeurJs, fonctionAnonymeJs, listeAvecFonctionJs, evaluerListeAvecFonction } from '../web/generaliste.js';
import { formaterDate, formaterNombre, formaterArgent, formaterTaille, accorder, formaterDateLongue, formaterEnLettres, avecMajuscule, initialesDe } from '../format.js';

/**
 * Les noms que le script d'une page ne peut pas prendre : ceux du
 * navigateur qu'il utilise (et que `let` ne peut pas cacher), et ceux des
 * outils Humalis (humalis.js, et les fonctions de chaque page).
 */
const PRIS = new Set([
  'document', 'window', 'location', 'history', 'navigator', 'console', 'self', 'top', 'parent', 'frames',
  'localStorage', 'sessionStorage', 'fetch', 'setTimeout', 'clearTimeout', 'addEventListener',
  'JSON', 'Math', 'Object', 'Array', 'String', 'Number', 'Boolean', 'Promise', 'Error', 'CSS',
  // Interdits comme noms de variable dans un module (le programme en ligne de commande), et les outils de Node qu'il emploie.
  'arguments', 'eval', 'process', 'readFileSync', 'writeFileSync', 'appendFileSync',
  'humalis', 'creer', 'demarrer', 'afficherMessage', 'retirerPremier', ...NOMS_GENERALISTE, 'elementHumalis', 'raisonHumalis', 'entierHumalis', 'bornesHumalis', 'avecElementHumalis', 'changerElementHumalis', 'copieHumalis', 'listeHumalis', 'trierNombresHumalis', 'racineHumalis', 'resteHumalis', 'quotientHumalis', 'formaterNombre', 'formaterDate', 'formaterArgent', 'formaterTaille', 'accorder', 'adresseDe', 'adresseDuLien', 'imageDuSite', 'themeAutomatique', 'dateDuJour', 'maintenant', 'decalerDate', 'joursEntre', 'jourLocal', 'formaterDepuis', 'formaterDateLongue', 'formaterEnLettres', 'avecMajuscule', 'initialesDe',
  'lirePartage', 'garderPartage', 'lireMemoire', 'garderMemoire', 'serveur', 'utilisateur',
  'dessiner', 'relire', 'garder', 'auChargement', 'visibilite', 'textes', 'evenement', 'motDePasseSaisi',
]);

/** Les noms que le moteur de rendu emploie en plus dans les pages qu'il écrit. */
let prisEnPlus: ReadonlySet<string> = new Set();

/** Le moteur réserve ses noms le temps de produire un projet. */
export function reserverNoms(noms: ReadonlySet<string>): void {
  prisEnPlus = noms;
}

/** « nombre_articles » → « nombreArticles » ; un nom déjà pris reçoit un « _ ». */
export function nomJs(nom: string): string {
  const resultat = camel(nom);
  return PRIS.has(resultat) || prisEnPlus.has(resultat) ? `${resultat}_` : resultat;
}

/** Ce qu'il faut savoir pour écrire une expression. */
export interface ContexteJs {
  /** Un programme, un calcul du serveur, un essai : pas de langue à choisir, les textes sont ceux de la langue de base. */
  uneLangue?: true;
  types: Map<string, TypeValeur>;
  /** Pour chaque identifiant de champ : sa variable (« champEmail »). */
  champs: Map<string, string>;
  /** Les « calcul x = … », écrits comme des fonctions : `x()`. */
  calculs: Set<string>;
  /** Les tableaux de données : dans le serveur produit, les fermetures sont typées any. */
  /** Sur le web, le bureau et le serveur : les appels d'optimisation retournent une Promise. */
  optimAsync?: boolean;
  /** Délai par défaut (en secondes) pour l'optimisation (30 en programme, 10 sur le serveur). */
  optimDelaiDefaut?: number;
  /** Sur le web, le bureau et le serveur : les appels symboliques passent par un Worker (Promise). */
  symboliqueAsync?: boolean;
  /** Les variables « = rien », qui n'ont pas encore de valeur : on y lit un champ avec « ?. ». */
  facultatives?: Set<string>;
  /** Les champs nombre et les cases à cocher : leur valeur n'est pas un texte. */
  sortes?: Map<string, 'nombre' | 'case'>;
  /** Dans la condition d'un « dont » : les champs de chaque élément (« prix » → « element.prix »). */
  renommes?: Map<string, string>;
  /** Le site a plusieurs langues : « langue » est la langue courante (humalis.js). */
  langues?: boolean;
  /** Le moteur de rendu lit certaines variables autrement (« compteur.v »). */
  lu?: (nom: string) => string | undefined;
  /** Le moteur de rendu suit l'état des requêtes dans des boîtes. */
  requetes?: boolean;
  /**
   * Dans une fonction : les listes qu'elle change sur place (« ajouter », « changer element … de … »). Lues comme une
   * valeur entière, elles sont recopiées (une autre variable ne voit pas leurs changements) ; lues par « element … de »,
   * « nombre de », « somme de »… ou rendues, elles ne le sont pas.
   */
  enPlace?: Set<string>;
  /** Dans une fonction qui attend : la tâche en cours (« tacheHumalis »), passée à chaque attente et à chaque appel qui attend. */
  tacheCourante?: string;
  /** Dans un programme Node : enregistre les fonctions utilisées avec « en parallele » pour les fils de travail. */
  paralleles?: { cle: string; fabrique: string }[];
}

/** Collecte les noms de variables libres lues dans une valeur RI (pour les captures d'une fonction parallèle). */
function variablesLibresValeur(valeur: Valeur, exclus: ReadonlySet<string>): string[] {
  const trouves = new Set<string>();
  const visiter = (noeud: unknown, locaux: ReadonlySet<string>): void => {
    if (!noeud || typeof noeud !== 'object') return;
    if (Array.isArray(noeud)) {
      for (const item of noeud) visiter(item, locaux);
      return;
    }
    const obj = noeud as Record<string, unknown>;
    if (obj.type === 'variable' && typeof obj.nom === 'string') {
      if (!locaux.has(obj.nom)) trouves.add(obj.nom);
      return;
    }
    if (obj.type === 'fonctionAnonyme' && Array.isArray(obj.parametres)) {
      const sous = new Set(locaux);
      for (const p of obj.parametres as { nom: string }[]) sous.add(p.nom);
      visiter(obj.corps, sous);
      return;
    }
    for (const v of Object.values(obj)) {
      if (v && typeof v === 'object') visiter(v, locaux);
    }
  };
  visiter(valeur, exclus);
  return [...trouves];
}

/** Un texte et ses « {…} » en JavaScript ; `langue` est celle d'une version (« en »). */
function texteJs(parties: PartiesTexte, contexte: ContexteJs, langue?: string): string {
  if (parties.every((p) => 'texte' in p)) {
    return chaine(parties.map((p) => ('texte' in p ? p.texte : '')).join(''));
  }
  const morceaux = parties.map((p) => {
    if ('texte' in p) return p.texte.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${');
    // « {nombre de panier} » : le calcul lui-même, avec son habillage.
    if (p.expression) {
      const calcul = expressionJs(p.expression, contexte);
      const habille = habillage(p, langue);
      return habille ? `\${${habille(calcul)}}` : `\${${calcul} ?? ''}`;
    }
    const [premier, ...reste] = p.variable.split('.');
    // Le format français : « 28 000 », « 7 novembre 2026 ».
    const formater = 'variable' in p ? habillage(p, langue) : undefined;
    // Une variable « = rien » pas encore lue : rien ne s'affiche à la place du champ.
    if (reste.length > 0 && contexte.facultatives?.has(premier)) {
      // Un « calcul » se lit en l'appelant, comme plus bas : sinon la page ne se met jamais à jour.
      const champ = `${contexte.calculs.has(premier) ? `${nomJs(premier)}()` : (contexte.lu?.(premier) ?? nomJs(premier))}?.${reste.map(camel).join('.')}`;
      return formater ? `\${${formater(champ)}}` : `\${${champ} ?? ''}`;
    }
    if (formater) return `\${${formater(chemin(p.variable, contexte))}}`;
    const type = contexte.types.get(p.variable);
    // Un vrai ou faux s'écrit en français, comme sur les autres cibles.
    if (type?.genre === 'booleen' || p.booleen) return `\${${chemin(p.variable, contexte)} ? 'vrai' : 'faux'}`;
    if (type?.genre === 'liste') return `\${${chemin(p.variable, contexte)}.join(', ')}`;
    // Une valeur qui peut être rien (un filtre absent de l'adresse) : rien ne s'affiche, jamais « null ».
    return contexte.facultatives?.has(premier) ? `\${${chemin(p.variable, contexte)} ?? ''}` : `\${${chemin(p.variable, contexte)}}`;
  });
  return `\`${morceaux.join('')}\``;
}

const contexteTypes = (contexte: ContexteJs) => ({ types: contexte.types, champs: contexte.champs, sortes: contexte.sortes });

/** « p.prix » : le premier morceau est une variable (ou un calcul), les suivants des champs. */
function chemin(variable: string, contexte: ContexteJs): string {
  const [premier, ...champs] = variable.split('.');
  const renomme = contexte.renommes?.get(premier);
  const debut = renomme ?? (contexte.calculs.has(premier) ? `${nomJs(premier)}()` : (contexte.lu?.(premier) ?? nomJs(premier)));
  return [debut, ...champs.map(camel)].join('.');
}

/** Une liste lue sans être gardée (« element … de », « nombre de », « trier »…) : une liste changée sur place n'est pas recopiée. */
export function listeLue(valeur: Valeur, contexte: ContexteJs): string {
  return valeur.type === 'variable' && contexte.enPlace?.has(valeur.nom) ? chemin(valeur.nom, contexte) : expressionJs(valeur, contexte);
}

/** Une expression JavaScript. */
export function expressionJs(valeur: Valeur, contexte: ContexteJs): string {
  switch (valeur.type) {
    case 'test':
      return `(${conditionJs(valeur.test, contexte)})`;
    case 'nomsDeLApi':
      return `nomsDeLApi(${JSON.stringify(valeur.source)}, ${expressionJs(valeur.valeur, contexte)})`;
    case 'choix':
      return `((${conditionJs(valeur.test, contexte)}) ? ${expressionJs(valeur.alors, contexte)} : ${expressionJs(valeur.sinon, contexte)})`;
    case 'texte':
      // Un texte en plusieurs langues : t({ fr: '…', en: '…' }) choisit selon la langue de la personne.
      if (valeur.versions && !contexte.uneLangue) {
        return `t({ ${valeur.versions.map((v) => `${v.code}: ${texteJs(v.parties, contexte, v.code)}`).join(', ')} })`;
      }
      return texteJs(valeur.parties, contexte);
    case 'nombre':
    case 'booleen':
      return String(valeur.valeur);
    case 'liste':
      return `[${valeur.elements.map((e) => expressionJs(e, contexte)).join(', ')}]`;
    // « de 1 a 3 » : les entiers du début à la fin, 10 000 au plus.
    case 'intervalle':
      return `((debut, fin) => Array.from({ length: Math.max(0, Math.min(10000, Math.floor(Number(fin)) - Math.floor(Number(debut)) + 1)) }, (_, i) => Math.floor(Number(debut)) + i))(${expressionJs(valeur.debut, contexte)}, ${expressionJs(valeur.fin, contexte)})`;
    case 'variable':
      // « si langue est anglais » : la langue courante, lue dans humalis.js.
      if (contexte.langues && valeur.nom === 'langue') return 'langue()';
      return contexte.enPlace?.has(valeur.nom) ? `copieHumalis(${chemin(valeur.nom, contexte)})` : chemin(valeur.nom, contexte);
    case 'champ': {
      const variable = contexte.champs.get(valeur.id) ?? nomJs(valeur.id);
      // L'état d'un champ nombre est le texte écrit ; sa valeur, ce nombre (la virgule vaut un point).
      return contexte.sortes?.get(valeur.id) === 'nombre' ? `Number(${variable}.replace(',', '.'))` : variable;
    }
    case 'calcul': {
      const membre = (v: Valeur) => (aParentheser(v) ? `(${expressionJs(v, contexte)})` : expressionJs(v, contexte));
      return `${membre(valeur.gauche)} ${valeur.operateur} ${membre(valeur.droite)}`;
    }
    case 'compte':
      return `${listeLue(valeur.liste, contexte)}.length`;
    case 'fiche':
      return `{ ${valeur.champs.map((c) => `${camel(c.nom)}: ${expressionJs(c.valeur, contexte)}`).join(', ')} }`;
    case 'appel':
      // « f(x) », f étant une valeur reçue : appelée par son outil, qui dit l'erreur si f n'est pas une fonction.
      if (valeur.valeur) return appelDeValeurJs(valeur.nom, chemin(valeur.nom, contexte), valeur.arguments.map((a) => expressionJs(a, contexte)));
      // Une fonction qui attend : son appel est attendu, avec la tâche en cours en dernier.
      if (valeur.attend) return `(await ${nomJs(valeur.nom)}(${[...valeur.arguments.map((a) => expressionJs(a, contexte)), ...(contexte.tacheCourante ? [contexte.tacheCourante] : [])].join(', ')}))`;
      return `${nomJs(valeur.nom)}(${valeur.arguments.map((a) => expressionJs(a, contexte)).join(', ')})`;
    case 'fonctionNommee':
      return nomJs(valeur.nom);
    // « canal » : une file de valeurs, que les tâches attendent (web/taches.ts).
    case 'lectureBroche':
    case 'valeurRos':
    case 'listeBornee':
    case 'lectureBus':
    case 'appelPilote':
      throw new Error('les broches et les listes bornées s\'écrivent dans un micrologiciel (--cible carte)');
    case 'canalVide':
      return 'new CanalHumalis()';
    // « recevoir v depuis m » : la prochaine valeur, attendue.
    case 'reception':
      return `(await recevoirCanalHumalis(${expressionJs(valeur.canal, contexte)}, ${contexte.tacheCourante ?? 'undefined'}))`;
    // « lancer tache f(x) dans t » : les valeurs sont calculées tout de suite, f les reçoit avec sa tâche.
    case 'tacheLancee':
      return `lancerTacheHumalis(${JSON.stringify(valeur.fonction)}, ${valeur.ligne}, ${valeur.relances}, ${nomJs(valeur.fonction)}, [${valeur.arguments.map((a) => expressionJs(a, contexte)).join(', ')}])`;
    // Dans un programme (programme.mjs) : ses outils lisent le disque et l'environnement.
    case 'systeme':
      return `${{ fichiers: 'fichiersDuDossierHumalis', existe: 'fichierExisteHumalis', environnement: 'environnementHumalis', lignes: 'lignesDuFichierHumalis' }[valeur.operation]}(${expressionJs(valeur.argument, contexte)})`;
    case 'fonctionAnonyme': {
      // Les valeurs reçues sont de simples noms JavaScript, jamais des variables de la page (ni boîtes, ni calculs).
      const interieur: ContexteJs = { ...contexte, renommes: new Map([...(contexte.renommes ?? []), ...valeur.parametres.map((p): [string, string] => [p.nom, nomJs(p.nom)])]) };
      return fonctionAnonymeJs(valeur.parametres.map((p) => nomJs(p.nom)), expressionJs(valeur.corps, interieur));
    }
    case 'listeAvecFonction': {
      if (valeur.parallele && contexte.paralleles && (valeur.operation === 'transformer' || valeur.operation === 'filtrer')) {
        const outil = valeur.operation === 'transformer' ? 'transformerParalleleHumalis' : 'filtrerParalleleHumalis';
        const l = listeLue(valeur.liste, contexte);
        if (valeur.fonction.type === 'fonctionNommee') {
          const nom = nomJs(valeur.fonction.nom);
          const cle = `fn_${nom}`;
          if (!contexte.paralleles.some((p) => p.cle === cle)) {
            contexte.paralleles.push({ cle, fabrique: `() => ${nom}` });
          }
          return `${outil}(${l}, ${nom}, ${JSON.stringify(cle)}, [])`;
        }
        if (valeur.fonction.type === 'fonctionAnonyme') {
          const captures = variablesLibresValeur(valeur.fonction.corps, new Set(valeur.fonction.parametres.map((p) => p.nom)));
          const cle = `p${contexte.paralleles.length}`;
          const renommesFab = new Map<string, string>();
          const nomsCap = captures.map((nom, i) => {
            const c = `_cap${i}`;
            renommesFab.set(nom, c);
            return c;
          });
          for (const p of valeur.fonction.parametres) renommesFab.set(p.nom, nomJs(p.nom));
          const ctxFab: ContexteJs = { ...contexte, paralleles: undefined, renommes: renommesFab };
          const corpsFab = expressionJs(valeur.fonction.corps, ctxFab);
          const fnFab = fonctionAnonymeJs(valeur.fonction.parametres.map((p) => nomJs(p.nom)), corpsFab);
          contexte.paralleles.push({ cle, fabrique: `([${nomsCap.join(', ')}]) => ${fnFab}` });
          const fnDirecte = expressionJs(valeur.fonction, contexte);
          const valsCap = captures.map((nom) => chemin(nom, contexte)).join(', ');
          return `${outil}(${l}, ${fnDirecte}, ${JSON.stringify(cle)}, [${valsCap}])`;
        }
      }
      return listeAvecFonctionJs(valeur, (v) => expressionJs(v, contexte), (v) => listeLue(v, contexte));
    }
    case 'agregat':
    case 'arrondi':
    case 'hasard':
    case 'champs':
      return calculDeListe(valeur, (v) => listeLue(v, contexte));
    case 'dateDuJour':
    case 'dateDecalee':
    case 'joursEntre':
      return dateEnCode(valeur, (v) => expressionJs(v, contexte));
    case 'operationTexte':
    case 'remplacement':
      return operationDeTexte(valeur, (v) => expressionJs(v, contexte));
    case 'groupement':
      return `grouper(${expressionJs(valeur.liste, contexte)}, (element) => element.${camel(valeur.champ)})`;
    case 'filtre':
    case 'tri':
    case 'premier':
    case 'premiers':
      return operationDeListe(valeur, (v) => listeLue(v, contexte), (test, champs) => {
        const avant = contexte.renommes;
        const tous = new Map([...(avant ?? []), ...champs.map((c): [string, string] => [c, `element.${camel(c)}`])]);
        // Un champ qui porte le nom d'une variable de la page (« club ») : à droite d'une comparaison, c'est la variable.
        const ambigus = champs.filter((c) => contexte.types.has(c));
        contexte.renommes = tous;
        const texte = conditionJs(test, contexte, ambigus.length ? new Map([...tous].filter(([nom]) => !ambigus.includes(nom))) : undefined);
        contexte.renommes = avant;
        return texte;
      });
    case 'element':
    case 'listeRepetee':
    case 'operationNombre':
      return operationDeNombres(valeur, (v) => listeLue(v, contexte));
    case 'localeChargee':
      return `(${expressionJs(valeur.cache, contexte)} ?? ${expressionJs(valeur.depart, contexte)})`;
    // Le multijoueur (humalis/salons.js du moteur).
    case 'salon':
      return valeurSalonJs(valeur);
    // Une conversation, un son, un fil (humalis/direct.js et humalis/sons.js du moteur).
    case 'voix':
      return valeurVoixJs(valeur);
    case 'generaliste':
      return operationGeneraliste(valeur, (v) => listeLue(v, contexte));
    case 'champDonnee': {
      const facultatif = valeur.objet.type === 'variable' && contexte.facultatives?.has(valeur.objet.nom);
      return `${expressionJs(valeur.objet, contexte)}${facultatif ? '?.' : '.'}${camel(valeur.champ)}`;
    }
    case 'rien':
      return 'null';
    case 'utilisateur':
      // Lu sur la session (humalis.js), jamais gardé par la page.
      return valeur.etat.startsWith('role:') ? `(utilisateur.personne?.role === '${valeur.etat.slice(5)}')` : `utilisateur.${valeur.etat}`;
    case 'mouvementReduit':
      // « réduire les animations » du système (humalis.js), relu à chaque dessin.
      return 'mouvementReduit()';
    case 'jetonVerification':
      // « verification humaine » : le jeton du contrôle anti-robots (commun/verification-humaine.ts).
      return 'jetonVerificationHumaine()';
    case 'adresseSource':
      // « adresse de la source "…" » : réglée à la construction (serveur.js), jamais son jeton.
      return `ADRESSES_DES_SOURCES[${JSON.stringify(valeur.source)}]`;
    case 'jeu':
      // Les touches, la manette, le doigt et les collisions (humalis/jeux.js du moteur).
      return valeurJeuJs(valeur, (v) => expressionJs(v, contexte));
    case 'gpu':
      // La carte graphique (WebGPU), sinon le processeur en précision simple (commun/gpu-web.ts).
      return valeurGpuJs(valeur, { x: (v) => expressionJs(v, contexte), numero: () => 1, carte: true });
    // Les tableaux de données : un descripteur lu par DuckDB ou par l'exécuteur de repli (commun/tableaux-js.ts).
    case 'tableau':
      return tableauJs(valeur.noeud, (v) => expressionJs(v, contexte));
    case 'lectureTableau':
      return lectureTableauJs(valeur.lecture, valeur.tableau, (v) => expressionJs(v, contexte));
    case 'optimiser': {
      const avecLocales = <T,>(noms: string[], f: () => T): T => {
        const avant = contexte.renommes;
        contexte.renommes = new Map([...(avant ?? []), ...noms.map((n): [string, string] => [n, nomJs(n)])]);
        try { return f(); } finally { contexte.renommes = avant; }
      };
      return optimiserJs(valeur, (v) => expressionJs(v, contexte), { async: contexte.optimAsync, delaiDefaut: contexte.optimDelaiDefaut, avecLocales });
    }
    case 'fichierModele':
      return fichierModeleJs(valeur, (v) => expressionJs(v, contexte), { async: contexte.optimAsync, delaiDefaut: contexte.optimDelaiDefaut });
    case 'tournees':
      return tourneesJs(valeur, (v) => expressionJs(v, contexte), { async: contexte.optimAsync, delaiDefaut: contexte.optimDelaiDefaut });
    case 'emploiDuTemps':
      return emploiDuTempsJs(valeur, (v) => expressionJs(v, contexte), { async: contexte.optimAsync, delaiDefaut: contexte.optimDelaiDefaut });
    case 'affecter':
      return affecterJs(valeur, (v) => expressionJs(v, contexte), { async: contexte.optimAsync, delaiDefaut: contexte.optimDelaiDefaut });
    case 'symbolique':
      return symboliqueJs(valeur, (v) => expressionJs(v, contexte), { async: contexte.symboliqueAsync });
    case 'themeSombre':
      // Le thème affiché (humalis.js), relu à chaque dessin.
      return 'themeSombre()';
    case 'experience':
      // La variante tirée pour cette personne (experiences.js) ; la première lecture compte l'affichage.
      return `varianteExperience(${JSON.stringify(valeur.nom)})`;
    case 'themeAutomatique':
      // Le thème suit celui du système (humalis.js), relu à chaque dessin.
      return 'themeAutomatique()';
    case 'horsLigne':
      return 'horsLigne()';
    case 'derniereLecture':
      return 'derniereLecture()';
    case 'langueAutomatique':
      // La personne n'a pas choisi sa langue (humalis.js), relu à chaque dessin.
      return 'langueAutomatique()';
    case 'etatRequete':
    case 'erreurRequete':
      // Le moteur lit l'état de la requête dans sa boîte.
      if (contexte.requetes) return valeur.type === 'etatRequete' ? `${camel(valeur.variable)}Req.v.statut === '${valeur.etat}'` : `${camel(valeur.variable)}Req.v.message`;
      // Les sources ne sont pas encore produites pour le site statique : l'analyse de la cible les refuse avant.
      return 'null';
  }
}

/** Le contenu d'un élément : un texte, ou une expression qui devient un texte. */
export function contenuJs(valeur: Valeur, contexte: ContexteJs): string {
  const x = expressionJs(valeur, contexte);
  const type = typeDe(valeur, contexteTypes(contexte));
  if (type.genre === 'liste') return `${x}.join(', ')`;
  if (type.genre === 'booleen') return `(${x} ? 'vrai' : 'faux')`;
  if (type.genre === 'nombre') return `formaterNombre(${x})`;
  return x;
}

/**
 * « contient », « est dans », « commence par », « finit par » : un champ absent d'une fiche (plus ancienne que
 * le champ) ne correspond pas, sans planter. Un nom de variable, une liste ou un texte écrits tels quels sont
 * toujours là et se lisent sans protection.
 */
function methodeSure(cible: string, appel: string): string {
  const toujoursLa = /^[A-Za-z_$][\w$]*$/.test(cible) || /^\[[\s\S]*\]$/.test(cible) || /^(['"`])[\s\S]*\1$/.test(cible);
  return toujoursLa ? `${cible}.${appel}` : `(${cible}?.${appel} ?? false)`;
}

const OPERATEURS: Record<string, string> = {
  egal: '===',
  different: '!==',
  inferieur: '<',
  superieur: '>',
  inferieurOuEgal: '<=',
  superieurOuEgal: '>=',
};

/** Vrai si une valeur est sûrement un primitif (nombre, texte, booléen ou rien) : « === » suffit. */
export function estPrimitifEgalJs(v: Valeur, contexte: ContexteJs): boolean {
  if (v.type === 'nombre' || v.type === 'texte' || v.type === 'booleen' || v.type === 'rien') return true;
  const g = typeDe(v, contexteTypes(contexte)).genre;
  return g === 'nombre' || g === 'texte' || g === 'booleen';
}

/** Une condition JavaScript. */
/** Le contraire d'un vrai ou faux : « !actif », mais « !(cles.statut === 'erreur') » ; sans parenthèses, « ! » ne prendrait que « cles.statut ». */
export const contraireDe = (code: string): string => (/^[\w$.?]+(?:\((?:[^()]|\([^()]*\))*\))?$/.test(code) ? `!${code}` : `!(${code})`);

export function conditionJs(test: Test, contexte: ContexteJs, renommesDroite?: Map<string, string>): string {
  if (estCombine(test)) return combiner(test, (t) => conditionJs(t, contexte, renommesDroite));
  if (test.negation) return `!(${conditionJs({ ...test, negation: false }, contexte, renommesDroite)})`;
  const gauche = expressionJs(test.gauche, contexte);
  // Dans « dont club est egal a club », la droite lit la variable de la page, pas le champ.
  const x = (v: Valeur) => {
    if (!renommesDroite) return expressionJs(v, contexte);
    const avant = contexte.renommes;
    contexte.renommes = renommesDroite;
    const texte = expressionJs(v, contexte);
    contexte.renommes = avant;
    return texte;
  };
  const booleen = typeDe(test.gauche, contexteTypes(contexte)).genre === 'booleen';
  switch (test.operateur) {
    case 'dans':
      if (!estPrimitifEgalJs(test.gauche, contexte)) return `contientHumalis(${x(test.droite!)}, ${gauche})`;
      return methodeSure(x(test.droite!), `includes(${gauche})`);
    case 'vide':
      // Un champ absent d'une fiche reçue (« reglage.email ») compte comme vide, sans planter.
      return `(${gauche}?.length ?? 0) === 0`;
    case 'vrai':
      return booleen ? gauche : `${gauche} === true`;
    case 'faux':
      return booleen ? contraireDe(gauche) : `${gauche} === false`;
    case 'rien':
      // « rien » : null, ou un champ absent (undefined).
      return `${gauche} == null`;
    case 'contient':
      if (!estPrimitifEgalJs(test.droite!, contexte) && !estPrimitifEgalJs(test.gauche, contexte)) return `contientHumalis(${gauche}, ${x(test.droite!)})`;
      return methodeSure(gauche, `includes(${x(test.droite!)})`);
    case 'commencePar':
      return methodeSure(gauche, `startsWith(${x(test.droite!)})`);
    case 'finitPar':
      return methodeSure(gauche, `endsWith(${x(test.droite!)})`);
    case 'egal':
    case 'different': {
      const droite = x(test.droite!);
      if (estPrimitifEgalJs(test.gauche, contexte) || estPrimitifEgalJs(test.droite!, contexte)) {
        return `${gauche} ${OPERATEURS[test.operateur]} ${droite}`;
      }
      return test.operateur === 'egal' ? `egauxHumalis(${gauche}, ${droite})` : `!egauxHumalis(${gauche}, ${droite})`;
    }
    default:
      return `${gauche} ${OPERATEURS[test.operateur]} ${x(test.droite!)}`;
  }
}

// ─── Les mêmes valeurs, calculées à la compilation ─────────────────────────

/**
 * Les valeurs connues à la compilation : celles de départ. Un champ est
 * vide, personne n'est connecté, rien n'est encore venu du serveur.
 */
export class Environnement {
  private readonly valeurs = new Map<string, unknown>();
  private readonly calculs = new Map<string, Valeur>();

  constructor(
    readonly types: Map<string, TypeValeur>,
    private readonly parent?: Environnement,
  ) {}

  definir(nom: string, valeur: unknown): this {
    this.valeurs.set(nom, valeur);
    return this;
  }

  definirCalcul(nom: string, valeur: Valeur): this {
    this.calculs.set(nom, valeur);
    return this;
  }

  enfant(): Environnement {
    return new Environnement(this.types, this);
  }

  /** « changer x par … » : la variable est changée là où elle est déclarée. */
  changer(nom: string, valeur: unknown): void {
    if (this.valeurs.has(nom) || !this.parent) this.valeurs.set(nom, valeur);
    else this.parent.changer(nom, valeur);
  }

  lire(nom: string): unknown {
    if (this.valeurs.has(nom)) return this.valeurs.get(nom);
    const calcul = this.calculs.get(nom);
    if (calcul) return evaluer(calcul, this);
    return this.parent?.lire(nom);
  }
}

function lireChemin(variable: string, env: Environnement): unknown {
  const [premier, ...champs] = variable.split('.');
  let valeur = env.lire(premier);
  for (const champ of champs) valeur = valeur == null ? undefined : (valeur as Record<string, unknown>)[camel(champ)];
  return valeur;
}

/** La valeur, telle que JavaScript la calculerait au premier dessin. */
/** La langue dans laquelle le HTML de départ est écrit (« avec adresse par langue » : une page par langue). */
let langueDeRendu: string | undefined;

/** Écrit le HTML de départ dans cette langue : les textes qui ont une version la prennent. */
export function avecLangueDeRendu<T>(code: string | undefined, faire: () => T): T {
  const avant = langueDeRendu;
  langueDeRendu = code;
  try {
    return faire();
  } finally {
    langueDeRendu = avant;
  }
}

export function evaluer(valeur: Valeur, env: Environnement): unknown {
  switch (valeur.type) {
    case 'test':
      return verifier(valeur.test, env, new Map());
    case 'choix':
      return verifier(valeur.test, env, new Map()) ? evaluer(valeur.alors, env) : evaluer(valeur.sinon, env);
    case 'texte':
      return ((langueDeRendu !== undefined && valeur.versions?.find((v) => v.code === langueDeRendu)?.parties) || valeur.parties)
        .map((p) => {
          if ('texte' in p) return p.texte;
          const v = p.expression ? evaluer(p.expression, env) : lireChemin(p.variable, env);
          // Le même format que le script : le HTML de départ et le premier dessin sont identiques.
          if (p.pluriel) return accorder(v as number | null | undefined, p.pluriel);
          if (p.format === 'nombre') return formaterNombre(v as number | null | undefined);
          if (p.format === 'date') return v === '' ? '' : formaterDate(v as string | null | undefined);
          if (p.format === 'depuis') return '';
          if (p.format === 'dateLongue' || p.format === 'lettres') {
            const lu = p.format === 'lettres' ? formaterEnLettres(v as number | null | undefined) : formaterDateLongue(v as string | null | undefined);
            return p.majuscule ? avecMajuscule(lu) : lu;
          }
          if (p.format === 'Ko' || p.format === 'Mo') return formaterTaille(v as number | null | undefined, p.format);
          if (p.format) return formaterArgent(v as number | null | undefined, p.format);
          // Le champ d'une variable « = rien » encore vide : `?? ''` dans le script, rien ici non plus.
          if (p.expression) return v === null || v === undefined ? '' : String(v);
          if (p.variable.includes('.') && env.lire(p.variable.split('.')[0]) === null) return '';
          // Un vrai ou faux en français, comme le script (même type lu).
          if ((env.types.get(p.variable)?.genre === 'booleen' || p.booleen) && typeof v === 'boolean') return v ? 'vrai' : 'faux';
          // Une variable encore vide : rien ne s'affiche, comme dans le script, jamais « null ».
          if (v === null || v === undefined) return '';
          return env.types.get(p.variable)?.genre === 'liste' && Array.isArray(v) ? v.join(', ') : String(v);
        })
        .join('');
    case 'nombre':
    case 'booleen':
      return valeur.valeur;
    case 'liste':
      return valeur.elements.map((e) => evaluer(e, env));
    case 'intervalle': {
      const debut = Math.floor(Number(evaluer(valeur.debut, env)));
      const fin = Math.floor(Number(evaluer(valeur.fin, env)));
      return Number.isFinite(debut) && Number.isFinite(fin) ? Array.from({ length: Math.max(0, Math.min(10_000, fin - debut + 1)) }, (_, i) => debut + i) : [];
    }
    case 'variable':
      return lireChemin(valeur.nom, env);
    case 'champ':
      return '';
    case 'calcul': {
      const g = evaluer(valeur.gauche, env) as number;
      const d = evaluer(valeur.droite, env) as number;
      switch (valeur.operateur) {
        case '+':
          return g + d;
        case '-':
          return g - d;
        case '*':
          return g * d;
        case '/':
          return g / d;
      }
      break;
    }
    case 'compte':
      return (evaluer(valeur.liste, env) as unknown[]).length;
    case 'fiche':
      return Object.fromEntries(valeur.champs.map((c) => [camel(c.nom), evaluer(c.valeur, env)]));
    case 'appel': {
      const valeurs = valeur.arguments.map((a) => evaluer(a, env));
      if (!valeur.valeur) return appeler(valeur.nom, valeurs);
      const fonction = lireChemin(valeur.nom, env);
      return typeof fonction === 'function' ? (fonction as (...a: unknown[]) => unknown)(...valeurs) : undefined;
    }
    // Le disque et l'environnement ne sont lus que par le programme, jamais pour le HTML de départ.
    case 'systeme':
      return undefined;
    // Une fonction passée comme valeur : calculée comme le ferait le navigateur, avec les valeurs qu'elle reçoit.
    case 'fonctionNommee':
      return (...valeurs: unknown[]) => appeler(valeur.nom, valeurs);
    case 'lectureBroche':
    case 'valeurRos':
    case 'listeBornee':
    case 'lectureBus':
    case 'appelPilote':
      throw new Error('les broches et les listes bornées s\'écrivent dans un micrologiciel (--cible carte)');
    case 'canalVide':
    case 'reception':
    case 'tacheLancee':
      return undefined;
    case 'fonctionAnonyme':
      return (...valeurs: unknown[]) => {
        const interieur = env.enfant();
        valeur.parametres.forEach((p, i) => interieur.definir(p.nom, valeurs[i]));
        return evaluer(valeur.corps, interieur);
      };
    case 'listeAvecFonction':
      return evaluerListeAvecFonction(valeur.operation, evaluer(valeur.liste, env), evaluer(valeur.fonction, env), valeur.depart ? evaluer(valeur.depart, env) : undefined, valeur.decroissant === true);
    case 'champs': {
      const liste = evaluer(valeur.liste, env);
      return Array.isArray(liste) ? liste.map((e) => (e as Record<string, unknown>)[camel(valeur.champ)]) : [];
    }
    case 'agregat': {
      const liste = (evaluer(valeur.liste, env) as number[]) ?? [];
      // Une liste vide vaut 0, comme sur les autres cibles.
      if (liste.length === 0) return 0;
      if (valeur.operation === 'minimum') return Math.min(...liste);
      if (valeur.operation === 'maximum') return Math.max(...liste);
      const somme = liste.reduce((s, n) => s + n, 0);
      return valeur.operation === 'somme' ? somme : somme / liste.length;
    }
    case 'arrondi':
      return arrondirNombre(evaluer(valeur.valeur, env) as number, valeur.chiffres ?? 0);
    // Les dates ne sont pas figées dans le HTML de départ : le script les calcule au chargement.
    case 'dateDuJour':
    case 'dateDecalee':
    case 'joursEntre':
      return '';
    case 'hasard':
      // Au hasard : le HTML de départ montre la plus petite valeur, le script tire au sort.
      return evaluer(valeur.minimum, env);
    case 'filtre': {
      const liste = evaluer(valeur.liste, env);
      return (Array.isArray(liste) ? liste : []).filter((element) => verifierElement(valeur.test, valeur.champs, element, env));
    }
    case 'premier': {
      if (valeur.liste.type === 'filtre') {
        const filtre = valeur.liste;
        const liste = evaluer(filtre.liste, env);
        return (Array.isArray(liste) ? liste : []).find((element) => verifierElement(filtre.test, filtre.champs, element, env)) ?? null;
      }
      const liste = evaluer(valeur.liste, env);
      return Array.isArray(liste) ? (liste[0] ?? null) : null;
    }
    case 'premiers': {
      const liste = evaluer(valeur.liste, env);
      return Array.isArray(liste) ? liste.slice(0, Number(evaluer(valeur.nombre, env))) : [];
    }
    case 'nomsDeLApi':
      return evaluer(valeur.valeur, env);
    case 'localeChargee':
      return evaluer(valeur.cache, env) ?? evaluer(valeur.depart, env);
    case 'salon':
      return valeurSalonInitiale(valeur);
    case 'generaliste':
      return evaluerGeneraliste(valeur.operation, valeur.arguments.map((a) => evaluer(a, env)));
    // Hors de la liste, par zéro, ou une racine négative : le HTML de départ n'en montre rien ; le script dira l'erreur.
    case 'element': {
      const liste = evaluer(valeur.liste, env);
      const position = Number(evaluer(valeur.position, env));
      if (!Array.isArray(liste) || !Number.isInteger(position) || position < 1 || position > liste.length) return undefined;
      return liste[position - 1];
    }
    case 'listeRepetee': {
      const nombre = Number(evaluer(valeur.nombre, env));
      if (!Number.isInteger(nombre) || nombre < 0 || nombre > 100_000) return undefined;
      const element = evaluer(valeur.valeur, env);
      return Array.from({ length: nombre }, () => element);
    }
    case 'operationNombre': {
      const nombre = Number(evaluer(valeur.valeur, env));
      if (valeur.operation === 'racine') {
        if (nombre < 0) return undefined;
        return Math.sqrt(nombre);
      }
      const diviseur = Number(evaluer(valeur.diviseur!, env));
      if (diviseur === 0) return undefined;
      return valeur.operation === 'reste' ? nombre % diviseur : Math.trunc(nombre / diviseur);
    }
    case 'operationTexte': {
      const texte = String(evaluer(valeur.valeur, env) ?? '');
      if (valeur.operation === 'initiales') return initialesDe(texte);
      return valeur.operation === 'majuscules'
        ? texte.toLocaleUpperCase('fr')
        : valeur.operation === 'minuscules'
          ? texte.toLocaleLowerCase('fr')
          : Array.from(texte).length;
    }
    case 'remplacement':
      return String(evaluer(valeur.dans, env) ?? '').replaceAll(String(evaluer(valeur.cherche, env)), String(evaluer(valeur.remplace, env)));
    case 'groupement': {
      // Comme l'outil grouper du site : un groupe par valeur, dans l'ordre d'apparition.
      const groupes: { nom: unknown; elements: unknown[] }[] = [];
      const liste = evaluer(valeur.liste, env);
      for (const element of Array.isArray(liste) ? liste : []) {
        const nom = (element as Record<string, unknown>)[camel(valeur.champ)];
        const groupe = groupes.find((g) => g.nom === nom);
        if (groupe) groupe.elements.push(element);
        else groupes.push({ nom, elements: [element] });
      }
      return groupes;
    }
    case 'tri': {
      const liste = evaluer(valeur.liste, env);
      if (valeur.genre === 'nombre' && valeur.champ === undefined) return trierNombres(Array.isArray(liste) ? liste : [], valeur.decroissant);
      const lu = (e: unknown) => (valeur.champ !== undefined ? (e as Record<string, unknown>)[camel(valeur.champ)] : e);
      const signe = valeur.decroissant ? -1 : 1;
      return [...(Array.isArray(liste) ? liste : [])].sort(
        (x, y) =>
          signe *
          (valeur.genre === 'texte' ? String(lu(x)).localeCompare(String(lu(y)), 'fr') : (lu(x) as number) - (lu(y) as number)),
      );
    }
    case 'champDonnee': {
      const objet = evaluer(valeur.objet, env) as Record<string, unknown> | null | undefined;
      return objet == null ? undefined : objet[camel(valeur.champ)];
    }
    case 'voix':
    case 'utilisateur':
    case 'etatRequete':
    // Le HTML de départ n'écrit aucun mouvement, et ne connaît pas le thème du visiteur.
    case 'mouvementReduit':
    case 'themeSombre':
    case 'themeAutomatique':
    case 'langueAutomatique':
    case 'horsLigne':
      return false;
    // Le HTML de départ n'a encore rien lu.
    case 'derniereLecture':
      return null;
    // La variante dépend de la personne : le HTML de départ ne la connaît pas (la place reste vide).
    case 'experience':
      return undefined;
    case 'erreurRequete':
    case 'jetonVerification':
    case 'adresseSource':
      return '';
    case 'rien':
      return null;
    case 'jeu':
      return valeurJeuInitiale(valeur, (v) => evaluer(v, env));
    // La carte graphique ne calcule qu'après le chargement, dans un événement.
    case 'gpu':
      return valeur.operation === 'somme' ? 0 : [];
    // Un tableau de données ne se lit qu'à l'exécution.
    case 'tableau':
    case 'lectureTableau':
    case 'optimiser':
    case 'fichierModele':
    case 'tournees':
    case 'emploiDuTemps':
    case 'affecter':
    case 'symbolique':
      return undefined;
  }
}

/** Le contenu d'un élément, en texte (comme `contenuJs` puis `String`). */
export function texteDe(valeur: Valeur, env: Environnement, champs: Map<string, string>): string {
  const v = evaluer(valeur, env);
  const type = typeDe(valeur, { types: env.types, champs });
  if (type.genre === 'liste' && Array.isArray(v)) return v.join(', ');
  if (typeof v === 'boolean') return v ? 'vrai' : 'faux';
  if (type.genre === 'nombre' && typeof v === 'number') return formaterNombre(v);
  return String(v);
}

/** Le test, calculé comme le ferait JavaScript. */
export function verifier(test: Test, env: Environnement, champs: Map<string, string>): boolean {
  if (!estCombine(test) && test.negation) return !verifier({ ...test, negation: false }, env, champs);
  if (estCombine(test)) {
    return test.operateur === 'et' ? verifier(test.gauche, env, champs) && verifier(test.droite, env, champs) : verifier(test.gauche, env, champs) || verifier(test.droite, env, champs);
  }
  const gauche = evaluer(test.gauche, env);
  const booleen = typeDe(test.gauche, { types: env.types, champs }).genre === 'booleen';
  switch (test.operateur) {
    // Une valeur absente au premier affichage (une fiche pas encore chargée) : vide, et rien dedans.
    case 'dans':
      return contientEgal(evaluer(test.droite!, env), gauche);
    case 'vide':
      return ((gauche as unknown[] | undefined)?.length ?? 0) === 0;
    case 'vrai':
      return booleen ? Boolean(gauche) : gauche === true;
    case 'faux':
      return booleen ? !gauche : gauche === false;
    case 'rien':
      return gauche === null;
    case 'contient':
      return contientEgal(gauche, evaluer(test.droite!, env));
    case 'commencePar':
      return gauche != null && String(gauche).startsWith(String(evaluer(test.droite!, env)));
    case 'finitPar':
      return gauche != null && String(gauche).endsWith(String(evaluer(test.droite!, env)));
    default: {
      const droite = evaluer(test.droite!, env) as number;
      const g = gauche as number;
      switch (test.operateur) {
        case 'egal':
          return egauxHumalis(g, droite);
        case 'different':
          return !egauxHumalis(g, droite);
        case 'inferieur':
          return g < droite;
        case 'superieur':
          return g > droite;
        case 'inferieurOuEgal':
          return g <= droite;
        case 'superieurOuEgal':
          return g >= droite;
      }
    }
  }
}

// ─── Les fonctions, calculées à la compilation (HTML de départ) ─────────────

const fonctionsConnues = new Map<string, FonctionRI>();

/** Les fonctions de l'application, pour calculer leurs appels dans le HTML de départ. */
export function connaitreFonctions(fonctions: FonctionRI[]): void {
  fonctionsConnues.clear();
  for (const f of fonctions) fonctionsConnues.set(f.nom, f);
}

/** L'appel d'une fonction, comme le navigateur le ferait ; `undefined` si elle fait autre chose que calculer. */
function appeler(nom: string, valeurs: unknown[]): unknown {
  const fonction = fonctionsConnues.get(nom);
  if (!fonction) return undefined;
  const env = new Environnement(new Map(fonction.parametres.map((p) => [p.nom, p.type])));
  fonction.parametres.forEach((p, i) => env.definir(p.nom, valeurs[i]));
  const fin = executer(fonction.corps, env);
  return typeof fin === 'object' ? fin.valeur : undefined;
}

/** Ce qui interrompt une suite d'actions : une valeur rendue, ou la sortie d'une boucle. */
type Interruption = { valeur: unknown } | 'arreter' | 'passer' | 'impossible';

/** Un tour de boucle en trop : la boucle ne s'arrête pas, le HTML de départ ne la calcule pas. */
const TOURS_MAXIMUM = 100_000;

/** Exécute des actions de calcul ; s'interrompt sur « rendre », « arreter », « passer au suivant ». */
function executer(actions: Action[], env: Environnement): Interruption | undefined {
  for (const action of actions) {
    switch (action.type) {
      case 'rendre':
        return { valeur: evaluer(action.valeur, env) };
      case 'arreter':
        return 'arreter';
      case 'passer':
        return 'passer';
      case 'locale':
        env.definir(action.nom, evaluer(action.valeur, env));
        break;
      case 'xml':
        if (evaluer(action.valeur, env) === undefined) return 'impossible';
        break;
      case 'affectation': {
        const valeur = evaluer(action.valeur, env);
        // « changer element i de l par v » : hors de la liste, le HTML de départ ne calcule pas l'appel (le script dira l'erreur).
        if (action.cle) {
          const copie = evaluerGeneraliste('dictionnaireVide', []);
          const lu = env.lire(action.nom);
          if (lu === null || typeof lu !== 'object' || Array.isArray(lu)) return 'impossible';
          Object.assign(copie as object, lu);
          Object.defineProperty(copie, String(evaluer(action.cle, env)), { value: valeur, enumerable: true, writable: true, configurable: true });
          env.changer(action.nom, copie);
          break;
        }
        if (action.position) {
          const liste = env.lire(action.nom);
          const position = Number(evaluer(action.position, env));
          if (!Array.isArray(liste) || !Number.isInteger(position) || position < 1 || position > liste.length) return 'impossible';
          const copie = liste.slice();
          copie[position - 1] = valeur;
          env.changer(action.nom, copie);
          break;
        }
        if (!action.champs) {
          env.changer(action.nom, valeur);
          break;
        }
        const avec = (objet: unknown, champs: string[]): unknown => {
          const [premier, ...reste] = champs;
          const copie = { ...(objet as Record<string, unknown>) };
          copie[camel(premier)] = reste.length > 0 ? avec(copie[camel(premier)], reste) : valeur;
          return copie;
        };
        env.changer(action.nom, avec(env.lire(action.nom), action.champs));
        break;
      }
      case 'si': {
        const fin = executer(verifier(action.test, env, new Map()) ? action.alors : action.sinon, env.enfant());
        if (fin) return fin;
        break;
      }
      case 'selon': {
        const valeur = evaluer(action.valeur, env);
        const cas = action.cas.find((c) => c.valeurs.some((v) => evaluer(v, env) === valeur));
        const fin = executer(cas ? cas.corps : action.sinon, env.enfant());
        if (fin) return fin;
        break;
      }
      case 'repetition':
      case 'repeter':
      case 'tantQue': {
        const liste = action.type === 'repetition' ? evaluer(action.liste, env) : undefined;
        const elements = action.type === 'repetition' ? (Array.isArray(liste) ? liste : []) : undefined;
        for (let tour = 0; ; tour++) {
          if (tour >= TOURS_MAXIMUM) return 'impossible';
          if (action.type === 'repetition' && tour >= elements!.length) break;
          if (action.type === 'repeter' && tour >= Number(evaluer(action.fois, env))) break;
          if (action.type === 'tantQue' && !verifier(action.test, env, new Map())) break;
          const tourEnv = env.enfant();
          if (action.type === 'repetition') tourEnv.definir(action.variable, elements![tour]);
          const fin = executer(action.corps, tourEnv);
          if (fin === 'arreter') break;
          if (fin === 'passer') continue;
          if (fin) return fin;
        }
        break;
      }
      case 'ajout': {
        const actuelle = (env.lire(action.liste) as unknown[]) ?? [];
        const ajoutee = evaluer(action.valeur, env);
        env.changer(action.liste, action.unique && actuelle.some((v) => JSON.stringify(v) === JSON.stringify(ajoutee)) ? actuelle : [...actuelle, ajoutee]);
        break;
      }
      default:
        // Une action qui n'est pas un calcul : le HTML de départ ne la prévoit pas.
        return 'impossible';
    }
  }
  return undefined;
}

/** La condition d'un « dont » pour un élément : ses champs se lisent par leur nom. */
function verifierElement(test: Test, champs: string[], element: unknown, env: Environnement): boolean {
  const dedans = env.enfant();
  for (const c of champs) dedans.definir(c, (element as Record<string, unknown>)[camel(c)]);
  return verifier(test, dedans, new Map());
}
