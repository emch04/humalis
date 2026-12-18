import { describe, expect, it } from 'vitest';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';
import { programme } from './analyse/aide.js';

/**
 * Défaut 76 : une « fenetre » fermée gardait une place dans la ligne flexible de son parent (l'écart, « space-between ») :
 * « Ajouter » se retrouvait au milieu de la ligne, « Afficher » rétréci jusqu'à couper son mot. Sur le web, un <dialog>
 * fermé est en « display:none ». Sur Apple, l'ancre de la fenêtre ne compte plus dans la mise en page.
 */
const SOURCE = programme('utiliser style "./page.css"', '',
  'composant "AjoutCle" :', '>bouton "Ajouter"', '>quand l\'utilisateur clique sur "Ajouter" :', '>>montrer "Nouvelle clé"', '>fenetre "Nouvelle clé" :', '>>texte "Le nom"', '',
  'page "accueil" dessinee pour 390 par 800 :', '>titre "Clés"',
  '>bloc avec style "projets-entete" :', '>>soustitre "Clés"', '>>AjoutCle',
  '>bloc avec style "lieu" :', '>>texte "v1"', '>>texte "hier"', '>>bouton "Afficher"', '>>quand l\'utilisateur clique sur "Afficher" :', '>>>montrer "Version"', '>>fenetre "Version" :', '>>>texte "Contenu"');
const CSS = '.projets-entete, .lieu { display:flex; justify-content:space-between; gap:12px; }\n.humalis-fenetre-contenu { padding:16px; }';

const c = compiler(SOURCE);
const { fichiers } = genererProjetApple(c.application!, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./page.css', CSS]]) });
const tout = [...fichiers].filter(([n, t]) => /\.swift$/.test(n) && typeof t === 'string').map(([, t]) => String(t)).join('\n');
const ABSENTE = '.layoutValue(key: CleItemHumalis.self, value: StyleHumalis.absent)';

describe('Apple, page dessinée : une fenêtre fermée ne prend pas de place', () => {
  it('compile', () => expect(c.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]));

  it('chaque fenêtre de la page et du composant est hors de la mise en page', () => {
    const fenetres = (tout.match(/FenetreDessineeHumalis\(ouverte:/g) ?? []).length + (tout.match(/[^e]FenetreHumalis\(ouverte:/g) ?? []).length;
    expect(fenetres).toBeGreaterThanOrEqual(2);
    expect((tout.match(/\.layoutValue\(key: CleItemHumalis\.self, value: StyleHumalis\.absent\)/g) ?? []).length).toBe(fenetres);
    expect(tout).toContain(ABSENTE);
  });
});
