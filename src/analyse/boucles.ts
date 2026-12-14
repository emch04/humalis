import type { Affectation, Boucle, Expression, Instruction, ModificationListe } from '../parser/ast.js';

/**
 * « pour chaque auto dans trafic : changer auto.z par … » : la fiche change dans la liste (src/ri/boucles.ts).
 * Ici, ce qui ne peut pas marcher : une liste qui n'est gardée nulle part, ou qui change de forme pendant la boucle.
 */
export interface HoteBoucles {
  erreur(message: string, ligne: number): void;
  /** Vérifie un changement de la liste comme s'il était écrit : un calcul ou les données d'un fichier le refusent. */
  changement(affectation: Affectation): void;
}

type Changement = Affectation | ModificationListe;

const nomChange = (i: Changement) => (i.type === 'Affectation' ? i.nom : i.liste);
const estChangement = (i: Instruction): i is Changement => i.type === 'Affectation' || i.type === 'ModificationListe';

/** Les suites d'instructions contenues dans une instruction (« si », « selon », une boucle…). */
function blocsDe(instruction: Instruction): Instruction[][] {
  const blocs: Instruction[][] = [];
  const estBloc = (v: unknown): v is Instruction[] => Array.isArray(v) && v.length > 0 && v.every((x) => typeof (x as { type?: unknown } | null)?.type === 'string' && typeof (x as { ligne?: unknown }).ligne === 'number');
  for (const [cle, v] of Object.entries(instruction)) {
    if (['corps', 'alors', 'sinon', 'siErreur', 'suite'].includes(cle) && estBloc(v)) blocs.push(v);
    if (cle === 'cas' && Array.isArray(v)) for (const c of v as { corps?: unknown }[]) if (estBloc(c.corps)) blocs.push(c.corps);
  }
  return blocs;
}

/** La variable d'où vient une liste (« jeu.balles dont … » : jeu), et le chemin dans sa fiche. */
export function racineDe(liste: Expression, avecFiltre = true): { nom: string; champs: string[] } | undefined {
  if (liste.type === 'Filtre' && avecFiltre) return racineDe(liste.liste, false);
  const champs: string[] = [];
  let e = liste;
  while (e.type === 'AccesChamp') {
    champs.unshift(e.champ);
    e = e.objet;
  }
  return e.type === 'Reference' ? { nom: e.nom, champs } : undefined;
}

/** Le premier changement de cette variable dans ces instructions ; une variable de même nom déclarée dedans la cache. */
export function premierChangement(instructions: Instruction[], nom: string): Changement | undefined {
  for (const i of instructions) {
    if (i.type === 'Variable' && i.nom === nom) return undefined;
    if (estChangement(i) && nomChange(i) === nom) return i;
    if (i.type === 'Boucle' && i.variable === nom) continue;
    // Une boucle sur une liste de la fiche, qui change ses éléments, change la fiche.
    if (i.type === 'Boucle' && racineDe(i.liste)?.nom === nom) {
      const dedans = premierChangement(i.corps, i.variable);
      if (dedans) return dedans;
    }
    for (const bloc of blocsDe(i)) {
      const trouve = premierChangement(bloc, nom);
      if (trouve) return trouve;
    }
  }
  return undefined;
}

/** La même racine pour les lignes d'une page : triées, filtrées ou calculées, elles viennent toujours d'une liste. */
function racineDeLaVue(liste: Expression, definition: (nom: string) => Expression | undefined, profondeur = 0): ReturnType<typeof racineDe> {
  if (profondeur > 20) return undefined;
  if (liste.type === 'Filtre' || liste.type === 'Tri' || liste.type === 'Premiers' || (liste.type === 'ListeAvecFonction' && (liste.operation === 'trier' || liste.operation === 'filtrer'))) {
    return racineDeLaVue(liste.liste, definition, profondeur + 1);
  }
  const calcul = liste.type === 'Reference' ? definition(liste.nom) : undefined;
  return calcul ? racineDeLaVue(calcul, definition, profondeur + 1) : racineDe(liste, false);
}

/** `dansLaVue` : la boucle affiche des lignes, et ce sont leurs événements qui changent une fiche. */
export function verifierBoucleQuiChange(hote: HoteBoucles, boucle: Boucle, dansLaVue?: { definition(nom: string): Expression | undefined }): void {
  const element = boucle.variable;
  const changement = premierChangement(boucle.corps, element);
  if (!changement) return;

  const place = dansLaVue ? racineDeLaVue(boucle.liste, (nom) => dansLaVue.definition(nom)) : racineDe(boucle.liste);
  // Le compteur d'une boucle peut changer : le tour suivant repart de là (src/ri/boucles.ts).
  if (!dansLaVue && boucle.liste.type === 'Intervalle') return;
  if (!place) {
    hote.erreur(`« ${element} » ne peut pas changer ici : cette boucle parcourt une liste calculée, qui n'est gardée nulle part. Gardez-la d'abord (variable ma_liste = …), puis écrivez « pour chaque ${element} dans ma_liste : ».`, changement.ligne);
    return;
  }
  const { ligne } = changement;
  const lu: Expression = { type: 'Reference', nom: element, ligne };
  hote.changement(
    place.champs.length > 0
      ? { type: 'Affectation', nom: place.nom, champs: place.champs, valeur: place.champs.reduce<Expression>((objet, champ) => ({ type: 'AccesChamp', objet, champ, ligne }), { type: 'Reference', nom: place.nom, ligne }), ligne }
      : { type: 'Affectation', nom: place.nom, position: { type: 'Nombre', valeur: 1, ligne } as Expression, valeur: lu, ligne },
  );

  // Un événement se passe après l'affichage : il peut aussi remplacer la liste, ou en retirer d'autres fiches.
  if (dansLaVue) return;

  const liste = [place.nom, ...place.champs].join('.');
  const verifier = (instructions: Instruction[]): void => {
    for (const [rang, i] of instructions.entries()) {
      if (i.type === 'Variable' && i.nom === place.nom) return;
      if (i.type === 'ModificationListe' && i.operation === 'retirer' && i.liste === place.nom && place.champs.length === 0) {
        if (i.valeur.type !== 'Reference' || i.valeur.nom !== element) {
          hote.erreur(`cette boucle change les fiches de « ${liste} » : elle peut en retirer celle du tour (retirer ${element} de ${liste}), pas une autre. Retirez les autres dans une boucle à part.`, i.ligne);
        }
      }
      if (i.type === 'Affectation' && i.nom === place.nom && !i.position && !i.cle && (i.champs ?? []).every((c, n) => place.champs[n] === c)) {
        // « changer trafic par [] » puis « arreter » : la boucle finit là.
        const suivante = instructions[rang + 1]?.type;
        if (suivante !== 'Arreter' && suivante !== 'Rendre') {
          hote.erreur(`cette boucle change les fiches de « ${liste} » : on ne remplace pas la liste en même temps. Écrivez « changer ${liste} par … » après la boucle, ou juste avant « arreter ».`, i.ligne);
        }
      }
      if (i.type === 'Boucle' && i.variable === place.nom) continue;
      blocsDe(i).forEach(verifier);
    }
  };
  verifier(boucle.corps);
}
