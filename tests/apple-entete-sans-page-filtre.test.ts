import { describe, it, expect } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { programme } from './analyse/aide.js';

/**
 * Une page « sans entete » qui prend un filtre (« lecteur avec filtre tome ») : sur Apple, sa route a un
 * paramètre, « Route.lecteur » n'est donc pas une route et « [Route.lecteur].contains(…) » ne compilait pas.
 * L'en-tête se cache maintenant selon le nom de la page. Relevé dans une vraie application (le lecteur de mangas).
 */
const SOURCE = programme(
  'entete :',
  '>lien "Accueil" vers "accueil"',
  '',
  'page "accueil" :',
  '>titre "Accueil"',
  '>lien "Lire" vers "lecteur" avec tome "1"',
  '',
  'page "lecteur" avec filtre tome sans entete :',
  '>titre "Lecteur {tome}"',
);

describe('l’en-tête caché sur une page qui prend un filtre', () => {
  const { application, diagnostics } = compiler(SOURCE);
  it('compile', () => expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]));
  const produit = genererProjetApple(application!, { nom: 'essai', source: 'essai.humalis' });
  const code = [...produit.fichiers.values()].join('\n');
  it('chaque route connaît le nom de sa page', () => {
    expect(code).toContain('var pageHumalis: String {');
    expect(code).toMatch(/case \.lecteur: return "lecteur"/);
  });
  it('l’en-tête se cache selon ce nom, sans comparer une route qui prend un paramètre', () => {
    expect(code).toContain('!["lecteur"].contains((Routeur.commun.chemin.last ?? .accueilHumalis).pageHumalis)');
    expect(code).not.toContain('Route.lecteur].contains');
  });
});
