import { describe, expect, it } from 'vitest';
import { SYSTEME_CS } from '../src/cibles/windows/bibliotheque/systeme.js';

/* Vu sur un vrai Windows : passer en sombre au milieu d'un formulaire vidait ses champs, la page étant redessinée. */
const morceau = (debut: string) => { const i = SYSTEME_CS.indexOf(debut); expect(i, debut).toBeGreaterThan(0); return SYSTEME_CS.slice(i, SYSTEME_CS.indexOf('\n    }\n', i)); };

describe('ce qui est écrit dans un formulaire survit au changement de thème ou de langue, sur Windows', () => {
  it('les saisies se relèvent avant de redessiner, et se reposent dans la nouvelle page', () => {
    // Avant le changement lui-même : écrire le thème ou la langue redessine déjà des morceaux de page.
    for (const [methode, change] of [['public static void Definir(string mode)', 'Mode.Ecrire('], ['public static void Changer(string code)', 'Code.Ecrire('], ['public static void SuivreAppareil()', 'Code.Ecrire(']] as const) {
      const corps = morceau(`    ${methode}`);
      expect(corps.indexOf('SaisiesGardees.Relever(')).toBeGreaterThan(0);
      expect(corps.indexOf('SaisiesGardees.Relever(')).toBeLessThan(corps.indexOf(change));
      expect(corps).toMatch(/Routeur\.Redessiner\(ecrit\);/);
    }
    expect(morceau('    public static void Redessiner(')).toMatch(/Montrer\?\.Invoke\(Page\);\s+SaisiesGardees\.Reposer\(ecrit\)/);
  });
  it('un formulaire qui n’arrive qu’après sa lecture est attendu ; un champ où la personne écrit déjà est laissé', () => {
    const classe = SYSTEME_CS.slice(SYSTEME_CS.indexOf('public static class SaisiesGardees'), SYSTEME_CS.indexOf('\n}\n', SYSTEME_CS.indexOf('public static class SaisiesGardees')));
    expect(classe).toMatch(/new DispatcherTimer\(DispatcherPriority\.Loaded\)/);
    expect(classe).toMatch(/Routeur\.Page != page/);
    expect(classe).toMatch(/champ\.IsKeyboardFocusWithin/);
  });
  it('chaque sorte de champ compte, un mot de passe aussi ; rien ne s’écrit hors de la mémoire', () => {
    const classe = SYSTEME_CS.slice(SYSTEME_CS.indexOf('public static class SaisiesGardees'), SYSTEME_CS.indexOf('\n}\n', SYSTEME_CS.indexOf('public static class SaisiesGardees')));
    for (const sorte of ['TextBox', 'PasswordBox', 'ComboBox', 'ToggleButton', 'DatePicker']) expect(classe).toContain(sorte);
    // Un champ porte son nom dans « Name » : le lecteur d'écran le lit là quand « AutomationId » est vide.
    expect(classe).toMatch(/GetAutomationId\(d\) is \{ Length: > 0 \} dit \? dit : \(\(FrameworkElement\)d\)\.Name/);
    expect(classe).not.toMatch(/Memoire\.|File\./);
  });
});
