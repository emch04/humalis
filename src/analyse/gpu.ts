/**
 * L'analyse du calcul sur la carte graphique (plan 2026-12-01-jeux-et-gpu) :
 *
 * - `normaliserCarteGraphique` remonte « sur la carte graphique », que le parser a posé sur la dernière
 *   valeur lue, sur l'opération entière (m fois n, transformer … avec f, somme de …), et marque la boucle ;
 * - `verifierNoyau` vérifie qu'une boucle ou une fonction ne fait que ce que la carte sait faire : des
 *   nombres, des booléens, des listes de nombres lues par position, des « si », des boucles bornées, les
 *   fonctions de calcul ; elle n'écrit que dans la case de son tour ;
 * - `NOYAUX` garde, pour chaque boucle, ce qu'elle lit et écrit : la représentation intermédiaire s'en sert.
 *
 * La carte calcule en précision simple (7 chiffres environ) : sans carte, la même boucle tourne sur le
 * processeur, en précision simple aussi.
 */
import type { Boucle, Expression, Instruction, Programme, Test } from '../parser/ast.js';
import type { SurCarteGraphique } from '../parser/ast-gpu.js';
import { remonterCarteGraphique } from '../parser/jeux.js';
import type { Hote } from './interactions.js';
import { type TypeValeur, estConnu, decrireType, decrireListe } from './types.js';

/** Ce qu'une boucle sur la carte graphique lit et écrit. */
export interface InfoNoyau {
  /** Les listes de nombres lues ou écrites, venues d'avant la boucle. */
  listes: { nom: string; ecrite: boolean }[];
  /** Les nombres et booléens lus, venus d'avant la boucle. */
  scalaires: { nom: string; genre: 'nombre' | 'booleen' }[];
  /** Les fonctions du fichier appelées, directement ou non. */
  fonctions: string[];
}

export const NOYAUX = new WeakMap<Boucle | SurCarteGraphique, InfoNoyau>();

/** Le début des refus d'un noyau : chaque `refuser` y ajoute sa raison. */
const PREFIXE_NOYAU = 'sur la carte graphique, on calcule avec des nombres, des listes de nombres lues par position, des « si » et des boucles bornées : ';

/** Les fonctions de calcul que la carte connaît. */
const OPERATIONS = new Set(['puissance', 'valeurAbsolue', 'arrondiInferieur', 'arrondiSuperieur', 'sinus', 'cosinus', 'tangente', 'pi', 'exponentielle', 'logarithme']);

// ─── Remonter « sur la carte graphique » ──────────────────────────────────

/** À faire une fois, avant l'analyse : chaque « sur la carte graphique » enveloppe son opération entière. */
export function normaliserCarteGraphique(programme: Programme): void {
  remonterCarteGraphique(programme);
}

/** Vrai si l'opération enveloppée est l'une des trois que la carte sait faire. */
export function operationCarteGraphique(sur: SurCarteGraphique): 'somme' | 'transformer' | 'produitMatrices' | undefined {
  const v = sur.valeur;
  if (v.type === 'Agregat' && v.operation === 'somme') return 'somme';
  if (v.type === 'ListeAvecFonction' && v.operation === 'transformer') return 'transformer';
  if (v.type === 'OperationGeneraliste' && v.operation === 'produitMatrices') return 'produitMatrices';
  return undefined;
}

// ─── Vérifier un noyau ────────────────────────────────────────────────────

/** Ce que l'analyse prête à la vérification d'un noyau. */
export interface HoteNoyau extends Hote {
  /** Le corps d'une fonction du fichier, ses paramètres et ce qu'elle rend (undefined : elle n'existe pas). */
  fonction(nom: string): { parametres: string[]; corps: Instruction[] } | undefined;
}

class Verification {
  private readonly locales: Set<string>[] = [];
  readonly listes = new Map<string, boolean>();
  readonly scalaires = new Map<string, 'nombre' | 'booleen'>();
  readonly fonctions = new Set<string>();
  private readonly pile: string[] = [];
  private profondeur = 0;
  private signale = false;

  /** Vrai si une erreur a déjà été dite pour ce noyau. */
  get aSignale(): boolean {
    return this.signale;
  }

  constructor(
    private readonly hote: HoteNoyau,
    private variable: string | undefined,
  ) {}

  /** Les paramètres d'une fonction écrite sur place (« (x donne x * 2) »). */
  ouvrir(noms: string[]): void {
    this.locales.push(new Set(noms));
  }

  private refuser(quoi: string, ligne: number): void {
    if (this.signale) return;
    this.signale = true;
    this.hote.erreur(PREFIXE_NOYAU + quoi, ligne);
  }

  private estLocale(nom: string): boolean {
    return nom === this.variable || this.locales.some((p) => p.has(nom));
  }

  private declarer(nom: string): void {
    this.locales[this.locales.length - 1]!.add(nom);
  }

  bloc(instructions: Instruction[]): void {
    this.locales.push(new Set());
    for (const i of instructions) this.instruction(i);
    this.locales.pop();
  }

  private instruction(i: Instruction): void {
    switch (i.type) {
      case 'Variable':
        this.expression(i.valeur);
        this.declarer(i.nom);
        return;
      case 'Affectation': {
        if (i.champs?.length || i.cle) return this.refuser(`« changer ${i.nom}.… » ne s'y écrit pas (pas de fiche ni de dictionnaire).`, i.ligne);
        if (i.position) {
          // « changer element i de sortie par … » : la case du tour seulement.
          if (this.estLocale(i.nom) && i.nom !== this.variable) return this.refuser(`une liste ne se crée pas dans la boucle : déclarez « ${i.nom} » avant, avec sa longueur (liste de n fois 0).`, i.ligne);
          if (this.variable === undefined || i.position.type !== 'Reference' || i.position.nom !== this.variable) {
            this.hote.erreur(`une boucle sur la carte graphique n'écrit que dans la case de son tour : changer element ${this.variable ?? 'i'} de ${i.nom} par …`, i.ligne);
            this.signale = true;
            return;
          }
          this.liste(i.nom, true, i.ligne);
          this.expression(i.valeur);
          return;
        }
        if (!this.estLocale(i.nom) || i.nom === this.variable) {
          this.hote.erreur(`« changer ${i.nom} » : une boucle sur la carte graphique ne change pas une variable d'avant la boucle (ses tours vont en même temps). Écrivez dans la case du tour d'une liste, ou faites une somme avec « somme de … sur la carte graphique ».`, i.ligne);
          this.signale = true;
          return;
        }
        this.expression(i.valeur);
        return;
      }
      case 'Condition':
        this.test(i.test);
        this.bloc(i.alors);
        this.bloc(i.sinon);
        return;
      case 'Boucle':
        if (i.liste.type !== 'Intervalle') return this.refuser('une boucle dans la boucle va « de … a … » (pour chaque k de 1 a 3 :).', i.ligne);
        if (i.carteGraphique) return this.refuser('une boucle sur la carte graphique ne se place pas dans une autre.', i.ligne);
        this.expression(i.liste.debut);
        this.expression(i.liste.fin);
        this.locales.push(new Set([i.variable]));
        this.profondeur++;
        this.bloc(i.corps);
        this.profondeur--;
        this.locales.pop();
        return;
      case 'Repeter':
        this.expression(i.fois);
        this.profondeur++;
        this.bloc(i.corps);
        this.profondeur--;
        return;
      case 'Arreter':
        // Les tours vont en même temps : « arreter » n'arrête qu'une boucle dans le tour.
        if (this.profondeur === 0 && this.variable !== undefined) return this.refuser('« arreter » ne s’écrit pas au premier niveau : les tours vont en même temps. « passer au suivant » finit le tour.', i.ligne);
        return;
      case 'PasserAuSuivant':
        return;
      case 'Rendre':
        if (this.variable !== undefined) return this.refuser('« rendre » ne s’écrit pas dans la boucle.', i.ligne);
        if (i.valeur) this.expression(i.valeur);
        return;
      default:
        return this.refuser(`« ${decrireInstruction(i)} » s'écrit hors de la boucle.`, i.ligne);
    }
  }

  private liste(nom: string, ecrite: boolean, ligne: number): void {
    if (this.estLocale(nom)) return this.refuser(`« ${nom} » est un nombre de la boucle, pas une liste.`, ligne);
    const type = this.hote.typeDe({ type: 'Reference', nom, ligne });
    if (estConnu(type) && !(type.genre === 'liste' && (!estConnu(type.de) || type.de.genre === 'nombre'))) {
      this.hote.erreur(`sur la carte graphique, une liste est une liste de nombres ; « ${nom} » est ${decrireType(type)}.`, ligne);
      this.signale = true;
      return;
    }
    this.listes.set(nom, (this.listes.get(nom) ?? false) || ecrite);
  }

  test(t: Test): void {
    if (t.type === 'Combinaison') {
      this.test(t.gauche);
      this.test(t.droite);
      return;
    }
    if (!['egal', 'different', 'inferieur', 'superieur', 'inferieurOuEgal', 'superieurOuEgal', 'vrai', 'faux'].includes(t.operateur)) {
      return this.refuser(`la comparaison « ${t.operateur} » ne compare pas des nombres.`, t.ligne);
    }
    this.expression(t.gauche);
    if (t.droite) this.expression(t.droite);
  }

  expression(e: Expression): void {
    switch (e.type) {
      case 'Nombre':
      case 'Mesure':
      case 'Booleen':
        return;
      case 'Reference': {
        if (this.estLocale(e.nom)) return;
        const type = this.hote.typeDe(e);
        if (estConnu(type) && type.genre === 'liste') return this.refuser(`la liste « ${e.nom} » se lit par position : element i de ${e.nom}, ou nombre de ${e.nom}.`, e.ligne);
        if (estConnu(type) && type.genre !== 'nombre' && type.genre !== 'booleen') {
          this.hote.erreur(`sur la carte graphique, on lit des nombres et des booléens ; « ${e.nom} » est ${decrireType(type)}.`, e.ligne);
          this.signale = true;
          return;
        }
        this.scalaires.set(e.nom, estConnu(type) && type.genre === 'booleen' ? 'booleen' : 'nombre');
        return;
      }
      case 'Calcul':
        this.expression(e.gauche);
        this.expression(e.droite);
        return;
      case 'OperationNombre':
        this.expression(e.valeur);
        if (e.diviseur) this.expression(e.diviseur);
        return;
      case 'OperationGeneraliste':
        if (!OPERATIONS.has(e.operation)) return this.refuser(`« ${e.operation} » ne se calcule pas sur la carte.`, e.ligne);
        for (const a of e.arguments) this.expression(a);
        return;
      case 'ElementDe':
        if (e.liste.type !== 'Reference') return this.refuser('« element … de » lit une liste nommée (element i de xs).', e.ligne);
        this.expression(e.position);
        this.liste(e.liste.nom, false, e.ligne);
        // Une liste que la boucle écrit ne se lit qu'à la case du tour : une autre case peut changer en même temps.
        this.lectures.push({ liste: e.liste.nom, aSaCase: e.position.type === 'Reference' && e.position.nom === this.variable, ligne: e.ligne });
        return;
      case 'Compte':
        if (e.liste.type !== 'Reference') return this.refuser('« nombre de » compte une liste nommée.', e.ligne);
        this.liste(e.liste.nom, false, e.ligne);
        return;
      case 'TestValeur':
        this.test(e.test);
        return;
      case 'Appel':
        return this.appel(e.nom, e.arguments, e.ligne);
      default:
        return this.refuser(`cette valeur (${e.type}) ne se calcule pas sur la carte.`, e.ligne);
    }
  }

  readonly lectures: { liste: string; aSaCase: boolean; ligne: number }[] = [];

  /** Une fonction du fichier appelée dans le noyau : elle aussi ne fait que calculer, sans s'appeler elle-même. */
  appel(nom: string, args: Expression[], ligne: number): void {
    for (const a of args) this.expression(a);
    const f = this.hote.fonction(nom);
    if (!f) return this.refuser(`« ${nom} » n'est pas une fonction du fichier.`, ligne);
    if (this.pile.includes(nom)) return this.refuser(`la fonction « ${nom} » s'appelle elle-même : la carte graphique ne sait pas le faire.`, ligne);
    if (this.fonctions.has(nom)) return;
    this.fonctions.add(nom);
    // Le corps de la fonction : ses paramètres sont ses nombres à elle.
    const avant = this.locales.splice(0);
    const variable = this.variable;
    this.variable = undefined;
    this.pile.push(nom);
    this.locales.push(new Set(f.parametres));
    for (const i of f.corps) this.instruction(i);
    this.locales.pop();
    this.pile.pop();
    this.variable = variable;
    this.locales.push(...avant);
  }

  /** La fin : les lectures croisées d'une liste écrite. */
  finir(): void {
    for (const l of this.lectures) {
      if (this.listes.get(l.liste) && !l.aSaCase) {
        this.hote.erreur(`la boucle écrit dans « ${l.liste} » : elle ne la lit qu'à la case de son tour (element ${this.variable} de ${l.liste}). Pour lire les voisines, lisez une autre liste.`, l.ligne);
        return;
      }
    }
  }

  info(): InfoNoyau {
    return {
      listes: [...this.listes].map(([nom, ecrite]) => ({ nom, ecrite })),
      scalaires: [...this.scalaires].map(([nom, genre]) => ({ nom, genre })),
      fonctions: [...this.fonctions],
    };
  }
}

function decrireInstruction(i: Instruction): string {
  const noms: Partial<Record<Instruction['type'], string>> = { Action: 'afficher', Requete: 'envoyer requete', Attente: 'attendre', ModificationListe: 'ajouter ou retirer', Selon: 'selon', TantQue: 'tant que', Element: 'un élément', Evenement: 'un événement' };
  return noms[i.type] ?? i.type;
}

/** « pour chaque i de a a b sur la carte graphique : » : le corps ne fait que ce que la carte sait faire. */
export function verifierBoucleCarteGraphique(hote: HoteNoyau, boucle: Boucle): void {
  const v = new Verification(hote, boucle.variable);
  if (boucle.liste.type !== 'Intervalle') {
    hote.erreur('« sur la carte graphique » va avec une boucle « de … a … » : pour chaque i de 1 a nombre de xs sur la carte graphique :', boucle.ligne);
    return;
  }
  if (boucle.deplacement || boucle.animation) hote.erreur('« avec deplacement » et « avec animation » ne vont pas avec une boucle sur la carte graphique.', boucle.ligne);
  v.expression(boucle.liste.debut);
  v.expression(boucle.liste.fin);
  v.bloc(boucle.corps);
  v.finir();
  const info = v.info();
  if (!v.aSignale && !info.listes.some((l) => l.ecrite)) {
    hote.avertissement(`cette boucle sur la carte graphique n'écrit dans aucune liste : son calcul est perdu. Écrivez changer element ${boucle.variable} de sortie par …`, boucle.ligne);
  }
  NOYAUX.set(boucle, info);
}

/** « transformer xs avec f sur la carte graphique » : f ne fait que calculer ; la liste est une liste de nombres. */
export function verifierCarteGraphique(hote: HoteNoyau, sur: SurCarteGraphique, typeDe: (e: Expression) => TypeValeur): void {
  const operation = operationCarteGraphique(sur);
  if (!operation) {
    hote.erreur('« sur la carte graphique » suit m fois n, transformer … avec f, somme de …, ou la fin d’une boucle « pour chaque i de 1 a n ».', sur.ligne);
    return;
  }
  const v = new Verification(hote, undefined);
  const nombres = (e: Expression, quoi: string) => {
    const t = typeDe(e);
    if (estConnu(t) && !(t.genre === 'liste' && (!estConnu(t.de) || t.de.genre === 'nombre'))) hote.erreur(`${quoi} sur la carte graphique demande une liste de nombres ; ici, ${decrireListe(t)}.`, sur.ligne);
  };
  const valeur = sur.valeur;
  // « somme de … » et « m fois n » : leurs vérifications ordinaires disent déjà ce qui ne va pas.
  if (valeur.type === 'ListeAvecFonction') {
    nombres(valeur.liste, '« transformer … »');
    const f = valeur.fonction;
    if (f.type === 'Reference') v.appel(f.nom, [], sur.ligne);
    // Une fonction écrite sur place ; son nombre de valeurs reçues est déjà vérifié par « transformer ».
    else if (f.type === 'FonctionAnonyme') {
      v.ouvrir(f.parametres.map((p) => p.nom));
      v.expression(f.corps);
    }
  }
  NOYAUX.set(sur, v.info());
}
