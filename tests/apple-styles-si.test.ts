import { describe, it, expect } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { programme } from './analyse/aide.js';

/**
 * « avec style "choisi" si … » sur les applications Apple : le style suit sa condition, comme sur le web.
 * Les modificateurs sont calculés pour chaque cas (avec et sans la classe) et l'application choisit selon la
 * condition. Demandé par une vraie application (une bibliothèque de mangas : onglets, pages lues, mode nuit).
 */
const options = { nom: 'essai', source: 'essai.humalis' };
const apple = (source: string, css?: string) => {
  const { application, diagnostics } = compiler(source);
  expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  const produit = genererProjetApple(application!, { ...options, ...(css ? { fichiersStyle: new Map([['theme.css', css]]) } : {}) });
  expect(produit.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return [...produit.fichiers.values()].join('\n');
};

describe('« avec style … si … » sur Apple', () => {
  it('un style nommé suit sa condition', () => {
    const code = apple(
      programme(
        'style "allume" :',
        '>fond jaune',
        '',
        'page "accueil" :',
        '>titre "Accueil"',
        '>variable nuit = faux',
        '>bouton "Lune" avec style "allume" si nuit',
        '>quand l\'utilisateur clique sur "Lune" :',
        '>>changer nuit par non nuit',
      ),
    );
    expect(code).toMatch(/\.siHumalis\(nuit, \{/);
    expect(code).toContain('func siHumalis<');
  });

  it('une classe CSS suit sa condition, le reste du style ne change pas', () => {
    const code = apple(
      programme(
        'utiliser style "theme.css"',
        '',
        'page "accueil" :',
        '>titre "Accueil"',
        '>variable exclu = "aucun"',
        '>bouton "Tout" avec style "segment" et style "choisi" si exclu est égal à "aucun"',
        '>quand l\'utilisateur clique sur "Tout" :',
        '>>changer exclu par "aucun"',
      ),
      '.segment { padding: 8px; } .choisi { background: #ff0000; }',
    );
    expect(code).toMatch(/\.siHumalis\(\(?exclu == "aucun"\)?, \{/);
    // Les deux cas gardent le remplissage de « segment » ; seul le cas choisi a le fond rouge.
    const appel = code.slice(code.search(/\.siHumalis\(\(?exclu/));
    const [alors, sinon] = appel.split('}, sinon: {');
    expect(alors).toMatch(/background/);
    expect(alors).toMatch(/padding/);
    expect(sinon!.slice(0, sinon!.indexOf('})'))).not.toMatch(/background/);
    expect(sinon).toMatch(/padding/);
  });

  it('deux conditions sur le même élément donnent les quatre cas', () => {
    const code = apple(
      programme(
        'utiliser style "theme.css"',
        '',
        'page "accueil" :',
        '>titre "Accueil"',
        '>variable n = 1',
        '>texte "Tome" avec style "lu" si n est inférieur à 3 et style "ici" si n est égal à 3',
      ),
      '.lu { opacity: 0.5; } .ici { background: #00ff00; }',
    );
    expect(code.match(/\.siHumalis\(/g)?.length).toBe(3);
  });

  it('un style sans effet sur Apple ne produit pas de choix inutile', () => {
    const code = apple(
      programme('utiliser style "theme.css"', '', 'page "accueil" :', '>titre "Accueil"', '>variable nuit = faux', '>texte "A" avec style "rien" si nuit'),
      '.autre { padding: 4px; }',
    );
    expect(code).not.toMatch(/\.siHumalis\(nuit/);
  });

  it('dans une page « dessinee pour », le style dessiné suit sa condition', () => {
    const code = apple(
      programme(
        'utiliser style "theme.css"',
        '',
        'page "accueil" dessinee pour 390 par 844 :',
        '>titre "Accueil"',
        '>variable nuit = faux',
        '>bouton "Lune" avec style "rond" et style "allume" si nuit',
        '>quand l\'utilisateur clique sur "Lune" :',
        '>>changer nuit par non nuit',
      ),
      '.rond { padding: 8px; } .allume { background: #ffff00; }',
    );
    expect(code).toMatch(/\(\(?nuit\)? \? [^:]*StylesDessines\.s\d+[^:]* : [^)]*StylesDessines\.s\d+/);
  });

  it('Android le refuse encore, avec la ligne', () => {
    const { application } = compiler(programme('page "accueil" :', '>titre "Accueil"', '>variable nuit = faux', '>texte "A" avec style "x" si nuit'));
    const produit = genererProjetAndroid(application!, options);
    expect(produit.diagnostics.map((d) => d.message).join('\n')).toContain('un style qui suit une condition');
  });
});
