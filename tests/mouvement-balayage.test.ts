/**
 * La règle « réduire les animations » (décision M18), vérifiée sur tout le
 * code produit : pour chaque exemple du dépôt et chaque cible qui a du CSS
 * (web, desktop, statique), aucun mouvement hors de
 * `@media (prefers-reduced-motion: no-preference)`. Exception justifiée :
 * la feuille de Leaflet recopiée telle quelle pour le site statique
 * (`humalis/leaflet.css`) : ses trois « transition » ne s'appliquent que sous les
 * classes `leaflet-fade-anim` et `leaflet-zoom-anim`, que la carte ne lui laisse pas
 * poser quand l'appareil demande de réduire les animations (voir
 * `tests/carte-cibles.test.ts` et l'essai dans Chromium).
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { compilerProjet } from '../src/fichiers.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetStatique } from '../src/cibles/statique/projet.js';
import { genererProjetDesktop } from '../src/cibles/desktop/projet.js';
import { mouvementHorsBloc } from '../src/cibles/commun/mouvement.js';

// Un exemple est lu dans exemples/ ; un paquet officiel (paquets/@humalis/…), dans le dossier au-dessus, comme le
// compilateur le cherche pour un vrai projet.
const lire = (chemin: string) => {
  for (const lieu of [`exemples/${chemin}`, chemin]) {
    try {
      return readFileSync(lieu, 'utf8');
    } catch {
      // le lieu suivant
    }
  }
  return undefined;
};

/** Les modules JavaScript d'un exemple (vitrine), lus à côté de lui. */
const modulesDe = (chemins: string[]) =>
  new Map(chemins.map((c) => [c, { nom: c.split('/').pop()!, contenu: readFileSync(`exemples/${c}`, 'utf8') }]));

const EXEMPLES = readdirSync('exemples').filter((f) => f.endsWith('.humalis'));

describe('réduire les animations : tout le CSS produit', () => {
  for (const exemple of EXEMPLES) {
    it(`${exemple} : aucun mouvement hors du bloc « no-preference » (web, desktop, statique)`, () => {
      const { application } = compilerProjet(exemple, lire);
      expect(application, exemple).toBeDefined();
      // Un micrologiciel n'a pas de site ni d'application : il se compile avec --cible carte.
      if (application!.micrologiciel) return;
      const modules = modulesDe(application!.composantsExternes.flatMap((c) => (c.chemin === undefined ? [] : [c.chemin])));
      const projets: [string, Map<string, string>][] = [
        ['web', genererProjetMoteur(application!, { nom: 'e', adresse: 'https://x.cd', source: exemple, externes: modules })],
        ['desktop', genererProjetDesktop(application!, { nom: 'e', source: exemple, modules })],
      ];
      // Le choix d'un fichier n'existe pas (encore) en site statique : la commande le refuse.
      const sansFichier = !JSON.stringify(application!.ecrans).includes('"genre":"fichier"');
      if (application!.composantsExternes.length === 0 && sansFichier) projets.push(['statique', genererProjetStatique(application!, { nom: 'e', source: exemple })]);
      for (const [cible, fichiers] of projets) {
        for (const [nom, contenu] of fichiers) {
          if (nom.endsWith('.css') && !nom.endsWith('humalis/leaflet.css')) expect(mouvementHorsBloc(contenu), `${cible} ${nom}`).toEqual([]);
          if (nom.endsWith('.html')) for (const style of contenu.matchAll(/<style>([\s\S]*?)<\/style>/g)) expect(mouvementHorsBloc(style[1]), `${cible} ${nom}`).toEqual([]);
          // Une animation lancée par le script (Web Animations : les lignes « avec animation » du moteur) ne part que si
          // la personne n'a pas demandé moins d'animations ; aucun défilement doux écrit en dur.
          if (/\.(tsx?|js)$/.test(nom)) {
            if (/\.animate\(/.test(contenu)) expect(contenu, `${cible} ${nom}`).toContain("matchMedia('(prefers-reduced-motion: reduce)').matches) return null;");
            expect(contenu, `${cible} ${nom}`).not.toMatch(/behavior:\s*['"]smooth/);
          }
        }
      }
    });
  }
});

describe('le détecteur lui-même', () => {
  it('trouve une animation, une transition, des @keyframes ou un défilement doux hors du bloc', () => {
    expect(mouvementHorsBloc('.a { color: red; animation: x 1s; }')).toEqual(['animation: x 1s']);
    expect(mouvementHorsBloc('.a { transition-duration: 1s }')).toEqual(['transition-duration: 1s']);
    expect(mouvementHorsBloc('@keyframes x { to { opacity: 0; } }')).toEqual(['@keyframes x']);
    expect(mouvementHorsBloc('html { scroll-behavior: smooth; }')).toEqual(['scroll-behavior: smooth']);
    expect(mouvementHorsBloc('@media (prefers-reduced-motion: reduce) { .a { animation: y 1s; } }')).toEqual(['animation: y 1s']);
  });
  it('accepte tout ce qui est dans le bloc, et ignore les commentaires et les variables', () => {
    expect(mouvementHorsBloc('/* animation: x */ .a { --humalis-transition: 1s; }')).toEqual([]);
    expect(mouvementHorsBloc('@media (prefers-reduced-motion: no-preference) { .a { animation: x 1s; } @keyframes x { from { opacity: 0; } } }')).toEqual([]);
  });
});
