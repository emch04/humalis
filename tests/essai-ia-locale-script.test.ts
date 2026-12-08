import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * Le vrai essai sans clé des outils IA (scripts/essai-ia-outils-locale.mjs) ne dit jamais « Tout est passé » sans
 * avoir rien essayé : sans format ni modèle de plongements, il échoue tout de suite, avant de construire quoi que ce soit.
 */
const script = fileURLToPath(new URL('../scripts/essai-ia-outils-locale.mjs', import.meta.url));

describe('scripts/essai-ia-outils-locale.mjs', () => {
  it('sans format et sans modèle de plongements : échec, avec la raison, sans rien construire', () => {
    const r = spawnSync('node', [script], { encoding: 'utf8', timeout: 20_000, env: { ...process.env, HUMALIS_ESSAI_IA_ADRESSE: 'http://127.0.0.1:9/v1', HUMALIS_ESSAI_IA_MODELE: 'm', HUMALIS_ESSAI_IA_FORMATS: '', HUMALIS_ESSAI_PLONGEMENTS_MODELE: '' } });
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('aucune vérification à faire');
    expect(r.stdout).not.toContain('Tout est passé');
  });

  it('sans adresse : échec, rien par défaut', () => {
    const r = spawnSync('node', [script], { encoding: 'utf8', timeout: 20_000, env: { ...process.env, HUMALIS_ESSAI_IA_ADRESSE: '', HUMALIS_ESSAI_IA_MODELE: '' } });
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('HUMALIS_ESSAI_IA_ADRESSE');
  });
});
