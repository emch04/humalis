import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';

const PAGE = `composant "Groupe" :
    parametre noms
    pour chaque n dans noms :
        texte n

composant "Deux" :
    Groupe avec noms ["e", "f"]

composant "Seul" :
    texte "Seul"

page "listes" :
    titre "Listes"
    variable fruits = ["Pomme", "Poire"]
    variable groupes = [fiche avec id 4 et membres ["Ana", "Bob"], fiche avec id 7 et membres ["Cleo"]]
    pour chaque f dans fruits :
        texte f
    pour chaque f dans fruits :
        texte "Encore {f}"
    pour chaque g dans groupes :
        pour chaque m dans g.membres :
            texte m
        Groupe avec noms g.membres
    Groupe avec noms ["a", "b"]
    Deux
    Seul
    liste numerotee :
        texte "Début"
        pour chaque f dans fruits :
            texte f
        texte "Milieu"
        pour chaque f dans fruits :
            texte f
        texte "Fin"
    liste :
        pour chaque f dans fruits :
            texte f
`;

const options = { nom: 'Listes', source: 'listes.humalis' };
const application = () => {
  const { application: app, diagnostics } = compiler(PAGE);
  expect(diagnostics.filter((d) => d.niveau !== 'avertissement')).toEqual([]);
  return app!;
};
const fichier = (fichiers: Iterable<[string, string | Uint8Array]>, fin: string) => String([...fichiers].find(([c]) => c.endsWith(fin))![1]);

describe('plusieurs listes dans une même page', () => {
  it('sur Apple, chaque ligne a une identité à elle : sa boucle, sa place, et ce qui l’entoure', () => {
    const { fichiers } = genererProjetApple(application(), options);
    const swift = fichier(fichiers, 'PageListes.swift');
    const boucles = [...swift.matchAll(/enumererHumalis\(([^,]+), boucle: (\d+)(?:, dans: (\w+))?\)(.*?), id: \\.cle\)/g)].map((m) => [m[1], m[3], m[4]]);
    expect(boucles).toEqual([['fruits', undefined, ''], ['fruits', undefined, ''], ['groupes', undefined, ''], ['g.membres', 'cleG', '']]);
    expect(new Set([...swift.matchAll(/boucle: (\d+)/g)].map((m) => m[1])).size).toBe(4);
    // Un composant qui contient une liste reçoit sa place dans la page ; les autres n'en ont pas besoin.
    const places = [...swift.matchAll(/(Composant\w+|Vue\w+|\w+)\((?:noms: .*)?\)\n\s+\.environment\(\\\.cheminHumalis, "([^"]+)"\)/g)].map((m) => m[2]!.replace(/\d+/g, 'N'));
    expect(places).toEqual(['\\(cleG)cN/', 'cN/', 'cN/']);
    const groupe = [...fichiers].map(([, v]) => String(v)).find((v) => v.includes('dans: cheminHumalis'))!;
    expect(groupe).toContain('@Environment(\\.cheminHumalis) private var cheminHumalis');
  });

  it('sur Apple, les numéros d’une liste se suivent d’une boucle à l’autre', () => {
    const swift = fichier(genererProjetApple(application(), options).fichiers, 'PageListes.swift');
    expect([...swift.matchAll(/Text\(verbatim: ("\d\."|"\\\(.*?\)\.")\)/g)].map((m) => m[1])).toEqual(['"1."', '"\\(position + 2)."', '"\\(fruits.count + 2)."', '"\\(fruits.count + position + 3)."', '"\\(fruits.count + fruits.count + 3)."']);
  });

  it('sur Android, une boucle donne une puce ou un numéro par ligne', () => {
    const kotlin = fichier(genererProjetAndroid(application(), options).fichiers, '/PageListes.kt');
    expect(kotlin).toMatch(/for \(\(depuisZero, f\) in liste\(fruits\)\.withIndex\(\)\) \{\n\s+key\(.*\) \{\n\s+Row\(.*\) \{\n\s+Text\("\$\{rang\d* \+ depuisZero \+ 1\}\."\)/);
    expect(kotlin).toMatch(/rang\d* \+= liste\(fruits\)\.size\n\s+Row/);
    expect(kotlin).toMatch(/key\(.*\) \{\n\s+Row\(.*\) \{\n\s+Text\("•"\)/);
  });

  it('sur Windows aussi', () => {
    const { fichiers } = genererProjetWindows(application(), options);
    const cs = fichier(fichiers, 'PageListes.cs');
    expect(cs.match(/new Lignes\(\(\) => /g)).toHaveLength(3);
    expect(cs).toMatch(/UI\.Puces\(\s*true,/);
    expect(cs).toMatch(/UI\.Puces\(\s*false,\s*new Lignes/);
  });
});
