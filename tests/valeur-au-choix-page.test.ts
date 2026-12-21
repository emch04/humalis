/**
 * « … si … sinon … » dans les pages : la valeur au choix du serveur (calcul statut = "termine" si … sinon "en_cours")
 * vaut aussi dans un calcul, un texte, une option d'élément, une fonction et un changement. Entre parenthèses dans une
 * ligne d'élément ; seule en bout de ligne (calcul, variable, rendre, changer … par), sans parenthèses.
 */
import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProgramme } from '../src/cibles/programme/projet.js';
import { genererProgrammeC } from '../src/cibles/c/projet.js';
import { genererProjetStatique } from '../src/cibles/statique/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { executerKotlinJvm, outilsJvm } from './aide-kotlin-jvm.js';
import { programme } from './analyse/aide.js';

/** Les erreurs, syntaxe comprise, comme verifier les donne : « ligne : message ». */
const erreurs = (source: string) => compiler(source).diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`);

const ecrire = (fichiers: Map<string, string>) => {
  const dossier = mkdtempSync(join(tmpdir(), 'humalis-choix-'));
  for (const [chemin, contenu] of fichiers) {
    mkdirSync(dirname(join(dossier, chemin)), { recursive: true });
    writeFileSync(join(dossier, chemin), contenu);
  }
  return dossier;
};

const application = (source: string) => {
  const r = compiler(source);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`)).toEqual([]);
  return r.application!;
};

describe('la valeur au choix dans une page : ce que dit verifier', () => {
  it('s’écrit dans un calcul, un texte, une option, une fonction, un changement, et se suit', () => {
    expect(erreurs(programme(
      'fonction saison avec mois :',
      '>rendre "été" si mois est superieur a 5 sinon "hiver"',
      '',
      'theme :',
      '>mode automatique',
      '',
      'page "accueil" :',
      '>variable lecture = faux',
      '>variable note = 12',
      '>variable mention = ""',
      '>calcul etat = "Lecture" si lecture sinon "Pause"',
      '>calcul niveau = "bien" si note est superieur a 14 sinon "assez bien" si note est superieur a 10 sinon "passable"',
      '>titre "Lecteur"',
      '>texte ("Nuit" si theme est sombre sinon "Jour")',
      '>texte "{etat}, {niveau}, {saison(7)}"',
      '>bouton "Lire" avec description ("Mettre en pause" si lecture sinon "Lire l’épisode")',
      '>quand l\'utilisateur clique sur "Lire" :',
      '>>changer lecture par non lecture',
      '>>changer mention par "relu" si lecture sinon "neuf"',
    ))).toEqual([]);
  });

  it('dit l’autre valeur, garde un seul type, et se met entre parenthèses dans une ligne d’élément', () => {
    const page = (ligne: string) => erreurs(programme('page "accueil" :', '>variable lecture = faux', '>titre "Lecteur"', `>${ligne}`));
    expect(page('texte ("Lecture" si lecture)')[0]).toMatch(/^4 : .*une valeur au choix dit aussi l’autre valeur/);
    expect(page('texte ("Lecture" si lecture sinon 3)')[0]).toMatch(/^4 : les deux valeurs d’un choix ont le même type : « "Lecture" » est un texte, « 3 » un nombre\./);
    expect(page('texte "Lecture" si lecture sinon "Pause"')[0]).toMatch(/^4 : mettez le choix entre parenthèses : texte \("…" si … sinon "…"\)/);
    expect(page('calcul etat = 1 si lecture sinon "Pause"')[0]).toMatch(/^4 : les deux valeurs d’un choix ont le même type/);
  });
});

describe('la valeur au choix dans une page : le contenu de départ suit le choix', () => {
  const SOURCE = programme(
    'page "accueil" :',
    '>variable sombre = vrai',
    '>calcul accueil = "Bonsoir" si sombre sinon "Bonjour"',
    '>titre "Accueil"',
    '>texte ("Nuit" si sombre sinon "Jour")',
    '>texte "{accueil}"',
  );

  it('le site statique écrit la bonne branche dans son HTML, et le choix dans son script', () => {
    const fichiers = genererProjetStatique(application(SOURCE), { nom: 'essai', source: 'a.humalis' });
    const html = fichiers.get('index.html') as string;
    expect(html).toContain('>Nuit<');
    expect(html).toContain('>Bonsoir<');
    expect(html).not.toContain('>Jour<');
    const script = [...fichiers.values()].filter((v): v is string => typeof v === 'string').join('\n');
    expect(script).toMatch(/\(sombre\) \? 'Nuit' : 'Jour'|sombre \? 'Nuit' : 'Jour'/);
  });

  it('le site (moteur) aussi, et le choix se suit pendant que la page vit', () => {
    const fichiers = genererProjetMoteur(application(SOURCE), { nom: 'essai', source: 'a.humalis' });
    const tout = [...fichiers.values()].filter((v): v is string => typeof v === 'string').join('\n');
    expect(tout).toContain('>Nuit<');
    expect(tout).toMatch(/sombre\.v\) \? 'Nuit' : 'Jour'|sombre\.v \? 'Nuit' : 'Jour'/);
  });
});

// Une fonction qui choisit, jouée pour de vrai dans chaque langage.
const FONCTIONS = programme(
  'fonction mention avec note :',
  '>rendre "très bien" si note est superieur a 16 sinon "bien" si note est superieur a 14 sinon "passable"',
  '',
  'fonction signe avec x :',
  '>calcul s = 1 si x est superieur a 0 sinon -1',
  '>rendre s * 10',
  '',
  'page "accueil" :',
  '>titre "Mentions"',
  '>texte "{mention(18)} {mention(15)} {mention(8)} {signe(3)} {signe(-2)}"',
);
const RENDUS = ['très bien', 'bien', 'passable', '10', '-10'];

const PROGRAMME = programme(
  'fonction mention avec note :',
  '>rendre "très bien" si note est superieur a 16 sinon "bien" si note est superieur a 14 sinon "passable"',
  '',
  'programme :',
  '>afficher mention(18)',
  '>afficher mention(15)',
  '>afficher mention(8)',
  '>variable n = 4',
  '>calcul signe = "positif" si n est superieur a 0 sinon "négatif"',
  '>afficher signe',
);
const SORTIE = 'très bien\nbien\npassable\npositif\n';

describe('la valeur au choix, jouée dans chaque langage', () => {
  it('dans un programme Node', () => {
    const dossier = ecrire(genererProgramme(application(PROGRAMME), { nom: 'choix', source: 'choix.humalis' }));
    try {
      const r = spawnSync(process.execPath, [join(dossier, 'programme.mjs')], { encoding: 'utf8', timeout: 20_000 });
      expect(r.stderr).toBe('');
      expect(r.stdout).toBe(SORTIE);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  });

  it('en C, avec la même sortie', { timeout: 120_000 }, () => {
    const dossier = ecrire(genererProgrammeC(application(PROGRAMME), { nom: 'choix', source: 'choix.humalis' }));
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

  const jvm = outilsJvm();
  it.skipIf('raison' in jvm)('en Kotlin', { timeout: 240_000 }, () => {
    const { fichiers } = genererProjetAndroid(application(FONCTIONS), { nom: 'Choix', source: 'a.humalis' });
    const lire = (nom: string) => [...fichiers].find(([c]) => c.endsWith(`/${nom}.kt`))![1];
    const paquet = lire('Valeurs').match(/^package (.+)$/m)![1]!;
    const essai = `package ${paquet}\n\nfun main() {\n${['mention(18.0)', 'mention(15.0)', 'mention(8.0)', 'formaterNombre(signe(3.0))', 'formaterNombre(signe(-2.0))'].map((f) => `    println(${f})`).join('\n')}\n}\n`;
    const dossier = ecrire(new Map([['Valeurs.kt', lire('Valeurs')], ['Formats.kt', lire('Formats')], ['Fonctions.kt', lire('Fonctions')], ['Essai.kt', essai]]));
    try {
      expect(executerKotlinJvm(jvm, dossier, ['Valeurs.kt', 'Formats.kt', 'Fonctions.kt', 'Essai.kt'], `${paquet}.EssaiKt`).trimEnd().split('\n')).toEqual(RENDUS);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  });

  it.skipIf(process.platform !== 'darwin')('en Swift, avec toute l’application et sans avertissement', { timeout: 300_000 }, () => {
    const projet = genererProjetApple(application(FONCTIONS), { nom: 'Choix', source: 'a.humalis' });
    const swift = new Map([...projet.fichiers].filter(([c, contenu]) => c.endsWith('.swift') && typeof contenu === 'string' && !contenu.includes('@main')) as [string, string][]);
    swift.set('main.swift', 'import Foundation\nMainActor.assumeIsolated {\n  print(mention(note: 18)); print(mention(note: 15)); print(mention(note: 8)); print(formaterNombre(signe(x: 3))); print(formaterNombre(signe(x: -2)))\n}\n');
    const dossier = ecrire(swift);
    try {
      const c = spawnSync('swiftc', ['-swift-version', '6', '-Onone', ...swift.keys(), '-o', 'essai'], { cwd: dossier, encoding: 'utf8', timeout: 280_000 });
      expect(c.stderr.split('\n').filter((l) => /(error|warning):/.test(l))).toEqual([]);
      expect(spawnSync(join(dossier, 'essai'), [], { encoding: 'utf8', timeout: 20_000, env: { ...process.env, CFFIXED_USER_HOME: dossier } }).stdout.trimEnd().split('\n')).toEqual(RENDUS);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  });

  const dotnet = process.env.HUMALIS_DOTNET ?? 'dotnet';
  it.skipIf(spawnSync(dotnet, ['--version']).status !== 0)('en C#', { timeout: 240_000 }, () => {
    const { fichiers } = genererProjetWindows(application(FONCTIONS), { nom: 'Choix', source: 'a.humalis' });
    const lire = (nom: string) => [...fichiers].find(([c]) => c.endsWith(`/${nom}.cs`))![1];
    const dossier = ecrire(new Map([
      ['Essai.csproj', '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><OutputType>Exe</OutputType><TargetFramework>net10.0</TargetFramework><Nullable>enable</Nullable></PropertyGroup></Project>'],
      ['Valeurs.cs', lire('Valeurs')],
      ['Fonctions.cs', lire('Fonctions')],
      ['Langues.cs', 'namespace Humalis;\npublic static class Langues\n{\n    public static string Actuelle => "fr";\n    public static System.Globalization.CultureInfo Culture => V.Fr;\n    public static string T(params (string code, string texte)[] v) => v.Length > 0 ? v[0].texte : "";\n}\n'],
      ['Programme.cs', ['V.T(Humalis.Fonctions.Mention(18d))', 'V.T(Humalis.Fonctions.Mention(15d))', 'V.T(Humalis.Fonctions.Mention(8d))', 'V.Nombre(Humalis.Fonctions.Signe(3d))', 'V.Nombre(Humalis.Fonctions.Signe(-2d))'].map((f) => `System.Console.WriteLine(Humalis.${f});`).join('\n')],
    ]));
    try {
      const r = spawnSync(dotnet, ['run', '--nologo'], { cwd: dossier, encoding: 'utf8', timeout: 230_000 });
      expect(r.status, r.stdout + r.stderr).toBe(0);
      expect(r.stdout.trimEnd().split('\n')).toEqual(RENDUS);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  });
});
