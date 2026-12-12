/**
 * L'optimisation et le calcul symbolique d'une application Windows : le C# produit, exécuté par .NET avec les vrais
 * moteurs, donne mot pour mot la réponse de la cible de référence (Node). Trouvé dans la machine Windows : le statut
 * était vide, « joindre » échouait, et des contraintes écrites étaient ignorées sans rien dire.
 */
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { executerReference, executerWindows, manqueWindowsConsole, type Cas } from './aide-windows-console.js';

const exemple = (chemin: string): Cas => ({ nom: chemin, source: readFileSync(new URL(`../exemples/${chemin}.humalis`, import.meta.url), 'utf8') });

const TACHES = `type tache :
    nom : texte
    duree : nombre entier
    poste_machine : texte
    tot : nombre entier
    echeance : nombre entier

`;
const ARRETS = `type arret :
    nom : texte
    colis : nombre
    ouvre : nombre
    ferme : nombre

`;

const CAS: Cas[] = [
  ...['optimisation/boulangerie-atelier', 'optimisation/boulangerie-tournees', 'optimisation/production', 'optimisation/atelier', 'optimisation/tournees', 'symbolique/derivees', 'symbolique/analyse', 'symbolique/mecanique'].map(exemple),
  {
    nom: 'emploi du temps : indisponibilité, début au plus tôt, échéance, retards, ordres en liste',
    source: `${TACHES}programme :
    variable ops = [tache avec nom "Pains" et duree 30 et poste_machine "four" et tot 5 et echeance 60, tache avec nom "Brioches" et duree 25 et poste_machine "four" et tot 0 et echeance 80, tache avec nom "Glaçage" et duree 10 et poste_machine "table" et tot 0 et echeance 200]
    variable h = planifier emploi du temps :
        taches ops avec duree duree et ressource poste_machine et debut au plus tot tot et fin au plus tard echeance
        horizon 200
        ordres [["Brioches", "Glaçage"]]
        indisponible "four" de 20 a 50
        minimiser retards
        en au plus 5 secondes
    afficher "{h.statut} {h.duree_totale} {nombre de h.etapes}"
`,
  },
  {
    nom: 'tournées : capacités et demandes à virgule, fenêtres, durées à part, sans retour',
    source: `${ARRETS}programme :
    variable clients = [arret avec nom "Nord" et colis 4 et ouvre 0 et ferme 100, arret avec nom "Sud" et colis 5 et ouvre 10,5 et ferme 100, arret avec nom "Est" et colis 3 et ouvre 0 et ferme 100]
    variable plan = planifier tournees :
        depot 1
        arrets clients
        vehicules avec capacites [8, 6]
        distances matrice [[0, 2,5, 4, 3], [2,5, 0, 1,5, 2], [4, 1,5, 0, 5], [3, 2, 5, 0]]
        durees matrice [[0, 5, 8, 6], [5, 0, 3, 4], [8, 3, 0, 10], [6, 4, 10, 0]]
        demande colis
        fenetres de ouvre a ferme
        duree de service 2
        sans retour au depot
        en au plus 5 secondes
    afficher "{plan.statut} {plan.distance_totale}"
    pour chaque t dans plan.tournees :
        afficher "{t.vehicule} {t.charge} {t.distance} {joindre t.etapes avec " > "} {joindre t.horaires avec " "}"
`,
  },
  {
    nom: 'affecter : règles, interdits, obligés, HiGHS',
    source: `programme :
    variable equipe = ["Awa", "Léo", "Mina"]
    variable creneaux = ["Matin", "Midi", "Soir"]
    variable rep = affecter equipe a creneaux :
        cout matrice [[2, 5, 8], [4, 2, 6], [7, 4, 1]]
        chaque element de equipe recoit exactement 1
        chaque element de creneaux recoit exactement 1
        interdit "Awa" sur "Matin"
        oblige "Léo" sur "Soir"
        minimiser cout total
        en au plus 5 secondes
    afficher "{rep.statut} {rep.cout_total}"
    pour chaque r dans rep.affectations :
        afficher "{r.source} {r.cible} {r.cout}"
`,
  },
  {
    nom: 'affecter : règles logiques, coûts à virgule, OR-Tools',
    source: `programme :
    variable equipe = ["Awa", "Léo", "Mina", "Nora"]
    variable gardes = ["Matin", "Soir", "Nuit"]
    variable rep = affecter equipe a gardes :
        cout matrice [[1,5, 3, 2], [2, 1,25, 9], [4, 2, 1], [3, 5, 2,4]]
        chaque element de equipe recoit entre 1 et 2
        chaque element de gardes recoit exactement 2
        oblige "Awa" sur "Nuit"
        contrainte si "Awa" sur "Nuit" alors non ("Awa" sur "Matin")
        contrainte au plus 1 parmi ["Mina" sur "Nuit", "Nora" sur "Nuit"]
        minimiser cout total
        en au plus 5 secondes
    afficher "{rep.statut} {rep.cout_total} {nombre de rep.affectations}"
`,
  },
  {
    nom: 'optimiser : contraintes combinatoires et coefficients à virgule (arrondis à 0 ou 2, ils donneraient autre chose)',
    source: `programme :
    variable plan = optimiser :
        choisir pains (nombre entier entre 0 et 9)
        choisir tartes (nombre entier entre 0 et 9)
        choisir flans (nombre entier entre 0 et 9)
        maximiser 1,5 * pains + 0,4 * tartes + 1,2 * flans
        contrainte 0,5 * pains + 1,5 * tartes + 2,5 * flans est inferieur ou egal a 12,5
        contrainte tous differents parmi [pains, tartes, flans]
        en au plus 5 secondes
    afficher "{plan.statut} {plan.objectif} {plan.solution.pains} {plan.solution.tartes} {plan.solution.flans}"
`,
  },
  {
    nom: 'optimiser : une décision indexée par deux listes, lue par rang dans une boucle sur une autre liste',
    source: `programme :
    variable usines = ["A", "B"]
    variable villes = ["X", "Y", "Z"]
    variable inverse = ["Z", "Y", "X"]
    variable besoins = [10, 20, 30]
    variable plan = optimiser :
        choisir envoi_total pour chaque u dans usines et pour chaque v dans villes (nombre au moins 0)
        minimiser somme pour chaque u dans usines de (somme pour chaque v dans inverse de (envoi_total de u, v))
        pour chaque i de 1 a 3 :
            contrainte somme pour chaque u dans usines de (envoi_total de u, element i de inverse) est superieur ou egal a element i de besoins
        contrainte somme pour chaque v dans inverse de (envoi_total de "A", v) est inferieur ou egal a 0
        en au plus 5 secondes
    afficher "{plan.statut} {plan.objectif} {joindre (element 2 de plan.solution.envoi_total) avec " "}"
`,
  },
  {
    nom: 'un modèle impossible',
    source: `programme :
    variable plan = optimiser :
        choisir n (nombre entre 0 et 1)
        maximiser n
        contrainte n est superieur ou egal a 2
        en au plus 5 secondes
    afficher plan.statut
    si plan.solution.n est egal a rien :
        afficher "aucune valeur"
`,
  },
  {
    nom: 'un fichier modèle .lp',
    source: `programme :
    variable plan = resoudre fichier modele "modele.lp"
    afficher "{plan.statut} {plan.objectif} {plan.solution.x} {plan.solution.y}"
`,
  },
  {
    nom: 'un système sans solution, des racines complexes',
    source: `programme :
    symbole x, y
    variable s = resoudre equations [x + y est egal a 3, x - y est egal a 1] pour [x, y]
    afficher "{valeur de "x" dans s} {valeur de "y" dans s}"
    afficher joindre (resoudre equation (puissance de x par 2 + 4) est egal a 0 pour x dans les complexes) avec " ; "
`,
  },
];
/** Une donnée fausse, connue seulement à l'exécution : refusée avec le même message, jamais calculée à moitié. */
const essayer = (avant: string, bloc: string): string => `${avant}
    essayer :
        variable rep = ${bloc.trim().split('\n').join('\n        ')}
        afficher "accepté : {rep.statut}"
    si erreur :
        afficher raison
`;
const edt = (options: string) => essayer(`${TACHES}programme :
    variable quoi = "Z"
    variable paires = [["A", "B"], ["B", "A"]]
    variable court = -5
    variable ops = [tache avec nom "A" et duree 3 et poste_machine "four" et tot 0 et echeance 9, tache avec nom "B" et duree court et poste_machine "four" et tot 0 et echeance 9]
    variable bonnes = [tache avec nom "A" et duree 3 et poste_machine "four" et tot 0 et echeance 9, tache avec nom "B" et duree 4 et poste_machine "four" et tot 0 et echeance 9]`, `planifier emploi du temps :\n${options}`);
const tour = (options: string) => essayer(`${ARRETS}programme :
    variable capas = [5, -1]
    variable rang = 4
    variable clients = [arret avec nom "Nord" et colis 4 et ouvre 0 et ferme 9]
    variable trajets = matrice [[0, 1, 2], [1, 0, 3], [2, 3, 0]]
    variable deux_lignes = matrice [[0, 1, 2], [1, 0, 3]]`, `planifier tournees :\n${options}`);
const REFUS: Cas[] = [
  { nom: 'un cycle dans « ordres »', source: edt('    taches bonnes avec duree duree\n    horizon 50\n    ordres paires') },
  { nom: 'une tâche inconnue', source: edt('    taches bonnes avec duree duree\n    horizon 50\n    ordre quoi avant "A"') },
  { nom: 'une durée négative', source: edt('    taches ops avec duree duree\n    horizon 50') },
  { nom: 'un horizon négatif', source: edt('    taches bonnes avec duree duree\n    horizon court') },
  { nom: 'une capacité négative', source: tour('    vehicules avec capacites capas\n    distances trajets') },
  { nom: 'un dépôt hors de la matrice', source: tour('    depot rang\n    vehicules 1\n    distances trajets') },
  { nom: 'des distances qui ne sont pas carrées', source: tour('    vehicules 1\n    distances deux_lignes') },
  { nom: 'un nombre d’arrêts différent de la matrice', source: tour('    arrets clients\n    vehicules 1\n    distances trajets\n    fenetres de ouvre a ferme') },
  {
    nom: 'une personne inconnue dans « affecter »',
    source: essayer(`programme :
    variable equipe = ["Awa", "Léo"]
    variable gardes = ["Matin", "Soir"]
    variable inconnue = "Zoé"`, `affecter equipe a gardes :
    chaque element de equipe recoit exactement 1
    interdit inconnue sur "Matin"`),
  },
  {
    nom: 'des bornes inversées',
    source: essayer(`programme :
    variable haut = 1`, `optimiser :
    choisir pains (nombre entier entre 3 et haut)
    maximiser pains`),
  },
];
/** Le numéro de ligne et l'apostrophe diffèrent d'un fichier à l'autre, pas le refus. */
const normaliser = (t: string) => t.replace(/’/g, "'").replace(/,? ?\(?ligne \d+\)?/g, '').replace(/[().]/g, '');
const FICHIERS: [string, string][] = [['modele.lp', 'Maximize\n obj: 3 x + 2 y\nSubject To\n c1: x + y <= 4\n c2: x + 3 y <= 6\nBounds\n x <= 3\nEnd\n']];

const manque = manqueWindowsConsole();
if (manque) console.warn(`Essais des calculs de Windows sautés : ${manque}.`);

describe.skipIf(manque !== null)('Calculs d’une application Windows : la même réponse que la cible de référence', () => {
  let windows: string[] = [];
  beforeAll(() => { windows = executerWindows([...CAS, ...REFUS], FICHIERS); }, 300_000);

  it.each(CAS.map((c, i) => [c.nom, i] as const))('%s', (_nom, i) => {
    expect(windows[i]).toBe(executerReference(CAS[i]!, FICHIERS));
  }, 90_000);

  it.each(REFUS.map((c, i) => [c.nom, i] as const))('refusé : %s', (_nom, i) => {
    const recu = windows[CAS.length + i]!;
    expect(recu).not.toContain('accepté');
    expect(normaliser(recu)).toBe(normaliser(executerReference(REFUS[i]!, FICHIERS)));
  }, 90_000);
});

describe('Ce que les moteurs rendent à une page Windows', () => {
  it('vision, calcul symbolique et optimisation : des Fiche et des Liste, les seuls types dont une page lit les champs', () => {
    const { fichiers } = genererProjetWindows(compiler(`page "essai" :
    variable cliche = rien
    variable suite = ""
    fichier "Image" dans cliche accepte images
    bouton "Voir"
    quand l'utilisateur clique sur "Voir" :
        variable p = pixel de cliche a 1, 1
        pour chaque q dans codes qr dans cliche :
            changer suite par "{q.texte} {p.rouge}"
        symbole x
        changer suite par joindre (resoudre equation x est egal a 1 pour x) avec " "
        variable plan = optimiser :
            choisir n (nombre entre 0 et 1)
            maximiser n
        changer suite par plan.statut
`).application!, { nom: 'essai', source: 'essai.humalis' });
    const vision = fichiers.get('Humalis/Vision.cs') as string;
    expect(vision.match(/public static \S+ Vision\w+\(/g)!.length).toBeGreaterThan(10);
    expect(vision).not.toMatch(/public static (?!Liste|Fiche|double|void|object\?|ImageVisionHumalis)\S+ Vision\w+\(/);
    for (const cs of [vision, fichiers.get('Humalis/Symbolique.cs') as string]) {
      expect(cs).not.toMatch(/new Dictionary<string, object\?>/);
      expect(cs).not.toMatch(/\breturn new List<object\?>\(\(int\)|outList = new List</);
    }
    expect(fichiers.get('Humalis/Optim.cs')).not.toMatch(/return new Dictionary<string, object\?>\s*\{\s*\["statut"\]/);
  });
});
