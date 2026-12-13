import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compiler } from '../src/compilateur.js';
import { genererProgramme } from '../src/cibles/programme/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { programme, erreurs } from './analyse/aide.js';

// Le niveau 5 : les contrats, les matrices, les unités de mesure, les tâches et les canaux. Les constructions natives
// (Xcode, Gradle, dotnet) de exemples/contrats-et-unites.humalis sont dans scripts/verifier-natifs.mjs.

function lancer(source: string) {
  const r = compiler(source);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  const dossier = mkdtempSync(join(tmpdir(), 'humalis-niveau-cinq-'));
  try {
    writeFileSync(join(dossier, 'programme.mjs'), genererProgramme(r.application!, { nom: 'n5', source: 'n5.humalis' }).get('programme.mjs')!);
    const fini = spawnSync(process.execPath, ['programme.mjs'], { cwd: dossier, encoding: 'utf8', timeout: 20_000 });
    return { code: fini.status, sortie: fini.stdout, erreur: fini.stderr };
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

describe('les contrats', () => {
  it('« (nombre entre 0 et 20) » : refusé à la compilation quand le nombre est écrit, vérifié à l’exécution sinon', () => {
    const note = ['fonction note avec n (nombre entre 0 et 20) rend nombre entre 0 et 100 :', '>rendre n * 5', ''];
    expect(erreurs(programme(...note, 'programme :', '>afficher note(25)'))[0]).toContain('un nombre entre 0 et 20 ; 25 n\'y est pas');
    const r = lancer(programme(...note, 'programme :', '>afficher note(12)', '>variable lu = 30', '>essayer :', '>>afficher note(lu)', '>si erreur :', '>>afficher raison'));
    expect(r.sortie).toBe('60\nla fonction « note » attend pour « n » un nombre entre 0 et 20 ; 30 n\'y est pas.\n');
  });

  it('« exige que … » : un refus qui redit la condition', () => {
    const r = lancer(programme('fonction moyenne avec total et compte :', '>exige que compte est plus grand que 0', '>rendre total / compte', '', 'programme :', '>essayer :', '>>afficher moyenne(10, 0)', '>si erreur :', '>>afficher raison'));
    expect(r.sortie).toBe("ce qui est exigé n'est pas tenu : compte est plus grand que 0.\n");
  });
});

describe('les matrices', () => {
  it('produit, somme, échelle, transposée, déterminant, inverse, identité, produit scalaire', () => {
    const r = lancer(
      programme(
        'programme :',
        '>variable m = matrice [[1, 2], [3, 4]]',
        '>variable n = matrice [[5, 6], [7, 8]]',
        '>afficher m fois n',
        '>afficher m + n',
        '>afficher 2 * m',
        '>afficher transposee de m',
        '>afficher determinant de m',
        '>afficher matrice inverse de m',
        '>afficher identite de 2',
        '>afficher produit scalaire de [1, 2, 3] et [4, 5, 6]',
        '>afficher element 2, 1 de m',
        '>variable l = liste de 3 fois 0',
        '>afficher nombre de l',
      ),
    );
    expect(r.sortie).toBe('[ [ 19, 22 ], [ 43, 50 ] ]\n[ [ 6, 8 ], [ 10, 12 ] ]\n[ [ 2, 4 ], [ 6, 8 ] ]\n[ [ 1, 3 ], [ 2, 4 ] ]\n-2\n[ [ -2, 1 ], [ 1.5, -0.5 ] ]\n[ [ 1, 0 ], [ 0, 1 ] ]\n32\n3\n3\n');
  });

  it('les formes fausses : à la compilation quand elles sont écrites, à l’exécution sinon', () => {
    expect(erreurs(programme('programme :', '>variable m = matrice [[1, 2], [3]]'))[0]).toContain('chaque ligne a autant de nombres ; ici 2, 1');
    expect(erreurs(programme('programme :', '>variable m = matrice [[1, 2]]', '>afficher m / m'))[0]).toContain('ne divise pas une matrice');
    const r = lancer(programme('programme :', '>essayer :', '>>afficher matrice inverse de matrice [[1, 2], [2, 4]]', '>si erreur :', '>>afficher raison', '>essayer :', '>>afficher matrice [[1]] fois matrice [[1, 2], [3, 4]]', '>si erreur :', '>>afficher raison'));
    expect(r.sortie).toBe("« matrice inverse de » : cette matrice n'a pas d'inverse (son déterminant est 0).\n« a fois b » : la première matrice a 1 colonne, la seconde 2 lignes ; il en faut autant.\n");
  });

  it('chaque cible native a ses outils de matrices', () => {
    const { application } = compiler(programme('page "accueil" :', '>titre "M"', '>calcul m = matrice [[1, 2], [3, 4]]', '>texte "{determinant de m} {element 1, 2 de transposee de m}"'));
    const apple = [...genererProjetApple(application!, { nom: 'a', source: 'a.humalis' }).fichiers.values()].join('\n');
    expect(apple).toContain('func determinantHumalis(_ a: [[Double]]) -> Double');
    expect(apple).toContain('determinantHumalis(');
    const android = [...genererProjetAndroid(application!, { nom: 'a', source: 'a.humalis' }).fichiers.values()].join('\n');
    expect(android).toContain('fun determinantHumalis(a: Any?): Double');
    const windows = [...genererProjetWindows(application!, { nom: 'a', source: 'a.humalis' }).fichiers.values()].join('\n');
    expect(windows).toContain('V.Determinant(');
    expect(windows).toContain('public static double Determinant(object? a)');
  });
});

describe('les unités de mesure', () => {
  it('« distance / duree » est une vitesse ; « {v en kilometres par heure} » convertit ; « afficher » écrit l’unité', () => {
    const r = lancer(
      programme(
        'programme :',
        '>variable distance = 100 metres',
        '>variable duree = 20 secondes',
        '>variable vitesse = distance / duree',
        '>afficher "{vitesse}, soit {vitesse en kilometres par heure}"',
        '>afficher "{1,5 kilometres + 300 metres en kilometres}"',
        '>afficher "{2 kilogrammes * 3 metres / (1 seconde * 1 seconde)}"',
        '>afficher "{sinus de 30 degres}"',
        '>afficher vitesse',
        '>attendre 1 seconde',
      ),
    );
    // Une espace insécable entre le nombre et son unité.
    expect(r.sortie).toBe('5\u00a0m/s, soit 18\u00a0km/h\n1,8\u00a0km\n6\u00a0N\n0,5\n5\u00a0m/s\n');
  });

  it('les sortes différentes et les nombres sans unité sont refusés', () => {
    expect(erreurs(programme('programme :', '>afficher 3 metres + 2 secondes'))[0]).toContain('« 3 metres » est une longueur (m), « 2 secondes » est une durée (s)');
    expect(erreurs(programme('programme :', '>variable d = 3 metres', '>afficher d + 5'))[0]).toContain('écrivez son unité, par exemple 5 metres');
    expect(erreurs(programme('programme :', '>variable d = 3 metres', '>si d est plus grand que 2 secondes :', '>>afficher "loin"'))[0]).toContain('on ne peut pas comparer une longueur (m) et une durée (s)');
    expect(erreurs(programme('programme :', '>variable d = 3 metres', '>afficher "{d en secondes}"'))[0]).toContain('« secondes » mesure une durée (s)');
    expect(erreurs(programme('programme :', '>variable d = 3 metres', '>changer d par 4 secondes'))[0]).toContain('on ne peut pas lui donner une durée (s)');
    expect(erreurs(programme('programme :', '>variable d = 3 metres', '>si d est plus grand que 0 :', '>>afficher d * 2'))).toEqual([]);
  });

  it('une page affiche ses mesures avec leur unité, sur chaque cible', () => {
    const { application } = compiler(programme('page "accueil" :', '>titre "U"', '>calcul v = 100 metres / 20 secondes', '>texte "{v en kilometres par heure}"'));
    const apple = [...genererProjetApple(application!, { nom: 'a', source: 'a.humalis' }).fichiers.values()].join('\n');
    expect(apple).toContain(' km/h');
    const android = [...genererProjetAndroid(application!, { nom: 'a', source: 'a.humalis' }).fichiers.values()].join('\n');
    expect(android).toContain(' km/h');
  });
});

describe('les tâches et les canaux', () => {
  const PRODUCTEUR = ['fonction producteur avec m et n :', '>pour chaque i de 1 a n :', '>>envoyer i * 10 dans m', '>>attendre 5 millisecondes', '>fermer m', ''];

  it('un canal passe les valeurs d’une tâche à l’autre ; « pour chaque » finit quand il est fermé', () => {
    const r = lancer(
      programme(
        ...PRODUCTEUR,
        'fonction consommateur avec m et sortie :',
        '>variable total = 0',
        '>pour chaque v dans m :',
        '>>changer total par total + v',
        '>envoyer total dans sortie',
        '',
        'programme :',
        '>variable m = canal',
        '>variable sortie = canal',
        '>lancer tache producteur(m, 5) dans p',
        '>lancer tache consommateur(m, sortie) dans c',
        '>recevoir total depuis sortie',
        '>afficher "Total : {total}"',
        '>attendre p',
        '>attendre c',
      ),
    );
    expect(r).toEqual({ code: 0, sortie: 'Total : 150\n', erreur: '' });
  });

  it('« avec relance 3 fois », « arreter t », une erreur attendue et une erreur que personne n’attend', () => {
    const r = lancer(
      programme(
        'fonction fragile avec compteur :',
        '>recevoir n depuis compteur',
        '>envoyer n + 1 dans compteur',
        '>si n est plus petit que 2 :',
        '>>refuser "pas encore"',
        '>afficher "réussi au essai {n + 1}"',
        '',
        'fonction veilleur avec m :',
        '>recevoir v depuis m',
        '>afficher "jamais"',
        '',
        'fonction cassee avec x :',
        '>refuser "cassée"',
        '',
        'programme :',
        '>variable compteur = canal',
        '>envoyer 0 dans compteur',
        '>lancer tache fragile(compteur) avec relance 3 fois dans f',
        '>attendre f',
        '>variable vide = canal',
        '>lancer tache veilleur(vide) dans w',
        '>attendre 10 millisecondes',
        '>arreter w',
        '>attendre w',
        '>lancer tache cassee(1) dans k',
        '>essayer :',
        '>>attendre k',
        '>si erreur :',
        '>>afficher "rattrapée : {raison}"',
        '>lancer tache cassee(2)',
        '>afficher "fin"',
      ),
    );
    expect(r.sortie).toBe('réussi au essai 3\nrattrapée : cassée\nfin\n');
    expect(r.erreur).toContain('Erreur dans la tâche « cassee »');
    expect(r.code).toBe(1);
  });

  it('un programme qui attend ce qui n’arrivera jamais le dit', () => {
    const r = lancer(programme('programme :', '>variable m = canal', '>recevoir x depuis m', '>afficher x'));
    expect(r.code).toBe(1);
    expect(r.erreur).toContain('le programme attend encore, et plus rien ne peut arriver');
  });

  it('les erreurs à la compilation ; une page lance ses tâches dans un événement', () => {
    expect(erreurs(programme('programme :', '>variable m = canal', '>envoyer 1 dans m', '>envoyer "a" dans m'))[0]).toContain('ce canal passe des nombres');
    expect(erreurs(programme('programme :', '>variable t = 3', '>attendre t'))[0]).toContain('attend une tâche');
    expect(erreurs(programme('programme :', '>lancer tache inconnue(1)'))[0]).toContain('lance une fonction écrite dans le fichier');
    // Une page lance ses tâches dans un événement ; ce qu'elle affiche se calcule sans attendre.
    expect(erreurs(programme('fonction f avec x :', '>rendre x', '', 'page "accueil" :', '>titre "x"', '>bouton "go"', '>quand l\'utilisateur clique sur "go" :', '>>lancer tache f(1)'))).toEqual([]);
    expect(erreurs(programme('fonction f avec x :', '>rendre x', '', 'page "accueil" :', '>titre "x"', '>lancer tache f(1)'))[0]).toContain("ce qu'une page affiche se calcule sans attendre");
  });
});

describe('les tâches dans une application', () => {
  const PAGE = [
    'fonction compter avec m et n :',
    '>pour chaque i de 1 a n :',
    '>>envoyer i * 2 dans m',
    '>>attendre 5 millisecondes',
    '>fermer m',
    '',
    'page "accueil" :',
    '>titre "T"',
    '>variable total = 0',
    '>texte "{total}"',
    '>bouton "Lancer"',
    '>quand l\'utilisateur clique sur "Lancer" :',
    '>>variable nombres = canal',
    '>>lancer tache compter(nombres, 4) dans t',
    '>>pour chaque v dans nombres :',
    '>>>changer total par total + v',
    '>>attendre t',
  ];

  it('une page lance une tâche dans un événement, sur chaque cible native', () => {
    const { application, diagnostics } = compiler(programme(...PAGE));
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const apple = [...genererProjetApple(application!, { nom: 'a', source: 'a.humalis' }).fichiers.values()].join('\n');
    expect(apple).toContain('@MainActor func compter(m: CanalHumalis, n: Double, _ tacheHumalis: TacheHumalis? = nil) async throws');
    expect(apple).toContain('lancerTacheHumalis("compter"');
    expect(apple).toContain('await prochaineValeurHumalis(');
    const android = [...genererProjetAndroid(application!, { nom: 'a', source: 'a.humalis' }).fichiers.values()].join('\n');
    expect(android).toContain('suspend fun compter(m: Any?, n: Any?, tacheHumalis: TacheHumalis? = null): Any?');
    expect(android).toContain('LectureCanalHumalis(');
    expect(android).toContain('class CanalHumalis');
    const windows = [...genererProjetWindows(application!, { nom: 'a', source: 'a.humalis' }).fichiers.values()].join('\n');
    expect(windows).toContain('public static async Task<object?> Compter(object? m, object? n, TacheHumalis? tacheHumalis = null)');
    expect(windows).toContain('await Taches.Attendre(');
    expect(windows).toContain('public sealed class CanalHumalis');
  });

  it('une fonction qui attend ne s’appelle pas dans ce que la page affiche', () => {
    expect(erreurs(programme('fonction lente avec n :', '>attendre 1 seconde', '>rendre n', '', 'page "a" :', '>titre "A"', '>texte "{lente(1)}"'))[0]).toContain('appelez-la dans un événement');
  });
});

describe('le nombre entier natif', () => {
  it('en Swift, « nombre entier » est un Int ; « + », « - », « * » entre entiers restent des Int', () => {
    const { application } = compiler(readFileSync(new URL('../exemples/entiers.humalis', import.meta.url), 'utf8'));
    const apple = [...genererProjetApple(application!, { nom: 'e', source: 'e.humalis' }).fichiers.values()].join('\n');
    expect(apple).toContain('@MainActor func factorielle(n: Int) -> Int');
    expect(apple).toContain('return foisEntierHumalis(n, factorielle(n: moinsEntierHumalis(n, 1)))');
    expect(apple).toContain('entierDeHumalisEssai(saisie, "la fonction « factorielle » (n)")');
    expect(apple).toContain('func foisEntierHumalis(_ a: Int, _ b: Int) -> Int');
  });
});

describe('l’exemple du niveau 5', () => {
  it('compile sans erreur', () => {
    const r = compiler(readFileSync(new URL('../exemples/contrats-et-unites.humalis', import.meta.url), 'utf8'));
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  });
});
