/** Une lecture que la page quittée interrompt n'est pas une erreur : ni « si erreur », ni l'état « en erreur » de sa variable. */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { SERVEUR_SWIFT } from '../src/cibles/apple/systeme.js';
import { compiler } from '../src/compilateur.js';

const SOURCE = `fonction retirer avec solde (nombre) et somme (nombre) rend nombre :
    si somme est superieur a solde :
        refuser "Solde insuffisant"
    rendre solde - somme

fonction prudent avec solde (nombre) rend nombre :
    essayer :
        rendre retirer(solde, 80)
    si erreur :
        rendre 0

page "accueil" :
    titre "Compte"
    variable solde = 50
    variable dit = "rien"
    quand la page se charge :
        essayer :
            changer solde par retirer(solde, 80)
        si erreur :
            changer dit par raison
    texte "{dit} {prudent(solde)}"
`;

describe('Apple : une lecture interrompue', () => {
  const { application, diagnostics } = compiler(SOURCE);
  const page = () => String(genererProjetApple(application!, { nom: 'Essai', source: 'a.humalis' } as never).fichiers.get('Essai/Pages/PageAccueil.swift'));
  it('« si erreur » ne s’exécute pas quand la page a été quittée', () => {
    expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
    expect(page()).toMatch(/\} catch \{\s*(\/\/[^\n]*\n\s*)?if Task\.isCancelled \{ return \}\s*let raison = raisonDe\(error\)/);
  });
  it('dans une fonction, qui doit rendre une valeur, rien ne change', () => {
    const tout = [...(genererProjetApple(application!, { nom: 'Essai', source: 'a.humalis' } as never).fichiers as Map<string, unknown>).values()].map(String).join('\n');
    const fonction = tout.slice(tout.indexOf('func prudent('));
    expect(fonction.slice(0, fonction.indexOf('\n}'))).not.toContain('Task.isCancelled');
  });
  it('l’état d’une variable non plus', () => {
    expect(SERVEUR_SWIFT).toContain('if !Task.isCancelled { suivi?(EtatRequete(statut: .erreur, message: raisonDe(error))) }');
  });
});
