import { describe, expect, it } from 'vitest';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';

/** « Clair » choisi dans l'application : iOS écrivait l'heure et la batterie en noir partout, même sur une image noire. */
describe('l’heure et la batterie restent lisibles quand la personne a choisi un thème', () => {
  it('sur iPhone et iPad, le thème se pose sur la fenêtre, et non sur la barre d’état ; sur Mac, comme avant', () => {
    const { application } = compiler('page "accueil" :\n    titre "A"\n    bouton "Clair"\n    quand l\'utilisateur clique sur "Clair" :\n        changer theme par clair\n');
    const fichiers = genererProjetApple(application!, { nom: 'Essai', source: 'a.humalis' }).fichiers as Map<string, unknown>;
    expect(String(fichiers.get('Essai/EssaiApp.swift'))).toContain('.themeHumalis(Apparence.commun.schema)');
    expect(String(fichiers.get('Essai/EssaiApp.swift'))).not.toContain('preferredColorScheme');
    const systeme = String(fichiers.get('Essai/Humalis/Systeme.swift'));
    expect(systeme).toMatch(/func themeHumalis[\s\S]*?#if os\(iOS\)\s+background\(ThemeDeLaFenetreHumalis\([\s\S]*?#else\s+preferredColorScheme\(schema\)/);
    expect(systeme).toContain('window?.overrideUserInterfaceStyle = style');
  });
});
