import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { compiler } from '../src/compilateur.js';
import { genererProgramme } from '../src/cibles/programme/projet.js';
import { genererProgrammeC } from '../src/cibles/c/projet.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { MOTEUR_JS } from '../src/cibles/moteur/execution.js';
import { egauxHumalis } from '../src/cibles/web/generaliste.js';
import { genererProjetStatique, LISTES_JS } from '../src/cibles/statique/projet.js';
import { genererProgrammeGodot } from '../src/cibles/godot/gdscript.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { executerKotlinJvm, outilsJvm } from './aide-kotlin-jvm.js';
import { erreurs } from './analyse/aide.js';

// Dans « pour chaque auto dans trafic : », « changer auto.z par … » change la fiche dans la liste, partout pareil.
const PROGRAMME = `fonction avancer avec trafic :
    pour chaque auto dans trafic :
        changer auto.z par auto.z + 1
    rendre trafic

programme :
    variable trafic = [fiche avec z 1 et nom "a", fiche avec z 5 et nom "b"]
    variable gardee = trafic
    pour chaque auto dans trafic :
        changer auto.z par auto.z + 1
        changer auto.nom par "{auto.nom}!"
        afficher "{auto.nom} {auto.z}"
    afficher en json de trafic
    afficher en json de gardee

    variable nombres = [1, 2, 3]
    pour chaque n dans nombres :
        changer n par n * 10
    afficher en json de nombres

    variable apres = avancer(trafic)
    afficher en json de apres
    afficher en json de trafic

    pour chaque auto dans trafic dont z est superieur a 5 :
        changer auto.z par 0
    afficher en json de trafic

    variable tirs = [fiche avec y 1, fiche avec y 2, fiche avec y 2, fiche avec y 3, fiche avec y 9]
    pour chaque tir dans tirs :
        changer tir.y par tir.y + 1
        si tir.y est egal a 3 :
            retirer tir de tirs
            passer au suivant
        changer tir.y par tir.y * 2
    afficher en json de tirs

    variable restants = [fiche avec y 1, fiche avec y 2, fiche avec y 3]
    pour chaque r dans restants :
        si r.y est egal a 2 :
            arreter
        changer r.y par 7
        ajouter (fiche avec y 100) a restants
    afficher en json de restants

    variable jeu = fiche avec nom "pong" et balles [fiche avec x 1, fiche avec x 2]
    pour chaque balle dans jeu.balles :
        changer balle.x par balle.x + nombre de jeu.balles
    afficher en json de jeu

    variable rangees = [fiche avec cases [1, 2], fiche avec cases [3]]
    pour chaque rangee dans rangees :
        pour chaque valeur dans rangee.cases :
            changer valeur par valeur + 1
    afficher en json de rangees

    variable grille = [[1, 2], [3, 4]]
    pour chaque ligne1 dans grille :
        pour chaque valeur dans ligne1 :
            changer valeur par valeur * 2
        ajouter 9 a ligne1
    afficher en json de grille

    variable vide = [fiche avec z 1]
    retirer (element 1 de vide) de vide
    pour chaque v dans vide :
        changer v.z par 2
    afficher en json de vide

    variable vus = []
    pour chaque i de 1 a 9 :
        ajouter i a vus
        si i est egal a 3 :
            changer i par i + 4
            passer au suivant
    afficher en json de vus
`;

const SORTIE = `a! 2
b! 6
[{"nom":"a!","z":2},{"nom":"b!","z":6}]
[{"nom":"a","z":1},{"nom":"b","z":5}]
[10,20,30]
[{"nom":"a!","z":3},{"nom":"b!","z":7}]
[{"nom":"a!","z":2},{"nom":"b!","z":6}]
[{"nom":"a!","z":2},{"nom":"b!","z":0}]
[{"y":4},{"y":8},{"y":20}]
[{"y":7},{"y":2},{"y":3},{"y":100}]
{"balles":[{"x":3},{"x":4}],"nom":"pong"}
[{"cases":[2,3]},{"cases":[4]}]
[[2,4,9],[6,8,9]]
[]
[1,2,3,8,9]
`;

/** Le même scénario en fonctions, pour les cibles qui n'ont pas de bloc « programme : ». */
const FONCTIONS = `fonction fiches rend texte :
    variable trafic = [fiche avec z 1 et nom "a", fiche avec z 5 et nom "b"]
    variable gardee = trafic
    pour chaque auto dans trafic :
        changer auto.z par auto.z + 1
        changer auto.nom par "{auto.nom}!"
    rendre "{en json de trafic} {en json de gardee}"

fonction filtre rend texte :
    variable trafic = [fiche avec z 2, fiche avec z 6]
    pour chaque auto dans trafic dont z est superieur a 5 :
        changer auto.z par 0
    rendre en json de trafic

fonction tirs rend texte :
    variable l = [fiche avec y 1, fiche avec y 2, fiche avec y 2, fiche avec y 3, fiche avec y 9]
    pour chaque tir dans l :
        changer tir.y par tir.y + 1
        si tir.y est egal a 3 :
            retirer tir de l
            passer au suivant
        changer tir.y par tir.y * 2
    rendre en json de l

fonction balles rend texte :
    variable jeu = fiche avec nom "pong" et balles [fiche avec x 1, fiche avec x 2]
    pour chaque balle dans jeu.balles :
        changer balle.x par balle.x + nombre de jeu.balles
    rendre en json de jeu

fonction grille rend texte :
    variable g = [[1, 2], [3, 4]]
    pour chaque rangee dans g :
        pour chaque valeur dans rangee :
            changer valeur par valeur * 2
        ajouter 9 a rangee
    rendre en json de g

fonction compteur avec n rend texte :
    variable vus = []
    pour chaque i de 1 a n :
        ajouter i a vus
        si i est egal a 3 :
            changer i par i + 4
            passer au suivant
    pour chaque i de 2,9 a 4 :
        changer i par i + 1
        ajouter i a vus
    rendre en json de vus

page "a" :
    titre "A"
    variable taches = [fiche avec nom "Pain" et fait faux, fiche avec nom "Lait" et fait faux]
    calcul triees = trier taches par nom
    pour chaque t dans taches :
        bouton "Fait {t.nom}" avec nom "fait"
        quand l'utilisateur clique sur "fait" :
            changer t.fait par vrai
    pour chaque t dans triees :
        bouton "Attendre {t.nom}" avec nom "attendre"
        quand l'utilisateur clique sur "attendre" :
            attendre 1 secondes
            changer t.fait par faux
    texte "{fiches()} {filtre()} {tirs()} {balles()} {grille()} {compteur(9)}"
`;
const RENDUS = [
  '[{"nom":"a!","z":2},{"nom":"b!","z":6}] [{"nom":"a","z":1},{"nom":"b","z":5}]',
  '[{"z":2},{"z":0}]',
  '[{"y":4},{"y":8},{"y":20}]',
  '{"balles":[{"x":3},{"x":4}],"nom":"pong"}',
  '[[2,4,9],[6,8,9]]',
  '[1,2,3,8,9,3,5]',
];

const ecrire = (fichiers: Map<string, string>) => {
  const dossier = mkdtempSync(join(tmpdir(), 'humalis-boucle-'));
  for (const [chemin, contenu] of fichiers) {
    mkdirSync(dirname(join(dossier, chemin)), { recursive: true });
    writeFileSync(join(dossier, chemin), contenu);
  }
  return dossier;
};
const application = (source: string) => {
  const r = compiler(source);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return r.application!;
};

describe('« pour chaque » : changer la fiche la change dans la liste', () => {
  it('dans un programme Node', () => {
    const dossier = ecrire(genererProgramme(application(PROGRAMME), { nom: 'boucle', source: 'boucle.humalis' }));
    try {
      const r = spawnSync(process.execPath, [join(dossier, 'programme.mjs')], { encoding: 'utf8', timeout: 20_000 });
      expect(r.stderr).toBe('');
      expect(r.stdout).toBe(SORTIE);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  });

  it('en C, avec la même sortie', { timeout: 120_000 }, () => {
    const dossier = ecrire(genererProgrammeC(application(PROGRAMME), { nom: 'boucle', source: 'boucle.humalis' }));
    try {
      const c = spawnSync('make', ['-C', dossier], { encoding: 'utf8', timeout: 110_000 });
      expect(c.status, c.stderr).toBe(0);
      const r = spawnSync(join(dossier, 'programme'), [], { encoding: 'utf8', timeout: 20_000 });
      expect(r.stderr).toBe('');
      expect(r.stdout).toBe(SORTIE);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  });

  const godot = process.env.HUMALIS_GODOT;
  it.skipIf(!godot)('dans Godot, avec la même sortie', { timeout: 120_000 }, () => {
    const { fichiers, diagnostics } = genererProgrammeGodot(application(PROGRAMME), { nom: 'boucle', source: 'boucle.humalis' });
    expect(diagnostics).toEqual([]);
    const dossier = ecrire(fichiers);
    try {
      const r = spawnSync(godot!, ['--headless', '--path', dossier], { encoding: 'utf8', timeout: 110_000, env: { ...process.env, HUMALIS_DOSSIER: dossier } });
      expect(r.stdout.replace(/^Godot Engine v[^\n]*\n\n?/, '')).toBe(SORTIE);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  });

  const jvm = outilsJvm();
  it.skipIf('raison' in jvm)('en Kotlin', { timeout: 240_000 }, () => {
    const { fichiers } = genererProjetAndroid(application(FONCTIONS), { nom: 'Boucle', source: 'boucle.humalis' });
    const lire = (nom: string) => [...fichiers].find(([c]) => c.endsWith(`/${nom}.kt`))![1];
    const paquet = lire('Valeurs').match(/^package (.+)$/m)![1]!;
    const essai = `package ${paquet}\n\nfun main() {\n${['fiches()', 'filtre()', 'tirs()', 'balles()', 'grille()', 'compteur(9.0)'].map((f) => `    println(${f})`).join('\n')}\n}\n`;
    const dossier = ecrire(new Map([['Valeurs.kt', lire('Valeurs')], ['Formats.kt', lire('Formats')], ['Fonctions.kt', lire('Fonctions')], ['Essai.kt', essai]]));
    try {
      expect(executerKotlinJvm(jvm, dossier, ['Valeurs.kt', 'Formats.kt', 'Fonctions.kt', 'Essai.kt'], `${paquet}.EssaiKt`).trimEnd().split('\n')).toEqual(RENDUS);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  });

  it.skipIf(process.platform !== 'darwin')('en Swift, avec toute l’application et sans avertissement', { timeout: 300_000 }, () => {
    const projet = genererProjetApple(application(FONCTIONS), { nom: 'Boucle', source: 'boucle.humalis' });
    const swift = new Map([...projet.fichiers].filter(([c, contenu]) => c.endsWith('.swift') && typeof contenu === 'string' && !contenu.includes('@main')));
    swift.set('main.swift', 'import Foundation\nMainActor.assumeIsolated {\n  do { for f in [fiches, filtre, tirs, balles, grille] { print(try f()) }; print(try compteur(n: 9)) } catch { print("ERREUR \\(error)") }\n}\n');
    const dossier = ecrire(swift);
    try {
      const c = spawnSync('swiftc', ['-swift-version', '6', '-Onone', ...swift.keys(), '-o', 'essai'], { cwd: dossier, encoding: 'utf8', timeout: 280_000 });
      expect(c.stderr.split('\n').filter((l) => /(error|warning):/.test(l))).toEqual([]);
      expect(spawnSync(join(dossier, 'essai'), [], { encoding: 'utf8', timeout: 20_000 }).stdout.trimEnd().split('\n')).toEqual(RENDUS);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  });

  const dotnet = process.env.HUMALIS_DOTNET ?? 'dotnet';
  it.skipIf(spawnSync(dotnet, ['--version']).status !== 0)('en C#', { timeout: 240_000 }, () => {
    const { fichiers } = genererProjetWindows(application(FONCTIONS), { nom: 'Boucle', source: 'boucle.humalis' });
    const lire = (nom: string) => [...fichiers].find(([c]) => c.endsWith(`/${nom}.cs`))![1];
    const dossier = ecrire(new Map([
      ['Essai.csproj', '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><OutputType>Exe</OutputType><TargetFramework>net10.0</TargetFramework><Nullable>enable</Nullable></PropertyGroup></Project>'],
      ['Valeurs.cs', lire('Valeurs')],
      ['Fonctions.cs', lire('Fonctions')],
      ['Langues.cs', 'namespace Humalis;\npublic static class Langues\n{\n    public static string Actuelle => "fr";\n    public static System.Globalization.CultureInfo Culture => V.Fr;\n    public static string T(params (string code, string texte)[] v) => v.Length > 0 ? v[0].texte : "";\n}\n'],
      ['Programme.cs', ['Fiches()', 'Filtre()', 'Tirs()', 'Balles()', 'Grille()', 'Compteur(9d)'].map((f) => `System.Console.WriteLine(Humalis.Fonctions.${f});`).join('\n')],
    ]));
    try {
      const r = spawnSync(dotnet, ['run', '--nologo'], { cwd: dossier, encoding: 'utf8', timeout: 230_000 });
      expect(r.status, r.stdout + r.stderr).toBe(0);
      expect(r.stdout.trimEnd().split('\n')).toEqual(RENDUS);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  });

  it('une liste calculée n’a pas de place où changer : une erreur le dit, avec la bonne écriture', () => {
    const boucle = (liste: string) => erreurs(`programme :\n    variable l = [fiche avec z 2, fiche avec z 1]\n    calcul petits = l dont z est inferieur a 2\n    pour chaque x dans ${liste} :\n        changer x.z par 0\n`);
    expect(boucle('l')).toEqual([]);
    expect(boucle('trier l par z')[0]).toContain('5 : « x » ne peut pas changer ici : cette boucle parcourt une liste calculée');
    expect(boucle('petits')[0]).toContain('« petits » est un calcul');
    expect(boucle('[fiche avec z 1]')[0]).toContain('liste calculée');
  });

  it('refuse de retirer une autre fiche, ou de remplacer la liste, pendant qu’on change les siennes', () => {
    const boucle = (action: string) => erreurs(`programme :\n    variable l = [fiche avec z 2, fiche avec z 1]\n    variable autre = fiche avec z 1\n    pour chaque x dans l :\n        changer x.z par 0\n        ${action}\n`);
    expect(boucle('retirer x de l')).toEqual([]);
    expect(boucle('changer element 2 de l par autre')).toEqual([]);
    expect(boucle('retirer autre de l')[0]).toContain('6 : ');
    expect(boucle('changer l par []')[0]).toContain('6 : ');
    expect(boucle('si x.z est egal a 0 :\n            changer l par []\n            arreter')).toEqual([]);
  });
});

// Le même sens dans la page : le bouton d'une ligne change la fiche de cette ligne, dans la liste.
const TACHES = `page "taches" :
    variable taches = [fiche avec nom "Pain" et fait faux, fiche avec nom "Lait" et fait faux, fiche avec nom "Lait" et fait faux]
    variable dossier = fiche avec titre "Sac" et objets [fiche avec nom "Clé" et n 1, fiche avec nom "Clé" et n 1]
    variable listes = [fiche avec nom "A" et points [fiche avec v 1, fiche avec v 2], fiche avec nom "B" et points [fiche avec v 1]]
    titre "Tâches"
    pour chaque t dans taches :
        bouton "Fait" avec nom "fait"
        quand l'utilisateur clique sur "fait" :
            changer t.fait par vrai
            changer t.nom par "{t.nom}!"
        bouton "Oter" avec nom "oter"
        quand l'utilisateur clique sur "oter" :
            retirer t de taches
    pour chaque r dans taches dont fait est faux :
        bouton "Reste" avec nom "reste"
        quand l'utilisateur clique sur "reste" :
            changer r.nom par "{r.nom}?"
    pour chaque o dans dossier.objets :
        bouton "Objet" avec nom "objet"
        quand l'utilisateur clique sur "objet" :
            changer o.n par o.n + 1
    pour chaque l dans listes :
        pour chaque p dans l.points :
            bouton "Point" avec nom "point"
            quand l'utilisateur clique sur "point" :
                changer p.v par p.v + 10
    pour chaque a1 dans taches :
        bouton "Attendre" avec nom "attendre"
        quand l'utilisateur clique sur "attendre" :
            attendre 1 secondes
            changer a1.nom par "{a1.nom}*"
    texte "{en json de taches} {en json de dossier} {en json de listes}" avec nom "etat"
`;

const TRI = `page "tri" :
    variable taches = [fiche avec id 1 et nom "Pain" et fait faux, fiche avec id 2 et nom "Eau" et fait faux]
    calcul triees = trier taches par nom
    calcul restantes = taches dont fait est faux
    titre "Tri"
    pour chaque t dans triees :
        bouton "Trie {t.nom}" avec nom "trie"
        quand l'utilisateur clique sur "trie" :
            changer t.fait par vrai
    pour chaque r dans restantes :
        bouton "Reste {r.nom}" avec nom "reste"
        quand l'utilisateur clique sur "reste" :
            changer r.nom par "{r.nom}?"
    pour chaque x dans trier (taches dont fait est vrai) par nom :
        bouton "Defaire" avec nom "defaire"
        quand l'utilisateur clique sur "defaire" :
            changer x.fait par faux
    texte "{en json de taches}"
`;

/** La page produite, sans navigateur : ses listes rendent leurs lignes, un clic joue l'événement de la n-ième. */
async function page(source: string) {
  const couche = [...genererProjetMoteur(application(source), { nom: 'a', source: 'a.humalis' })].find(([c]) => c.startsWith('src/couches/') && c.endsWith('.js'))![1];
  const { signal } = (await import(/* @vite-ignore */ `data:text/javascript,${encodeURIComponent(MOTEUR_JS)}#${Math.random()}`)) as { signal: <T>(v: T) => { v: T; x: T } };
  const code = couche.replace(/^import .*$/gm, '').replace('export default ', '');
  type Boite = { v: unknown };
  const listes: { liste: () => unknown[]; lier: (r: string[], v: Boite, rang: Boite) => void }[] = [];
  const boites: Boite[] = [];
  let attente: () => void = () => {};
  let clics: Record<string, (() => unknown)[]> = {};
  let chemin = '';
  const chaque = (_r: unknown, liste: () => unknown[], _g: unknown, lier: (r: string[], v: Boite, rang: Boite) => void) => {
    if (chemin === '') listes.push({ liste, lier });
    else dessiner({ liste, lier }, `${chemin}/${Object.keys(clics).filter((c) => c.startsWith(`${chemin}/`)).length}`);
  };
  const dessiner = ({ liste, lier }: (typeof listes)[number], nom: string) => {
    liste().forEach((v, i) => {
      chemin = `${nom}.${i + 1}`;
      clics[chemin] = [];
      const ici = chemin;
      const r = new Proxy([] as string[], { get: () => ici });
      lier(r, { v }, { v: i + 1 });
    });
    chemin = '';
  };
  new Function('signal', 'chaque', 'ecouter', 'texte', 'gabarit', 'calcul', 'egauxHumalis', 'attendreHumalis', `${LISTES_JS}\n${code}\ncouche([], {});`)(
    (v: unknown) => { const b = signal(v); boites.push(b); return b; },
    chaque,
    (r: string, _e: string, f: () => unknown) => clics[r]!.push(f),
    () => {}, () => () => {}, (f: () => unknown) => f, egauxHumalis,
    () => new Promise<void>((suite) => { attente = suite; }),
  );
  return {
    boites,
    finirAttente: async () => { attente(); await new Promise((f) => setTimeout(f)); },
    /** Clique sur le n-ième bouton de la ligne (« 2 » ou « 1/0.2 ») de la liste. */
    clic: (liste: number, ligne: number, bouton = 0) => {
      clics = {};
      dessiner(listes[liste]!, String(liste));
      void clics[`${liste}.${ligne}`]![bouton]!();
    },
  };
}

describe('« pour chaque » dans la page : le bouton d’une ligne change sa fiche', () => {
  const noms = (b: { v: unknown }) => (b.v as { nom: string }[]).map((t) => t.nom);

  it('la bonne ligne, même entre deux fiches identiques, dans la liste ou dans « … dont … »', async () => {
    const p = await page(TACHES);
    p.clic(0, 3);
    expect(p.boites[0]!.v).toEqual([{ nom: 'Pain', fait: false }, { nom: 'Lait', fait: false }, { nom: 'Lait!', fait: true }]);
    p.clic(1, 2);
    expect(noms(p.boites[0]!)).toEqual(['Pain', 'Lait?', 'Lait!']);
    p.clic(2, 2);
    expect(p.boites[1]!.v).toEqual({ titre: 'Sac', objets: [{ nom: 'Clé', n: 1 }, { nom: 'Clé', n: 2 }] });
  });

  it('après une attente, la fiche est retrouvée si elle a bougé, et ne revient pas si elle est partie', async () => {
    const p = await page(TACHES);
    p.clic(4, 3);
    p.clic(0, 1, 1);
    await p.finirAttente();
    expect(noms(p.boites[0]!)).toEqual(['Lait', 'Lait*']);
    p.clic(4, 1);
    p.clic(0, 1, 1);
    await p.finirAttente();
    expect(noms(p.boites[0]!)).toEqual(['Lait*']);
  });

  it('une liste triée, ou un calcul de la page : la fiche change dans la liste d’origine', async () => {
    const p = await page(TRI);
    p.clic(0, 2);
    expect(p.boites[0]!.v).toEqual([{ id: 1, nom: 'Pain', fait: true }, { id: 2, nom: 'Eau', fait: false }]);
    p.clic(1, 1);
    expect(noms(p.boites[0]!)).toEqual(['Pain', 'Eau?']);
    p.clic(2, 1);
    expect(p.boites[0]!.v).toEqual([{ id: 1, nom: 'Pain', fait: false }, { id: 2, nom: 'Eau?', fait: false }]);
  });

  it('une liste écrite sur place est refusée, avec la ligne du changement', () => {
    expect(erreurs('page "a" :\n    titre "A"\n    pour chaque x dans [1, 2] :\n        bouton "B{x}" avec nom "b"\n        quand l\'utilisateur clique sur "b" :\n            changer x par 3\n')[0]).toContain('6 : « x » ne peut pas changer ici');
  });

  it('un composant ne change pas ce que la page lui donne, ni une fiche d’une liste reçue', () => {
    const composant = (...lignes: string[]) => erreurs(['composant "Carte" :', '    parametre liste1', ...lignes.map((l) => `    ${l}`), 'page "a" :', '    titre "A"', '    Carte avec liste1 [fiche avec z 1]'].join('\n'));
    const clic = (action: string) => ['bouton "B"', 'quand l\'utilisateur clique sur "B" :', `    ${action}`];
    expect(composant(...clic('changer liste1 par []'))[0]).toContain('5 : « liste1 » est un paramètre de ce composant');
    expect(composant(...clic('ajouter 3 a liste1'))[0]).toContain('« liste1 » est un paramètre de ce composant');
    expect(composant('pour chaque x dans liste1 :', ...clic('changer x.z par 2').map((l) => `    ${l}`))[0]).toContain('6 : « liste1 » est un paramètre de ce composant');
    expect(composant('variable copie = liste1', ...clic('changer copie par []'))).toEqual([]);
  });

  it('Android et Windows donnent la position de la ligne, et Kotlin change une copie de son paramètre', () => {
    const kotlin = [...genererProjetAndroid(application(TACHES), { nom: 'T', source: 't.humalis' }).fichiers].find(([c]) => c.endsWith('/PageTaches.kt'))![1];
    expect(kotlin).toContain('for ((depuisZero, t) in liste(taches).withIndex()) {');
    expect(kotlin).toContain('val ligneDeT1: Any? = (depuisZero + 1).toDouble()');
    expect(kotlin).toMatch(/suspend fun quandCliqueFait\(t: Any\?, ligneDeT1: Any\?\) \{\n\s+var t = t\n/);
    const cs = [...genererProjetWindows(application(TACHES), { nom: 'T', source: 't.humalis' }).fichiers].find(([c]) => c.endsWith('PageTaches.cs'))![1];
    expect(cs).toMatch(/\(t, (hRang\d+)\) => UI\.Pile\(\s*UI\.Bouton\(\(\) => "Fait", \(\) => QuandCliqueFait\(t, \(double\)\(\1 \+ 1\)\)/);
  });

  it('une liste à puces donne aussi la position de ses lignes', () => {
    const source = 'page "puces" :\n    titre "P"\n    variable taches = ["a", "b"]\n    liste :\n        pour chaque t dans taches :\n            bouton "B{t}" avec nom "b"\n            quand l\'utilisateur clique sur "b" :\n                changer t par "{t}!"\n';
    const swift = [...genererProjetApple(application(source), { nom: 'T', source: 't.humalis' }).fichiers].find(([c]) => c.endsWith('PagePuces.swift'))![1];
    expect(swift).toMatch(/position, t(_?) in\n\s+let ligneDeT1 = Double\(position \+ 1\)/);
    const statique = [...genererProjetStatique(application(source), { nom: 'T', source: 't.humalis' })].find(([c]) => c.endsWith('pages/accueil.js') || c.endsWith('pages/puces.js'))![1];
    expect(statique).toContain('ligneDeT1 = depuisZero + 1) => ');
  });
});
