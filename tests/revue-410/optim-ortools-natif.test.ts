/**
 * Revue 4.1.0 : l'enveloppe C++ d'OR-Tools (humalis-ortools.cpp) et sa passerelle JSON (humalis-ortools-cli), compilées
 * hors de l'application contre l'OR-Tools du cache, appelées comme le moteur de la cible programme : une requête JSON
 * sur l'entrée standard. L'unité qui inclut les en-têtes d'OR-Tools est compilée sous UndefinedBehaviorSanitizer
 * seul (Abseil précompilé change d'interface binaire sous AddressSanitizer) ; la passerelle l'est sous les deux.
 */
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { HUMALIS_ORTOOLS_CLI_CPP, HUMALIS_ORTOOLS_CPP, HUMALIS_ORTOOLS_H } from '../../src/cibles/commun/optim-ortools-natif.js';
import { cacheMoteurs, dossierRevue, ecrire, exiger, injouable } from './aide-moteurs.js';

const INJOUABLE = injouable();

let cli = '';

beforeAll(() => {
  if (INJOUABLE) return;
  const racine = exiger(join(cacheMoteurs(), 'ortools', 'or-tools_arm64_macOS-26.2_cpp_v9.15.6755'));
  const dossier = dossierRevue('optim-ortools');
  ecrire(join(dossier, 'humalis-ortools.h'), HUMALIS_ORTOOLS_H);
  ecrire(join(dossier, 'humalis-ortools.cpp'), HUMALIS_ORTOOLS_CPP);
  ecrire(join(dossier, 'cli.cpp'), HUMALIS_ORTOOLS_CLI_CPP);
  const ubsan = ['-fsanitize=undefined', '-fno-sanitize-recover=undefined', '-g', '-std=c++17'];
  const objet = join(dossier, 'w.o');
  let r = spawnSync('/usr/bin/clang++', [...ubsan, '-O1', '-DOR_PROTO_DLL=', '-I', dossier, '-I', join(racine, 'include'), '-c', join(dossier, 'humalis-ortools.cpp'), '-o', objet], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(r.stderr);
  cli = join(dossier, 'cli');
  const lib = join(racine, 'lib');
  r = spawnSync(
    '/usr/bin/clang++',
    [...ubsan, '-fsanitize=address', '-I', dossier, join(dossier, 'cli.cpp'), objet, `-L${lib}`, '-lortools', '-lprotobuf', '-labsl_log_internal_message', '-labsl_log_internal_check_op', '-labsl_raw_logging_internal', '-labsl_strings', '-labsl_time', `-Wl,-rpath,${lib}`, '-o', cli],
    { encoding: 'utf8' },
  );
  if (r.status !== 0) throw new Error(r.stderr);
}, 300_000);

function requete(req: unknown): { code: number | null; sortie: string; erreurs: string } {
  const r = spawnSync(cli, [], { input: JSON.stringify(req), encoding: 'utf8', timeout: 60_000 });
  return { code: r.status, sortie: r.stdout ?? '', erreurs: r.stderr ?? '' };
}

function sansFaute(r: { code: number | null; erreurs: string }): void {
  expect(r.erreurs).not.toMatch(/runtime error|AddressSanitizer|UndefinedBehaviorSanitizer/);
  expect(r.code).toBe(0);
}

/** « si x OP rhs alors faux » sur x dans [0, 10] : impossible exactement quand la condition est toujours vraie. */
function implicationFausse(op: string, rhs: number) {
  return {
    genre: 'cpsat',
    variables: [{ basse: 0, haute: 10, booleen: false }],
    contraintes: [
      {
        genre: 'implication',
        condition: { genre: 'comparaison', indices: [0], coeffs: [1], rhs, op },
        consequence: { genre: 'constante', valeur: false },
      },
    ],
    delai: 5,
  };
}

describe.skipIf(INJOUABLE)('OR-Tools natif : entiers démesurés', () => {
  // Pour x dans [0, 10] : condition toujours vraie → impossible ; jamais vraie ou parfois vraie → réalisable.
  const cas: [string, number, boolean][] = [
    ['<=', 1e300, true],
    ['<', 1e300, true],
    ['>=', -1e300, true],
    ['>', -1e300, true],
    ['!=', 1e300, true],
    ['>', 1e300, false],
    ['>=', 1e300, false],
    ['<', -1e300, false],
    ['<=', -1e300, false],
    ['=', 1e300, false],
    ['<=', 5, false],
    ['>', 5, false],
    ['<=', 10, true],
    ['>', -1, true],
  ];
  for (const [op, rhs, impossible] of cas) {
    it(`une condition « x ${op} ${rhs} » ne déborde pas et garde son sens`, () => {
      const r = requete(implicationFausse(op, rhs));
      sansFaute(r);
      const rep = JSON.parse(r.sortie);
      expect(rep.statut).toBe(impossible ? 'impossible' : 'optimal');
    });
  }

  it('une demande démesurée dans une tournée est refusée sans débordement', () => {
    const r = requete({ genre: 'tournees', nbNoeuds: 3, depot: 0, nbVehicules: 1, distances: [0, 1, 1, 1, 0, 1, 1, 1, 0], demandes: [0, 1e300, 1e300], capacites: [5], delai: 2 });
    sansFaute(r);
    expect(JSON.parse(r.sortie).erreur).toMatch(/demesuree/);
  });

  it('accepte une fin de fenêtre « sans limite », même multipliée par un million', () => {
    const r = requete({ genre: 'tournees', nbNoeuds: 3, depot: 0, nbVehicules: 1, distances: [0, 1, 2, 1, 0, 1, 2, 1, 0], fenetresDebut: [0, 0, 0], fenetresFin: [1e15, 1e15, 1e15], delai: 2 });
    expect(r.faute).toBeUndefined();
    expect(JSON.parse(r.sortie).erreur).toBeUndefined();
    expect(JSON.parse(r.sortie).statut).toBe('trouve');
  }, 120_000);

  it('une distance démesurée dans une tournée à fenêtres est refusée sans débordement', () => {
    const r = requete({ genre: 'tournees', nbNoeuds: 3, depot: 0, nbVehicules: 1, distances: [0, 1e300, 1, 1, 0, 1, 1, 1, 0], fenetresDebut: [0, 0, 0], fenetresFin: [10, 10, 10], delai: 2 });
    sansFaute(r);
    expect(JSON.parse(r.sortie).erreur).toMatch(/demesuree/);
  });

  it("une durée ou une date démesurée dans un emploi du temps est refusée sans débordement", () => {
    for (const champs of [
      { durees: [1e300, 1], debutMin: [0, 0] },
      { durees: [1, 1], debutMin: [-1e300, 0], finMax: [1e300, 1e300], objectif: 'retards' },
    ]) {
      const r = requete({ genre: 'edt', nbTaches: 2, horizon: 100, nbRessources: 1, ressources: [0, 0], ordres: [], indispos: [], delai: 2, ...champs });
      sansFaute(r);
      expect(JSON.parse(r.sortie).erreur).toMatch(/demesure/);
    }
  });

  it('une tournée et un emploi du temps ordinaires restent résolus', () => {
    let r = requete({ genre: 'tournees', nbNoeuds: 3, depot: 0, nbVehicules: 1, distances: [0, 2, 3, 2, 0, 1, 3, 1, 0], demandes: [0, 1, 1], capacites: [5], delai: 2 });
    sansFaute(r);
    expect(JSON.parse(r.sortie).statut).toBe('trouve');
    r = requete({ genre: 'edt', nbTaches: 2, horizon: 100, nbRessources: 1, durees: [3, 4], ressources: [0, 0], ordres: [], indispos: [], delai: 2 });
    sansFaute(r);
    const rep = JSON.parse(r.sortie);
    expect(rep.statut).toBe('optimal');
    expect(rep.duree_totale).toBe(7);
  });
});

describe.skipIf(INJOUABLE)('OR-Tools natif : données incohérentes de la passerelle', () => {
  it('une matrice de distances plus courte que nbNoeuds² est refusée sans lecture hors du tableau', () => {
    const r = requete({ genre: 'tournees', nbNoeuds: 2000, depot: 0, nbVehicules: 1, distances: [0], delai: 2 });
    sansFaute(r);
    expect(JSON.parse(r.sortie).erreur).toMatch(/taille annoncee/);
  });

  it('des capacités moins nombreuses que les véhicules sont refusées', () => {
    const r = requete({ genre: 'tournees', nbNoeuds: 2, depot: 0, nbVehicules: 50, distances: [0, 1, 1, 0], demandes: [0, 1], capacites: [5], delai: 2 });
    sansFaute(r);
    expect(JSON.parse(r.sortie).erreur).toMatch(/taille annoncee/);
  });

  it('des durées moins nombreuses que nbTaches sont refusées', () => {
    const r = requete({ genre: 'edt', nbTaches: 10000, horizon: 100, nbRessources: 1, durees: [1], ressources: [0], ordres: [], indispos: [], delai: 2 });
    sansFaute(r);
    expect(JSON.parse(r.sortie).erreur).toMatch(/nbTaches/);
  });

  it('un nombre de ressources démesuré est refusé vite, sans allouer une liste par ressource', () => {
    const debut = Date.now();
    const r = requete({ genre: 'edt', nbTaches: 1, horizon: 100, nbRessources: 500_000_000, durees: [1], ressources: [0], ordres: [], indispos: [], delai: 2 });
    sansFaute(r);
    expect(JSON.parse(r.sortie).erreur).toMatch(/ressources/);
    expect(Date.now() - debut).toBeLessThan(3000);
  });

  it('une ressource qui ne sert qu’à une indisponibilité reste acceptée', () => {
    const r = requete({ genre: 'edt', nbTaches: 1, horizon: 100, nbRessources: 2, durees: [3], ressources: [0], ordres: [], indispos: [{ ressource: 1, debut: 0, fin: 5 }], delai: 2 });
    sansFaute(r);
    expect(JSON.parse(r.sortie).statut).toBe('optimal');
  });
});

describe('OR-Tools natif : profondeur du JSON de la passerelle', () => {
  const brut = (texte: string) => {
    const r = spawnSync(cli, [], { input: texte, encoding: 'utf8', timeout: 60_000 });
    return { code: r.status, sortie: r.stdout ?? '', erreurs: r.stderr ?? '' };
  };
  it('cent mille crochets ouverts sont refusés sans faire déborder la pile', () => {
    for (const ouvrant of ['[', '{"a":']) {
      const r = brut(ouvrant.repeat(100_000));
      expect(r.erreurs.slice(0, 300)).not.toMatch(/AddressSanitizer|runtime error/);
      expect(r.code).toBe(0);
      expect(r.sortie).toContain('JSON trop profond');
    }
  });
  it('une requête ordinaire, imbriquée sur quelques niveaux, reste lue', () => {
    const r = requete(implicationFausse('<=', 20));
    sansFaute(r);
    expect(r.sortie).not.toContain('JSON trop profond');
  });
});
