import { describe, expect, it } from 'vitest';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';

const compilerWindows = (source: string, css = '') => {
  const { application, diagnostics } = compiler(source);
  expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return genererProjetWindows({ ...application!, css: css ? [...application!.css, css] : application!.css }, { nom: 'Essai', source: 'a.humalis' } as never);
};

describe('listes réordonnables « avec deplacement » sur Windows (#9)', () => {
  it('compile une page ordinaire avec déplacement et « quand l’ordre de … change »', () => {
    const r = compilerWindows([
      'page "medias" :',
      '    variable taches = ["Acheter du pain", "Appeler Léa", "Écrire le plan"]',
      '    titre "Tâches"',
      '    pour chaque t dans taches avec deplacement :',
      '        texte t',
      '    quand l\'ordre de taches change :',
      '        afficher reussite "Ordre enregistré"',
    ].join('\n'));
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const page = String(r.fichiers.get('Pages/PageMedias.cs'));
    const ui = String(r.fichiers.get('Humalis/Interface.cs'));

    expect(page).toMatch(/UI\.PourDeplacable\(\s*taches,/);
    expect(page).toMatch(/surOrdre:\s*\(\) => QuandLOrdreChange\(\)/);
    expect(page).toContain('private async Task QuandLOrdreChange()');

    expect(ui).toContain('public static FrameworkElement PourDeplacable(');
    expect(ui).toContain('"Monter"');
    expect(ui).toContain('"Descendre"');
    expect(ui).toContain('Key.Space');
    expect(ui).toContain('CaptureMouse');
  });

  it('compile une page dessinée avec déplacement et réaction au changement d’ordre', () => {
    const r = compilerWindows([
      'page "medias" dessinee pour 1280 par 820 :',
      '    variable taches = ["Un", "Deux", "Trois"]',
      '    colonne avec style "liste" :',
      '        pour chaque t dans taches avec deplacement :',
      '            ligne avec style "carte" :',
      '                texte t',
      '    quand l\'ordre de taches change :',
      '        afficher reussite "Ordre enregistré"',
    ].join('\n'), '.liste{display:flex;flex-direction:column;gap:8px}.carte{padding:12px;background:#ffffff}');
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const page = String(r.fichiers.get('Pages/PageMedias.cs'));
    const dessin = String(r.fichiers.get('Humalis/Dessin.cs'));

    expect(page).toMatch(/Dessin\.PourDeplacable\(\s*taches,/);
    expect(page).toMatch(/surOrdre:\s*\(\) => QuandLOrdreChange\(\)/);
    expect(dessin).toContain('public static FragmentDessin PourDeplacable(');
  });

  it('fonctionne aussi sans événement « quand l’ordre de … change »', () => {
    const r = compilerWindows([
      'page "simple" :',
      '    variable etapes = ["A", "B"]',
      '    pour chaque e dans etapes avec deplacement :',
      '        texte e',
    ].join('\n'));
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const page = String(r.fichiers.get('Pages/PageSimple.cs'));
    expect(page).toMatch(/UI\.PourDeplacable\(\s*etapes,/);
    expect(page).not.toContain('surOrdre:');
  });
});
