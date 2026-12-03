import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { compilerProjet } from '../src/fichiers.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetWeb } from '../src/cibles/web/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetServeur } from '../src/cibles/serveur/projet.js';
import { genererEssais, genererProgramme } from '../src/cibles/programme/projet.js';
import { genererProgrammeC } from '../src/cibles/c/projet.js';

const web = '@compute @workgroup_size(64) fn principal() { /* carré web */ }';
const metal = 'kernel void principal(uint i [[thread_position_in_grid]]) { /* carré apple */ }';
const glsl = '#version 310 es\nlayout(local_size_x = 64) in;\nvoid main() { /* carré android */ }';
const sources = new Map([
  ['/atelier/natif/calcul.wgsl', web],
  ['/atelier/natif/calcul.metal', metal],
  ['/atelier/natif/calcul.comp', glsl],
]);
const declaration = (emplacement = 'web "./natif/calcul.wgsl" et apple "./natif/calcul.metal" et android "./natif/calcul.comp"') => `fonction calculer avec pixels (liste de nombres) et largeur (nombre entier) rend liste de nombres sur la carte graphique depuis ${emplacement} :
    variable sortie = liste de nombre de pixels fois 0
    pour chaque i de 1 a nombre de pixels :
        changer element i de sortie par element i de pixels * largeur
    rendre sortie
`;
const page = `page "accueil" :
    titre "Calcul"
    bouton "Calculer"
    quand l'utilisateur clique sur "Calculer" :
        variable resultat = calculer([2, 4], 3)
        afficher "{element 1 de resultat}"
`;
const programme = 'programme :\n    afficher element 1 de calculer([2, 4], 3)\n';
const compiler = (code: string, fichiers = sources) => compilerProjet('/atelier/calcul.humalis', (f) => fichiers.get(f), code);
const options = { nom: 'calcul', source: 'calcul.humalis' };
const texte = (f: Map<string, string>) => [...f.values()].join('\n');

describe('les noyaux écrits à la main', () => {
  it('emploie le WGSL sur le site Humalis et dans le projet React', () => {
    const resultat = compiler(declaration() + page);
    expect(resultat.diagnostics).toEqual([]);
    const app = resultat.application!;
    for (const projet of [genererProjetMoteur(app, options), genererProjetWeb(app, { ...options, adresse: 'https://exemple.invalid' })]) {
      const code = texte(projet);
      expect(code).toContain(web);
      expect(code).toContain('noyauNatifHumalis(');
      expect(code).not.toContain('carré apple');
      expect(code).toContain('await calculer(');
    }
  });

  it('emploie le Metal et le GLSL sur les projets nommés', () => {
    const resultat = compiler(declaration() + page);
    expect(resultat.diagnostics).toEqual([]);
    const apple = genererProjetApple(resultat.application!, options);
    const android = genererProjetAndroid(resultat.application!, options);
    expect(apple.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(android.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(texte(apple.fichiers)).toContain(metal);
    expect(texte(android.fichiers)).toContain('carré android');
    expect(texte(apple.fichiers)).toContain('CarteGraphiqueHumalis.noyau(');
    expect(texte(android.fichiers)).toContain('CarteGraphiqueHumalis.essayerNoyau(');
    expect(texte(android.fichiers)).not.toContain('carré web');
  });

  it('garde le corps Humalis avec Node et C', () => {
    const resultat = compiler(declaration() + programme);
    expect(resultat.diagnostics).toEqual([]);
    const js = texte(genererProgramme(resultat.application!, options));
    const c = texte(genererProgrammeC(resultat.application!, options));
    expect(js).not.toContain('carré web');
    expect(c).not.toContain('carré web');
    expect(js).toContain('return sortie');
    expect(c).toContain('calculer');
    const code = genererProgramme(resultat.application!, options).get('programme.mjs')!;
    const sortie = spawnSync(process.execPath, ['--input-type=module'], { input: code, encoding: 'utf8' });
    expect(sortie.status, sortie.stderr).toBe(0);
    expect(sortie.stdout).toBe('6\n');
  });

  it('attend le résultat du repli dans un essai Humalis', () => {
    const source = `test "repli" :
    verifier que calculer([2, 4], 3) vaut [6, 12]
`;
    const r = compiler(declaration() + source);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const code = genererEssais(r.application!, options);
    const sortie = spawnSync(process.execPath, ['--input-type=module'], { input: code, encoding: 'utf8' });
    expect(sortie.status, sortie.stderr).toBe(0);
    expect(JSON.parse(sortie.stdout)).toMatchObject({ essai: 'repli', reussie: true });
  });

  it('emploie le corps de repli dans une action du serveur', () => {
    const source = `serveur "atelier" :
    donnee mesure :
        valeur : nombre
    route "mesures" :
        seul admin peut lire mesure
        seul admin peut modifier mesure
        seul admin peut faire "ajuster" sur mesure :
            calcul pixels = calculer([2, 4], 3)
            journal "Calcul fait" avec pixels
`;
    const r = compiler(declaration() + source);
    expect(r.diagnostics).toEqual([]);
    const produit = genererProjetServeur(r.application!.serveurs[0]!, options);
    const repli = produit.get('src/humalis/calculs-natifs.mjs')!;
    expect(repli).not.toContain('carré web');
    expect(texte(produit)).toContain('await calculsNatifs.calculer(');
    const calcul = repli + '\nconsole.log(JSON.stringify(await calculer([2, 4], 3)));';
    const sortie = spawnSync(process.execPath, ['--input-type=module'], { input: calcul, encoding: 'utf8' });
    expect(sortie.status, sortie.stderr).toBe(0);
    expect(sortie.stdout).toBe('[6,12]\n');
  });

  it.each([
    ['web "../calcul.wgsl"', /chemin relatif/],
    ['web "./natif/absent.wgsl"', /introuvable/],
    ['web "./natif/calcul.wgsl" et web "./natif/calcul.wgsl"', /déjà.*web|web.*déjà/],
  ] as const)('refuse la liste de fichiers %s', (emplacement, motif) => {
    expect(compiler(declaration(emplacement) + page).diagnostics).toContainEqual(expect.objectContaining({ ligne: 1, message: expect.stringMatching(motif) }));
  });

  it.each([
    ['/atelier/natif/calcul.wgsl', '/* @compute @workgroup_size(64) fn principal() {} */'],
    ['/atelier/natif/calcul.wgsl', '@compute @workgroup_size(32) fn principal() {}'],
    ['/atelier/natif/calcul.metal', 'void principal() {}'],
    ['/atelier/natif/calcul.comp', 'layout(local_size_x = 64) in; void autre() {}'],
  ] as const)('refuse un contrat invalide dans %s', (chemin, contenu) => {
    const fichiers = new Map(sources).set(chemin, contenu);
    expect(compiler(declaration() + page, fichiers).diagnostics).toContainEqual(expect.objectContaining({ ligne: 1, message: expect.stringMatching(/point d'entrée/) }));
  });
});
