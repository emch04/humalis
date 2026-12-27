import { describe, expect, it } from 'vitest';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';
import { programme } from './analyse/aide.js';

/** Un message se lit en clair comme en sombre : son encre a au moins 4,5 de contraste avec son fond (3 pour l'orange clair, comme le site). */
const luminance = (hexa: string) => [0, 2, 4].map((i) => parseInt(hexa.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((somme, c, i) => somme + c * [0.2126, 0.7152, 0.0722][i]!, 0);
const contraste = (a: string, b: string) => { const [haut, bas] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number]; return (haut + 0.05) / (bas + 0.05); };

describe('les messages de l’application, sur Apple', () => {
  it('l’encre suit la couleur du fond, en clair et en sombre', () => {
    const { application } = compiler(programme('page "accueil" :', '>titre "A"', '>bouton "Dire"', '>quand l\'utilisateur clique sur "Dire" :', '>>afficher "Bonjour"'));
    const fichiers = genererProjetApple(application as never, { nom: 'Essai', source: 'a.humalis' }).fichiers as Map<string, unknown>;
    const code = [...fichiers].filter(([n]) => n.endsWith('.swift')).map(([, c]) => String(c)).join('\n');
    const couleur = (nom: string) => /couleurHumalis\(0x([0-9A-F]{6}), 0x([0-9A-F]{6})\)/.exec(code.slice(code.indexOf(`static let ${nom} =`)))!.slice(1) as [string, string];
    const cas = [...code.matchAll(/case \.(info|reussite|avertissement|erreur): return Couleurs\.(\w+)/g)].map((m) => [m[1]!, m[2]!]);
    for (const genre of ['info', 'reussite', 'avertissement', 'erreur']) {
      const [fond, encre] = cas.filter(([g]) => g === genre).map(([, nom]) => nom!) as [string, string];
      expect(encre, genre).toMatch(/^encre/);
      couleur(fond).forEach((c, mode) => expect(contraste(c, couleur(encre)[mode]!), `${genre}, ${mode ? 'sombre' : 'clair'}`).toBeGreaterThanOrEqual(genre === 'avertissement' ? 3 : 4.5));
    }
  });
});
