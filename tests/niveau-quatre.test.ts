import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compiler } from '../src/compilateur.js';
import { compilerProjet } from '../src/fichiers.js';
import { genererProgramme } from '../src/cibles/programme/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { evaluer, nouvelleSession } from '../src/outils/essayer.js';
import { programme, erreurs } from './analyse/aide.js';

// Le niveau 4 : « rien » vérifié, les nombres entiers, les sortes libres, les ensembles, la bibliothèque, les paquets
// (interne, versions, verrou) et « humalis essayer ». Les constructions natives (Xcode, Gradle, dotnet) de
// exemples/types-et-ensembles.humalis sont dans scripts/verifier-natifs.mjs.

const cli = new URL('../dist/cli.js', import.meta.url).pathname;

function lancer(source: string) {
  const r = compiler(source);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  const dossier = mkdtempSync(join(tmpdir(), 'humalis-niveau-quatre-'));
  try {
    writeFileSync(join(dossier, 'programme.mjs'), genererProgramme(r.application!, { nom: 'n4', source: 'n4.humalis' }).get('programme.mjs')!);
    const fini = spawnSync(process.execPath, ['programme.mjs'], { cwd: dossier, encoding: 'utf8' });
    return { code: fini.status, sortie: fini.stdout, erreur: fini.stderr };
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

const CLIENT = ['type client :', '>nom : texte', '>ville : texte', ''];

describe('« rien » vérifié', () => {
  it('un champ lu sur une valeur peut-être rien est refusé ; vérifiée, elle se lit', () => {
    expect(erreurs(programme(...CLIENT, 'fonction ville_de avec c (client ou rien) rend texte :', '>rendre c.ville', '', 'programme :', '>afficher "x"'))[0]).toContain('« c » peut être rien ici');
    expect(erreurs(programme(...CLIENT, 'fonction ville_de avec c (client ou rien) rend texte :', '>si c est rien :', '>>rendre "?"', '>rendre c.ville', '', 'programme :', '>afficher ville_de(rien)'))).toEqual([]);
    expect(erreurs(programme(...CLIENT, 'fonction ville_de avec c (client ou rien) rend texte :', '>si c est different de rien et c.ville est egal a "Lyon" :', '>>rendre c.ville', '>rendre "?"', '', 'programme :', '>afficher ville_de(rien)'))).toEqual([]);
  });

  it('une variable = rien se vérifie ; une requête la remplit ; la vue affiche vide sans erreur', () => {
    expect(erreurs(programme('programme :', '>variable lu = rien', '>afficher lu.nom'))[0]).toContain('« lu » peut être rien ici');
    expect(erreurs(programme('programme :', '>variable lu = rien', '>envoyer requete vers "https://exemple.fr" dans lu', '>afficher lu.nom'))).toEqual([]);
    expect(erreurs(programme('page "a" :', '>titre "A"', '>variable lu = rien', '>texte "{lu.nom}"'))).toEqual([]);
  });

  it('une fonction qui peut rendre rien le dit ; sa valeur se vérifie avant de passer à un paramètre typé', () => {
    expect(erreurs(programme('fonction nom_de avec n (nombre) rend texte :', '>si n est egal a 0 :', '>>rendre rien', '>rendre "un"', '', 'programme :', '>afficher nom_de(1)'))[0]).toContain('et ici elle peut rendre rien');
    const source = programme(...CLIENT, 'fonction trouver avec n (texte) rend client ou rien :', '>rendre rien', '', 'fonction ville_de avec c (client) rend texte :', '>rendre c.ville', '', 'programme :', '>variable c = trouver("Awa")', '>afficher ville_de(c)');
    expect(erreurs(source)[0]).toContain('peut être rien ici. Vérifiez-la avant');
  });
});

describe('les nombres entiers et les sortes libres', () => {
  it('« nombre entier » : refusé à la compilation quand c’est écrit, vérifié à l’exécution sinon', () => {
    const f = ['fonction suivant avec rang (nombre entier) rend nombre entier :', '>rendre rang + 1', ''];
    expect(erreurs(programme(...f, 'programme :', '>afficher suivant(2,5)'))[0]).toContain('attend un nombre entier pour « rang » ; 2,5');
    expect(lancer(programme(...f, 'programme :', '>afficher suivant(3)')).sortie).toBe('4\n');
    const r = lancer(programme(...f, 'programme :', '>variable x = 5 / 2', '>afficher suivant(x)'));
    expect(r.erreur).toContain('la fonction « suivant » (rang) attend un nombre entier ; 2,5 n\'en est pas un.');
  });

  it('« quelque chose » rend la sorte reçue ; deux sortes différentes pour une même sorte sont refusées', () => {
    const f = ['fonction dernier avec l (liste de quelque chose) rend la meme chose :', '>rendre element (nombre de l) de l', ''];
    expect(erreurs(programme(...f, 'programme :', '>afficher majuscules de dernier(["a", "b"])'))).toEqual([]);
    expect(erreurs(programme(...f, 'programme :', '>afficher majuscules de dernier([1, 2])'))[0]).toContain('« majuscules de »');
    expect(erreurs(programme('fonction paire avec x (quelque chose) et y (quelque chose) :', '>rendre [x, y]', '', 'programme :', '>afficher nombre de paire(1, "deux")'))[0]).toContain('deux fois, de sortes différentes');
  });
});

describe('les ensembles et la bibliothèque', () => {
  it('calcule comme attendu (et l’empreinte est celle de SHA-256)', () => {
    const r = lancer(programme('programme :',
      '>variable vus = ensemble de ["Lyon", "Paris", "Lyon"]', '>ajouter "Lyon" a vus', '>ajouter "Nice" a vus', '>afficher nombre de vus',
      '>variable gauche = ensemble de [1, 2, 3]', '>variable droite = ensemble de [2, 3, 4]',
      '>afficher joindre (union de gauche et droite) avec " "', '>afficher joindre (intersection de gauche et droite) avec " "', '>afficher joindre (difference de gauche et droite) avec " "',
      '>afficher "{logarithme de 1} {exponentielle de 0} {tangente de 0} {mediane de [3, 1, 2, 10]} {ecart type de [2, 4, 4, 4, 5, 5, 7, 9]}"',
      '>afficher joindre (inverse de [1, 2, 3]) avec " "', '>afficher inverse de "abc"', '>afficher joindre (sans doublons de [1, 1, 2]) avec " "', '>afficher joindre (elements 2 a 3 de [10, 20, 30, 40]) avec " "',
      '>afficher empreinte de "abc"', '>afficher longueur de identifiant unique', '>afficher en base64 de "Bonjour é"', '>afficher depuis base64 de "Qm9uam91ciDDqQ=="',
      '>variable lignes = lire csv "nom;age{saut de ligne}Awa;30{saut de ligne}Léo;12"', '>afficher nombre de lignes', '>afficher en csv de lignes',
      '>variable d = dictionnaire vide', '>changer valeur de "a" dans d par 1', '>changer valeur de "b" dans d par 2', '>retirer la cle "a" de d', '>afficher joindre (cles de d) avec ","',
    ));
    expect(r.erreur).toBe('');
    expect(r.sortie).toBe('3\n1 2 3 4\n2 3\n1\n0 1 0 2,5 2\n3 2 1\ncba\n1 2\n20 30\nba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad\n36\nQm9uam91ciDDqQ==\nBonjour é\n2\nnom;age\r\nAwa;30\r\nLéo;12\nb\n');
  });

  it('Swift, Kotlin et C# : les mêmes outils, l’ajout sans doublon et le retrait de clé', () => {
    const application = compiler(readFileSync(new URL('../exemples/types-et-ensembles.humalis', import.meta.url), 'utf8')).application!;
    const apple = [...genererProjetApple(application, { nom: 'a', source: 'a.humalis' }).fichiers.values()].join('\n');
    expect(apple).toContain('func empreinteHumalis(_ texte: String) -> String');
    expect(apple).toMatch(/if !\w+\.contains\(/);
    expect(apple).toContain('retirerCleHumalis(');
    expect(apple).toMatch(/func chercher\(clients: \[Fiche\d+\], nom: String\) -> Fiche\d+\?/);
    const android = [...genererProjetAndroid(application, { nom: 'a', source: 'a.humalis' }).fichiers.values()].join('\n');
    expect(android).toContain('ajouterUniqueHumalis(');
    expect(android).toContain('sansCleHumalis(');
    // « (nombre entier) » : un Long, sans vérification à l'entrée (celui qui appelle convertit).
    expect(android).toContain('fun rangSuivant(rang: Long): Long {');
    expect(android).toContain('return plusEntierHumalis(rang, 1)');
    const windows = [...genererProjetWindows(application, { nom: 'a', source: 'a.humalis' }).fichiers.values()].join('\n');
    expect(windows).toContain('V.AjouterUnique(');
    expect(windows).toContain('V.SansCle(');
    expect(windows).toContain('public static string Empreinte(object? t)');
  });
});

describe('les paquets : interne, versions, verrou', () => {
  const fichiers: Record<string, string> = {
    'projet.humalis': programme('utiliser paquet "prix" version "1.2"', '', 'programme :', '>afficher prix_ttc(10)'),
    'paquets/prix/paquet.humalis': programme('paquet "prix" version "1.2.3"', '', 'interne fonction arrondir avec p :', '>rendre arrondi de p', '', 'fonction prix_ttc avec p :', '>rendre arrondir(p * 1,2)'),
  };

  it('un nom interne s’emploie dans son paquet, pas ailleurs ; la version demandée est vérifiée', () => {
    expect(compilerProjet('projet.humalis', (c) => fichiers[c]).diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const dehors = { ...fichiers, 'projet.humalis': fichiers['projet.humalis']!.replace('prix_ttc(10)', 'arrondir(10)') };
    expect(compilerProjet('projet.humalis', (c) => dehors[c]).diagnostics.map((d) => d.message).join('\n')).toContain('« arrondir » est interne au paquet « prix »');
    const autreVersion = { ...fichiers, 'projet.humalis': fichiers['projet.humalis']!.replace('version "1.2"', 'version "2"') };
    expect(compilerProjet('projet.humalis', (c) => autreVersion[c]).diagnostics.map((d) => d.message).join('\n')).toContain('est en version 1.2.3 ; ce projet demande la version 2.x');
  });

  it('humalis compile écrit le verrou ; un paquet changé ensuite est signalé', () => {
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-verrou-'));
    try {
      for (const [chemin, contenu] of Object.entries(fichiers)) {
        mkdirSync(join(dossier, chemin, '..'), { recursive: true });
        writeFileSync(join(dossier, chemin), contenu);
      }
      const compile = () => spawnSync(process.execPath, [cli, 'compile', 'projet.humalis', '--cible', 'programme', '--sortie', 'sortie'], { cwd: dossier, encoding: 'utf8' });
      expect(compile().status).toBe(0);
      const verrou = JSON.parse(readFileSync(join(dossier, 'humalis.verrou.json'), 'utf8')) as Record<string, { version: string; empreinte: string }>;
      expect(verrou.prix!.version).toBe('1.2.3');
      expect(verrou.prix!.empreinte).toMatch(/^sha256-/);
      writeFileSync(join(dossier, 'paquets/prix/paquet.humalis'), fichiers['paquets/prix/paquet.humalis']!.replace('1,2', '1,25'));
      expect(compile().stderr).toContain('le paquet « prix » a changé depuis humalis.verrou.json, sans changer de version (1.2.3), ses fichiers ont changé');
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 60_000);
});

describe('humalis essayer', () => {
  it('une valeur seule s’affiche ; les variables et les fonctions restent ; ce qui agit dehors est refusé', () => {
    const session = nouvelleSession();
    expect(evaluer(session, '2 + 3').sortie).toBe('5\n');
    expect(evaluer(session, 'variable x = 4').sortie).toBe('');
    expect(evaluer(session, 'fonction double avec n :\n    rendre n * 2').sortie).toBe('');
    expect(evaluer(session, 'double(x)').sortie).toBe('8\n');
    expect(evaluer(session, 'afficher y').erreur).toContain('la variable « y » n\'est pas déclarée');
    expect(evaluer(session, 'ecrire "a" dans le fichier "z.txt"').erreur).toContain('relance chaque ligne');
    expect(evaluer(session, 'majuscules de "abc"').sortie).toBe('ABC\n');
  });
});
