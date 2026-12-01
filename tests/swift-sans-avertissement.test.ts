import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { compiler } from '../src/compilateur.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';

// Défauts trouvés le 1er décembre en recompilant tous les exemples avec Xcode 27 : des avertissements dans le Swift
// produit. Chaque essai lit le fichier Swift concerné et vérifie que la cause a disparu.

function swift(chemin: string, fichier: string): string {
  const r = compiler(readFileSync(new URL(`../${chemin}`, import.meta.url), 'utf8'));
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  const fichiers = genererProjetApple(r.application!, { nom: 'essai', source: chemin.split('/').at(-1)! }).fichiers;
  return [...fichiers.entries()].find(([n]) => n.endsWith(`/${fichier}`))?.[1] ?? '';
}

describe('le Swift produit, sans avertissement d’Xcode', () => {
  it('le PhotosPicker ne capture pas une AnyView dans son étiquette', () => {
    const code = swift('exemples/fichier.humalis', 'Fichiers.swift');
    expect(code).toContain('PhotosPicker');
    expect(code).not.toMatch(/PhotosPicker\(selection: \$photo, matching: \.images\) \{ etiquette \}/);
  });

  it('un switch des routes n’a pas de « default » quand chaque page a son cas', () => {
    expect(swift('exemples/avis.humalis', 'Routes.swift')).not.toMatch(/var sansRetour: Bool \{ switch self \{ case [^}]*default: return false/);
  });

  it('une adresse n’a qu’un seul cas dans allerVers', () => {
    const code = swift('exemples/navigation.humalis', 'Routes.swift');
    const cas = [...code.matchAll(/^\s*case ("\/[^"]*"): aller/gm)].map((m) => m[1]);
    expect(cas.length).toBeGreaterThan(0);
    expect(new Set(cas).size).toBe(cas.length);
  });

  it('les conformances des connexions ne portent « @preconcurrency » que pour un Swift plus ancien que 6.4', () => {
    const code = swift('scripts/essais-apple/capacites.humalis', 'Connexions.swift');
    expect(code).toContain('#if compiler(>=6.4)');
    expect(code).not.toMatch(/final class ConnexionApple: NSObject, @preconcurrency/);
  });

  it('une commande vocale ne recopie pas un paramètre qu’elle n’emploie pas', () => {
    expect(swift('tests/formes/toutes.humalis', 'Formes.swift')).not.toMatch(/var produit = produit\n\n\}/);
  });
});
