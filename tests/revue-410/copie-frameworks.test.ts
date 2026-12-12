import { describe, expect, it } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readlinkSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { copierFramework, frameworkAbime } from '../../src/cibles/commun/copie-frameworks.js';

// Revue 4.1.0 : la tranche Mac de llama et de whisper gardait des liens absolus vers un dossier d'extraction effacé.

function faireFramework(dossier: string): void {
  const a = join(dossier, 'macos-arm64_x86_64', 'essai.framework', 'Versions', 'A');
  mkdirSync(join(a, 'Headers'), { recursive: true });
  writeFileSync(join(a, 'essai'), 'binaire');
  writeFileSync(join(a, 'Headers', 'essai.h'), '// en-tête');
  const fw = join(a, '..', '..');
  symlinkSync('A', join(fw, 'Versions', 'Current'));
  symlinkSync('Versions/Current/essai', join(fw, 'essai'));
  symlinkSync('Versions/Current/Headers', join(fw, 'Headers'));
}

describe('revue 4.1.0 : copier un framework d\'Apple garde ses liens', () => {
  it('la copie reste entière quand la source est effacée, puis quand le projet est déplacé', () => {
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-r410-fw-'));
    try {
      const source = join(dossier, 'build-apple', 'essai.xcframework');
      faireFramework(source);
      const copie = join(dossier, 'projet', 'essai.xcframework');
      copierFramework(source, copie);
      copierFramework(source, copie);
      rmSync(join(dossier, 'build-apple'), { recursive: true });
      renameSync(join(dossier, 'projet'), join(dossier, 'ailleurs'));
      const fw = join(dossier, 'ailleurs', 'essai.xcframework', 'macos-arm64_x86_64', 'essai.framework');
      expect(readlinkSync(join(fw, 'Versions', 'Current'))).toBe('A');
      expect(readFileSync(join(fw, 'essai'), 'utf8')).toBe('binaire');
      expect(existsSync(join(fw, 'Headers', 'essai.h'))).toBe(true);
      expect(frameworkAbime(join(dossier, 'ailleurs', 'essai.xcframework'))).toBe(false);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  });

  it('un cache déjà abîmé est reconnu', () => {
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-r410-fw-'));
    try {
      faireFramework(dossier);
      expect(frameworkAbime(dossier)).toBe(false);
      const courant = join(dossier, 'macos-arm64_x86_64', 'essai.framework', 'Versions', 'Current');
      rmSync(courant);
      symlinkSync(join(dossier, 'efface', 'A'), courant);
      expect(frameworkAbime(dossier)).toBe(true);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  });
});
