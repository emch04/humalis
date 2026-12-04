import { describe, it, expect } from 'vitest';
import { analyser } from '../src/lexer/lexer.js';
import { analyserSyntaxe } from '../src/parser/parser.js';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';

const web = () => genererProjetMoteur(compiler(source).application!, { nom: 'a', adresse: 'https://a.fr', source: 'a.humalis' });
import { genererProjetStatique } from '../src/cibles/statique/projet.js';
import { programme, erreurs } from './analyse/aide.js';

// Manque n° 4 du site public : « menu repliable : » se replie derrière un bouton « Menu » sur un petit écran.
const source = programme('page "p" :', '>titre "a"', '>menu repliable :', '>>lien "Accueil" vers "p"', '>>lien "Aide" vers "p"');

describe('menu repliable', () => {
  it('est lu, et accepté', () => {
    const bloc = analyserSyntaxe(analyser(source)).pages[0].corps[1] as unknown as { genre: string; repliable?: boolean };
    expect(bloc.genre).toBe('menu');
    expect(bloc.repliable).toBe(true);
    expect(erreurs(source)).toEqual([]);
  });

  it('web : un bouton « Menu » avec aria-expanded, et le CSS du petit écran', () => {
    const fichiers = web();
    const page = fichiers.get('index.html')!;
    expect(page).toContain('humalis-menu-repliable');
    expect(page).toContain('<button type="button" class="humalis-menu-bouton" aria-expanded="false" aria-label="Menu"><span class="humalis-menu-icone" aria-hidden="true"></span></button>');
    expect(fichiers.get('src/humalis/site.js')).toContain('humalis-menu-bouton');
    expect(fichiers.get('src/humalis/styles.css')).toContain('.humalis-menu-repliable:not([data-ouvert]) > :not(.humalis-menu-bouton)');
  });

  it('statique : le même bouton, et un écouteur dans humalis.js', () => {
    const fichiers = genererProjetStatique(compiler(source).application!, { nom: 'a', source: 'a.humalis' });
    const tout = [...fichiers.values()].join('\n');
    expect(fichiers.get('index.html')).toContain('<button type="button" class="humalis-menu-bouton" aria-expanded="false" aria-label="Menu"><span class="humalis-menu-icone" aria-hidden="true"></span></button>');
    expect(tout).toContain("'aria-label': 'Menu'");
    expect(tout).toContain('.humalis-menu-icone');
    expect(tout).toContain('humalis-menu-bouton');
    expect(tout).toContain('.humalis-menu-repliable:not([data-ouvert]) > :not(.humalis-menu-bouton)');
  });
});

describe('le bouton du menu repliable', () => {
  it('est une icône burger qui devient une croix quand le menu est ouvert', () => {
    const css = web().get('src/humalis/styles.css')!;
    expect(css).toContain('.humalis-menu-icone');
    expect(css).toContain('.humalis-menu-bouton[aria-expanded="true"] .humalis-menu-icone');
  });
});

describe('fermer le menu repliable', () => {
  it('web : un clic à côté ou la touche Échap referment le menu', () => {
    const menu = web().get('src/humalis/site.js')!;
    expect(menu).toContain("'Escape'");
    expect(menu).toContain("addEventListener('keydown'");
  });

  it('statique : pareil, avec l’écouteur commun', () => {
    const tout = [...genererProjetStatique(compiler(source).application!, { nom: 'a', source: 'a.humalis' }).values()].join('\n');
    expect(tout).toContain("'Escape'");
    expect(tout).toContain("document.addEventListener('keydown'");
  });
});
