/** Une clé d'accès, une signature ou « verifier identite » sur un appareil sans code : l'application l'explique et ouvre les réglages, avant de parler au serveur. */
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';
import { compilerCompose, manqueCompose } from './aide-compose.js';

const SOURCE = (identite: boolean, cle = true) => `langues : francais, anglais

source "api" :
    adresse "https://exemple.test"
    session astratra

page "accueil" :
    titre "Accueil" en anglais "Home"
    variable signature = rien
    variable defi = (fiche avec challenge "abc")
    variable dit = ""
${cle ? `    bouton "Ajouter" en anglais "Add" avec nom "ajouter"
    quand l'utilisateur clique sur "ajouter" :
        ajouter cle d'acces
    bouton "Signer" en anglais "Sign" avec nom "signer"
    quand l'utilisateur clique sur "signer" :
        signer defi avec cle d'acces dans signature
` : ''}${identite ? `    bouton "Verifier" en anglais "Check" avec nom "verifier"
    quand l'utilisateur clique sur "verifier" :
        verifier identite :
            changer dit par "oui"
` : ''}    texte dit
`;
const produire = (generer: unknown, source: string): Map<string, string> => {
  const { application, diagnostics } = compiler(source);
  expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return new Map([...(generer as (a: unknown, o: unknown) => { fichiers: Map<string, unknown> })(application, { nom: 'Essai', source: 'a.humalis' }).fichiers].map(([c, t]) => [c, String(t)]));
};
const lire = (f: Map<string, string>, fin: string) => [...f].find(([c]) => c.endsWith(fin))?.[1] ?? '';
const entre = (code: string, de: string, a: string) => code.slice(code.indexOf(de), code.indexOf(a, code.indexOf(de)));

describe('Android', () => {
  const f = produire(genererProjetAndroid, SOURCE(true));
  it('la question vient avant tout appel au serveur, pour ajouter comme pour signer', () => {
    const cles = lire(f, 'ClesAcces.kt');
    for (const [de, a] of [['suspend fun ajouterCleAcces()', 'origineDeLApplication()'], ['suspend fun signerDefi(', 'signer(versJson('], ['suspend fun prouverParCle()', 'signerPourLeCompte(']] as const) expect(entre(cles, de, a), de).toContain('proposerVerrouillage(VERROUILLAGE_POUR_CLE)');
  });
  it('elle ouvre le bon écran, attend le retour, et reprend si le verrouillage est créé', () => {
    const v = lire(f, 'Verrouillage.kt');
    expect(v).toMatch(/isDeviceSecure == true/);
    expect(v.indexOf('ACTION_BIOMETRIC_ENROLL')).toBeLessThan(v.indexOf('ACTION_SET_NEW_PASSWORD'));
    expect(v).toMatch(/Activite\.demander\(ActivityResultContracts\.StartActivityForResult\(\), ecran\)[\s\S]*return verrouille\(\)/);
    // Un écran que l'appareil referme sans rien montrer : le suivant s'ouvre, jusqu'aux réglages eux-mêmes.
    expect(v).toMatch(/elapsedRealtime\(\) - depart > 800\) break[\s\S]*delay\(400\)\s+if \(devant\(\)\) continue/);
    expect(v.indexOf('ACTION_SECURITY_SETTINGS')).toBeLessThan(v.indexOf('Settings.ACTION_SETTINGS)'));
    expect(v).toContain('Une clé d\'accès a besoin du verrouillage de votre appareil.');
    expect(v).toContain('A passkey needs your device to be locked.');
  });
  it('« verifier identite » seule l’a aussi, et une application sans elle ni clé n’a pas le fichier', () => {
    const seule = produire(genererProjetAndroid, SOURCE(true, false));
    expect(lire(seule, 'Appareil.kt')).toContain('proposerVerrouillage(VERROUILLAGE_POUR_IDENTITE)');
    expect(lire(seule, 'Verrouillage.kt')).not.toBe('');
    expect(lire(produire(genererProjetAndroid, SOURCE(false, false)), 'Verrouillage.kt')).toBe('');
  });
  it.skipIf(manqueCompose())('le Kotlin produit se compile', () => { expect(compilerCompose(f)).toEqual([]); }, 300_000);
});

describe('Apple', () => {
  const f = produire(genererProjetApple, SOURCE(true));
  it('la question vient avant tout appel au serveur ; seul l’appareil sans code la pose', () => {
    const cles = lire(f, 'CompteSecurise.swift');
    const ajout = cles.slice(cles.lastIndexOf('static func ajouterCle()'));
    expect(ajout.indexOf('VerrouillageHumalis.proposer(VerrouillageHumalis.pourCle)')).toBeLessThan(ajout.indexOf('appeler('));
    expect(lire(f, 'Verrouillage.swift')).toContain('LAError.passcodeNotSet');
    expect(lire(f, 'Verrouillage.swift')).toContain('A passkey needs a passcode on your device.');
    expect(lire(f, 'Appareil.swift')).toContain('VerrouillageHumalis.proposer(VerrouillageHumalis.pourIdentite)');
  });
  it.skipIf(process.platform !== 'darwin' || spawnSync('swiftc', ['--version']).status !== 0)('le Swift produit se compile, pour Mac et pour iPhone', () => {
    const d = mkdtempSync(join(tmpdir(), 'humalis-verrou-'));
    try {
      const sources = [...f].filter(([c]) => c.endsWith('.swift')).map(([c, t]) => { const x = join(d, c); mkdirSync(dirname(x), { recursive: true }); writeFileSync(x, t); return x; });
      const sdk = spawnSync('xcrun', ['--sdk', 'iphonesimulator', '--show-sdk-path'], { encoding: 'utf8' }).stdout.trim();
      for (const cible of [[], ...(sdk ? [['-sdk', sdk, '-target', 'arm64-apple-ios18.0-simulator']] : [])]) {
        const r = spawnSync('swiftc', ['-typecheck', '-swift-version', '6', ...cible, '-module-cache-path', join(d, 'cache'), ...sources], { encoding: 'utf8', timeout: 300_000 });
        expect(r.stderr.split('\n').filter((l) => l.includes('error:'))).toEqual([]);
      }
    } finally { rmSync(d, { recursive: true, force: true }); }
  }, 600_000);
});

it('Windows : sans Windows Hello, la question ouvre l’écran du code PIN', () => {
  const code = [...produire(genererProjetWindows, SOURCE(false)).values()].join('\n');
  expect(code).toMatch(/!CleAcces\.HelloConfigure\)\s*\{[\s\S]{0,700}?ms-settings:signinoptions/);
  expect(code).toContain('A passkey needs Windows Hello.');
});
