import { describe, expect, it } from 'vitest';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';

describe('facteur d’agrandissement du texte d’accessibilité (« TextScaleFactor ») sur Windows (#38)', () => {
  it('lit TextScaleFactor dans Software\\Microsoft\\Accessibility et l’applique aux textes des pages dessinées', () => {
    const { application, diagnostics } = compiler([
      'page "texte" dessinee pour 1280 par 820 :',
      '    titre "Accessibilité"',
      '    texte "Bonjour le monde"',
      '    champ "Nom" avec indice "Votre nom"',
      '    liste deroulante "Ville" parmi ["Kinshasa", "Lyon"]',
    ].join('\n'));
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const r = genererProjetWindows(application!, { nom: 'Essai', source: 'a.humalis' } as never);
    const dessin = String(r.fichiers.get('Humalis/Dessin.cs'));
    const peindre = String(r.fichiers.get('Humalis/PeindreDessin.cs'));

    // Lecture de la clé de registre Windows TextScaleFactor et écoute en direct des préférences système.
    expect(dessin).toContain('Software\\Microsoft\\Accessibility');
    expect(dessin).toContain('TextScaleFactor');
    expect(dessin).toContain('EchelleTexte');

    // TexteDessine met à l'échelle ses polices, interlignes et espacements par Dessin.EchelleTexte.
    expect(peindre).toMatch(/Z\s*=>\s*Dessin\.Contexte\.Z\s*\*\s*Dessin\.EchelleTexte/);

    // Les saisies, listes déroulantes et contenus riches dessinés suivent aussi EchelleTexteSuivie.
    expect(dessin).toMatch(/Riche[\s\S]*?EchelleTexteSuivie/);
    expect(dessin).toMatch(/Saisie[\s\S]*?EchelleTexteSuivie/);
    expect(dessin).toMatch(/Liste[\s\S]*?EchelleTexteSuivie/);
  });
});
