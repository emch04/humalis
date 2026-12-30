import { sousActions } from './actions.js';
import type { Action, Gestionnaire, NoeudVue, TestSimple, TypeValeur, Valeur } from './types.js';

/**
 * « pour chaque auto dans trafic : changer auto.z par … » : la fiche change dans la liste.
 *
 * La boucle passe alors par la position : à chaque tour, la variable reçoit l'élément, et chaque changement le remet à
 * sa place. C'est le programme qu'on écrirait à la main, avec les actions que toutes les cibles connaissent déjà :
 *
 *     pour chaque rang de 1 a nombre de trafic :
 *         variable auto = element rang de trafic
 *         changer auto.z par auto.z + 1
 *         changer element rang de trafic par auto
 *
 * Une boucle qui ne change pas sa variable reste telle quelle. Celle qui change son compteur : `compteurQuiChange`.
 */

type Repetition = Extract<Action, { type: 'repetition' }>;

/** Un nombre ordinaire, comme la variable de « pour chaque i de 1 a n ». */
const NOMBRE: TypeValeur = { genre: 'nombre' };
const variable = (nom: string): Valeur => ({ type: 'variable', nom });
const nombre = (valeur: number): Valeur => ({ type: 'nombre', valeur });
const compte = (liste: string): Valeur => ({ type: 'compte', liste: variable(liste) });

/** La variable que cette action change elle-même (pas celles de ses blocs). */
function changee(a: Action): string | undefined {
  switch (a.type) {
    case 'affectation':
    case 'xml':
      return a.nom;
    case 'ajout':
    case 'retrait':
      return a.liste;
    case 'fichier':
    case 'archive':
      return a.variable;
    default:
      return undefined;
  }
}

/** Une boucle intérieure de même nom a sa variable à elle. */
const cache = (a: Action, nom: string) => a.type === 'repetition' && a.variable === nom;

function change(actions: Action[], nom: string): boolean {
  for (const a of actions) {
    if (a.type === 'locale' && a.nom === nom) return false;
    if (changee(a) === nom) return true;
    if (!cache(a, nom) && sousActions(a).some((bloc) => change(bloc, nom))) return true;
  }
  return false;
}

/** La liste parcourue, quand elle a une place où changer : une variable, ou un champ d'une fiche ; `test` pour « … dont … ». */
function placeDe(liste: Valeur): { nom: string; champs: string[]; filtre?: Extract<Valeur, { type: 'filtre' }> } | undefined {
  if (liste.type === 'filtre') {
    const place = placeDe(liste.liste);
    return place && !place.filtre ? { ...place, filtre: liste } : undefined;
  }
  const champs: string[] = [];
  let v: Valeur = liste as Valeur;
  while (v.type === 'champDonnee') {
    champs.unshift(v.champ);
    v = v.objet;
  }
  return v.type === 'variable' ? { nom: v.nom, champs } : undefined;
}

/** Réécrit la boucle si elle change sa variable ; `numero` rend les noms ajoutés uniques dans la page ou la fonction. */
export function changerDansLaListe(boucle: Repetition, typeListe: TypeValeur, numero: () => number): Action[] {
  if (boucle.canal || boucle.suite || !change(boucle.corps, boucle.variable)) return [boucle];
  if (boucle.liste.type === 'intervalle') return compteurQuiChange(boucle, boucle.liste, numero);
  const place = placeDe(boucle.liste);
  if (!place) return [boucle];

  const element = boucle.variable;
  const n = numero();
  const nomme = (role: string) => `${role}_de_${element}_${n}`;
  const avant: Action[] = [];

  // « jeu.balles » : la liste se change à part, puis revient dans la fiche à chaque changement.
  let liste = place.nom;
  if (place.champs.length > 0) {
    liste = nomme('liste');
    avant.push({ type: 'locale', nom: liste, typeValeur: typeListe, valeur: place.champs.reduce<Valeur>((objet, champ) => ({ type: 'champDonnee', objet, champ }), variable(place.nom)) });
  }

  let retire = false;
  let allonge = false;
  const relever = (actions: Action[]): void => {
    for (const a of actions) {
      if (a.type === 'retrait' && a.liste === liste) retire = true;
      if (a.type === 'ajout' && a.liste === liste) allonge = true;
      sousActions(a).forEach(relever);
    }
  };
  relever(boucle.corps);

  const rang = nomme('rang');
  const retires = nomme('retires');
  const present = nomme('present');
  /** La position de l'élément dans la liste : celles d'avant ont pu partir. */
  const position: Valeur = retire ? { type: 'calcul', operateur: '-', gauche: variable(rang), droite: variable(retires) } : variable(rang);
  const prendre: Action = { type: 'locale', nom: element, typeValeur: boucle.typeVariable, valeur: { type: 'element', position, liste: variable(liste) } };

  const ranger = (): Action[] => {
    const actions: Action[] = [{ type: 'affectation', nom: liste, position, valeur: variable(element) }];
    if (place.champs.length > 0) actions.push({ type: 'affectation', nom: place.nom, champs: place.champs, valeur: variable(liste) });
    return retire ? [{ type: 'si', test: { gauche: variable(present), operateur: 'vrai' }, alors: actions, sinon: [] }] : actions;
  };

  const parti = (a: Action): Action[] => [
    ligne({
      type: 'si',
      test: { gauche: variable(present), operateur: 'vrai' },
      alors: [
        { type: 'affectation', nom: present, valeur: { type: 'booleen', valeur: false } },
        { type: 'affectation', nom: retires, valeur: { type: 'calcul', operateur: '+', gauche: variable(retires), droite: nombre(1) } },
      ],
      sinon: [],
    }, a.ligne),
  ];
  apresChaqueChangement(boucle.corps, element, ranger, (a) => (a.type === 'retrait' && a.liste === liste ? parti(a) : undefined));

  const corps: Action[] = [prendre, ...(retire ? [{ type: 'locale', nom: present, typeValeur: { genre: 'booleen' }, valeur: { type: 'booleen', valeur: true } } satisfies Action] : []), ...boucle.corps];
  if (retire) avant.push({ type: 'locale', nom: retires, typeValeur: NOMBRE, valeur: nombre(0) });

  let rangs: Valeur;
  if (place.filtre) {
    // « dont … » choisit les fiches avant la boucle : leurs positions sont gardées, puis parcourues.
    const gardes = nomme('rangs');
    const candidat = nomme('candidat');
    const garde: Valeur = { ...place.filtre, liste: { type: 'liste', elements: [variable(candidat)] } };
    avant.push({ type: 'locale', nom: gardes, typeValeur: { genre: 'liste', de: NOMBRE }, valeur: { type: 'liste', elements: [] } });
    avant.push({
      type: 'repetition',
      variable: rang,
      typeVariable: NOMBRE,
      liste: { type: 'intervalle', debut: nombre(1), fin: compte(liste), positions: true },
      corps: [
        { type: 'locale', nom: candidat, typeValeur: boucle.typeVariable, valeur: { type: 'element', position: variable(rang), liste: variable(liste) } },
        { type: 'si', test: { gauche: { type: 'compte', liste: garde }, operateur: 'superieur', droite: nombre(0) }, alors: [{ type: 'ajout', liste: gardes, valeur: variable(rang) }], sinon: [] },
      ],
    });
    rangs = variable(gardes);
  } else {
    let fin = compte(liste);
    if (retire || allonge) {
      // La liste change de taille pendant la boucle : on parcourt ce qu'elle avait au départ.
      const combien = nomme('combien');
      avant.push({ type: 'locale', nom: combien, typeValeur: NOMBRE, valeur: fin });
      fin = variable(combien);
    }
    rangs = { type: 'intervalle', debut: nombre(1), fin, positions: true };
  }
  return [...avant, { type: 'repetition', variable: rang, typeVariable: NOMBRE, liste: rangs, corps }];
}

/**
 * « pour chaque i de 1 a n : … changer i par i + 2 » : le tour suivant repart du nombre changé, sur toutes les cibles.
 *
 *     variable compteur = 1 - 1
 *     tant que compteur est inferieur a n :
 *         changer compteur par compteur + 1
 *         variable i = compteur
 *         …
 *         changer i par i + 2
 *         changer compteur par i
 */
function compteurQuiChange(boucle: Repetition, { debut, fin }: Extract<Valeur, { type: 'intervalle' }>, numero: () => number): Action[] {
  const n = numero();
  const compteur = `compteur_de_${boucle.variable}_${n}`;
  const dernier = `dernier_de_${boucle.variable}_${n}`;
  const entier = (v: Valeur): Valeur => ((v.type === 'nombre' && Number.isInteger(v.valeur)) || v.type === 'compte' ? v : { type: 'operationNombre', operation: 'quotient', valeur: v, diviseur: nombre(1) });
  apresChaqueChangement(boucle.corps, boucle.variable, () => [{ type: 'affectation', nom: compteur, valeur: variable(boucle.variable) }]);
  return [
    { type: 'locale', nom: compteur, typeValeur: NOMBRE, valeur: debut.type === 'nombre' && Number.isInteger(debut.valeur) ? nombre(debut.valeur - 1) : { type: 'calcul', operateur: '-', gauche: entier(debut), droite: nombre(1) } },
    { type: 'locale', nom: dernier, typeValeur: NOMBRE, valeur: entier(fin) },
    {
      type: 'tantQue',
      test: { gauche: variable(compteur), operateur: 'inferieur', droite: variable(dernier) },
      corps: [
        { type: 'affectation', nom: compteur, valeur: { type: 'calcul', operateur: '+', gauche: variable(compteur), droite: nombre(1) } },
        { type: 'locale', nom: boucle.variable, typeValeur: NOMBRE, valeur: variable(compteur) },
        ...boucle.corps,
      ],
    },
  ];
}

/**
 * Après les changements de `nom`, ajoute ce que rend `ranger` ; plusieurs changements de suite n'en demandent qu'un.
 * `autre` ajoute des actions après une action d'une autre sorte.
 */
function apresChaqueChangement(actions: Action[], nom: string, ranger: () => Action[], autre?: (a: Action) => Action[] | undefined): void {
  for (let i = 0; i < actions.length; i++) {
    const a = actions[i]!;
    if (a.type === 'locale' && a.nom === nom) return;
    let ajoutees = autre?.(a);
    if (!ajoutees && changee(a) === nom) {
      const suivante = actions[i + 1];
      if (suivante && changee(suivante) === nom) continue;
      ajoutees = ranger().map((r) => ligne(r, a.ligne));
    }
    if (ajoutees) {
      actions.splice(i + 1, 0, ...ajoutees);
      i += ajoutees.length;
    } else if (!cache(a, nom)) {
      for (const bloc of sousActions(a)) apresChaqueChangement(bloc, nom, ranger, autre);
    }
  }
}

type RepetitionVue = Extract<NoeudVue, { type: 'repetition' }>;

/** Les événements écrits dans ces nœuds, boucles intérieures comprises (sauf une boucle de même variable, qui la cache). */
function gestionnairesDe(noeuds: unknown, nom: string): Gestionnaire[] {
  if (Array.isArray(noeuds)) return noeuds.flatMap((n) => gestionnairesDe(n, nom));
  if (!noeuds || typeof noeuds !== 'object') return [];
  const n = noeuds as Partial<RepetitionVue> & Record<string, unknown>;
  if (n.type === 'repetition' && Array.isArray(n.gestionnaires)) return n.variable === nom ? [] : [...n.gestionnaires, ...gestionnairesDe(n.corps, nom)];
  return Object.values(n).flatMap((v) => gestionnairesDe(v, nom));
}

/**
 * D'où viennent les lignes affichées : la liste elle-même, « … dont … » (les positions se retrouvent), ou une liste
 * triée, raccourcie ou filtrée deux fois (`parValeur` : la fiche se cherche). Un calcul de la page est lu à sa place.
 */
function origineDe(liste: Valeur, calculs: ReadonlyMap<string, Valeur>, profondeur = 0): (NonNullable<ReturnType<typeof placeDe>> & { parValeur?: true }) | undefined {
  if (profondeur > 20) return undefined;
  const directe = placeDe(liste);
  const calcul = directe && directe.champs.length === 0 ? calculs.get(directe.nom) : undefined;
  if (directe && !calcul) return calculs.has(directe.nom) ? undefined : directe;
  if (liste.type === 'variable' && calcul) return origineDe(calcul, calculs, profondeur + 1);
  const dedans = liste.type === 'filtre' || liste.type === 'tri' || liste.type === 'premiers' || (liste.type === 'listeAvecFonction' && (liste.operation === 'trier' || liste.operation === 'filtrer')) ? liste.liste : undefined;
  const origine = dedans && origineDe(dedans, calculs, profondeur + 1);
  return origine && { nom: origine.nom, champs: origine.champs, parValeur: true };
}

/** Les actions qui laissent la liste telle qu'elle était au clic : elles n'attendent rien et ne la remplacent pas. */
const TRANQUILLES = new Set<Action['type']>([
  'locale', 'affectation', 'ajout', 'si', 'selon', 'repetition', 'tantQue', 'repeter', 'arreter', 'passer',
  'message', 'note', 'visibilite', 'changerTexte', 'viderChamp', 'remplirChamp', 'vibration', 'impression', 'navigation', 'copie', 'nombreIcone',
]);
function tranquilles(actions: Action[], liste: string): boolean {
  return actions.every((a) => TRANQUILLES.has(a.type) && !(a.type === 'affectation' && a.nom === liste && !a.position) && !(a.type === 'repetition' && a.canal) && sousActions(a).every((bloc) => tranquilles(bloc, liste)));
}

/**
 * Le même sens dans la page : sous « pour chaque t dans taches », un bouton dont l'événement change t change la fiche
 * dans taches. La cible donne à l'événement la position de la ligne touchée (`boucle.rang`).
 *
 * L'événement qui attend (une requête, une question) ou qui change la liste retrouve la fiche avant de la ranger :
 * elle a pu bouger, ou partir.
 */
export function changerDepuisLaVue(boucle: RepetitionVue, typeListe: TypeValeur, calculs: ReadonlyMap<string, Valeur>, numero: () => number): void {
  const element = boucle.variable;
  const place = origineDe(boucle.liste, calculs);
  const concernes = [...boucle.gestionnaires, ...gestionnairesDe(boucle.corps, element)].filter((g) => change(g.actions, element));
  if (!place || concernes.length === 0) return;

  const n = numero();
  const nomme = (role: string) => `${role}_de_${element}_${n}`;
  const rang = nomme('ligne');
  boucle.rang = rang;

  for (const g of concernes) {
    const avant: Action[] = [];
    let liste = place.nom;
    const valeurDeLaListe = place.champs.reduce<Valeur>((objet, champ) => ({ type: 'champDonnee', objet, champ }), variable(place.nom));
    if (place.champs.length > 0) {
      liste = nomme('liste');
      avant.push({ type: 'locale', nom: liste, typeValeur: typeListe, valeur: valeurDeLaListe });
    }
    const simple = tranquilles(g.actions, place.nom);
    const lieu = place.filtre || place.parValeur || !simple ? nomme('place') : rang;
    const p = nomme('rang');
    const candidat = nomme('candidat');
    const parcourir = (corps: Action[]): Action => ({
      type: 'repetition',
      variable: p,
      typeVariable: NOMBRE,
      liste: { type: 'intervalle', debut: nombre(1), fin: compte(liste), positions: true },
      corps: [{ type: 'locale', nom: candidat, typeValeur: boucle.typeVariable, valeur: { type: 'element', position: variable(p), liste: variable(liste) } }, ...corps],
    });

    if (place.filtre) {
      // « dont … » : la ligne touchée est la n-ième des fiches choisies.
      const vues = nomme('vues');
      avant.push({ type: 'locale', nom: lieu, typeValeur: NOMBRE, valeur: nombre(0) }, { type: 'locale', nom: vues, typeValeur: NOMBRE, valeur: nombre(0) });
      avant.push(parcourir([{
        type: 'si',
        test: { gauche: { type: 'compte', liste: { ...place.filtre, liste: { type: 'liste', elements: [variable(candidat)] } } }, operateur: 'superieur', droite: nombre(0) },
        alors: [
          { type: 'affectation', nom: vues, valeur: { type: 'calcul', operateur: '+', gauche: variable(vues), droite: nombre(1) } },
          { type: 'si', test: { gauche: variable(vues), operateur: 'egal', droite: variable(rang) }, alors: [{ type: 'affectation', nom: lieu, valeur: variable(p) }], sinon: [] },
        ],
        sinon: [],
      }]));
    } else if (lieu !== rang && !place.parValeur) avant.push({ type: 'locale', nom: lieu, typeValeur: NOMBRE, valeur: variable(rang) });

    // Une fiche qui a un « id » se reconnaît à lui, même si ses autres champs ont changé entre-temps.
    const type = boucle.typeVariable;
    const parId = type.genre === 'donnee' || (type.genre === 'fiche' && type.champs.some((c) => c.nom === 'id'));
    const reconnue = (a: string, b: string): TestSimple => {
      const lire = (nom: string): Valeur => (parId ? { type: 'champDonnee', objet: variable(nom), champ: 'id' } : variable(nom));
      return { gauche: lire(a), operateur: 'egal', droite: lire(b) };
    };
    if (place.parValeur) {
      avant.push({ type: 'locale', nom: lieu, typeValeur: NOMBRE, valeur: nombre(0) });
      avant.push(parcourir([{
        type: 'si',
        test: { operateur: 'et', gauche: reconnue(candidat, element), droite: { gauche: variable(lieu), operateur: 'egal', droite: nombre(0) } },
        alors: [{ type: 'affectation', nom: lieu, valeur: variable(p) }],
        sinon: [],
      }]));
    }

    const connue = nomme('connue');
    if (!simple) avant.push({ type: 'locale', nom: connue, typeValeur: boucle.typeVariable, valeur: variable(element) });

    const ranger = (): Action[] => {
      const ecrire: Action[] = [{ type: 'affectation', nom: liste, position: variable(lieu), valeur: variable(element) }];
      if (place.champs.length > 0) ecrire.push({ type: 'affectation', nom: place.nom, champs: place.champs, valeur: variable(liste) });
      const siTrouvee: Action = { type: 'si', test: { gauche: variable(lieu), operateur: 'superieur', droite: nombre(0) }, alors: ecrire, sinon: [] };
      if (simple) return lieu === rang ? ecrire : [siTrouvee];
      // La fiche, telle qu'elle était : à sa place, sinon la plus proche avant elle, sinon après ; sinon elle est partie.
      const trouvee = nomme('trouvee');
      return [
        ...(place.champs.length > 0 ? [{ type: 'affectation', nom: liste, valeur: valeurDeLaListe } satisfies Action] : []),
        { type: 'locale', nom: trouvee, typeValeur: NOMBRE, valeur: nombre(0) },
        parcourir([{
          type: 'si',
          test: {
            operateur: 'et',
            gauche: reconnue(candidat, connue),
            droite: { operateur: 'ou', gauche: { gauche: variable(trouvee), operateur: 'egal', droite: nombre(0) }, droite: { gauche: variable(p), operateur: 'inferieurOuEgal', droite: variable(lieu) } },
          },
          alors: [{ type: 'affectation', nom: trouvee, valeur: variable(p) }],
          sinon: [],
        }]),
        { type: 'affectation', nom: lieu, valeur: variable(trouvee) },
        siTrouvee,
        { type: 'affectation', nom: connue, valeur: variable(element) },
      ];
    };
    apresChaqueChangement(g.actions, element, ranger);
    g.actions.unshift(...avant.map((a) => ligne(a, g.ligne)));
  }
}

function ligne(action: Action, numeroDeLigne: number | undefined): Action {
  if (numeroDeLigne === undefined) return action;
  action.ligne ??= numeroDeLigne;
  for (const bloc of sousActions(action)) for (const a of bloc) ligne(a, numeroDeLigne);
  return action;
}
