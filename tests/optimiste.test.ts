import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { verifierSourcesPourLaCible } from '../src/cibles/sources.js';

const base = (actions: string) => `source "boutique" :\n    adresse "https://exemple.test"\npage "equipe" :\n    variable membres = []\n    bouton "Retirer"\n    quand l'utilisateur clique sur "Retirer" :\n${actions}`;

describe('en supposant que ça marche', () => {
  it('lit le bloc et la requête qui le suit', () => {
    const resultat = compiler(base('        en supposant que ca marche :\n            retirer "Luc" de membres\n        envoyer requete vers "equipe" de la source "boutique" avec membres'));
    expect(resultat.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(JSON.stringify(resultat.application)).toContain('optimiste');
  });
  it('refuse un bloc sans requête à la suite', () => {
    expect(compiler(base('        en supposant que ça marche :\n            retirer "Luc" de membres')).diagnostics.find((d) => d.gravite === 'erreur')!.message).toMatch(/requête.*après/i);
    expect(compiler(base('        en supposant que ca marche :\n            retirer "Luc" de membres\n        afficher "Suite"\n        envoyer requete vers "equipe" de la source "boutique" avec membres')).diagnostics.find((d) => d.gravite === 'erreur')!.message).toMatch(/requête.*après/i);
  });
});
