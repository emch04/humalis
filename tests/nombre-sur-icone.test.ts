import { describe, it, expect } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetDesktop } from '../src/cibles/desktop/projet.js';
import { compilerCompose, manqueCompose } from './aide-compose.js';
import { programme, erreurs } from './analyse/aide.js';

// « afficher nonLues sur l'icone » : le nombre posé sur l'icône de l'application ; zéro l'efface.
const avec = (...lignes: string[]) => programme(
  'page "accueil" :', '>titre "Courrier"', '>variable nonLues = 3',
  '>bouton "Relire"', '>quand l\'utilisateur clique sur "Relire" :', ...lignes.map((l) => `>>${l}`),
);
const source = avec('afficher nonLues sur l\'icone', 'afficher 0 sur l\'icone');
const o = { nom: 'courrier', source: 'courrier.humalis' };
const app = () => compiler(source).application!;
const tout = (fichiers: ReadonlyMap<string, unknown>, fin = '') => [...fichiers].filter(([c]) => c.endsWith(fin)).map(([, t]) => String(t)).join('\n');
const fichiersDe = (projet: unknown): ReadonlyMap<string, unknown> => (projet instanceof Map ? projet : (projet as { fichiers: ReadonlyMap<string, unknown> }).fichiers);

describe('« afficher … sur l\'icone » : la phrase', () => {
  it('est acceptée dans un événement, à l\'ouverture de la page et en arrière-plan', () => {
    expect(erreurs(source)).toEqual([]);
    expect(erreurs(programme('page "accueil" :', '>titre "A"', '>variable n = 2', '>quand la page se charge :', '>>afficher n sur l\'icone'))).toEqual([]);
    expect(erreurs(programme('variable n = 2 avec partagee', '', 'page "accueil" :', '>titre "A"', '>en arriere plan :', '>>afficher n + 1 sur l\'icone'))).toEqual([]);
  });

  it('s\'écrit aussi avec l\'accent', () => {
    expect(erreurs(avec('afficher nonLues sur l\'icône'))).toEqual([]);
  });

  it('demande un nombre, et le dit', () => {
    expect(erreurs(avec('afficher "trois" sur l\'icone')).join('\n')).toMatch(/sur l’icone » attend un nombre/);
  });

  it('ne s\'écrit pas directement dans la page', () => {
    expect(erreurs(programme('page "accueil" :', '>titre "A"', '>afficher 3 sur l\'icone')).length).toBeGreaterThan(0);
  });

  it('refuse les options d\'un message', () => {
    expect(() => erreurs(avec('afficher 3 sur l\'icone pendant 4 secondes'))).toThrow(/s’écrit seul/);
  });

  it('laisse « afficher » montrer un message', () => {
    const { application } = compiler(avec('afficher "Bonjour"'));
    expect(JSON.stringify(application)).toContain('"type":"message"');
    expect(JSON.stringify(application)).not.toContain('nombreIcone');
  });
});

describe('« afficher … sur l\'icone » : les cibles', () => {
  it('Apple : le système porte le nombre, le Dock sans permission', () => {
    const swift = tout(fichiersDe(genererProjetApple(app(), o)), '.swift');
    expect(swift).toMatch(/nombreSurIcone\(nonlues\)/);
    expect(swift).toContain('setBadgeCount(');
    expect(swift).toContain('dockTile.badgeLabel');
  });

  it('Android : la dernière notification porte le nombre, zéro les retire', () => {
    const kotlin = tout(fichiersDe(genererProjetAndroid(app(), o as never)), '.kt');
    expect(kotlin).toMatch(/nombreSurIcone\(nombre\(nonlues/);
    expect(kotlin).toContain('.setNumber(');
    expect(kotlin).toContain('gestionnaire.cancel(');
  });

  it.skipIf(manqueCompose() !== null)('Android : l\'application se compile avec le vrai Kotlin', () => {
    expect(compilerCompose(fichiersDe(genererProjetAndroid(app(), o as never)))).toEqual([]);
  }, 180_000);

  it('Windows : une pastille sur la barre des tâches', () => {
    const cs = tout(fichiersDe(genererProjetWindows(app(), o as never)), '.cs');
    expect(cs).toMatch(/IconeApplication\.Nombre\(/);
    expect(cs).toContain('TaskbarItemInfo');
  });

  it('web : le navigateur, sans erreur quand il ne sait pas faire', () => {
    const js = tout(fichiersDe(genererProjetMoteur(app(), o as never)));
    expect(js).toContain('appareil.nombreSurIcone(');
    expect(js).toContain('navigator.setAppBadge');
  });

  it('web : une fonction ou un composant partagé charge l\'outil de l\'appareil', () => {
    const partagee = compiler(programme(
      'fonction oublier :', ">afficher 0 sur l'icone", '',
      'composant "Sonnette" :', '>bouton "Vibrer"', '>quand l\'utilisateur clique sur "Vibrer" :', '>>vibrer', '',
      'page "accueil" :', '>titre "A"', '>Sonnette', '>bouton "Sortir"', '>quand l\'utilisateur clique sur "Sortir" :', '>>oublier()', '',
      'page "deux" :', '>titre "B"', '>Sonnette', '>bouton "Sortir"', '>quand l\'utilisateur clique sur "Sortir" :', '>>oublier()',
    )).application!;
    const fichiers = fichiersDe(genererProjetMoteur(partagee, o as never));
    expect(fichiers.has('src/humalis/appareil.js')).toBe(true);
    for (const [chemin, code] of fichiers) {
      if (!chemin.startsWith('src/') || chemin.endsWith('/appareil.js') || !/(?<![.\w])appareil\.\w+\(/.test(String(code))) continue;
      expect(String(code).match(/import \{ appareil \} from/g), chemin).toHaveLength(1);
    }
  });

  it('bureau : le processus principal, par le pont', () => {
    const ts = tout(fichiersDe(genererProjetDesktop(app(), o as never)));
    expect(ts).toContain('app.setBadgeCount(');
    expect(ts).toContain('setOverlayIcon(');
    expect(ts).toContain('humalisIcone');
  });

  it('une application sans la phrase n\'embarque rien', () => {
    const sans = compiler(avec('afficher "Bonjour"')).application!;
    expect(tout(fichiersDe(genererProjetApple(sans, o)), '.swift')).not.toContain('setBadgeCount');
    expect(tout(fichiersDe(genererProjetWindows(sans, o as never)), '.cs')).not.toContain('IconeApplication');
    expect(tout(fichiersDe(genererProjetDesktop(sans, o as never)))).not.toContain('setBadgeCount');
  });
});
