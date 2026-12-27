import { describe, expect, it } from 'vitest';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';

/**
 * Un composant dessiné à état a une vue par dessin ; deux appels au même dessin partagent la même. Un élément qui change
 * au survol cassait ce partage (son numéro d'état court sur toute l'application) : chaque page gardait sa copie du menu.
 */
const PAGES = ['un', 'deux', 'trois', 'quatre'];
const SOURCE = [
  'utiliser style "./site.css"', '',
  'composant "Entree" :', '    parametre nom', '    variable ouverte = faux', '    bouton nom avec nom "ouvrir" et style "entree"', '    quand l\'utilisateur clique sur "ouvrir" :', '        changer ouverte par vrai', '    si ouverte :', '        texte "Ouverte"', '',
  'composant "Menu" :', '    variable etat7 = 0', '    bouton "Plus" avec nom "plus" et style "entree"', '    quand l\'utilisateur clique sur "plus" :', '        changer etat7 par etat7 + 1', '    texte "{etat7}"', '    Entree avec nom "Serveurs"', '',
  ...PAGES.flatMap((p) => [`page "${p}" dessinee pour 1440 par 900 :`, '    Menu', '']),
].join('\n');
const CSS = '.entree{color:#112233}.entree:hover{color:#445566;background:#eeeeee}';

describe('les dessins d’un composant sont partagés entre les pages, sur Apple', () => {
  const { application, diagnostics } = compiler(SOURCE);
  const { fichiers } = genererProjetApple(application!, { nom: 'essai', source: 'essai.humalis', fichiersStyle: new Map([['./site.css', CSS]]) });
  const vues = (nom: string) => [...fichiers.keys()].filter((f) => new RegExp(`/${nom}Dessin\\d+\\.swift$`).test(f));

  it('le même dessin, avec un élément qui change au survol, s’écrit une seule fois', () => {
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(vues('ComposantMenu').length).toBeGreaterThan(0);
    // Une vue pour le Mac et l'iPad, une pour l'iPhone au plus : jamais une par page.
    expect(vues('ComposantMenu').length).toBeLessThanOrEqual(2);
    expect(vues('ComposantEntree').length).toBeLessThanOrEqual(2);
  });
  it('les états de survol sont numérotés dans leur vue, et une variable qui leur ressemble garde son nom', () => {
    const code = String(fichiers.get(vues('ComposantMenu')[0]!));
    const etats = [...new Set([...code.matchAll(/EtatVueHumalis \{ (\w+) in/g)].map((m) => m[1]))];
    expect(etats.length).toBeGreaterThan(0);
    expect(etats).toEqual(etats.map((_, i) => `etat_${i + 1}`));
    expect(code).toContain('etat_1.survol');
    expect(code).toMatch(/@State private var etat7\b/);
  });
});
