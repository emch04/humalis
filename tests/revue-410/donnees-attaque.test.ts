/**
 * Essais d'attaque de la zone « données » (revue 4.1.0).
 * Chaque bloc prouve un défaut avant correction, puis la fermeture de la classe de défauts et les cas sains voisins.
 */
import { describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { donneesDesTableaux } from '../../src/donnees/fichiers-pages.js';

function dansDossierTemporaire(fn: (racine: string) => void): void {
  const racine = mkdtempSync(join(tmpdir(), 'humalis-revue-donnees-'));
  try {
    fn(racine);
  } finally {
    rmSync(racine, { recursive: true, force: true });
  }
}

describe('Revue 4.1.0 — Données : attaques', () => {
  it('Constat 1 : donneesDesTableaux refuse un lien symbolique (fichier ou dossier) et une traversée avec antislashs hors du projet', () => {
    dansDossierTemporaire((racine) => {
      const exterieur = join(racine, 'exterieur');
      const projet = join(racine, 'projet');
      mkdirSync(exterieur, { recursive: true });
      mkdirSync(join(projet, 'sous'), { recursive: true });
      writeFileSync(join(exterieur, 'secret.csv'), 'cle\nTOP_SECRET\n');
      writeFileSync(join(projet, 'sain.csv'), 'a\n1\n');
      writeFileSync(join(projet, 'sous', 'ok.csv'), 'b\n2\n');
      symlinkSync(join(exterieur, 'secret.csv'), join(projet, 'fuite.csv'));
      symlinkSync(exterieur, join(projet, 'lien-dossier'));

      const riLien = [
        { op: 'lire', ligne: 1, chemin: { type: 'texte', parties: [{ texte: 'fuite.csv' }] } },
        { op: 'lire', ligne: 2, chemin: { type: 'texte', parties: [{ texte: 'lien-dossier/secret.csv' }] } },
        { op: 'lire', ligne: 3, chemin: { type: 'texte', parties: [{ texte: 'sain.csv' }] } },
        { op: 'lire', ligne: 4, chemin: { type: 'texte', parties: [{ texte: 'sous/ok.csv' }] } },
      ];
      const resLien = donneesDesTableaux(riLien, projet);
      expect(resLien.fichiers.has('fuite.csv')).toBe(false);
      expect(resLien.fichiers.has('lien-dossier/secret.csv')).toBe(false);
      expect(resLien.erreurs.length).toBe(2);
      expect(resLien.fichiers.has('sain.csv')).toBe(true);
      expect(resLien.fichiers.has('sous/ok.csv')).toBe(true);

      const riTravers = [
        { op: 'lire', ligne: 5, chemin: { type: 'texte', parties: [{ texte: 'sous\\..\\..\\exterieur\\secret.csv' }] } },
      ];
      const resTravers = donneesDesTableaux(riTravers, projet);
      expect(resTravers.fichiers.size).toBe(0);
      expect(resTravers.erreurs.length).toBe(1);
    });
  });
});
