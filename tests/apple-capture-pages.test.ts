import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';

// « quand une erreur arrive » suit la page en cours ; le routeur suit déjà sa pile pour les filtres d'avant. Deux « didSet » : Swift refusait le projet.
const SOURCE = `quand une erreur arrive :
    envoyer requete vers "https://erreurs.exemple.fr/v1" avec type = erreur.type et page = erreur.page

page "accueil" :
    titre "Accueil"
    lien "Détail" vers "detail"

page "detail" :
    titre "Détail"
`;
const POLICE = `theme :
    police texte "Geist" depuis "./Geist.ttf"

${SOURCE}`;
const mac = process.platform === 'darwin' && spawnSync('xcrun', ['--find', 'swiftc']).status === 0;

describe('la capture des erreurs et la pile des pages, sur Apple', () => {
  const { application, diagnostics } = compiler(SOURCE);
  const fichiers = [...(genererProjetApple(application!, { nom: 'Essai', source: 'a.humalis', adresse: 'http://localhost' } as never).fichiers as Map<string, unknown>)].filter(([n, c]) => n.endsWith('.swift') && typeof c === 'string');
  const pile = /var chemin: \[Route\] = \[\][\s\S]*?\n {2}\}/.exec(fichiers.map(([, c]) => String(c)).join('\n'))?.[0] ?? '';
  it('un seul « didSet » note la page et oublie les filtres d’une page retirée', () => {
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(pile.split('didSet').length - 1).toBe(1);
    expect(pile).toContain('CaptureErreurs.page = ');
    expect(pile).toContain('avant = avant.filter');
  });
  it('une police du thème et la capture partagent un seul « init() »', () => {
    const projet = genererProjetApple(compiler(POLICE).application!, { nom: 'Essai', source: 'a.humalis', adresse: 'http://localhost', polices: new Map([['./Geist.ttf', Buffer.from('')]]) } as never).fichiers as Map<string, unknown>;
    const code = String([...projet].find(([n]) => n.endsWith('App.swift'))![1]).split('var body')[0]!;
    expect(code).toContain('CTFontManagerRegisterFontsForURL');
    expect(code).toContain('CaptureErreurs.installer()');
    expect(code.split('init() {').length - 1).toBe(1);
  });
  it.skipIf(!mac)('le projet passe dans le compilateur de Swift', () => {
    const d = mkdtempSync(join(tmpdir(), 'humalis-capture-'));
    try {
      const noms = fichiers.map(([, c], i) => { const f = join(d, `f${i}.swift`); writeFileSync(f, String(c)); return f; });
      const r = spawnSync('xcrun', ['swiftc', '-typecheck', '-swift-version', '6', '-parse-as-library', '-target', 'arm64-apple-macos15.0', ...noms], { encoding: 'utf8', timeout: 200_000 });
      expect(r.stderr.split('\n').filter((l) => /^\S+: error:/.test(l)).slice(0, 5)).toEqual([]);
      expect(r.status).toBe(0);
    } finally { rmSync(d, { recursive: true, force: true }); }
  }, 240_000);
});
