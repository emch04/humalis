import { describe, expect, it } from 'vitest';
import { traduireMessages } from '../src/i18n/messages.js';
import { projetWeb } from './revue-400/aide-z7.js';

// Un texte de la personne qui s'écrit comme un message de Humalis (« Fermer ») : le HTML de la page est une chaîne,
// une expression glissée dedans arrêtait la construction du site.
describe('un message intégré dans le HTML d\'une page', () => {
  it('n\'est jamais remplacé par une expression dans la chaîne', () => {
    const code = "const $g = /*#__PURE__*/ gabarit('<button aria-label=\"Fermer\"><p>Fermer</p></button>');\nconst b = 'Fermer';\n";
    for (const partout of [true, false]) {
      const lu = traduireMessages(code, ['fr', 'en'], { partout });
      expect(lu).toContain("gabarit('<button aria-label=\"Fermer\"><p>Fermer</p></button>')");
      expect(() => new Function('gabarit', 't', lu)).not.toThrow();
    }
    expect(traduireMessages(code, ['fr', 'en'], { partout: true })).toContain("const b = t({ fr: 'Fermer', en: 'Close' });");
  });

  it('un bouton à icône décrit « Fermer » en deux langues donne un site valide, dans les deux langues', () => {
    const fichiers = projetWeb('langues : francais, anglais\n\npage "accueil" :\n    titre "Bonjour" en anglais "Hello"\n    bouton icone "croix" avec nom "x" et description "Fermer" en anglais "Close"\n    quand l\'utilisateur clique sur "x" :\n        afficher "Oui" en anglais "Yes"\n') as Map<string, unknown>;
    const pages = String(fichiers.get('src/couches/accueil.js'));
    expect(pages).toContain('Fermer');
    expect(pages).not.toMatch(/aria-label=\{/);
    expect(pages).toMatch(/en: ['"]Close['"]/);
  });
});
