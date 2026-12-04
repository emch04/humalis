import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { lireApiExterne } from '../src/cibles/serveur/api-externe.js';
import { genererProjetServeur } from '../src/cibles/serveur/projet.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { avantHumalis, intervalleHumalis } from '../src/cibles/serveur/valeurs-serveur.js';
import { Machine } from '../src/machine/machine.js';
import { erreurs, programme } from './analyse/aide.js';
import { installerSiBesoin } from './aide-installation.js';

/**
 * La boucle de 1 à N (serveur et pages), « une par une » (chaque tour d'une tâche dans sa transaction), « avant » (le
 * texte avant un repère) et « dont » sur une donnée du serveur. Plan 2026-11-28-serveur-boucles-et-reperes.
 */
const serveur = (donnees: string[], tache: string[]) => programme(
  'serveur "catalogue" :',
  ...donnees.map((l) => '>' + l),
  '>tous les jours a 4 h :',
  ...tache.map((l) => '>>' + l),
  '',
  'page "accueil" :',
  '>titre "a"',
);
const SERIE = ['donnee serie :', '>titre : texte', '>cle : texte', '>lie : nombre', '>resume : texte', '>a_traduire : booleen', 'route "series" :', '>tout le monde peut lire serie', '>tout le monde peut creer serie'];
const SORTIE = ['donnee sortie :', '>numero : nombre', 'route "sorties" :', '>tout le monde peut lire sortie'];

async function machineDe(source: string) {
  const machine = new Machine({ adresse: () => 'http://localhost:5173', lireApiExterne, journal: () => undefined });
  await machine.charger(source);
  expect(machine.erreurs).toBe('');
  const lire = async (route: string) => JSON.parse(String((await machine.traiter({ methode: 'GET', chemin: '/api/' + route, requete: new URLSearchParams(), entetes: {} })).corps));
  const creer = async (route: string, corps: Record<string, unknown>) => {
    const accueil = await machine.traiter({ methode: 'GET', chemin: '/api/' + route, requete: new URLSearchParams(), entetes: {} });
    const csrf = ([] as string[]).concat(accueil.entetes['set-cookie'] ?? []).find((c) => c.startsWith('astratra_csrf='))!.split(';')[0];
    return machine.traiter({ methode: 'POST', chemin: '/api/' + route, requete: new URLSearchParams(), entetes: { cookie: csrf, 'x-csrf-token': csrf.split('=')[1] }, corps });
  };
  return { machine, lire, creer, lancer: () => machine.serveur!.lancerTache(machine.serveur!.etat().taches[0]) };
}

function construire(source: string, nom: string) {
  const { application, diagnostics } = compiler(source);
  expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  const dossier = join(tmpdir(), `humalis-${nom}`);
  rmSync(join(dossier, 'src'), { recursive: true, force: true });
  const fichiers = genererProjetServeur(application!.serveurs[0], { nom, source: 'c.humalis' });
  for (const [chemin, contenu] of fichiers) {
    mkdirSync(dirname(join(dossier, chemin)), { recursive: true });
    writeFileSync(join(dossier, chemin), contenu);
  }
  installerSiBesoin(dossier);
  expect(() => execFileSync('npx', ['tsc', '--noEmit'], { cwd: dossier, stdio: 'pipe' })).not.toThrow();
  return fichiers.get('src/serveur.ts')!;
}

afterEach(() => vi.restoreAllMocks());

describe('les fonctions', () => {
  it('« de 2 a 4 » donne 2, 3, 4 ; rien si la fin est plus petite ; plus de 10 000 tours est refusé', () => {
    expect(intervalleHumalis(2, 4)).toEqual([2, 3, 4]);
    expect(intervalleHumalis(5, 4)).toEqual([]);
    expect(intervalleHumalis('2', 2.9)).toEqual([2]);
    expect(() => intervalleHumalis(1, 20_000)).toThrow(/10 000 tours/);
  });
  it('« avant » garde le texte avant le repère, ou tout le texte', () => {
    expect(avantHumalis('Un garçon. (Source: Crunchyroll)', '(Source:')).toBe('Un garçon.');
    expect(avantHumalis('Sans repère', '(Source:')).toBe('Sans repère');
  });
});

describe('pour chaque n de … a … sur le serveur', () => {
  const source = serveur(SORTIE, ['calcul avant = 6', 'calcul apres = 9', 'pour chaque n de avant a apres - 1 :', '>creer sortie avec numero = n']);

  it('écrit une fiche par tour (machine)', async () => {
    const { machine, lire, lancer } = await machineDe(source);
    try {
      expect(await lancer()).toEqual({ ok: true });
      expect((await lire('sorties')).map((s: { numero: number }) => s.numero)).toEqual([6, 7, 8]);
    } finally { machine.arreter(); }
  });
  it('le code produit se construit et parcourt l’intervalle', () => {
    expect(construire(source, 'boucle-intervalle')).toContain('intervalleHumalis(l_avant, (Number(l_apres) - Number(1)))');
  }, 240_000);
  it('dit comment s’écrit la boucle', () => {
    expect(compiler(serveur(SORTIE, ['pour chaque n de 1 :', '>creer sortie avec numero = n'])).diagnostics[0].message).toMatch(/pour chaque n de 1 a 3/);
  });
});

describe('« avant » et « dont » sur une donnée', () => {
  const source = serveur(SERIE, [
    'calcul propre = "Yuji avale un doigt. (Source: Crunchyroll)" avant "(Source:"',
    'calcul cle_anime = "jujutsukaisen2ndseason"',
    'calcul manga = premier de serie dont lie est 0 et cle_anime commence par cle',
    'si manga est rien :',
    '>creer serie avec titre = "Seul" et cle = cle_anime et lie = 0 et resume = propre et a_traduire = faux',
    'sinon :',
    '>changer manga.lie par 2',
    '>changer manga.resume par propre',
  ]);

  it('trouve la première fiche dont le test est vrai, et la change (machine)', async () => {
    const { machine, lire, creer, lancer } = await machineDe(source);
    try {
      for (const [titre, cle] of [['Autre', 'frieren'], ['Jujutsu Kaisen', 'jujutsukaisen']]) {
        expect((await creer('series', { titre, cle, lie: 0, resume: '', aTraduire: false })).statut).toBe(201);
      }
      expect(await lancer()).toEqual({ ok: true });
      expect(await lire('series')).toMatchObject([
        { titre: 'Autre', lie: 0, resume: '' },
        { titre: 'Jujutsu Kaisen', lie: 2, resume: 'Yuji avale un doigt.' },
      ]);
    } finally { machine.arreter(); }
  });
  it('un nom qui n’est ni un champ ni une valeur est signalé', () => {
    expect(erreurs(source.replace('cle_anime commence par cle', 'cle_animee commence par cle')).join('\n')).toMatch(/« cle_animee »/);
  });
  it('le code produit se construit', () => {
    expect(construire(source, 'boucle-dont')).toMatch(/\.filter\(\(f_dont\d+\) => /);
  }, 240_000);
});

describe('« une par une » : chaque tour d’une tâche dans sa transaction', () => {
  const source = serveur(SERIE, [
    'pour chaque s dans serie ou a_traduire est vrai, une par une :',
    '>envoyer requete vers "https://traduction.exemple.test" avec texte = s.resume dans traduite',
    '>changer s.resume par traduite.texte',
    '>changer s.a_traduire par faux',
  ]);

  it('les tours finis restent écrits quand un tour échoue (machine)', async () => {
    let appels = 0;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => (++appels === 2 ? new Response('quota', { status: 456 }) : Response.json({ texte: `fr ${appels}` })));
    const { machine, lire, creer, lancer } = await machineDe(source);
    try {
      for (const titre of ['A', 'B', 'C']) expect((await creer('series', { titre, cle: '', lie: 0, resume: 'en', aTraduire: true })).statut).toBe(201);
      expect(await lancer()).toEqual({ ok: false, erreur: expect.stringMatching(/HTTP 456/) });
      expect((await lire('series')).map((s: { resume: string; aTraduire: boolean }) => [s.resume, s.aTraduire])).toEqual([['fr 1', false], ['en', true], ['en', true]]);
      expect(await lancer()).toEqual({ ok: true });
      expect((await lire('series')).every((s: { aTraduire: boolean }) => !s.aTraduire)).toBe(true);
    } finally { machine.arreter(); }
  });
  it('le code produit ouvre une transaction par tour et se construit', () => {
    const code = construire(source, 'boucle-une-par-une');
    expect(code).toContain('parTour: true');
    expect(code).toMatch(/of await enTransaction\(async \(s\) => [\s\S]*?const travail = nouveauTravail\(\);\s*await enTransaction\(async \(s\) => \{/);
  }, 240_000);
  it('ne s’écrit que sur la boucle seule d’une tâche, sur une donnée', () => {
    const avecAutre = serveur(SERIE, ['calcul x = 1', 'pour chaque s dans serie, une par une :', '>changer s.lie par x']);
    expect(erreurs(avecAutre).join('\n')).toMatch(/« une par une » s’écrit sur la boucle seule d’une tâche/);
    expect(compiler(serveur(SERIE, ['pour chaque s dans serie, deux par deux :', '>changer s.lie par 1'])).diagnostics[0].message).toMatch(/« une par une »/);
  });
});

describe('pour chaque n de … a … dans une page', () => {
  const source = programme('page "accueil" :', '>titre "Tomes"', '>variable tomes = 3', '>pour chaque n de 1 a tomes :', '>>texte "Tome {n}"');

  it('est acceptée ; ses bornes sont des nombres', () => {
    expect(erreurs(source)).toEqual([]);
    expect(erreurs(source.replace('variable tomes = 3', 'variable tomes = "trois"')).join('\n')).toMatch(/« de … a … » va d'un nombre à un autre/);
  });
  it('chaque cible parcourt les entiers', () => {
    const { application } = compiler(source);
    const tout = (f: Map<string, string>) => [...f.values()].join('\n');
    expect(tout(genererProjetMoteur(application!, { nom: 'e', adresse: 'https://x.cd', source: 'e.humalis' }))).toContain('Array.from({ length: Math.max(0, Math.min(10000,');
    expect(tout(genererProjetApple(application!, { nom: 'e', source: 'e.humalis' }).fichiers)).toMatch(/intervalle\(1, /);
    expect(tout(genererProjetAndroid(application!, { nom: 'e', source: 'e.humalis', identifiant: 'cd.e' } as never).fichiers)).toMatch(/intervalle\(1\.0?, /);
    expect(tout(genererProjetWindows(application!, { nom: 'e', source: 'e.humalis' } as never).fichiers)).toContain('V.Intervalle(');
  });
});
