import { describe, expect, it } from 'vitest';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';

describe('bascule du thème Windows en direct en mode automatique (#39)', () => {
  it('écoute SystemEvents.UserPreferenceChanged sur AppsUseLightTheme et redessine la page en mode automatique', () => {
    const { application, diagnostics } = compiler([
      'theme :',
      '    mode automatique',
      '',
      'page "accueil" dessinee pour 1280 par 820 :',
      '    texte "Bonjour" avec style "carte"',
    ].join('\n'));
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const r = genererProjetWindows({
      ...application!,
      css: ['.carte{background:#ffffff;color:#111111}@media (prefers-color-scheme:dark){.carte{background:#111111;color:#ffffff}}'],
    }, { nom: 'Essai', source: 'a.humalis' } as never);
    const systeme = String(r.fichiers.get('Humalis/Systeme.cs'));

    expect(systeme).toContain('AppsUseLightTheme');
    expect(systeme).toContain('SystemEvents.UserPreferenceChanged');
    expect(systeme).toMatch(/systemeSombre\.Lire\(\)/);
    expect(systeme).toMatch(/UserPreferenceChanged[\s\S]*?Routeur\.Redessiner/);
  });
});
