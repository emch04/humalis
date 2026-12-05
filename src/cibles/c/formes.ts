// Les fiches à forme fixe dans la cible C.
//
// Une fiche écrite dans le programme (« fiche avec gauche … et droite … ») devient d'ordinaire un dictionnaire générique :
// chaque création alloue ses clés et ses valeurs, chaque lecture de champ cherche sa clé. Quand une fiche garde toujours
// les mêmes champs, et que chacun garde toujours la même sorte (une fiche de même forme ou rien, un nombre, un booléen),
// elle peut être une vraie structure C : `typedef struct HF_1 { HObjet tete; HF_1 *gauche, *droite; } HF_1;`.
//
// L'analyse est prudente, en liste blanche, comme la voie rapide des entiers (entiers-rapides.ts) : une valeur de forme
// (un paramètre, une variable, un champ lu) ne peut qu'être lue par « .champ », testée par « est rien », rendue, passée
// à une fonction qui attend cette forme, mise dans un champ d'une fiche de forme, ou gardée dans une variable de forme.
// Tout le reste (afficher, une liste, une comparaison, un texte, une fonction sans nom, une phrase inconnue…) rejette la
// variable ou le paramètre, qui garde alors la valeur générique. Les décisions se prennent ensemble, jusqu'à ce que plus
// rien ne change (un point fixe) : un paramètre n'est de forme que si chaque appel lui passe cette forme.
//
// Une fonction qui rend une forme peut être appelée de partout : là où une valeur générique est attendue, son résultat est
// converti en fiche (mêmes clés, même ordre), et l'affichage est celui de Node. Une fiche générique n'entre jamais dans
// une fonction de forme.
import type { Action, Application, FonctionRI, Test, Valeur } from '../../ri/types.js';
import { estCombine } from '../../ri/types.js';

/** La sorte d'un champ : une fiche d'une forme (ou rien), un nombre (double), un booléen (bool). */
export type SorteChamp = 'forme' | 'n' | 'b';

export interface Forme {
  /** Le numéro de la forme : la structure C s'appelle HF_<numero>. */
  numero: number;
  champs: { nom: string; sorte: SorteChamp; forme?: number }[];
}

/** Le bloc « programme : », parmi les fonctions (ses variables locales). */
export const PROGRAMME = '\0programme';

export interface AnalyseFormes {
  formes: Forme[];
  /** La forme d'une fiche écrite, par les noms de ses champs dans l'ordre (undefined : une fiche générique). */
  formeDeFiche(noms: string[]): Forme | undefined;
  /** Les fonctions qui rendent une forme. */
  retours: Map<string, number>;
  /** Pour chaque fonction : la forme de chaque paramètre, ou undefined (une valeur générique). */
  parametres: Map<string, (number | undefined)[]>;
  /** Pour chaque fonction (et PROGRAMME) : ses variables locales de forme. */
  locales: Map<string, Map<string, number>>;
  /** Les fonctions qui ne lèvent jamais d'erreur : une fiche en cours de création n'a pas à être gardée dans la zone. */
  sansErreur: Set<string>;
}

export const AUCUNE_FORME: AnalyseFormes = { formes: [], formeDeFiche: () => undefined, retours: new Map(), parametres: new Map(), locales: new Map(), sansErreur: new Set() };

/** Ce que l'analyse demande au générateur C. */
export interface ContexteFormes {
  /** La sorte C (n, b) de chaque paramètre et du retour d'une fonction, ou undefined (une valeur générique). */
  signature(nom: string): { params: ('n' | 'b' | undefined)[]; retour: 'n' | 'b' | undefined } | undefined;
  /** Une fonction qui ne peut pas porter de forme (la voie rapide des entiers, un noyau de la carte graphique…). */
  exclue(f: FonctionRI): boolean;
}

/** Au-delà, une fiche reste générique (les blocs de la réserve vont jusqu'à 512 octets). */
const CHAMPS_MAX = 16;

type Genre = { forme: string } | 'rien' | 'n' | 'b' | undefined;
type Position = { forme: string } | 'test' | 'objet' | 'generique';

const cleDe = (noms: string[]) => noms.join('\0');
const memeForme = (g: Genre, cle: string) => typeof g === 'object' && g.forme === cle;

interface Contexte {
  cle: string;
  corps: Action[];
  parametres: string[];
  fonction?: FonctionRI;
}

/** Ce qu'un passage sur tout le programme a vu, sous les hypothèses en cours. */
interface Observations {
  /** Les variables (paramètres et locales) utilisées hors de la liste blanche, par contexte. */
  rejetees: Map<string, Set<string>>;
  /** Chaque appel d'une fonction : le genre de chacun de ses arguments. */
  appels: Map<string, Genre[][]>;
  /** Les genres rendus par chaque fonction. */
  rendus: Map<string, Genre[]>;
  /** Les genres reçus par chaque variable locale (déclaration et « changer x par … »), par contexte. */
  recus: Map<string, Map<string, Genre[]>>;
  /** Pour chaque fiche écrite (par la clé de ses champs) : le genre de chacune de ses valeurs. */
  fiches: Map<string, Genre[][]>;
  /** Les fonctions nommées ailleurs que dans un appel direct (en valeur, en tâche, dans une phrase inconnue). */
  nommees: Set<string>;
}

/** Les fiches à forme fixe d'un programme. */
export function analyserFormes(application: Application, contexte: ContexteFormes): AnalyseFormes {
  const fonctions = new Map(application.fonctions.map((f) => [f.nom, f]));
  const contextes: Contexte[] = application.fonctions.filter((f) => !f.externe).map((f) => ({ cle: f.nom, corps: f.corps, parametres: f.parametres.map((q) => q.nom), fonction: f }));
  if (application.programme) contextes.push({ cle: PROGRAMME, corps: application.programme.corps, parametres: ['arguments'] });
  const eligible = (f: FonctionRI) => !f.externe && !f.suite && !f.attend && !f.calculNatif && !contexte.exclue(f);

  // Les hypothèses de départ : les types que la RI a déduits (fiche avec ses champs, dans l'ordre).
  const cleType = (t: { genre: string; champs?: { nom: string }[] }) => (t.genre === 'fiche' && t.champs?.length ? cleDe(t.champs.map((c) => c.nom)) : undefined);
  /** La forme de chaque clé (les noms des champs) ; undefined : ses champs ne sont pas encore connus. */
  const formes = new Map<string, { sorte: SorteChamp; forme?: string }[] | undefined>();
  const retours = new Map<string, string>();
  const parametres = new Map<string, (string | undefined)[]>();
  const locales = new Map<string, Map<string, string>>();
  for (const c of contextes) locales.set(c.cle, new Map());
  for (const f of application.fonctions) {
    if (!eligible(f)) continue;
    const r = cleType(f.retour);
    if (r) retours.set(f.nom, r);
    parametres.set(f.nom, f.parametres.map((q) => cleType(q.type)));
  }

  const observer = (premier: boolean): Observations => {
    const o: Observations = { rejetees: new Map(), appels: new Map(), rendus: new Map(), recus: new Map(), fiches: new Map(), nommees: new Set() };
    for (const c of contextes) observerContexte(c, o, premier);
    return o;
  };

  const observerContexte = (ctx: Contexte, o: Observations, premier: boolean) => {
    const rejetees = new Set<string>();
    o.rejetees.set(ctx.cle, rejetees);
    const recus = new Map<string, Genre[]>();
    o.recus.set(ctx.cle, recus);
    const f = ctx.fonction;
    const sig = f ? contexte.signature(f.nom) : undefined;
    // Les variables de forme de ce contexte : ses paramètres, puis ses locales.
    const deForme = new Map<string, string>();
    if (f) (parametres.get(f.nom) ?? []).forEach((k, i) => k !== undefined && deForme.set(f.parametres[i]!.nom, k));
    for (const [x, k] of locales.get(ctx.cle)!) deForme.set(x, k);
    const retour = f ? retours.get(f.nom) : undefined;
    // Les noms de variables du contexte : un nom de fonction qui n'en est pas un désigne la fonction (en valeur).
    const variables = new Set<string>(ctx.parametres);
    const compteurs = new Set<string>();
    const facultatives = new Set<string>();
    const changees = new Set<string>();
    parcourir(ctx.corps, (a) => {
      if (a.type === 'locale') {
        variables.add(a.nom);
        if (a.valeur.type === 'rien') facultatives.add(a.nom);
      } else if (a.type === 'repetition') {
        variables.add(a.variable);
        if (a.liste.type === 'intervalle' && !a.canal && !a.suite) compteurs.add(a.variable);
        else changees.add(a.variable);
      } else if (a.type === 'essayer') variables.add('raison');
      else if (a.type === 'affectation') changees.add(a.nom);
    });
    // Un compteur de « pour chaque i de 1 a n » est un nombre, s'il n'est rien d'autre dans la fonction.
    for (const x of compteurs) if (changees.has(x) || [...ctx.parametres].includes(x)) compteurs.delete(x);
    parcourir(ctx.corps, (a) => {
      if (a.type === 'locale') compteurs.delete(a.nom);
    });

    const rejeter = (x: string) => {
      if (deForme.has(x)) rejetees.add(x);
    };
    const formeDe = (cle: string) => formes.get(cle);
    const champ = (cle: string, nom: string) => {
      const sortes = formeDe(cle);
      const i = cle.split('\0').indexOf(nom);
      return sortes && i >= 0 ? sortes[i] : undefined;
    };
    /** La forme d'un lieu (une variable de forme, ou un champ de forme lu sur un lieu). */
    const lieu = (v: Valeur): string | undefined => {
      if (v.type === 'variable') return deForme.get(v.nom);
      if (v.type === 'champDonnee') {
        if (v.objet.type === 'variable' && facultatives.has(v.objet.nom)) return undefined;
        const k = lieu(v.objet);
        const c = k === undefined ? undefined : champ(k, v.champ);
        return c?.sorte === 'forme' ? c.forme : undefined;
      }
      return undefined;
    };
    const racine = (v: Valeur): string | undefined => (v.type === 'variable' ? v.nom : v.type === 'champDonnee' ? racine(v.objet) : undefined);
    const genre = (v: Valeur): Genre => {
      switch (v.type) {
        case 'rien':
          return 'rien';
        case 'nombre':
          return Number.isFinite(v.valeur) ? 'n' : undefined;
        case 'booleen':
        case 'test':
          return 'b';
        case 'fiche': {
          const k = cleDe(v.champs.map((c) => c.nom));
          return formes.has(k) ? { forme: k } : undefined;
        }
        case 'appel': {
          if (v.valeur || !fonctions.has(v.nom)) return undefined;
          const k = retours.get(v.nom);
          if (k !== undefined) return { forme: k };
          return contexte.signature(v.nom)?.retour;
        }
        case 'variable': {
          const k = deForme.get(v.nom);
          if (k !== undefined) return { forme: k };
          const i = f ? f.parametres.findIndex((q) => q.nom === v.nom) : -1;
          if (i >= 0 && !changees.has(v.nom)) return sig?.params[i];
          return compteurs.has(v.nom) ? 'n' : undefined;
        }
        case 'champDonnee': {
          if (v.objet.type === 'variable' && facultatives.has(v.objet.nom)) return undefined;
          const k = lieu(v.objet);
          const c = k === undefined ? undefined : champ(k, v.champ);
          if (!c) return undefined;
          return c.sorte === 'forme' ? { forme: c.forme! } : c.sorte;
        }
        case 'calcul':
          return genre(v.gauche) === 'n' && genre(v.droite) === 'n' ? 'n' : undefined;
        default:
          return undefined;
      }
    };

    // Une valeur à une place : `position` dit ce qui y est permis à une valeur de forme.
    const valeur = (v: Valeur, position: Position): void => {
      const lieuPermis = (k: string) => position === 'test' || position === 'objet' || (typeof position === 'object' && position.forme === k);
      switch (v.type) {
        case 'rien':
        case 'nombre':
        case 'booleen':
          return;
        case 'variable': {
          const k = deForme.get(v.nom);
          if (k !== undefined && !lieuPermis(k)) rejeter(v.nom);
          if (!variables.has(v.nom) && fonctions.has(v.nom)) o.nommees.add(v.nom);
          return;
        }
        case 'champDonnee': {
          const facultative = v.objet.type === 'variable' && facultatives.has(v.objet.nom);
          const k = facultative ? undefined : lieu(v.objet);
          if (k === undefined) {
            if (facultative) rejeter(v.objet.type === 'variable' ? v.objet.nom : '');
            return valeur(v.objet, 'generique');
          }
          const c = champ(k, v.champ);
          if (!c) {
            const r = racine(v.objet);
            if (r) rejeter(r);
          } else if (c.sorte === 'forme' && !lieuPermis(c.forme!)) {
            const r = racine(v.objet);
            if (r) rejeter(r);
          }
          return valeur(v.objet, 'objet');
        }
        case 'appel': {
          if (v.valeur || !fonctions.has(v.nom)) {
            if (deForme.has(v.nom)) rejeter(v.nom);
            if (fonctions.has(v.nom) && !variables.has(v.nom)) o.nommees.add(v.nom);
            for (const a of v.arguments) valeur(a, 'generique');
            return;
          }
          const liste = o.appels.get(v.nom) ?? [];
          liste.push(v.arguments.map(genre));
          o.appels.set(v.nom, liste);
          const ks = parametres.get(v.nom);
          v.arguments.forEach((a, i) => {
            const k = ks?.[i];
            valeur(a, k !== undefined ? { forme: k } : 'generique');
          });
          return;
        }
        case 'fiche': {
          const k = cleDe(v.champs.map((c) => c.nom));
          if (premier || formes.has(k)) {
            const liste = o.fiches.get(k) ?? [];
            liste.push(v.champs.map((c) => genre(c.valeur)));
            o.fiches.set(k, liste);
          }
          const sortes = typeof position === 'object' && position.forme === k ? formeDe(k) : undefined;
          v.champs.forEach((c, i) => {
            const s = sortes?.[i];
            valeur(c.valeur, s?.sorte === 'forme' ? { forme: s.forme! } : 'generique');
          });
          return;
        }
        case 'texte':
          for (const q of v.parties) {
            if ('texte' in q) continue;
            if (q.expression) valeur(q.expression, 'generique');
            else {
              const premier = q.variable.split('.')[0]!;
              rejeter(premier);
              if (!variables.has(premier) && fonctions.has(premier)) o.nommees.add(premier);
            }
          }
          return;
        case 'liste':
          for (const e of v.elements) valeur(e, 'generique');
          return;
        case 'calcul':
          valeur(v.gauche, 'generique');
          valeur(v.droite, 'generique');
          return;
        case 'compte':
          return valeur(v.liste, 'generique');
        case 'element':
          valeur(v.position, 'generique');
          valeur(v.liste, 'generique');
          return;
        case 'operationNombre':
          valeur(v.valeur, 'generique');
          if (v.diviseur) valeur(v.diviseur, 'generique');
          return;
        case 'arrondi':
          return valeur(v.valeur, 'generique');
        case 'generaliste':
          for (const a of v.arguments) valeur(a, 'generique');
          return;
        case 'test':
          return test(v.test);
        default:
          return profond(v);
      }
    };
    const test = (t: Test): void => {
      if (estCombine(t)) {
        test(t.gauche);
        test(t.droite);
        return;
      }
      if (t.operateur === 'rien' || ((t.operateur === 'egal' || t.operateur === 'different') && t.droite?.type === 'rien')) return valeur(t.gauche, 'test');
      valeur(t.gauche, 'generique');
      if (t.droite) valeur(t.droite, 'generique');
    };
    // Ce que l'analyse ne lit pas en détail : chaque nom qu'il contient rejette la variable, ou la fonction, de ce nom.
    const profond = (x: unknown): void => {
      if (typeof x === 'string') {
        for (const nom of deForme.keys()) if (x === nom || x.startsWith(`${nom}.`)) rejeter(nom);
        if (fonctions.has(x)) o.nommees.add(x);
        return;
      }
      if (Array.isArray(x)) return x.forEach(profond);
      if (x && typeof x === 'object') for (const v of Object.values(x)) profond(v);
    };
    const recu = (x: string, v: Valeur) => {
      const liste = recus.get(x) ?? [];
      liste.push(genre(v));
      recus.set(x, liste);
    };
    const actions = (liste: Action[]): void => {
      for (const a of liste) action(a);
    };
    const action = (a: Action): void => {
      switch (a.type) {
        case 'locale': {
          recu(a.nom, a.valeur);
          if (premier && !ctx.parametres.includes(a.nom) && !locales.get(ctx.cle)!.has(a.nom)) {
            const g = genre(a.valeur);
            const k = typeof g === 'object' ? g.forme : cleType(a.typeValeur);
            if (k !== undefined && formes.has(k)) locales.get(ctx.cle)!.set(a.nom, k);
          }
          const k = locales.get(ctx.cle)!.get(a.nom);
          return valeur(a.valeur, k !== undefined && deForme.get(a.nom) === k ? { forme: k } : 'generique');
        }
        case 'affectation': {
          if (a.position || a.cle || a.champs?.length) {
            rejeter(a.nom);
            if (a.position) valeur(a.position, 'generique');
            if (a.cle) valeur(a.cle, 'generique');
            return valeur(a.valeur, 'generique');
          }
          if (ctx.parametres.includes(a.nom)) rejeter(a.nom);
          recu(a.nom, a.valeur);
          if (premier && !ctx.parametres.includes(a.nom) && !locales.get(ctx.cle)!.has(a.nom)) {
            const g = genre(a.valeur);
            if (typeof g === 'object') locales.get(ctx.cle)!.set(a.nom, g.forme);
          }
          const k = locales.get(ctx.cle)!.get(a.nom);
          return valeur(a.valeur, k !== undefined && deForme.get(a.nom) === k ? { forme: k } : 'generique');
        }
        case 'rendre': {
          if (f) {
            const liste = o.rendus.get(f.nom) ?? [];
            liste.push(genre(a.valeur));
            o.rendus.set(f.nom, liste);
          }
          return valeur(a.valeur, retour !== undefined ? { forme: retour } : 'generique');
        }
        case 'si':
          test(a.test);
          actions(a.alors);
          return actions(a.sinon);
        case 'tantQue':
          test(a.test);
          return actions(a.corps);
        case 'repeter':
          valeur(a.fois, 'generique');
          return actions(a.corps);
        case 'repetition':
          rejeter(a.variable);
          if (a.liste.type === 'intervalle') {
            valeur(a.liste.debut, 'generique');
            valeur(a.liste.fin, 'generique');
          } else valeur(a.liste, 'generique');
          return actions(a.corps);
        case 'essayer':
          rejeter('raison');
          actions(a.corps);
          return actions(a.siErreur);
        case 'selon':
          valeur(a.valeur, 'generique');
          for (const c of a.cas) {
            for (const v of c.valeurs) valeur(v, 'generique');
            actions(c.corps);
          }
          return actions(a.sinon);
        case 'message':
          if (a.action || a.duree) return profond(a);
          return valeur(a.texte, 'generique');
        case 'note':
          for (const v of a.valeurs) valeur(v.valeur, 'generique');
          return;
        case 'quitter':
          return valeur(a.code, 'generique');
        case 'refus':
          return valeur(a.message, 'generique');
        case 'arreter':
        case 'passer':
          return;
        case 'ajout':
        case 'retrait':
          rejeter(a.liste);
          return valeur(a.valeur, 'generique');
        default:
          return profond(a);
      }
    };
    actions(ctx.corps);
  };

  // Le premier passage fait l'inventaire (les fiches écrites, les variables qui reçoivent une fiche) ; les suivants
  // retirent ce qui ne tient pas, jusqu'à ce que plus rien ne change.
  // L'inventaire grandit d'un passage à l'autre : une fonction qui rend une variable de forme, un paramètre qui en reçoit…
  const nombreLocales = () => [...locales.values()].reduce((n, m) => n + m.size, 0);
  let inventaire = observer(true);
  // Une variable ajoutée pendant un passage n'est vue (rendue, passée) qu'au passage suivant.
  let localesAjoutees = nombreLocales() > 0;
  for (let tour = 0; tour < 20; tour++) {
    let ajout = localesAjoutees;
    for (const [k] of inventaire.fiches) {
      const noms = k.split('\0');
      if (!formes.has(k) && noms.length <= CHAMPS_MAX && new Set(noms).size === noms.length) {
        formes.set(k, undefined);
        ajout = true;
      }
    }
    for (const [f, genres] of inventaire.rendus) {
      const g = genres.find((x) => typeof x === 'object');
      if (typeof g === 'object' && !retours.has(f) && eligible(fonctions.get(f)!)) {
        retours.set(f, g.forme);
        ajout = true;
      }
    }
    for (const [f, appels] of inventaire.appels) {
      const ks = parametres.get(f);
      ks?.forEach((k, i) => {
        const g = appels.map((a) => a[i]).find((x) => typeof x === 'object');
        if (k === undefined && typeof g === 'object') {
          ks[i] = g.forme;
          ajout = true;
        }
      });
    }
    if (!ajout) break;
    const avant = nombreLocales();
    inventaire = observer(true);
    localesAjoutees = nombreLocales() !== avant;
  }
  for (const [f, k] of [...retours]) if (!formes.has(k)) retours.delete(f);
  for (const ks of parametres.values()) ks.forEach((k, i) => k !== undefined && !formes.has(k) && (ks[i] = undefined));
  for (const m of locales.values()) for (const [x, k] of [...m]) if (!formes.has(k)) m.delete(x);

  /** Les sortes des champs d'une forme : chaque valeur d'un champ a la même (rien va avec une forme). Au départ, les
   * genres encore inconnus (un champ lu, une fiche dans une fiche) sont laissés de côté ; ensuite, ils rejettent. */
  const sortesDe = (k: string, valeurs: Genre[][], depart: boolean): { sorte: SorteChamp; forme?: string }[] | undefined => {
    const noms = k.split('\0');
    const sortes: { sorte: SorteChamp; forme?: string }[] = [];
    for (let i = 0; i < noms.length; i++) {
      const tous = valeurs.map((v) => v[i]).filter((g) => g !== 'rien');
      if (!depart && tous.some((g) => g === undefined)) return undefined;
      const genres = tous.filter((g) => g !== undefined);
      const premier = genres[0];
      if (premier === undefined) sortes.push({ sorte: 'forme', forme: k });
      else if (genres.every((g) => g === 'n')) sortes.push({ sorte: 'n' });
      else if (genres.every((g) => g === 'b')) sortes.push({ sorte: 'b' });
      else if (typeof premier === 'object' && formes.has(premier.forme) && genres.every((g) => memeForme(g, premier.forme))) sortes.push({ sorte: 'forme', forme: premier.forme });
      else return undefined;
    }
    return sortes;
  };
  for (const k of [...formes.keys()]) {
    const sortes = sortesDe(k, inventaire.fiches.get(k) ?? [], true);
    if (sortes) formes.set(k, sortes);
    else formes.delete(k);
  }

  for (let tour = 0; ; tour++) {
    if (tour > 100) return AUCUNE_FORME;
    const o = observer(false);
    let change = false;
    for (const [k, avant] of [...formes]) {
      const sortes = sortesDe(k, o.fiches.get(k) ?? [], false);
      if (!sortes) {
        formes.delete(k);
        change = true;
      } else if (JSON.stringify(sortes) !== JSON.stringify(avant)) {
        formes.set(k, sortes);
        change = true;
      }
    }
    // Une sorte qui renvoie à une forme retirée retire aussi celle-ci.
    for (let encore = true; encore;) {
      encore = false;
      for (const [k, sortes] of formes) {
        if (sortes?.some((s) => s.sorte === 'forme' && !formes.has(s.forme!))) {
          formes.delete(k);
          encore = change = true;
        }
      }
    }
    for (const [f, k] of [...retours]) {
      const rendus = o.rendus.get(f) ?? [];
      const fonction = fonctions.get(f)!;
      if (!formes.has(k) || o.nommees.has(f) || !eligible(fonction) || !rendus.some((g) => memeForme(g, k)) || rendus.some((g) => g !== 'rien' && !memeForme(g, k))) {
        retours.delete(f);
        change = true;
      }
    }
    for (const [f, ks] of parametres) {
      const fonction = fonctions.get(f)!;
      ks.forEach((k, i) => {
        if (k === undefined) return;
        const nom = fonction.parametres[i]!.nom;
        const appels = o.appels.get(f) ?? [];
        const recus = o.recus.get(f)!;
        if (!formes.has(k) || o.nommees.has(f) || o.rejetees.get(f)!.has(nom) || recus.has(nom) || appels.some((a) => i < a.length && a[i] !== 'rien' && !memeForme(a[i], k))) {
          ks[i] = undefined;
          change = true;
        }
      });
    }
    for (const c of contextes) {
      const m = locales.get(c.cle)!;
      for (const [x, k] of [...m]) {
        const recus = o.recus.get(c.cle)!.get(x) ?? [];
        if (!formes.has(k) || c.parametres.includes(x) || o.rejetees.get(c.cle)!.has(x) || !recus.some((g) => memeForme(g, k)) || recus.some((g) => g !== 'rien' && !memeForme(g, k))) {
          m.delete(x);
          change = true;
        }
      }
    }
    if (!change) break;
  }

  // Les formes gardées, numérotées dans l'ordre où le programme les écrit.
  const numeros = new Map<string, number>();
  for (const k of formes.keys()) numeros.set(k, numeros.size + 1);
  const liste: Forme[] = [...formes].map(([k, sortes]) => ({
    numero: numeros.get(k)!,
    champs: k.split('\0').map((nom, i) => {
      const s = sortes![i]!;
      return s.sorte === 'forme' ? { nom, sorte: s.sorte, forme: numeros.get(s.forme!)! } : { nom, sorte: s.sorte };
    }),
  }));
  const resultat: AnalyseFormes = {
    formes: liste,
    formeDeFiche: (noms) => {
      const n = numeros.get(cleDe(noms));
      return n === undefined ? undefined : liste[n - 1];
    },
    retours: new Map([...retours].map(([f, k]) => [f, numeros.get(k)!])),
    parametres: new Map([...parametres].map(([f, ks]) => [f, ks.map((k) => (k === undefined ? undefined : numeros.get(k)))])),
    locales: new Map([...locales].map(([c, m]) => [c, new Map([...m].map(([x, k]) => [x, numeros.get(k)!]))])),
    sansErreur: new Set(),
  };
  for (const f of fonctionsSansErreur(application, resultat, contexte)) resultat.sansErreur.add(f);
  return resultat;
}

/** Chaque action, et celles de ses blocs connus (les autres sont lues par le parcours prudent). */
function parcourir(actions: Action[], faire: (a: Action) => void): void {
  for (const a of actions) {
    faire(a);
    if (a.type === 'si') {
      parcourir(a.alors, faire);
      parcourir(a.sinon, faire);
    } else if (a.type === 'tantQue' || a.type === 'repeter' || a.type === 'repetition') parcourir(a.corps, faire);
    else if (a.type === 'essayer') {
      parcourir(a.corps, faire);
      parcourir(a.siErreur, faire);
    } else if (a.type === 'selon') {
      for (const c of a.cas) parcourir(c.corps, faire);
      parcourir(a.sinon, faire);
    }
  }
}

/**
 * Les fonctions qui ne lèvent jamais d'erreur (point fixe, comme la voie rapide des entiers) : rien d'autre que des
 * « si » sur des nombres ou sur « est rien » d'un paramètre, et des « rendre » de nombres, de fiches et d'appels à
 * d'autres fonctions sans erreur. Une fiche de forme créée avant un tel appel n'a pas à passer par la zone.
 */
function fonctionsSansErreur(application: Application, a: AnalyseFormes, contexte: ContexteFormes): Set<string> {
  const parNom = new Map(application.fonctions.map((f) => [f.nom, f]));
  const simple = (t: { genre: string; entier?: boolean; bornes?: unknown }) => !(t.genre === 'nombre' && (t.entier || t.bornes));
  const candidates = new Set(application.fonctions.filter((f) => !f.externe && !f.suite && !f.attend && !f.calculNatif && simple(f.retour) && f.parametres.every((q) => simple(q.type))).map((f) => f.nom));
  for (let change = true; change;) {
    change = false;
    for (const nom of [...candidates]) {
      const f = parNom.get(nom)!;
      const sig = contexte.signature(nom);
      const formes = a.parametres.get(nom) ?? [];
      const nombre = (v: Valeur): boolean => {
        if (v.type === 'nombre') return Number.isFinite(v.valeur);
        if (v.type === 'variable') return f.parametres.some((q, i) => q.nom === v.nom && sig?.params[i] === 'n');
        if (v.type === 'calcul') return v.operateur !== '/' && nombre(v.gauche) && nombre(v.droite);
        if (v.type === 'appel') return !v.valeur && candidates.has(v.nom) && contexte.signature(v.nom)?.retour === 'n' && v.arguments.every(sure);
        return false;
      };
      const sure = (v: Valeur): boolean => {
        switch (v.type) {
          case 'rien':
          case 'booleen':
            return true;
          case 'nombre':
          case 'calcul':
            return nombre(v);
          case 'variable':
            return f.parametres.some((q) => q.nom === v.nom);
          case 'fiche':
            return v.champs.every((c) => sure(c.valeur));
          case 'appel':
            return !v.valeur && candidates.has(v.nom) && v.arguments.every(sure);
          default:
            return false;
        }
      };
      const test = (t: Test): boolean => {
        if (estCombine(t)) return test(t.gauche) && test(t.droite);
        if (t.operateur === 'rien' || ((t.operateur === 'egal' || t.operateur === 'different') && t.droite?.type === 'rien')) {
          return t.gauche.type === 'variable' && f.parametres.some((q, i) => q.nom === (t.gauche as { nom: string }).nom && formes[i] !== undefined);
        }
        return ['egal', 'different', 'inferieur', 'superieur', 'inferieurOuEgal', 'superieurOuEgal'].includes(t.operateur) && t.droite !== undefined && nombre(t.gauche) && nombre(t.droite);
      };
      const actions = (liste: Action[]): boolean =>
        liste.every((x) => (x.type === 'rendre' ? sure(x.valeur) : x.type === 'si' ? test(x.test) && actions(x.alors) && actions(x.sinon) : false));
      if (!actions(f.corps)) {
        candidates.delete(nom);
        change = true;
      }
    }
  }
  return candidates;
}
