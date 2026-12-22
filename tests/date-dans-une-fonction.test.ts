import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { erreurs, programme } from './analyse/aide.js';

/**
 * « texte "Créée le {m.creee}" » écrit « 4 mars 2026 » ; la même date reçue par une fonction sortait brute
 * (« 2026-03-04 »). Une date se met en forme dans un texte, qu'elle soit lue, reçue, rendue ou gardée.
 */
const SOURCE = programme(
  'source "s" :', '>adresse "https://api.exemple.org"', '>donnee mission :', '>>creee : date', '>route "missions" :', '>>lire une liste de mission', '',
  'fonction recue avec quand_cree (date) rend texte :', '>rendre "Reçue le {quand_cree}"', '',
  'fonction sans_type avec quand_libre :', '>rendre "Libre le {quand_libre}"', '',
  'fonction melee avec x :', '>rendre "Mêlée {x}"', '',
  'fonction dates_de avec jours (liste de dates) rend texte :', '>variable s = ""', '>pour chaque j dans jours :', '>>changer s par "{s} {j}"', '>rendre s', '',
  'fonction lendemain avec d (date) rend date :', '>rendre d plus 1 jours', '',
  'fonction brute avec d (texte) rend texte :', '>rendre "Brute {d}"', '',
  'page "accueil" :', '>titre "Essai"', '>variable missions = []', '>quand la page se charge :', '>>envoyer requete vers "missions" de la source "s" dans missions',
  '>pour chaque m dans missions :', '>>texte recue(m.creee)', '>>texte sans_type(m.creee)', '>>texte melee(m.creee)', '>>texte dates_de([m.creee])', '>>texte "Rendue {lendemain(m.creee)}"', '>>texte brute(m.creee)',
  '>texte sans_type(aujourd\'hui)', '>texte melee("x")',
);
const options = { nom: 'Essai', source: 'a.humalis', adresse: 'https://s.exemple.org' } as never;
const tout = (f: Map<string, unknown>, motif: RegExp) => [...f].filter(([n]) => motif.test(n)).map(([, v]) => String(v)).join('\n');
const application = () => {
  const r = compiler(SOURCE);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`)).toEqual([]);
  return r.application as never;
};

describe('une date reçue par une fonction se met en forme dans un texte', () => {
  const cibles: [string, () => string][] = [
    ['web', () => tout(genererProjetMoteur(application(), options), /fonctions\.js$|couches\/accueil\.js$/)],
    ['apple', () => tout(genererProjetApple(application(), options).fichiers, /Fonctions\.swift$|PageAccueil\.swift$/)],
    ['android', () => tout(genererProjetAndroid(application(), options).fichiers, /Fonctions\.kt$|PageAccueil\.kt$/)],
    ['windows', () => tout(genererProjetWindows(application(), options).fichiers, /Fonctions\.cs$|PageAccueil\.cs$/)],
  ];
  for (const [nom, code] of cibles) {
    it(`${nom}`, () => {
      const c = code();
      const date = nom === 'windows' ? 'V.Date' : 'formaterDate';
      const ligneDe = (mot: string) => c.split('\n').find((l) => l.includes(mot) && !/^\s*(\/\/|\*)/.test(l))!;
      for (const mot of ['Reçue le', 'Libre le', 'Rendue ']) expect(ligneDe(mot), mot).toContain(date);
      // Reçue une fois comme une date, une fois comme un texte ; ou déclarée comme un texte : telle quelle.
      for (const mot of ['Mêlée ', 'Brute ']) expect(ligneDe(mot), mot).not.toContain(date);
    });
  }

  it('une fonction jouée pour de vrai : le mois en lettres', async () => {
    const f = genererProjetMoteur(application(), options);
    const { mkdtempSync, writeFileSync } = await import('node:fs');
    const { tmpdir } = await import('node:os');
    const { join } = await import('node:path');
    const { pathToFileURL } = await import('node:url');
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-dates-'));
    writeFileSync(join(dossier, 'package.json'), '{ "type": "module" }');
    for (const [chemin, contenu] of f) if (/^src\/humalis\/\w+\.js$/.test(chemin)) writeFileSync(join(dossier, chemin.slice(12)), String(contenu).replaceAll('import.meta.env', '({})'));
    const { recue, sansType, melee, datesDe, brute } = (await import(/* @vite-ignore */ pathToFileURL(join(dossier, 'fonctions.js')).href)) as Record<string, (v: unknown) => string>;
    expect(recue!('2026-03-04')).toBe('Reçue le 4 mars 2026');
    expect(sansType!('2026-03-04')).toBe('Libre le 4 mars 2026');
    expect(datesDe!(['2026-03-04', '2026-12-25'])).toBe(' 4 mars 2026 25 décembre 2026');
    expect(melee!('2026-03-04')).toBe('Mêlée 2026-03-04');
    expect(brute!('2026-03-04')).toBe('Brute 2026-03-04');
  });

  it('deux dates reçues se comparent, comme deux dates lues', () => {
    expect(erreurs(programme('fonction avant avec a_date (date) et b_date (date) rend booleen :', '>si a_date est inferieur a b_date :', '>>rendre vrai', '>rendre faux', '', 'page "accueil" :', '>titre "A"', '>si avant("2026-01-01", aujourd\'hui) :', '>>texte "oui"'))).toEqual([]);
  });
});
