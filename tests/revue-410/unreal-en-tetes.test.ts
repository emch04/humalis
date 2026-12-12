import { describe, expect, it } from 'vitest';
import { genererProjetUnreal } from '../../src/cibles/unreal/projet.js';
import { compiler } from '../../src/compilateur.js';

// Le faux Unreal des essais inclut lui-même toute la bibliothèque standard : un en-tête oublié dans le C++ produit ne s'y voit pas,
// et le jeu ne se compile plus avec le vrai Unreal. Vu avec <set>, inclus seulement dans les jeux à plusieurs.
const EN_TETES: Record<string, string> = {
  set: 'set', map: 'map', vector: 'vector', array: 'array', optional: 'optional', nullopt: 'optional', string: 'string', to_string: 'string',
  shared_ptr: 'memory', weak_ptr: 'memory', unique_ptr: 'memory', make_shared: 'memory', make_unique: 'memory',
  numeric_limits: 'limits', isfinite: 'cmath', isnan: 'cmath', floor: 'cmath', round: 'cmath', trunc: 'cmath', fmod: 'cmath', hypot: 'cmath', sqrt: 'cmath', fabs: 'cmath', abs: 'cmath', sin: 'cmath', cos: 'cmath', tan: 'cmath', atan2: 'cmath', nan: 'cmath',
  min: 'algorithm', max: 'algorithm', clamp: 'algorithm', sort: 'algorithm', find: 'algorithm', find_if: 'algorithm',
  pair: 'utility', make_pair: 'utility', move: 'utility', swap: 'utility', function: 'functional', chrono: 'chrono', exception: 'exception',
  length_error: 'stdexcept', bad_alloc: 'new', initializer_list: 'initializer_list',
};

/** Les lignes gardées quand les `#if HUMALIS_…` valent ce que dit HumalisReglages.h. */
function lignesGardees(source: string, reglages: string): string[] {
  const valeurs = new Map([...reglages.matchAll(/^#define (HUMALIS_\w+) (\d+)$/gm)].map((m) => [m[1]!, m[2] !== '0']));
  const pile: boolean[] = [];
  return source.split('\n').filter((l) => {
    const si = /^\s*#if(?:n?def)?\s+(.*)$/.exec(l);
    if (si) { pile.push(valeurs.get(si[1]!.trim()) ?? true); return false; }
    if (/^\s*#else\b/.test(l)) { pile.push(!pile.pop()!); return false; }
    if (/^\s*#endif\b/.test(l)) { pile.pop(); return false; }
    return pile.every(Boolean);
  });
}

const SCENE = `    scene 3d "sc" de 800 par 500 avec description "Scène" :
        plan a 0, 0, 0 de 10 par 10
`;
const SANS_SALON = `page "seul" :\n    titre "Seul"\n${SCENE}    quand la page se charge :\n        afficher "prêt"\n`;
const AVEC_SALON = `serveur "arene" :
    salon "arene" jusqu'a 4 joueurs a 20 envois par seconde

page "ensemble" :
    titre "Ensemble"
    variable moi = fiche avec x 0
${SCENE}    quand la page se charge :
        rejoindre le salon "arene"
        partager moi avec le salon
`;

describe('C++ du jeu Unreal : chaque fichier inclut les en-têtes standard qu’il emploie', () => {
  for (const [cas, source, serveur] of [['un jeu seul', SANS_SALON, undefined], ['un jeu à plusieurs', AVEC_SALON, 'https://jeux.exemple.fr']] as const) {
    it(cas, () => {
      const r = compiler(source);
      expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
      const { fichiers } = genererProjetUnreal(r.application!, { nom: 'essai', source: 'essai.humalis', ...(serveur ? { serveur } : {}) });
      const lire = (fin: string): string => String([...fichiers].find(([chemin]) => chemin.endsWith(`/${fin}`))![1]);
      const reglages = lire('HumalisReglages.h');
      expect(reglages).toContain(`#define HUMALIS_SALONS ${serveur ? 1 : 0}`);
      for (const nom of ['HumalisJeu.cpp', 'HumalisJeu.h']) {
        const lignes = lignesGardees(lire(nom), reglages);
        const inclus = new Set(lignes.flatMap((l) => /^#include <(\w+)>/.exec(l)?.[1] ?? []));
        const employes = new Set(lignes.flatMap((l) => [...l.replace(/\/\/.*$/, '').matchAll(/\bstd::(\w+)/g)].map((m) => m[1]!)));
        expect(employes.size).toBeGreaterThan(0);
        const inconnus = [...employes].filter((n) => !EN_TETES[n]);
        expect(inconnus, `à ajouter à EN_TETES (${nom})`).toEqual([]);
        expect([...employes].filter((n) => !inclus.has(EN_TETES[n]!)).map((n) => `std::${n} sans <${EN_TETES[n]}>`), nom).toEqual([]);
      }
    });
  }
});
