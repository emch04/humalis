import { describe, it, expect } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';

/**
 * « menu d'options » sous un bouton qui n'a pas d'action à lui : le menu s'ouvre au toucher, comme
 * au clic sur le site (Menu de SwiftUI). Sous un autre élément, il reste au toucher prolongé.
 */
const SOURCE = (dessinee: boolean) => [
  'utiliser style "./site.css"',
  '',
  `page "accueil"${dessinee ? ' dessinee pour 1440 par 900' : ''} :`,
  '    bouton "E" avec nom "Profil"',
  '    menu d\'options :',
  '        option "Paramètres" avec icone "reglages" :',
  '            rediriger vers "reglages"',
  '    texte "x"',
  '    menu d\'options :',
  '        option "Copier" :',
  '            afficher "Copié"',
  '',
  'page "reglages" :',
  '    titre "Réglages"',
  '',
].join('\n');

for (const dessinee of [false, true]) {
  describe(`menu au toucher (${dessinee ? 'page dessinée' : 'page ordinaire'})`, () => {
    const { application, diagnostics } = compiler(SOURCE(dessinee));
    const { fichiers } = genererProjetApple(application!, { nom: 'essai', source: 'essai.humalis', fichiersStyle: new Map([['./site.css', '.x{color:red}']]) });
    const page = fichiers.get('Essai/Pages/PageAccueil.swift')!;
    it('compile', () => {
      expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    });
    it('le bouton sans action ouvre son menu au toucher', () => {
      expect(page).toMatch(/Menu \{\s*\n\s*Button\("Paramètres", systemImage: "gearshape"\)/);
      expect(page).toContain('.menuIndicator(.hidden)');
    });
    it('sous un texte, le menu reste au toucher prolongé', () => {
      expect(page).toMatch(/\.contextMenu \{\s*\n\s*Button\("Copier"\)/);
    });
  });
}
