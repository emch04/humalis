import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { compiler } from '../src/compilateur.js';
import { genererProgramme } from '../src/cibles/programme/projet.js';
import { genererProgrammeGodot, verifierLogiqueGodot, nombreGd, chaineGd, nomGd } from '../src/cibles/godot/gdscript.js';
import { avecReperes, appliquerLignesHumalis } from '../src/cibles/lignes-humalis.js';
import { AVERTISSEMENTS_PAR_DEFAUT } from './aide-godot-jeux.js';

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
 * Ce que la cible Godot ne traduit pas encore : refusé à la compilation, avec sa ligne. Le calcul sur la carte
 * graphique demande les nuanceurs de calcul de Godot (RenderingDevice). Les tâches, les canaux et les suites sont
 * traduits (des coroutines de GDScript, reprises par un ordonnanceur porté de la cible C).
 */
const ECARTS: Record<string, string> = {
  'carte-graphique.humalis': 'le calcul sur la carte graphique',
  'tri-nombres.humalis': 'les décimaux exacts',
};

/** Les exemples du dépôt qui ont un bloc « programme : » et que la cible Godot ne traduit pas encore en entier. */
const EXEMPLES_ECARTS: Record<string, string> = {
  'decimaux-et-octets.humalis': 'les décimaux exacts et les octets',
  'fuseaux-et-tuples.humalis': 'les fuseaux horaires',
  'motifs.humalis': 'les motifs',
  'parallele.humalis': '« en parallele »',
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
        // L'optimisation et le calcul symbolique sont refusés par la cible Godot par conception (optim-refus, symbolique-refus).
        const refusesParConception = /\b(optimiser|planifier tournees|planifier emploi du temps|affecter|resoudre fichier modele|symbole|lire formule|derivee de|primitive de|integrale de|limite de|resoudre equations?)\b/.test(source);
        if (/^programme\s*:/m.test(source) && !/^utiliser code c\s/m.test(source) && !/\blire tableau\b/.test(source) && !refusesParConception) trouves.push(p);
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

  it('les tâches et les suites produites se lisent : des coroutines (await), la suite et sa coroutine', () => {
    const r = compiler(LIMITES_TACHES['quitter-tache']!);
    expect(r.application).toBeDefined();
    const { fichiers, diagnostics } = genererProgrammeGodot(r.application!, { nom: 'limites', source: 'limites.humalis' });
    expect(diagnostics).toEqual([]);
    const gd = fichiers.get('programme.gd')!;
    expect(gd).toContain('await H.attendre(1.0)');
    expect(gd).toContain('H.lancer_tache("lectrice", 23, 0, Callable(self, "lectrice"), [m])');
    expect(gd).toContain('await H.attendre_tache(l)');
    expect(gd).toMatch(/while await H\.canal_suivant\(_canal\d+, _position\d+\):/);
    expect(gd).toContain('func compte(n):');
    expect(gd).toContain('return H.suite_creer(Callable(self, "_suite_compte"), [n])');
    expect(gd).toContain('func _suite_compte(n):');
    expect(gd).toContain('await H.produire(i)');
    expect(fichiers.get('humalis.gd')).toContain('class Tache extends RefCounted:');
  });

  it('une suite qui attend (un canal, une tâche, une durée) est refusée avec sa ligne', () => {
    const r = compiler(['fonction lente avec n rend suite de nombres :', '    attendre 1 milliseconde', '    produire n', '', 'programme :', '    pour chaque v dans lente(1) :', '        afficher v', ''].join('\n'));
    const refus = verifierLogiqueGodot(r.application!, 'lente.humalis');
    expect(refus.map((d) => [d.ligne, d.message])).toEqual([[1, 'la suite « lente » qui attend (un canal, une tâche, une durée) : pas encore dans la cible godot (étape G2 : la logique, sans le calcul sur la carte graphique).']]);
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

/**
 * Les tâches et les suites aux limites (en plus du corpus de la cible C) : une erreur dans une suite, rattrapée puis
 * non rattrapée ; « rendre » au milieu d'une suite (sa coroutine est fermée) ; deux suites imbriquées arrêtées ;
 * « quitter » pendant qu'une tâche travaille ; une suite parcourue dans une tâche pendant que d'autres avancent ; une
 * erreur dans une tâche relancée, puis attendue dans un « essayer ».
 */
const LIMITES_TACHES: Record<string, string> = {
  'suite-erreur': [
    'fonction comptes avec n rend suite de nombres :',
    '    pour chaque i de 1 a n :',
    '        si i est egal a 3 :',
    '            refuser "trois"',
    '        produire i',
    '',
    'fonction premier_grand avec seuil :',
    '    variable vus = 0',
    '    pour chaque v dans comptes(2) :',
    '        changer vus par vus + v',
    '    si vus est different de 3 :',
    '        rendre -1',
    '    pour chaque v dans pairs_infinis() :',
    '        si v est superieur a seuil :',
    '            rendre v',
    '    rendre 0',
    '',
    'fonction pairs_infinis rend suite de nombres :',
    '    variable n = 0',
    '    tant que n est inferieur a 1000000 :',
    '        produire n',
    '        changer n par n + 2',
    '',
    'programme :',
    '    essayer :',
    '        pour chaque v dans comptes(5) :',
    '            afficher v',
    '    si erreur :',
    '        afficher "rattrapée : {raison}"',
    '    afficher premier_grand(7)',
    '    pour chaque x dans pairs_infinis() :',
    '        pour chaque y dans comptes(2) :',
    '            afficher "{x} {y}"',
    '        si x est superieur a 2 :',
    '            arreter',
    '    pour chaque v dans comptes(9) :',
    '        afficher v',
    '    afficher "jamais"',
    '',
  ].join('\n'),
  'quitter-tache': [
    'fonction bavarde avec n :',
    '    pour chaque i de 1 a n :',
    '        attendre 2 millisecondes',
    '        afficher "bavarde {i}"',
    '',
    'fonction compte avec n rend suite de nombres :',
    '    pour chaque i de 1 a n :',
    '        produire i',
    '',
    'fonction lectrice avec m :',
    '    pour chaque v dans compte(3) :',
    '        afficher "lectrice {v}"',
    '        envoyer v dans m',
    '        attendre 1 milliseconde',
    '    fermer m',
    '',
    'fonction fragile avec n :',
    '    afficher "essai de {n}"',
    '    refuser "toujours en panne"',
    '',
    'programme :',
    '    variable m = canal',
    '    lancer tache lectrice(m) dans l',
    '    pour chaque v dans m :',
    '        afficher "reçu {v}"',
    '    attendre l',
    '    lancer tache fragile(1) avec relance 2 fois dans f',
    '    essayer :',
    '        attendre f',
    '    si erreur :',
    '        afficher "rattrapée : {raison}"',
    '    lancer tache bavarde(3) dans t',
    '    attendre 3 millisecondes',
    '    afficher "le programme quitte, la tâche finit son travail"',
    '    quitter avec le code 3',
    '    afficher "jamais"',
    '',
  ].join('\n'),
};

describe.skipIf(!avecGodot)('cible Godot (G2) : la même sortie que la cible programme, lancé par Godot', () => {
  it('le moteur des tâches et des suites se charge sans aucun avertissement de l’éditeur (traités comme des erreurs), et le programme tourne', () => {
    const projet = mkdtempSync(join(dossierEssais, 'avertissements-'));
    try {
      const source = `${LIMITES_TACHES['suite-erreur']!.replace('programme :', 'programme_1 :').split('programme_1 :')[0]}${readFileSync(join(corpus, 'ping-pong.humalis'), 'utf8')}`;
      const { fichiers, diagnostics } = genererProgrammeGodot(compiler(source).application!, { nom: 'avertissements', source: 'avertissements.humalis' });
      expect(diagnostics).toEqual([]);
      // Le moteur (humalis.gd) sans aucun avertissement de l'éditeur : il sert aussi aux jeux, dont les scripts en sont
      // exempts. (programme.gd n'existe que pour ces essais : ses variables et paramètres inutilisés ne sont pas comptés.)
      writeFileSync(join(projet, 'humalis.gd'), fichiers.get('humalis.gd')!);
      writeFileSync(join(projet, 'project.godot'), `${fichiers.get('project.godot')}\n[debug]\n\n${AVERTISSEMENTS_PAR_DEFAUT.map((a) => `gdscript/warnings/${a}=2`).join('\n')}\n`);
      writeFileSync(join(projet, 'essai.gd'), 'extends SceneTree\nconst H = preload("res://humalis.gd")\nfunc _initialize() -> void:\n\tprint("CHARGE ", H.canal() != null)\n\tquit(0)\n');
      const charge = spawnSync(godot!, ['--headless', '--path', projet, '-s', 'res://essai.gd'], { encoding: 'utf8', timeout: 60_000 });
      expect(charge.stderr).toBe('');
      expect(charge.stdout).toContain('CHARGE true');
      for (const [chemin, contenu] of fichiers) writeFileSync(join(projet, chemin), contenu);
      const fini = spawnSync(godot!, ['--headless', '--path', projet], { encoding: 'utf8', timeout: 60_000 });
      expect(fini.stderr).toBe('');
      expect(fini.stdout).toContain('le programme lit 4');
    } finally {
      rmSync(projet, { recursive: true, force: true });
    }
  }, 180_000);

  for (const [nom, source] of Object.entries(LIMITES_TACHES)) {
    it(`tâches et suites aux limites : ${nom}`, () => {
      comparer(source, nom);
    }, 180_000);
  }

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

  it('lire_decimal : 20 000 nombres écrits par JavaScript (17 chiffres, sous-normaux, exposants) relus bit pour bit', () => {
    // Godot (String.to_float) se trompe d'un bit sur certains nombres à 16 ou 17 chiffres : « lire json », « en nombre »
    // et les messages des salons passent par la lecture exacte de humalis.gd.
    const projet = mkdtempSync(join(dossierEssais, 'lecture-'));
    try {
      let graine = 2027;
      const hasard = () => ((graine = (Math.imul(graine, 1103515245) + 12345) >>> 0) / 4294967296);
      const bits = new BigUint64Array(1);
      const double = new Float64Array(bits.buffer);
      const nombres: number[] = [3.9425356313586235, 3.8487634621560574, -93.92360508441925, 5e-324, 2.2250738585072014e-308, 1.7976931348623157e308, 0.1, 1 / 3, 2 ** 53 + 2, 9007199254740993];
      while (nombres.length < 20_000) {
        bits[0] = (BigInt(Math.floor(hasard() * 2 ** 31)) << 32n) | BigInt(Math.floor(hasard() * 2 ** 32));
        if (Number.isFinite(double[0]!)) nombres.push(double[0]!);
        nombres.push(hasard() * 10 ** Math.floor(hasard() * 40 - 20));
      }
      const { fichiers } = genererProgrammeGodot(compiler('programme :\n    afficher 1\n').application!, { nom: 'n', source: 'n.humalis' });
      for (const [chemin, contenu] of fichiers) writeFileSync(join(projet, chemin), contenu);
      writeFileSync(join(projet, 'ecrits.txt'), nombres.map(String).join('\n'));
      writeFileSync(join(projet, 'essai.gd'), [
        'extends SceneTree',
        'const H = preload("res://humalis.gd")',
        'func _initialize() -> void:',
        '\tvar sortie := PackedStringArray()',
        '\tfor l in FileAccess.get_file_as_string("res://ecrits.txt").split("\\n"):',
        '\t\tvar o := PackedByteArray()',
        '\t\to.resize(8)',
        '\t\to.encode_double(0, H.lire_decimal(l))',
        '\t\tsortie.append(str(o.decode_s64(0)))',
        '\tprint("BITS " + "|".join(sortie))',
        '\tquit(0)',
        '',
      ].join('\n'));
      const fini = spawnSync(godot!, ['--headless', '--path', projet, '-s', 'res://essai.gd'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 120_000 });
      expect(fini.stderr).toBe('');
      const lus = fini.stdout.split('\n').find((l) => l.startsWith('BITS '))!.slice('BITS '.length).split('|');
      expect(lus).toEqual(nombres.map((x) => new BigInt64Array(new Float64Array([x]).buffer)[0]!.toString()));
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
