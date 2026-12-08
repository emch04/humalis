import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';

/**
 * Garde du script d'essai local des agents (scripts/essai-ia-agents-locale.mjs) :
 * il échoue immédiatement s'il n'a pas de service ou de format, et ne dit jamais « Tout est passé » sans rien vérifier.
 */
const SCRIPT = resolve(import.meta.dirname, '..', 'scripts', 'essai-ia-agents-locale.mjs');

describe('scripts/essai-ia-agents-locale.mjs', () => {
  it('refuse de tourner sans adresse ni modèle', () => {
    let erreur = '';
    try {
      execFileSync(process.execPath, [SCRIPT], { env: { PATH: process.env.PATH }, encoding: 'utf8', stdio: 'pipe' });
    } catch (e) {
      erreur = (e as { stderr?: string }).stderr ?? '';
    }
    expect(erreur).toContain('HUMALIS_ESSAI_IA_ADRESSE');
  });

  it('refuse de tourner si HUMALIS_ESSAI_IA_FORMAT est vide', () => {
    let erreur = '';
    try {
      execFileSync(process.execPath, [SCRIPT], {
        env: { PATH: process.env.PATH, HUMALIS_ESSAI_IA_ADRESSE: 'http://127.0.0.1:11434/v1', HUMALIS_ESSAI_IA_MODELE: 'm', HUMALIS_ESSAI_IA_FORMAT: '' },
        encoding: 'utf8',
        stdio: 'pipe',
      });
    } catch (e) {
      erreur = (e as { stderr?: string }).stderr ?? '';
    }
    expect(erreur).toContain('HUMALIS_ESSAI_IA_FORMAT');
  });
});
