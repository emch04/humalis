/**
 * L'optimisation et le calcul symbolique d'une application Windows, iPhone ou Android : le code produit, exécuté avec les
 * vrais moteurs, donne mot pour mot la réponse de la cible de référence (Node). Trouvé dans la machine Windows : le
 * statut était vide, « joindre » échouait, et des contraintes écrites étaient ignorées sans rien dire. iPhone et Android
 * avaient les mêmes défauts.
 */
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { verifierOptimPourLaCible } from '../src/cibles/optim-refus.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compilerAndroid, compilerApple, demandeOrTools, executerAndroid, executerApple, executerReference, executerWindows, manqueAndroid, manqueApple, manqueWindows, type Cas } from './aide-calculs-cibles.js';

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
    nom: 'division par zéro calculée : la même décision partout (0 / 0 n’est ni plus grand ni plus petit)',
    source: `programme :
    variable listes = [4, 0]
    variable diviseurs = [2, 0]
    pour chaque n dans listes :
        pour chaque d dans diviseurs :
            calcul q = n / d
            si q est plus grand que 100 :
                afficher "{n} sur {d} : grand"
            sinon :
                afficher "{n} sur {d} : pas grand"
            si q est plus petit que 100 :
                afficher "{n} sur {d} : petit"
            si q est 0 :
                afficher "{n} sur {d} : nul"
            si 100 est superieur ou egal a q :
                afficher "{n} sur {d} : au plus 100"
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
    nom: 'optimiser : deux éléments du même nom, des nombres comme éléments, une décision oui ou non à deux listes',
    source: `type lot :
    nom : texte
    prix : nombre

programme :
    variable lots = [lot avec nom "Pain" et prix 3, lot avec nom "Pain" et prix 5]
    variable tailles = [3, 1, 2]
    variable jours = ["lundi", "mardi"]
    variable plan = optimiser :
        choisir caisses pour chaque l dans lots (nombre entier entre 0 et 10)
        choisir boites pour chaque t dans tailles (nombre entre 0 et t)
        choisir ouvert pour chaque t dans tailles et pour chaque j dans jours (booleen)
        maximiser (somme pour chaque l dans lots de l.prix * (caisses de l)) + (somme pour chaque t dans tailles de t * (boites de t)) + 2 * (ouvert de 1, "mardi") - (ouvert de 3, "lundi")
        contrainte (caisses de (element 1 de lots)) + (caisses de (element 2 de lots)) est inferieur ou egal a 12
        contrainte (boites de 1) / 2 est inferieur ou egal a 0,25
        en au plus 5 secondes
    afficher "{plan.statut} {plan.objectif}"
    afficher joindre plan.solution.caisses avec " "
    afficher joindre plan.solution.boites avec " "
    pour chaque rangee dans plan.solution.ouvert :
        afficher joindre rangee avec " "
`,
  },
  {
    nom: 'optimiser : dans une fonction, qui reçoit la liste et rend le total',
    source: `type panier :
    nom : texte
    gain : nombre

fonction meilleur_gain avec paniers (liste de panier) et place (nombre) rend nombre :
    variable plan = optimiser :
        choisir pris pour chaque p dans paniers (booleen)
        maximiser somme pour chaque p dans paniers de p.gain * (pris de p)
        contrainte somme pour chaque p dans paniers de (pris de p) est inferieur ou egal a place
        en au plus 5 secondes
    rendre plan.objectif

programme :
    variable paniers = [panier avec nom "A" et gain 4, panier avec nom "B" et gain 7,5, panier avec nom "C" et gain 1]
    variable total = meilleur_gain(paniers, 2)
    afficher "{total}"
`,
  },
  {
    nom: 'des champs nommés comme les outils du code produit',
    source: `type colis :
    nom : texte
    boite : nombre
    decoder : texte
    encoder : texte

programme :
    variable lots = [colis avec nom "A" et boite 2 et decoder "d" et encoder "e", colis avec nom "B" et boite 5 et decoder "f" et encoder "g"]
    variable rep = affecter lots a ["Matin"] :
        cout matrice [[2], [1]]
        chaque element de ["Matin"] recoit exactement 1
        minimiser cout total
    pour chaque r dans rep.affectations :
        afficher "{r.source.nom} {r.source.boite} {r.source.decoder}{r.source.encoder}"
`,
  },
  {
    nom: 'affecter : des fiches, une règle sur une liste écrite sur place, le plus grand total',
    source: `type personne :
    nom : texte
    age : nombre

programme :
    variable equipe = [personne avec nom "Awa" et age 30, personne avec nom "Awa" et age 41, personne avec nom "Léo" et age 25]
    variable rep = affecter equipe a ["Matin", "Soir"] :
        cout matrice [[2,5, 5], [4, 2], [3, 3]]
        chaque element de equipe recoit au plus 1
        chaque element de ["Matin", "Soir"] recoit au moins 1
        interdit (element 2 de equipe) sur "Matin"
        maximiser cout total
        en au plus 5 secondes
    afficher "{rep.statut} {rep.cout_total}"
    pour chaque r dans rep.affectations :
        afficher "{r.source.nom} {r.source.age} {r.cible} {r.cout}"
`,
  },
  {
    nom: 'affecter : une paire interdite et obligée à la fois',
    source: `programme :
    variable equipe = ["Awa", "Léo"]
    variable rep = affecter equipe a ["Matin", "Soir"] :
        chaque element de equipe recoit exactement 1
        interdit "Awa" sur "Matin"
        oblige "Awa" sur "Matin"
    afficher "{rep.statut} [{rep.cout_total}] {nombre de rep.affectations}"
`,
  },
  {
    nom: 'un modèle impossible',
    source: `programme :
    variable plan = optimiser :
        choisir n (nombre entre 0 et 1)
        choisir part pour chaque p dans ["A", "B"] (nombre entre 0 et 1)
        maximiser n
        contrainte n est superieur ou egal a 2
        en au plus 5 secondes
    afficher "{plan.statut} [{plan.objectif}] {nombre de plan.solution.part}"
    si plan.solution.n est egal a rien :
        afficher "aucune valeur"
    si plan.objectif est egal a rien :
        afficher "aucun objectif"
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
    nom: 'une matrice « cout » de la mauvaise taille',
    source: essayer(`programme :
    variable equipe = ["Awa", "Léo"]
    variable couts = matrice [[1, 2]]`, `affecter equipe a ["Matin", "Soir"] :
    cout couts
    chaque element de equipe recoit exactement 1
    minimiser cout total`),
  },
  {
    nom: 'un élément hors de la liste d’une décision, qui serait un rang',
    source: essayer(`programme :
    variable tailles = [10, 20]
    variable autre = 2`, `optimiser :
    choisir boites pour chaque t dans tailles (nombre entre 0 et 5)
    maximiser boites de autre`),
  },
  {
    nom: 'un délai nul',
    source: essayer(`programme :
    variable attente = 0`, `optimiser :
    choisir pains (nombre entre 0 et 1)
    maximiser pains
    en au plus attente secondes`),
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

const TOUS = [...CAS, ...REFUS];
const attendus = new Map<string, string>();
const attendu = (cas: Cas): string => {
  if (!attendus.has(cas.nom)) attendus.set(cas.nom, executerReference(cas, FICHIERS));
  return attendus.get(cas.nom)!;
};

describe.each([
  { cible: 'Windows', manque: manqueWindows, executer: executerWindows, cas: TOUS },
  { cible: 'iPhone', manque: manqueApple, executer: executerApple, cas: TOUS.filter((c) => !demandeOrTools(c)) },
  { cible: 'Android', manque: manqueAndroid, executer: executerAndroid, cas: TOUS.filter((c) => !demandeOrTools(c)) },
])('Calculs d’une application $cible : la même réponse que la cible de référence', ({ cible, manque, executer, cas }) => {
  const raison = manque();
  if (raison) console.warn(`Essais des calculs (${cible}) sautés : ${raison}.`);
  let recus: string[] = [];
  beforeAll(() => { if (!raison) recus = executer(cas, FICHIERS); }, 600_000);

  it.skipIf(raison !== null).each(cas.map((c, i) => [c.nom, i] as const))('%s', (_nom, i) => {
    const refus = REFUS.includes(cas[i]!);
    if (refus) expect(recus[i]).not.toContain('accepté');
    const lire = refus ? normaliser : (t: string) => t;
    expect(lire(recus[i]!)).toBe(lire(attendu(cas[i]!)));
  }, 90_000);
});

describe('OR-Tools sur iPhone et Android : refusé à la compilation, partout et sous toutes ses formes', () => {
  const avant = `${TACHES}`;
  const FORMES: Record<string, string> = {
    'planifier tournees': `planifier tournees :
    vehicules 1
    distances matrice [[0, 1], [1, 0]]`,
    'planifier emploi du temps': `planifier emploi du temps :
    taches ops avec duree duree
    horizon 50`,
    'affecter avec une implication': `affecter ["Awa", "Léo"] a ["Matin", "Soir"] :
    contrainte si "Awa" sur "Matin" alors "Léo" sur "Soir"`,
    'affecter avec « au plus … parmi »': `affecter ["Awa", "Léo"] a ["Matin", "Soir"] :
    contrainte au plus 1 parmi ["Awa" sur "Matin", "Léo" sur "Matin"]`,
    'optimiser avec tous differents': `optimiser :
    choisir pains (nombre entier entre 0 et 9)
    choisir flans (nombre entier entre 0 et 9)
    maximiser pains
    contrainte tous differents parmi [pains, flans]`,
    'optimiser avec une implication': `optimiser :
    choisir pains (nombre entier entre 0 et 9)
    choisir ouvert (booleen)
    maximiser pains
    contrainte si ouvert alors pains est inferieur ou egal a 3`,
  };
  const OPS = 'variable ops = [tache avec nom "A" et duree 3 et poste_machine "four" et tot 0 et echeance 9]';
  const indenter = (bloc: string, n: number) => bloc.split('\n').join(`\n${' '.repeat(n)}`);
  const LIEUX: Record<string, (bloc: string) => string> = {
    'un évènement de page': (b) => `${avant}page "essai" :
    variable statut = ""
    bouton "Voir"
    quand l'utilisateur clique sur "Voir" :
        ${OPS}
        variable rep = ${indenter(b, 8)}
        changer statut par rep.statut
`,
    'une fonction appelée par une page': (b) => `${avant}fonction planifier_jour :
    ${OPS}
    variable rep = ${indenter(b, 4)}
    rendre rep.statut

page "essai" :
    variable statut = ""
    bouton "Voir"
    quand l'utilisateur clique sur "Voir" :
        changer statut par planifier_jour()
`,
    'un composant': (b) => `${avant}composant "Planning" :
    variable statut = ""
    bouton "Voir"
    quand l'utilisateur clique sur "Voir" :
        ${OPS}
        variable rep = ${indenter(b, 8)}
        changer statut par rep.statut

page "essai" :
    Planning
`,
  };
  const cas = Object.entries(LIEUX).flatMap(([lieu, ecrire]) => Object.entries(FORMES).map(([forme, bloc]) => [forme, lieu, ecrire(bloc)] as const));

  it.each(cas)('%s, dans %s', (_forme, _lieu, source) => {
    const r = compiler(source);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `L${d.ligne} : ${d.message}`)).toEqual([]);
    for (const cible of ['apple', 'android']) {
      const refus = verifierOptimPourLaCible(r.application!, cible);
      expect(refus.map((d) => d.gravite), cible).toEqual(['erreur']);
      expect(refus[0]!.message).toContain("n'est pas disponible en local");
    }
    expect(verifierOptimPourLaCible(r.application!, 'windows')).toEqual([]);
  });

  it('un calcul HiGHS n’est pas refusé, même à côté d’un serveur qui emploie OR-Tools', () => {
    const r = compiler(LIEUX['un évènement de page']!(`affecter ["Awa"] a ["Matin"] :
    chaque element de ["Awa"] recoit exactement 1`));
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    for (const cible of ['apple', 'android']) expect(verifierOptimPourLaCible(r.application!, cible)).toEqual([]);
  });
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

describe('Un champ qui peut manquer, sur iPhone où chaque champ a un type', () => {
  it('la position d’un marqueur sans étalonnage, l’objectif d’un modèle impossible : comparables à « rien », jamais 0', () => {
    const { fichiers } = genererProjetApple(compiler(`page "essai" :
    variable cliche = rien
    variable dit = ""
    texte dit
    fichier "Image" dans cliche accepte images
    bouton "Voir"
    quand l'utilisateur clique sur "Voir" :
        pour chaque m dans marqueurs dans cliche :
            si m.position n'est pas rien :
                changer dit par "{m.numero} {m.position.z}"
        variable plan = optimiser :
            choisir n (nombre entre 0 et 1)
            maximiser n
        si plan.objectif est egal a rien :
            changer dit par plan.statut
`).application!, { nom: 'essai', source: 'essai.humalis' });
    const lire = (fin: string) => [...fichiers].find(([c]) => c.endsWith(fin))![1] as string;
    expect(lire('/PageEssai.swift')).toContain('if !((m.position == nil))');
    expect(lire('/PageEssai.swift')).toContain('plan.objectif == nil');
    expect(lire('/Donnees.swift')).toMatch(/var position: Fiche\d+\? = nil/);
    expect(lire('/Donnees.swift')).toContain('var objectif: Double? = nil');
  });
});

describe('La vision dans une page : le code produit se compile, boucles et champs compris', () => {
  const PAGE = `page "essai" :
    titre "Essai"
    variable cliche = rien
    variable autre = rien
    variable dit = ""
    texte dit
    fichier "Image" dans cliche accepte images
    fichier "Seconde" dans autre accepte images
    bouton "Voir"
    quand l'utilisateur clique sur "Voir" :
        variable gris = niveaux de gris de cliche
        variable petite = gris redimensionnee a 160 par 120
        variable contours = bords de petite
        variable p = pixel de cliche a 1, 1
        changer dit par "{gris.largeur}x{gris.hauteur} {p.rouge}"
        variable rouges = taches de couleur rouge dans cliche
        si nombre de rouges est superieur a 0 :
            variable grande = la plus grande de rouges
            changer dit par "{grande.surface} {grande.centre.x} {grande.boite.largeur}"
        pour chaque l dans lignes dans contours :
            changer dit par "{l.debut.x} {l.fin.y} {l.angle}"
        pour chaque m dans marqueurs dans cliche :
            si m.position n'est pas rien :
                changer dit par "{m.numero} {m.centre.x} {m.position.z} {m.orientation.z} {nombre de m.coins}"
        pour chaque q dans codes qr dans cliche :
            changer dit par "{q.texte} {q.boite.largeur}"
        variable flux = mouvement entre cliche et autre
        changer dit par "{flux.x} {flux.amplitude}"
`;
  it.skipIf(manqueApple() !== null)('iPhone : l’application entière', () => expect(compilerApple(PAGE)).toEqual([]), 300_000);
  it.skipIf(manqueAndroid() !== null)('Android : les évènements et la bibliothèque', () => expect(compilerAndroid(PAGE)).toEqual([]), 300_000);
});
