import { describe, expect, it } from 'vitest';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';

const compilerWindows = (source: string, css = '') => {
  const { application, diagnostics } = compiler(source);
  expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return genererProjetWindows({ ...application!, css: css ? [...application!.css, css] : application!.css }, { nom: 'Essai', source: 'a.humalis' } as never);
};

describe('avatar avec photo sur Windows (#13)', () => {
  it('dessine un avatar avec photo dans sa boîte CSS sans retomber sur UI.Badge ni avertir', () => {
    const r = compilerWindows([
      'page "ornements" dessinee pour 1280 par 820 :',
      '    variable adresse = "https://exemple.fr/grace.jpg"',
      '    avatar "Ada Lovelace" avec style "grand"',
      '    avatar "Grace Hopper" avec photo "{adresse}" et style "grand"',
    ].join('\n'), '.grand{width:108px;height:108px;font-size:36px;border-radius:50%}');

    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(r.diagnostics.map((d) => d.message).join('\n')).not.toContain('avatar');

    const page = String(r.fichiers.get('Pages/PageOrnements.cs'));
    const dessin = String(r.fichiers.get('Humalis/Dessin.cs'));

    expect(page).not.toContain('UI.Badge(');
    expect(page).not.toContain('Dessin.Ordinaire(');
    expect(page).toContain('Dessin.Avatar(');
    expect(page).toContain('Grace Hopper');
    expect(dessin).toContain('public static FrameworkElement Avatar(');
    expect(dessin).toContain('Stretch.UniformToFill');
  });

  it('rend cliquable un avatar nommé avec photo dans une page dessinée', () => {
    const r = compilerWindows([
      'page "accueil" dessinee pour 1280 par 820 :',
      '    avatar "Camille Martin" avec photo "https://exemple.fr/camille.png" et nom "Ouvrir le profil"',
      '    quand l\'utilisateur clique sur "Ouvrir le profil" :',
      '        afficher "Profil"',
    ].join('\n'));
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const page = String(r.fichiers.get('Pages/PageAccueil.cs'));
    expect(page).toMatch(/Dessin\.Avatar\([\s\S]*?QuandCliqueOuvrirLeProfil/);
  });

  it('affiche aussi la photo d’un avatar sur une page ordinaire avec repli sur les initiales', () => {
    const r = compilerWindows([
      'page "profil" :',
      '    avatar "Camille Martin" avec photo "https://exemple.fr/camille.jpg"',
    ].join('\n'));
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const page = String(r.fichiers.get('Pages/PageProfil.cs'));
    const ui = String(r.fichiers.get('Humalis/Interface.cs'));
    expect(page).toMatch(/UI\.Avatar\(/);
    expect(page).toContain('https://exemple.fr/camille.jpg');
    expect(ui).toContain('public static FrameworkElement Avatar(');
  });
});
