/**
 * « utiliser texte "conditions" depuis "./conditions.txt" » : un fichier texte lu à la compilation, gardé tel quel
 * (sauts de ligne, guillemets, accolades), dans une constante de type texte.
 */
import { describe, expect, it } from 'vitest';
import { compilerProjet } from '../src/fichiers.js';
import { genererProjetStatique } from '../src/cibles/statique/projet.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';

const PROGRAMME = 'page "bonjour" :\n    variable n = 0\n    texte "Il a dit \\"{n}\\""\n';

function projet(source: string, disque: Record<string, string> = { '/projet/exemples/bonjour.humalis': PROGRAMME }) {
  return compilerProjet('/projet/app.humalis', (chemin) => disque[chemin], source);
}

const erreurs = (r: ReturnType<typeof projet>) => r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message);

describe('utiliser texte : un fichier texte lu à la compilation', () => {
  it('garde le texte tel quel, sans lire les accolades comme des variables', () => {
    const r = projet('utiliser texte "exemple" depuis "./exemples/bonjour.humalis"\n\npage "accueil" :\n    titre "Exemple"\n    texte exemple\n');
    expect(erreurs(r)).toEqual([]);
    const fichiers = genererProjetMoteur(r.application!, { nom: 'app', source: 'app.humalis' });
    const tout = [...fichiers.values()].join('\n');
    expect(tout).toMatch(/page .{0,2}"bonjour.{0,2}" :\\n {4}variable n = 0\\n {4}texte .{0,4}"Il a dit .{0,6}\{n\}/);
    const statique = [...genererProjetStatique(r.application!, { nom: 'app', source: 'app.humalis' }).values()].join('\n');
    expect(statique).toContain('Il a dit');
  });

  it('donne un texte : longueur et interpolation marchent dans une page', () => {
    const r = projet('utiliser texte "exemple" depuis "./exemples/bonjour.humalis"\n\npage "accueil" :\n    calcul taille = longueur de exemple\n    titre "Exemple"\n    texte "{taille} caractères"\n    code humalis :\n        page "x" :\n');
    expect(erreurs(r)).toEqual([]);
  });

  it('se lit seulement : le changer est refusé', () => {
    const r = projet('utiliser texte "exemple" depuis "./exemples/bonjour.humalis"\n\npage "accueil" :\n    bouton "Vider"\n    quand l\'utilisateur clique sur "Vider" :\n        changer exemple par ""\n');
    expect(erreurs(r).join('\n')).toMatch(/vient d'un fichier/);
  });

  it('refuse un fichier absent, hors du projet, absolu ou trop gros', () => {
    expect(erreurs(projet('utiliser texte "t" depuis "./absent.txt"\npage "a" :\n    texte t\n')).join('\n')).toMatch(/absent\.txt.*introuvable/);
    expect(erreurs(projet('utiliser texte "t" depuis "../secret.txt"\npage "a" :\n    texte t\n', { '/secret.txt': 'x' })).join('\n')).toMatch(/sort du projet/);
    expect(erreurs(projet('utiliser texte "t" depuis "/etc/passwd"\npage "a" :\n    texte t\n')).join('\n')).toMatch(/chemin relatif/);
    expect(erreurs(projet('utiliser texte "t" depuis "./gros.txt"\npage "a" :\n    texte t\n', { '/projet/gros.txt': 'a'.repeat(1_048_577) })).join('\n')).toMatch(/dépasse 1 Mo/);
  });

  it('dit ce qui manque dans la phrase', () => {
    expect(erreurs(projet('utiliser texte "t"\npage "a" :\n    texte t\n')).join('\n')).toMatch(/depuis/);
  });

  it('ne laisse pas un texte fermer le script de la page (</script>)', () => {
    const piege = 'avant </script><script>alert(1)</script> après';
    const r = projet('utiliser texte "t" depuis "./piege.txt"\npage "a" :\n    texte t\n', { '/projet/piege.txt': piege });
    expect(erreurs(r)).toEqual([]);
    for (const fichiers of [genererProjetMoteur(r.application!, { nom: 'app', source: 'app.humalis' }), genererProjetStatique(r.application!, { nom: 'app', source: 'app.humalis' })]) {
      for (const [nom, contenu] of fichiers) {
        if (nom.endsWith('.html')) expect(contenu).not.toContain('<script>alert(1)</script>');
      }
    }
  });

  it('les applications Apple, Android et Windows écrivent la constante', () => {
    const r = projet('utiliser texte "exemple" depuis "./exemples/bonjour.humalis"\n\npage "accueil" :\n    texte exemple\n');
    for (const produire of [genererProjetApple, genererProjetAndroid, genererProjetWindows]) {
      const { fichiers, diagnostics } = produire(r.application!, { nom: 'app', source: 'app.humalis' });
      expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
      expect([...fichiers.values()].join('\n')).toContain('Il a dit');
    }
  });
});
