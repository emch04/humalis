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

/**
 * Des nombres en égalité exacte : leur développement décimal exact a un chiffre de plus que leur écriture la plus
 * courte, et finit par 5. Deux écritures aussi courtes l'une que l'autre sont alors à égale distance du nombre, et
 * JavaScript prend celle qui finit par un chiffre pair (si elle relit bien le nombre : au bas d'une puissance de 2,
 * l'écart est deux fois plus petit). Écrits par leur développement exact, pour être lus exactement.
 */
const EGALITES = [
  '521,33331298828125', '652,51336669921875', '725,07952880859375', '199,857025146484375', '130,522125244140625',
  '685,69061279296875', '580,85394287109375', '860,42559814453125', '899,91021728515625', '817,09185791015625',
  '644,55889892578125', '680,04132080078125', '117,682098388671875', '533,06890869140625', '724,75946044921875',
  '0,76383209228515625', '0,72011566162109375', '0,220676422119140625', '0,236301422119140625', '0,72078704833984375',
  '0,164966583251953125', '0,103504180908203125', '0,67279815673828125', '193,119049072265625', '911,35504150390625',
  '0,0000154972076416015625', '0,0000178813934326171875', '0,0000135898590087890625', '0,0000174045562744140625',
  '0,0000131130218505859375', '0,00000202655792236328125',
  // Sous 1e-6, écrits avec un exposant : 2^-24 (une puissance de 2 : la paire en bas ne relit pas le nombre, JavaScript
  // garde l'impaire), 3 × 2^-24, 2^-25 (puissance de 2 où la paire en bas relit le nombre).
  '0,000000059604644775390625', '0,000000178813934326171875', '0,0000000298023223876953125',
];

/**
 * Des nombres que Godot (String.num_scientific) écrivait avec 17 chiffres là où moins suffisent (« 144.13964000000001 »),
 * ou avec l'autre voisin : mesuré sur 200 000 nombres, environ 4 % de ceux qui demandent 16 ou 17 chiffres.
 */
const ALLONGES = ['144,13964', '112,086036', '276,74803', '631,266079843', '0,0000277102917607408', '152,773237787187', '748,32633580081'];

/** Le développement décimal exact d'un nombre de 64 bits : ses chiffres significatifs. */
function chiffresExacts(x: number): string {
  const u = new BigUint64Array(new Float64Array([x]).buffer)[0]!;
  let e = Number((u >> 52n) & 0x7ffn);
  let m = u & ((1n << 52n) - 1n);
  if (e === 0) e = 1;
  else m |= 1n << 52n;
  e -= 1075;
  const s = e >= 0 ? (m << BigInt(e)).toString() : (m * 5n ** BigInt(-e)).toString();
  return s.replace(/^0+/, '').replace(/0+$/, '');
}

const SOURCE_EGALITES = [
  'programme :',
  ...EGALITES.map((n) => `    afficher ${n}`),
  ...EGALITES.slice(0, 6).map((n) => `    afficher 0 - ${n}`),
  ...ALLONGES.map((n) => `    afficher ${n}`),
  `    afficher [${EGALITES.slice(6, 10).join(', ')}]`,
  `    variable x = ${EGALITES[0]}`,
  '    afficher "x vaut {x}"',
  '',
].join('\n');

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

  it('le corpus des égalités exactes en est bien un : un chiffre exact de plus que l’écriture la plus courte, et ce chiffre est 5', () => {
    for (const ecrit of EGALITES) {
      const x = Number(ecrit.replace(',', '.'));
      const court = x.toExponential().split('e')[0]!.replace('.', '').replace(/0+$/, '');
      const exact = chiffresExacts(x);
      expect(exact.length, ecrit).toBe(court.length + 1);
      expect(exact.endsWith('5'), ecrit).toBe(true);
      expect(exact, ecrit).toBe(ecrit.replace(',', '').replace(/^0+/, ''));
    }
    // JavaScript prend la paire, sauf au bas d'une puissance de 2 où elle ne relit pas le nombre.
    expect([String(521.33331298828125), String(2 ** -24), String(2 ** -25)]).toEqual(['521.3333129882812', '5.960464477539063e-8', '2.9802322387695312e-8']);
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

  it('égalités exactes : deux écritures aussi courtes l’une que l’autre, départagées comme JavaScript', () => {
    const { sortie } = comparer(SOURCE_EGALITES, 'egalites');
    expect(sortie).toContain('\n144.13964\n');
    expect(sortie).toContain('521.3333129882812\n');
    expect(sortie).toContain('2.9802322387695312e-8\n');
  }, 180_000);

  it('nombre_js : 20 000 nombres tirés au hasard (tous les ordres de grandeur, sous-normaux compris) écrits comme JavaScript', () => {
    const projet = mkdtempSync(join(dossierEssais, 'nombres-'));
    try {
      let graine = 2026;
      const hasard = () => ((graine = (Math.imul(graine, 1103515245) + 12345) >>> 0) / 4294967296);
      const bits = new BigUint64Array(1);
      const double = new Float64Array(bits.buffer);
      const nombres: number[] = [Number.MIN_VALUE, 3 * Number.MIN_VALUE, 2.2250738585072014e-308, Number.MAX_VALUE, 2 ** 53, 2 ** 53 + 2, 1e21, 1e-7, 0.1 + 0.2];
      for (let i = 0; nombres.length < 20_000; i++) {
        const genre = i % 4;
        if (genre === 0) nombres.push(Math.fround(hasard() * 1000));
        else if (genre === 1) nombres.push(hasard() * 10 ** Math.floor(hasard() * 40 - 20));
        else if (genre === 2) nombres.push(Number((hasard() * 1000).toFixed(Math.floor(hasard() * 14))));
        else {
          bits[0] = (BigInt(Math.floor(hasard() * 2 ** 31)) << 32n) | BigInt(Math.floor(hasard() * 2 ** 32));
          if (Number.isFinite(double[0]!)) nombres.push(double[0]!);
        }
      }
      const { fichiers } = genererProgrammeGodot(compiler('programme :\n    afficher 1\n').application!, { nom: 'n', source: 'n.humalis' });
      for (const [chemin, contenu] of fichiers) writeFileSync(join(projet, chemin), contenu);
      writeFileSync(join(projet, 'bits.txt'), nombres.map((x) => new BigInt64Array(new Float64Array([x]).buffer)[0]!.toString()).join('\n'));
      writeFileSync(join(projet, 'essai.gd'), [
        'extends SceneTree',
        'const H = preload("res://humalis.gd")',
        'func _initialize() -> void:',
        '\tvar sortie := PackedStringArray()',
        '\tfor l in FileAccess.get_file_as_string("res://bits.txt").split("\\n"):',
        '\t\tvar o := PackedByteArray()',
        '\t\to.resize(8)',
        '\t\to.encode_s64(0, l.to_int())',
        '\t\tsortie.append(H.nombre_js(o.decode_double(0)))',
        '\tprint("NOMBRES " + "|".join(sortie))',
        '\tquit(0)',
        '',
      ].join('\n'));
      const fini = spawnSync(godot!, ['--headless', '--path', projet, '-s', 'res://essai.gd'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 120_000 });
      const ligne = fini.stdout.split('\n').find((l) => l.startsWith('NOMBRES '));
      expect(fini.stderr).toBe('');
      expect(ligne?.slice('NOMBRES '.length).split('|')).toEqual(nombres.map(String));
    } finally {
      rmSync(projet, { recursive: true, force: true });
    }
  }, 180_000);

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
