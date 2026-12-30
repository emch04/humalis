import { describe, expect, it } from 'vitest';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';

const compilerWindows = (source: string) => {
  const { application, diagnostics } = compiler(source);
  expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return genererProjetWindows(application!, { nom: 'Essai', source: 'a.humalis' } as never);
};

describe('étoiles modifiables sur Windows (#8)', () => {
  it('relie « etoiles note avec modifiable » au signal de la variable et crée un bouton par étoile', () => {
    const r = compilerWindows([
      'page "inventaire" :',
      '    variable note = 3',
      '    etoiles note avec modifiable et description "Votre note"',
      '    etoiles 4 avec description "Moyenne"',
    ].join('\n'));
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const page = String(r.fichiers.get('Pages/PageInventaire.cs'));
    const ui = String(r.fichiers.get('Humalis/Interface.cs'));

    // La note modifiable reçoit le Signal (pour pouvoir l'écrire), la note fixe reste une lecture seule.
    expect(page).toMatch(/UI\.Etoiles\(note,\s*5,\s*"[^"]+"\)/);
    expect(page).toMatch(/UI\.Etoiles\(\(\) => 4d\)/);

    // Interface.cs expose la surcharge modifiable avec des boutons cliquables et le clavier.
    expect(ui).toContain('public static FrameworkElement Etoiles(Signal note, int maximum = 5, string? id = null)');
    expect(ui).toMatch(/b\.Click \+= \(_, _\) => note\.Ecrire\(choix\);/);
    expect(ui).toMatch(/Key\.Left or Key\.Down/);
  });

  it('respecte un maximum personnalisé et fonctionne aussi dans une page dessinée', () => {
    const r = compilerWindows([
      'page "fiche" dessinee pour 1280 par 820 :',
      '    variable note = 7',
      '    etoiles note avec modifiable et maximum 10 et description "Note"',
    ].join('\n'));
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const page = String(r.fichiers.get('Pages/PageFiche.cs'));
    expect(page).toMatch(/UI\.Etoiles\(note,\s*10,\s*"[^"]+"\)/);
  });

  it('refuse proprement des étoiles modifiables sur un paramètre de composant sans signal', () => {
    const { application, diagnostics } = compiler([
      'composant "Carte" :',
      '    parametre note',
      '    etoiles note avec modifiable et description "Note"',
      '',
      'page "accueil" :',
      '    Carte avec note 3',
    ].join('\n'));
    if (diagnostics.some((d) => d.gravite === 'erreur')) {
      expect(diagnostics.some((d) => d.gravite === 'erreur')).toBe(true);
      return;
    }
    const r = genererProjetWindows(application!, { nom: 'Essai', source: 'a.humalis' } as never);
    expect(r.diagnostics.some((d) => d.gravite === 'erreur' && d.message.includes('etoiles'))).toBe(true);
  });
});
