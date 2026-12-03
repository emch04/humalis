import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DONNEES_LOCALES_JS } from '../src/cibles/commun/donnees-comptes-web.js';
import { DONNEES_LOCALES_SWIFT } from '../src/cibles/apple/donnees-comptes.js';
import { DONNEES_LOCALES_KT } from '../src/cibles/android/donnees-comptes.js';
import { MEMOIRE_KT } from '../src/cibles/android/bibliotheque.js';

/**
 * Agilité (PQ0) : les données chiffrées sur l'appareil portent un octet de version en tête du contenu, et cet octet
 * entre dans les données associées d'AES-GCM (le changer fait échouer l'ouverture). L'ancien contenu, sans version,
 * reste lu. Le scelleur du web est exécuté ici pour de vrai (WebCrypto de Node) ; celui d'Apple aussi, par Swift et
 * CryptoKit, quand Swift est sur la machine.
 */

/** Le scelleur produit pour le web, tel quel. */
async function scelleurWeb() {
  const debut = DONNEES_LOCALES_JS.indexOf('const encodeur = new TextEncoder();');
  const fin = DONNEES_LOCALES_JS.indexOf('/** La base IndexedDB');
  expect(debut).toBeGreaterThan(0);
  const code = DONNEES_LOCALES_JS.slice(debut, fin);
  const fabrique = new Function('crypto', 'TextEncoder', 'TextDecoder', code + '\nreturn scelleur;') as (c: Crypto, e: typeof TextEncoder, d: typeof TextDecoder) => (cle: CryptoKey) => {
    sceller(id: string, valeur: unknown): Promise<unknown>;
    ouvrir(id: string, contenu: unknown): Promise<unknown>;
  };
  const cle = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  return { scelle: fabrique(crypto, TextEncoder, TextDecoder)(cle), cle };
}

describe("données sur l'appareil, web : un octet de version en tête", () => {
  it('le nouveau contenu commence par la version 1, puis un iv de 12 octets ; il se rouvre', async () => {
    const { scelle } = await scelleurWeb();
    const contenu = (await scelle.sceller('fiche-1', { titre: 'Pain' })) as Uint8Array;
    expect(contenu).toBeInstanceOf(Uint8Array);
    expect(contenu[0]).toBe(1);
    expect(contenu.length).toBe(1 + 12 + JSON.stringify({ titre: 'Pain' }).length + 16);
    expect(await scelle.ouvrir('fiche-1', contenu)).toEqual({ titre: 'Pain' });
  });

  it("l'ancien contenu ({ iv, donnees }, sans version) est encore lu", async () => {
    const { scelle, cle } = await scelleurWeb();
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const donnees = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode('fiche-1') }, cle, new TextEncoder().encode(JSON.stringify({ titre: 'Ancien' })));
    expect(await scelle.ouvrir('fiche-1', { iv, donnees })).toEqual({ titre: 'Ancien' });
  });

  it("une version changée, inconnue, un contenu tronqué ou déplacé vers une autre fiche sont refusés", async () => {
    const { scelle } = await scelleurWeb();
    const contenu = (await scelle.sceller('fiche-1', { titre: 'Pain' })) as Uint8Array;
    for (const version of [0, 2, 255]) {
      const autre = contenu.slice();
      autre[0] = version;
      await expect(scelle.ouvrir('fiche-1', autre)).rejects.toThrow();
    }
    await expect(scelle.ouvrir('fiche-2', contenu)).rejects.toThrow();
    await expect(scelle.ouvrir('fiche-1', contenu.slice(0, 20))).rejects.toThrow();
    await expect(scelle.ouvrir('fiche-1', contenu.slice(0, 1))).rejects.toThrow();
    // Le nouveau contenu, privé de son octet de version et présenté comme un ancien : les données associées diffèrent.
    await expect(scelle.ouvrir('fiche-1', { iv: contenu.slice(1, 13), donnees: contenu.slice(13).buffer })).rejects.toThrow();
  });
});

describe("données sur l'appareil, web : fuzzing du contenu binaire", () => {
  it('deux mille contenus altérés au hasard (octet changé, retiré, ajouté) ne s’ouvrent jamais', async () => {
    const { scelle } = await scelleurWeb();
    const contenu = (await scelle.sceller('fiche-1', { titre: 'Pain', prix: 3 })) as Uint8Array;
    let graine = 17;
    const hasard = (n: number) => {
      graine = (graine * 1103515245 + 12345) % 2147483648;
      return graine % n;
    };
    let ouverts = 0;
    for (let i = 0; i < 2000; i++) {
      const octets = [...contenu];
      for (let j = 0, n = 1 + hasard(3); j < n; j++) {
        const genre = hasard(3);
        const pos = hasard(octets.length + 1);
        if (genre === 0) octets.splice(pos, 1);
        else if (genre === 1) octets.splice(pos, 0, hasard(256));
        else octets[Math.min(pos, octets.length - 1)] = (octets[Math.min(pos, octets.length - 1)]! + 1 + hasard(255)) % 256;
      }
      const essai = Uint8Array.from(octets);
      if (essai.length === contenu.length && essai.every((o, k) => o === contenu[k])) continue;
      try {
        await scelle.ouvrir('fiche-1', essai);
        ouverts++;
      } catch {
        /* refusé, comme attendu */
      }
    }
    expect(ouverts).toBe(0);
  });
});

/** Les deux méthodes du scelleur Swift, telles que produites. */
function scelleurSwift(): string {
  const debut = DONNEES_LOCALES_SWIFT.lastIndexOf('    /**', DONNEES_LOCALES_SWIFT.indexOf('private func sceller(_ id: String'));
  const fin = DONNEES_LOCALES_SWIFT.indexOf('    func lire() throws -> ContenuBaseHumalis');
  expect(debut).toBeGreaterThan(0);
  expect(fin).toBeGreaterThan(debut);
  return DONNEES_LOCALES_SWIFT.slice(debut, fin);
}

const swiftPresent = (() => {
  try {
    execFileSync('swift', ['--version'], { stdio: 'pipe' });
    return process.platform === 'darwin';
  } catch {
    return false;
  }
})();

describe("données sur l'appareil, Apple : un octet de version en tête", () => {
  it('le scelleur écrit la version, la met dans les données associées, et lit encore l’ancien contenu', () => {
    const code = scelleurSwift();
    expect(code).toContain('VERSION_CONTENU_HUMALIS');
    expect(DONNEES_LOCALES_SWIFT).toMatch(/let VERSION_CONTENU_HUMALIS: UInt8 = 1/);
  });

  it.runIf(swiftPresent)('exécuté par Swift et CryptoKit : version, ancien contenu, version changée, autre fiche', () => {
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-scelleur-'));
    const debutVersion = DONNEES_LOCALES_SWIFT.indexOf('/** La version du contenu chiffré');
    const finVersion = DONNEES_LOCALES_SWIFT.indexOf('\n', DONNEES_LOCALES_SWIFT.indexOf('let VERSION_CONTENU_HUMALIS'));
    const version = DONNEES_LOCALES_SWIFT.slice(debutVersion, finVersion);
    const script = `import CryptoKit
import Foundation
typealias ValeursFicheHumalis = [String: String]
enum ErreurBaseHumalis: Error { case illisible }
${version}
final class Base {
    private let cle: SymmetricKey?
    init(_ cle: SymmetricKey) { self.cle = cle }
${scelleurSwift()}
    func s(_ id: String, _ v: ValeursFicheHumalis) throws -> Data { try sceller(id, v) }
    func o(_ id: String, _ c: Data) throws -> ValeursFicheHumalis { try ouvrir(id, c) }
}
let cle = SymmetricKey(size: .bits256)
let base = Base(cle)
let contenu = try base.s("fiche-1", ["titre": "Pain"])
print("version", contenu[0])
print("rouvert", try base.o("fiche-1", contenu)["titre"]!)
let ancien = try AES.GCM.seal(try JSONEncoder().encode(["titre": "Ancien"]), using: cle, authenticating: Data("fiche-1".utf8)).combined!
print("ancien", try base.o("fiche-1", ancien)["titre"]!)
var change = contenu
change[0] = 2
print("version changee", (try? base.o("fiche-1", change)) == nil ? "refusee" : "ACCEPTEE")
print("autre fiche", (try? base.o("fiche-2", contenu)) == nil ? "refusee" : "ACCEPTEE")
print("tronque", (try? base.o("fiche-1", contenu.prefix(10))) == nil ? "refuse" : "ACCEPTE")
print("sans version", (try? base.o("fiche-1", contenu.dropFirst())) == nil ? "refuse" : "ACCEPTE")
`;
    writeFileSync(join(dossier, 'essai.swift'), script);
    const sortie = execFileSync('swift', [join(dossier, 'essai.swift')], { encoding: 'utf8', stdio: 'pipe', env: { ...process.env, TMPDIR: tmpdir() } });
    expect(sortie.trim().split('\n')).toEqual(['version 1', 'rouvert Pain', 'ancien Ancien', 'version changee refusee', 'autre fiche refusee', 'tronque refuse', 'sans version refuse']);
  }, 180_000);
});

describe("données sur l'appareil, Android : un octet de version en tête", () => {
  it('la base locale écrit la version en tête, la met dans les données associées, et lit encore l’ancien contenu', () => {
    const debut = DONNEES_LOCALES_KT.indexOf('private class Scelleur');
    const code = DONNEES_LOCALES_KT.slice(debut, DONNEES_LOCALES_KT.indexOf('fun oublier()', debut));
    expect(code).toContain('VERSION_CONTENU');
    expect(code).toMatch(/byteArrayOf\(VERSION_CONTENU\) \+ chiffre\.iv \+ chiffre\.doFinal\(clair\)/);
    expect(code).toMatch(/updateAAD\(byteArrayOf\(VERSION_CONTENU\) \+ id\.toByteArray/);
    // L'ancien contenu (l'iv d'abord, sans version) reste lu.
    expect(code).toMatch(/ouvrirAncien/);
  });

  it('le coffre écrit aussi la version, lie la valeur à son nom, et lit encore l’ancien contenu', () => {
    const debut = MEMOIRE_KT.indexOf('object Coffre');
    const code = MEMOIRE_KT.slice(debut, MEMOIRE_KT.indexOf('fun effacer(', debut));
    expect(code).toMatch(/byteArrayOf\(VERSION_COFFRE\) \+ chiffre\.iv/);
    expect(code).toMatch(/updateAAD\(/);
    expect(code).toMatch(/lireAncien/);
  });
});
