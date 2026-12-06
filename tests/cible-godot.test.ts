import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { compiler } from '../src/compilateur.js';
import { genererProgramme } from '../src/cibles/programme/projet.js';
import { genererProgrammeGodot, verifierLogiqueGodot, nombreGd, chaineGd, nomGd } from '../src/cibles/godot/gdscript.js';
import { avecReperes, appliquerLignesHumalis } from '../src/cibles/lignes-humalis.js';

// La logique Humalis en GDScript (cible Godot, étape G2) : chaque programme du corpus de la cible C (tests/cible-c/)
// est compilé deux fois, par la cible « programme » (Node) et pour Godot, puis lancé des deux côtés ; la sortie, la
// sortie d'erreur, le code de sortie et les fichiers écrits doivent être identiques. Godot ne tourne que si
// HUMALIS_GODOT donne le chemin de son exécutable ; la ligne d'accueil que Godot écrit au lancement
// (« Godot Engine v4.6… ») est retirée de la sortie avant la comparaison.

const godot = process.env.HUMALIS_GODOT;
const avecGodot = Boolean(godot && existsSync(godot));
const dossierEssais = mkdtempSync(join(tmpdir(), 'humalis-cible-godot-'));
const corpus = new URL('./cible-c/', import.meta.url).pathname;

/**
 * Ce que la cible Godot ne traduit pas encore (étape G2) : refusé à la compilation, avec sa ligne. Les tâches, les
 * canaux et l'attente d'une tâche demandent un ordonnanceur (les coroutines de GDScript) et une erreur en cours propre à
 * chaque tâche ; le calcul sur la carte graphique demande les nuanceurs de calcul de Godot (RenderingDevice).
 */
const ECARTS: Record<string, string> = {
  'bloque-taches.humalis': 'les tâches',
  'bloque.humalis': 'les canaux',
  'canaux.humalis': 'les tâches et les canaux',
  'carte-graphique.humalis': 'le calcul sur la carte graphique',
  'dort-arrete.humalis': 'les tâches',
  'erreur-et-taches.humalis': 'les tâches',
  'ordre-taches.humalis': 'les tâches',
  'ping-pong.humalis': 'les tâches et les canaux',
  'relances.humalis': 'les tâches',
  'types-natifs.humalis': 'une tâche et un canal (le reste du fichier est traduit)',
};

/** Les exemples du dépôt qui ont un bloc « programme : » et que la cible Godot ne traduit pas encore en entier. */
const EXEMPLES_ECARTS: Record<string, string> = {
  'decimaux-et-octets.humalis': 'les décimaux exacts et les octets',
  'fuseaux-et-tuples.humalis': 'les fuseaux horaires',
  'sauvegardes.humalis': 'les parties et les succès',
  'motifs.humalis': 'les motifs',
  'parallele.humalis': '« en parallele »',
  'suites.humalis': 'les suites',
  'taches.humalis': 'les tâches et les canaux',
};

/** Les exemples qui ont un bloc « programme : » (ceux propres à la cible C mis à part). */
function exemplesDeProgramme(): string[] {
  const trouves: string[] = [];
  const parcourir = (d: string) => {
    for (const n of readdirSync(d)) {
      const p = join(d, n);
      if (statSync(p).isDirectory()) parcourir(p);
      else if (n.endsWith('.humalis')) {
        const source = readFileSync(p, 'utf8');
        // Ceux qui lisent un tableau de données lisent un fichier à côté d'eux, et la cible Godot ne les traduit pas encore
        // (tableaux-donnees.test.ts les essaie dans un programme).
        if (/^programme\s*:/m.test(source) && !/^utiliser code c\s/m.test(source) && !/\blire tableau\b/.test(source)) trouves.push(p);
      }
    }
  };
  parcourir(new URL('../exemples', import.meta.url).pathname);
  return trouves.sort();
}

/** Les deux programmes d'un même fichier Humalis, écrits comme la commande les écrit (avec les lignes Humalis). */
function produire(source: string, nom: string): { dossier: string; js: string; projet: string } {
  const r = compiler(source);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`)).toEqual([]);
  const dossier = mkdtempSync(join(dossierEssais, `${nom}-`));
  const ecrire = (sous: string, fichiers: Map<string, string>) => {
    mkdirSync(join(dossier, sous), { recursive: true });
    const lignes = appliquerLignesHumalis(fichiers, { fichiers: [`${nom}.humalis`], versLesSources: '..', dossierAbsolu: dossier, lire: () => source });
    for (const [chemin, contenu] of lignes) writeFileSync(join(dossier, sous, chemin), contenu);
  };
  ecrire('js', avecReperes(() => genererProgramme(r.application!, { nom, source: `${nom}.humalis` })));
  const { fichiers, diagnostics } = genererProgrammeGodot(r.application!, { nom, source: `${nom}.humalis` });
  expect(diagnostics).toEqual([]);
  ecrire('godot', fichiers);
  return { dossier, js: join(dossier, 'js', 'programme.mjs'), projet: join(dossier, 'godot') };
}

/** Lance un programme dans un dossier vide (avec les fichiers donnés) : sa sortie et les fichiers qu'il laisse. */
function lancer(commande: string[], ici: string, env: Record<string, string> = {}, fichiers: Record<string, string> = {}) {
  mkdirSync(ici, { recursive: true });
  for (const [nom, contenu] of Object.entries(fichiers)) writeFileSync(join(ici, nom), contenu);
  const fini = spawnSync(commande[0]!, commande.slice(1), { cwd: ici, encoding: 'utf8', timeout: 60_000, env: { ...process.env, ...env } });
  const laisses: Record<string, string> = {};
  const parcourir = (d: string, prefixe = '') => {
    for (const n of readdirSync(d).sort()) {
      const p = join(d, n);
      if (statSync(p).isDirectory()) parcourir(p, `${prefixe}${n}/`);
      else laisses[`${prefixe}${n}`] = readFileSync(p, 'utf8');
    }
  };
  parcourir(ici);
  return { code: fini.status, sortie: fini.stdout, erreur: fini.stderr, fichiers: laisses };
}

/** Le même programme par Node et par Godot : tout doit être identique. */
function comparer(source: string, nom: string, args: string[] = [], fichiers: Record<string, string> = {}) {
  const { dossier, js, projet } = produire(source, nom);
  try {
    const parNode = lancer([process.execPath, '--enable-source-maps', js, ...args], join(dossier, 'lance-js'), {}, fichiers);
    const ici = join(dossier, 'lance-godot');
    const parGodot = lancer([godot!, '--headless', '--path', projet, '--', ...args], ici, { HUMALIS_DOSSIER: ici }, fichiers);
    parGodot.sortie = parGodot.sortie.replace(/^Godot Engine v[^\n]*\n\n?/, '');
    expect(parGodot).toEqual(parNode);
    return parGodot;
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

const fichiersDuCorpus = readdirSync(corpus).filter((f) => f.endsWith('.humalis')).sort();

describe('cible Godot (G2) : la logique en GDScript', () => {
  it('le corpus de la cible C est là, et chaque écart connu en fait partie', () => {
    expect(fichiersDuCorpus.length).toBeGreaterThan(15);
    for (const f of Object.keys(ECARTS)) expect(fichiersDuCorpus).toContain(f);
  });

  for (const fichier of fichiersDuCorpus.filter((f) => !(f in ECARTS))) {
    it(`${fichier} : traduit en entier, sans refus`, () => {
      const r = compiler(readFileSync(join(corpus, fichier), 'utf8'));
      expect(verifierLogiqueGodot(r.application!, fichier)).toEqual([]);
    });
  }

  for (const [fichier, raison] of Object.entries(ECARTS)) {
    it(`${fichier} : refusé avec sa ligne (pas encore traduit : ${raison})`, () => {
      const r = compiler(readFileSync(join(corpus, fichier), 'utf8'));
      const refus = verifierLogiqueGodot(r.application!, fichier);
      expect(refus.length).toBeGreaterThan(0);
      for (const d of refus) {
        expect(d.gravite).toBe('erreur');
        expect(d.ligne).toBeGreaterThan(0);
        expect(d.message).toContain('pas encore dans la cible godot');
      }
    });
  }

  const exemples = exemplesDeProgramme();
  it('les exemples qui ont un bloc « programme : » existent, et chaque écart connu en fait partie', () => {
    const noms = exemples.map((e) => basename(e));
    expect(noms).toContain('compter-mots.humalis');
    for (const f of Object.keys(EXEMPLES_ECARTS)) expect(noms).toContain(f);
  });
  for (const chemin of exemples) {
    const nom = basename(chemin);
    it(nom in EXEMPLES_ECARTS ? `exemple ${nom} : refusé avec sa ligne (pas encore traduit : ${EXEMPLES_ECARTS[nom]})` : `exemple ${nom} : traduit en entier, sans refus`, () => {
      const refus = verifierLogiqueGodot(compiler(readFileSync(chemin, 'utf8')).application!, nom);
      if (nom in EXEMPLES_ECARTS) expect(refus.length).toBeGreaterThan(0);
      else expect(refus).toEqual([]);
    });
  }

  it('écrit les nombres, les textes et les noms comme GDScript les lit', () => {
    expect([nombreGd(3), nombreGd(0.1), nombreGd(-2.5), nombreGd(Infinity), nombreGd(NaN)]).toEqual(['3.0', '0.1', '-2.5', 'INF', 'NAN']);
    // Godot n'arrondit pas toujours juste un nombre écrit avec beaucoup de chiffres (« 0.016666666666666666 » y vaut
    // un bit de moins que 1/60, vérifié dans Godot 4.6.3) : au-delà de 12 chiffres, une écriture exacte.
    expect([nombreGd(1 / 60), nombreGd(Math.PI / 180), nombreGd(2432902008176640000), nombreGd(1.2345678901234568e29)])
      .toEqual(['(1.0 / 60.0)', '(PI / 180.0)', '(float(4751761734720000) * 512)', '(float(7017705969039166) * 17592186044416)']);
    expect(4751761734720000 * 512).toBe(2432902008176640000);
    expect(7017705969039166 * 17592186044416).toBe(1.2345678901234568e29);
    expect(chaineGd('a "b" \\ é\n')).toBe('"a \\"b\\" \\\\ é\\n"');
    expect([nomGd('compteur'), nomGd('range'), nomGd('pi_ecrit'), nomGd('max')]).toEqual(['compteur', 'range_', 'pi_ecrit', 'max_']);
  });

  it('le programme produit se lit : une méthode par fonction, le moteur chargé sous le nom H, la ligne Humalis devant chaque instruction', () => {
    const r = compiler(readFileSync(new URL('../exemples/compter-mots.humalis', import.meta.url), 'utf8'));
    const { fichiers, diagnostics } = genererProgrammeGodot(r.application!, { nom: 'compter-mots', source: 'compter-mots.humalis' });
    expect(diagnostics).toEqual([]);
    const gd = fichiers.get('programme.gd')!;
    expect(gd).toMatch(/^extends RefCounted\n/);
    expect(gd).toContain('const H = preload("res://humalis.gd")');
    expect(gd).toContain('func compter(mots):');
    expect(gd).toContain('func programme_humalis(arguments):');
    expect(gd).toMatch(/\tH\.ligne = \d+; /);
    expect(fichiers.get('project.godot')).toContain('run/main_scene="res://principale.tscn"');
    expect(fichiers.get('lanceur.gd')).toContain('get_tree().quit(H.lancer(Programme.new()))');
  });
});

describe.skipIf(!avecGodot)('cible Godot (G2) : la même sortie que la cible programme, lancé par Godot', () => {
  for (const fichier of fichiersDuCorpus.filter((f) => !(f in ECARTS))) {
    it(`${fichier}`, () => {
      const source = readFileSync(join(corpus, fichier), 'utf8');
      const args = (/^# arguments : (.*)$/m.exec(source)?.[1] ?? '').split(' ').filter(Boolean);
      comparer(source, basename(fichier, '.humalis'), args);
    }, 180_000);
  }

  for (const chemin of exemplesDeProgramme().filter((c) => !(basename(c) in EXEMPLES_ECARTS))) {
    it(`exemple ${basename(chemin)} : avec et sans argument`, () => {
      const source = readFileSync(chemin, 'utf8');
      const nom = basename(chemin, '.humalis');
      const texte = 'Le chat et le chien.\nLe chat dort, été comme hiver.\n  Été   chat  \n';
      expect(comparer(source, nom, ['texte.txt'], { 'texte.txt': texte }).code).toBe(0);
      comparer(source, nom);
      comparer(source, nom, ['absent.txt']);
    }, 240_000);
  }
});
