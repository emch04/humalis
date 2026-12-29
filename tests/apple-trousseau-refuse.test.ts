import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';
import { programme } from './analyse/aide.js';
import { avecSwift } from './aide-serveur-natif.js';

/** Un trousseau qui refuse d'écrire : la personne reste connectée le temps que l'application vive. Le vrai trousseau du Mac n'est jamais touché. */
const FAUX = `import Foundation
import Security
nonisolated(unsafe) var refuse = false
nonisolated(unsafe) var tiroir: [String: Data] = [:]
func nom(_ q: CFDictionary) -> String { (q as NSDictionary)[kSecAttrAccount as String] as! String }
/** L'ancien trousseau du Mac, vide ici : tests/apple-trousseau-recent.test.ts s'en occupe. */
func ancien(_ q: CFDictionary) -> Bool { (q as NSDictionary)[kSecUseDataProtectionKeychain as String] as? Bool != true }
func fauxCopier(_ q: CFDictionary, _ r: UnsafeMutablePointer<CFTypeRef?>?) -> OSStatus { if ancien(q) { return errSecItemNotFound }; guard let d = tiroir[nom(q)] else { return errSecItemNotFound }; r?.pointee = d as CFData; return errSecSuccess }
func fauxChanger(_ q: CFDictionary, _ v: CFDictionary) -> OSStatus { if ancien(q) { return errSecItemNotFound }; if refuse { return errSecInteractionNotAllowed }; guard tiroir[nom(q)] != nil else { return errSecItemNotFound }; tiroir[nom(q)] = ((v as NSDictionary)[kSecValueData as String] as! Data); return errSecSuccess }
@discardableResult func fauxAjouter(_ q: CFDictionary, _ r: UnsafeMutablePointer<CFTypeRef?>?) -> OSStatus { if refuse { return errSecInteractionNotAllowed }; tiroir[nom(q)] = ((q as NSDictionary)[kSecValueData as String] as! Data); return errSecSuccess }
func fauxEffacer(_ q: CFDictionary) -> OSStatus { ancien(q) ? errSecItemNotFound : tiroir.removeValue(forKey: nom(q)) == nil ? errSecItemNotFound : errSecSuccess }
`;
const PROGRAMME = `
func lu() -> String { Coffre.lire("jeton").map { String(decoding: $0, as: UTF8.self) } ?? "rien" }
Coffre.ecrire("jeton", Data("un".utf8)); print("§" + lu() + " au trousseau : \\(tiroir["jeton"] != nil)")
refuse = true
Coffre.ecrire("jeton", Data("deux".utf8)); print("§refusé : " + lu())
Coffre.effacer("jeton"); print("§effacé : " + lu())
Coffre.ecrire("jeton", Data("trois".utf8)); print("§refusé encore : " + lu() + ", au trousseau : \\(tiroir["jeton"] != nil)")
refuse = false
Coffre.ecrire("jeton", Data("quatre".utf8)); print("§accepté : " + lu() + ", au trousseau : \\(tiroir["jeton"] != nil)")
Coffre.effacer("jeton"); print("§à la fin : " + lu())
`;

describe('le trousseau d’Apple refuse d’écrire', () => {
  it.skipIf(!avecSwift)('la valeur reste lisible en mémoire, puis part avec « effacer » (exécuté)', () => {
    const { application } = compiler(programme('source "s" :', '>adresse "https://api.exemple.fr"', '>session astratra', '', 'page "accueil" :', '>titre "A"'));
    const fichiers = genererProjetApple(application!, { nom: 'Essai', source: 'a.humalis' }).fichiers as Map<string, unknown>;
    const coffre = [...fichiers.values()].map((t) => /^enum Coffre \{[\s\S]*?^\}/m.exec(typeof t === 'string' ? t : '')?.[0]).find(Boolean)!;
    const faux = coffre.replace(/SecItemCopyMatching\(/g, 'fauxCopier(').replace(/SecItemUpdate\(/g, 'fauxChanger(').replace(/SecItemAdd\(/g, 'fauxAjouter(').replace(/SecItemDelete\(/g, 'fauxEffacer(');
    expect(faux).not.toMatch(/SecItem(?:Add|Update|Delete|CopyMatching)\(/);
    const d = mkdtempSync(join(tmpdir(), 'humalis-trousseau-'));
    try {
      mkdirSync(join(d, 'cache'));
      writeFileSync(join(d, 'main.swift'), `${FAUX}${faux}\n${PROGRAMME}`);
      const c = spawnSync('swiftc', ['-swift-version', '6', '-module-cache-path', join(d, 'cache'), '-o', join(d, 'essai'), join(d, 'main.swift')], { encoding: 'utf8', timeout: 200_000 });
      expect(c.status, c.stderr.split('\n').filter((l) => /error:/.test(l)).slice(0, 8).join('\n')).toBe(0);
      const r = spawnSync(join(d, 'essai'), [], { encoding: 'utf8', timeout: 30_000, env: { ...process.env, HOME: d, CFFIXED_USER_HOME: d } });
      expect(r.stdout.split('\n').filter((l) => l.startsWith('§')).map((l) => l.slice(1))).toEqual(['un au trousseau : true', 'refusé : deux', 'effacé : rien', 'refusé encore : trois, au trousseau : false', 'accepté : quatre, au trousseau : true', 'à la fin : rien']);
    } finally { rmSync(d, { recursive: true, force: true }); }
  }, 260_000);
});
