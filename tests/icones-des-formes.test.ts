import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';

/** Un nom d'icône inconnu, écrit ailleurs que dans une page, montrait un « ? » sur iPhone sans que rien ne le dise. */
const programme = (ou: string, onglet: string, raccourci: string, tuile: string, barre: string) => `onglets de l'application :
    onglet "Accueil" vers "accueil" avec icone "${onglet}"${ou}
    onglet "Aide" vers "aide" avec icone "${onglet}"${ou}

raccourcis de l'icone :
    raccourci "Compte" vers "accueil" avec icone "${raccourci}"

tuile "Pointer" avec icone "${tuile}" :
    afficher "Pointé"

page "accueil" :
    titre "Accueil"

page "aide" :
    titre "Aide"

page "rapide" dans la barre du systeme avec icone "${barre}" :
    texte "Rapide"
`;
const deLIcone = (source: string) => compiler(source).diagnostics.filter((d) => d.message.includes('icône')).map((d) => `${d.gravite} ${d.ligne} ${/« ([^»]*) »/.exec(d.message)?.[1]}`);

describe('les icônes des onglets, des raccourcis, des tuiles et de la barre du système', () => {
  it('un nom inconnu est signalé à sa ligne, sans arrêter le programme', () => {
    expect(deLIcone(programme(' sur ios et android', 'home', 'user', 'clock', 'cloche2')).sort()).toEqual(['avertissement 17 cloche2', 'avertissement 2 home', 'avertissement 3 home', 'avertissement 6 user', 'avertissement 8 clock']);
  });
  it('le menu tiré des onglets le dit une seule fois, à la ligne de chaque onglet', () => {
    expect(deLIcone(programme('', 'home', 'compte', 'horloge', 'cloche'))).toEqual(['erreur 2 home', 'erreur 3 home']);
  });
  it('un nom connu, ou un autre de ses noms, ne dit rien', () => {
    expect(deLIcone(programme('', 'maison', 'compte', 'horloge', 'cloche'))).toEqual([]);
  });
  it('les guides n’emploient que des noms qui existent', () => {
    for (const guide of ['docs/guide.md', 'docs/guide.en.md']) expect(readFileSync(guide, 'utf8'), guide).not.toMatch(/icone "(clock|user)"/);
  });
});
