import { describe, expect, it } from 'vitest';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';

const compilerWindows = (source: string, css = '') => {
  const { application, diagnostics } = compiler(source);
  expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return genererProjetWindows({ ...application!, css: css ? [...application!.css, css] : application!.css }, { nom: 'Essai', source: 'a.humalis' } as never);
};

describe('sélecteur d’heure (« champ heure ») sur Windows (#36)', () => {
  it('utilise ChoixHeureHumalis sur une page ordinaire avec popup heures/minutes et réaction au changement', () => {
    const r = compilerWindows([
      'page "formulaires" :',
      '    variable rdv = ""',
      '    champ heure "Rendez-vous"',
      '    quand l\'utilisateur change "Rendez-vous" :',
      '        changer rdv par champ "Rendez-vous"',
    ].join('\n'));
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const page = String(r.fichiers.get('Pages/PageFormulaires.cs'));
    const ui = String(r.fichiers.get('Humalis/Interface.cs'));

    expect(page).toMatch(/UI\.Champ\([^)]*"heure"/);
    expect(ui).toContain('public sealed class ChoixHeureHumalis');
    expect(ui).toContain('"Choisir une heure"');
    expect(ui).toContain('"HH:MM"');
    expect(ui).toMatch(/Enumerable\.Range\(0,\s*24\)/);
    expect(ui).toMatch(/Enumerable\.Range\(0,\s*60\)/);
  });

  it('habille le sélecteur d’heure avec son CSS dans une page dessinée via Dessin.Heure', () => {
    const r = compilerWindows([
      'page "formulaires" dessinee pour 1280 par 820 :',
      '    champ heure "Horaire" avec style "saisie-heure"',
      '    champ heure "Départ" avec indice "08:00"',
    ].join('\n'), '.saisie-heure{padding:10px;border:1px solid #cccccc;border-radius:8px}');
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const page = String(r.fichiers.get('Pages/PageFormulaires.cs'));
    const dessin = String(r.fichiers.get('Humalis/Dessin.cs'));

    expect(page).toMatch(/Dessin\.Heure\([^\n]+UI\.Champ\([^)]*"heure"[^)]*nu: true\),\s*null\)/);
    expect(page).toMatch(/Dessin\.Heure\([^\n]+UI\.Champ\([^)]*"heure"[^)]*nu: true\),\s*"08:00"\)/);
    expect(dessin).toContain('public static FrameworkElement Heure(');
  });
});
