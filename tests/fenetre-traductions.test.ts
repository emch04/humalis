import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { erreurs, programme } from './analyse/aide.js';

const CODE = programme(
  'langues : francais, anglais',
  'traductions anglais :',
  '>"Détails" : "Details"',
  'page "accueil" :',
  '>titre "Essai"',
  '>bouton "Voir"',
  '>quand l\'utilisateur clique sur "Voir" :',
  '>>montrer "Détails"',
  '>fenetre "Détails" :',
  '>>texte "x"',
);

const options = { nom: 'e', source: 'e.humalis', adresse: 'https://e.exemple.org' };
const tout = (f: Map<string, unknown>) => [...f.values()].filter((v): v is string => typeof v === 'string').join('\n');

describe('défaut 55 : le titre d’une fenêtre suit traductions anglais', () => {
  it('l’analyse passe et la RI porte titreLangues', () => {
    expect(erreurs(CODE)).toEqual([]);
    const app = compiler(CODE).application;
    const fenetre = app.ecrans[0]!.vue.find((n) => n.type === 'fenetre');
    expect(fenetre).toBeDefined();
    expect(fenetre && 'titreLangues' in fenetre ? fenetre.titreLangues : undefined).toEqual([
      { code: 'fr', texte: 'Détails' },
      { code: 'en', texte: 'Details' },
    ]);
  });

  it('Web : le titre traduit apparaît dans la page générée', () => {
    const app = compiler(CODE).application;
    const page = String(genererProjetMoteur(app, options).get('src/couches/accueil.js'));
    expect(page).toContain('Details');
    expect(page).toContain('Détails');
  });

  it('Apple : FenetreHumalis reçoit la traduction via t([...])', () => {
    const app = compiler(CODE).application;
    const code = tout(genererProjetApple(app, options).fichiers);
    expect(code).toContain('FenetreHumalis(');
    expect(code).toContain('"en": "Details"');
  });

  it('Windows : Fenetre reçoit la traduction via Langues.T(...)', () => {
    const app = compiler(CODE).application;
    const code = tout(genererProjetWindows(app, options as never).fichiers);
    expect(code).toContain('Langues.T(("fr", "Détails"), ("en", "Details"))');
  });

  it('Android : la fenêtre reçoit aussi la traduction', () => {
    const app = compiler(CODE).application;
    const code = tout(genererProjetAndroid(app, options as never).fichiers);
    expect(code).toContain('headlineSmall');
    expect(code).toMatch(/Text\(.*Details.*headlineSmall/);
  });
});
