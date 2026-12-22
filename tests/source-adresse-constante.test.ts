import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { compilerProjet } from '../src/fichiers.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { erreurs, programme } from './analyse/aide.js';

/** « adresse API » : l'adresse d'une source se règle une fois, dans une constante du haut du fichier, avant de publier. */
const SUITE = ['>donnee avis :', '>>texte_avis : texte', '>route "avis" :', '>>lire une liste de avis', '', 'page "accueil" :', '>titre "A"', '>variable recus = []', '>quand la page se charge :', '>>envoyer requete vers "avis" de la source "s" dans recus', '>texte "{nombre de recus}"'];
const avec = (...tete: string[]) => programme(...tete, 'source "s" :', '>adresse API', ...SUITE);
const adresse = (source: string) => {
  const r = compiler(source);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return r.application!.sources[0]!.adresse;
};

describe('l’adresse d’une source dans une constante', () => {
  it('la constante écrite avant ou après la source', () => {
    expect(adresse(avec('constante API = "https://api.exemple.org"', ''))).toBe('https://api.exemple.org');
    expect(adresse(programme('source "s" :', '>adresse API', ...SUITE.slice(0, 5), 'constante API = "https://api.exemple.org"', '', ...SUITE.slice(5)))).toBe('https://api.exemple.org');
  });

  it('une constante faite d’une autre', () => {
    expect(adresse(avec('constante SITE = "https://exemple.org"', 'constante API = "{SITE}/v1"', ''))).toBe('https://exemple.org/v1');
  });

  it('le site et l’application reçoivent l’adresse', () => {
    const a = () => compiler(avec('constante API = "https://api.exemple.org"', '')).application! as never;
    const tout = (f: Map<string, unknown>) => [...f.values()].filter((v): v is string => typeof v === 'string').join('\n');
    expect(tout(genererProjetMoteur(a(), { nom: 'essai', source: 'a.humalis' }))).toContain('https://api.exemple.org');
    expect(tout(genererProjetApple(a(), { nom: 'Essai', source: 'a.humalis' }).fichiers)).toContain('https://api.exemple.org');
  });

  it('dans un projet, la constante d’un autre fichier', () => {
    const fichiers: Record<string, string> = { '/p/reglages.humalis': 'constante API = "https://api.exemple.org"\n' };
    const r = compilerProjet('/p/a.humalis', (f) => fichiers[f.startsWith('/') ? f : `/p/${f.replace(/^\.\//, '')}`], avec('utiliser fichier "./reglages.humalis"', ''));
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
    expect(r.application!.sources[0]!.adresse).toBe('https://api.exemple.org');
  });

  it('ce qui n’est pas une constante de texte est refusé, avec la bonne écriture', () => {
    expect(erreurs(avec()).join('\n')).toMatch(/^1?.*« API ».*constante API = "https:\/\/…"/m);
    expect(erreurs(avec('constante API = 3', '')).join('\n')).toMatch(/« API ».*texte/);
    expect(erreurs(avec('variable API = "https://api.exemple.org" avec partagee', '')).join('\n')).toMatch(/« API ».*constante API = /);
    expect(erreurs(avec('constante API = "{API}/v1"', '')).join('\n')).toMatch(/« API »/);
  });
});
