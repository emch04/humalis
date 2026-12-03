import { describe, expect, it } from 'vitest';
import { compilerProjet } from '../src/fichiers.js';
import { genererMicrologiciel, verifierPaquetsCarte } from '../src/cibles/carte/projet.js';

const carte = 'micrologiciel pour "esp32-s3" :\n    afficher "Prêt"\n';
const compiler = (code: string) => compilerProjet('/atelier/atelier.humalis', () => undefined, code + carte);
const options = { nom: 'atelier', source: 'atelier.humalis', simulee: false };

describe('les paquets ESP-IDF', () => {
  it('inscrit la version exacte du paquet dans le manifeste', () => {
    const resultat = compiler('paquet carte "espressif/led_strip" version "2.5.3"\n');
    expect(resultat.diagnostics).toEqual([]);
    const produit = genererMicrologiciel(resultat.application!, options);
    expect(produit.get('main/idf_component.yml')).toContain('  espressif/led_strip: "==2.5.3"');
  });

  it('laisse le registre lier le composant nommé par une bibliothèque C', () => {
    const resultat = compiler(`paquet carte "espressif/led_strip" version "2.5.3"
utiliser bibliotheque "led_strip" :
    fonction effacer rend nombre entier depuis "led_strip_clear"
`);
    expect(resultat.diagnostics).toEqual([]);
    const produit = genererMicrologiciel(resultat.application!, options);
    expect(produit.get('main/programme.c')).toContain('extern int led_strip_clear(void);');
    expect(produit.get('main/CMakeLists.txt')).not.toMatch(/target_link_libraries.*led_strip/);
  });

  it.each([
    ['../led_strip', '2.5.3', /nom de composant ESP-IDF/],
    ['espressif/led_strip', '^2.5.3', /version exacte/],
    ['espressif/led_strip', '*', /version exacte/],
  ] as const)('refuse %s en version %s', (nom, version, motif) => {
    const resultat = compiler(`paquet carte "${nom}" version "${version}"\n`);
    expect(resultat.diagnostics).toContainEqual(expect.objectContaining({ ligne: 1, message: expect.stringMatching(motif) }));
  });

  it('refuse deux versions différentes du même paquet', () => {
    const resultat = compiler(`paquet carte "espressif/led_strip" version "2.5.3"
paquet carte "espressif/led_strip" version "2.5.4"
`);
    expect(resultat.diagnostics).toContainEqual(expect.objectContaining({ ligne: 2, message: expect.stringContaining('deux versions') }));
  });

  it('refuse la déclaration pour une cible autre que carte', () => {
    const resultat = compiler('paquet carte "espressif/led_strip" version "2.5.3"\n');
    expect(resultat.diagnostics).toEqual([]);
    expect(verifierPaquetsCarte(resultat.application!, 'web')).toContainEqual(expect.objectContaining({ ligne: 1, message: expect.stringContaining('--cible carte') }));
  });
});
