import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';
import { programme } from './analyse/aide.js';
import { avecSwift } from './aide-serveur-natif.js';

/**
 * Deux trousseaux sur Mac : l'ancien demande un mot de passe dès qu'une application change de certificat, le récent reconnaît
 * l'équipe du développeur. Ici, deux tiroirs qui les imitent : le vrai trousseau du Mac n'est jamais touché.
 */
const FAUX = `import Foundation
import Security
nonisolated(unsafe) var sansDroit = false, ancienFerme = false, questions = 0, permises = true
nonisolated(unsafe) var recents: [String: Data] = [:], anciens: [String: Data] = [:]
func nom(_ q: CFDictionary) -> String { (q as NSDictionary)[kSecAttrAccount as String] as! String }
/** Une requête qui ne dit pas lequel touche les deux à la fois sur un vrai Mac : une suppression y emporte la valeur neuve. */
func estRecent(_ q: CFDictionary) -> Bool { let dit = (q as NSDictionary)[kSecUseDataProtectionKeychain as String] as? Bool; if dit == nil && !sansDroit { print("§requête sans trousseau désigné") }; return dit == true }
@discardableResult func fauxPermettre(_ oui: Bool) -> OSStatus { permises = oui; return errSecSuccess }
@discardableResult func fauxPermis(_ r: UnsafeMutablePointer<DarwinBoolean>) -> OSStatus { r.pointee = DarwinBoolean(permises); return errSecSuccess }
func refus(_ q: CFDictionary, _ present: Bool) -> OSStatus? {
    if estRecent(q) { return sansDroit ? errSecMissingEntitlement : nil }
    guard ancienFerme, present else { return nil }
    if permises { questions += 1 }
    return errSecAuthFailed
}
func fauxCopier(_ q: CFDictionary, _ r: UnsafeMutablePointer<CFTypeRef?>?) -> OSStatus { let d = estRecent(q) ? recents[nom(q)] : anciens[nom(q)]; if let s = refus(q, d != nil), !(sansDroit && estRecent(q)) { return s }; guard let d else { return errSecItemNotFound }; r?.pointee = d as CFData; return errSecSuccess }
func poser(_ q: CFDictionary, _ d: Data?) { if estRecent(q) { recents[nom(q)] = d } else { anciens[nom(q)] = d } }
func la(_ q: CFDictionary) -> Bool { (estRecent(q) ? recents : anciens)[nom(q)] != nil }
@discardableResult func fauxChanger(_ q: CFDictionary, _ v: CFDictionary) -> OSStatus { if let s = refus(q, la(q)) { return s }; guard la(q) else { return errSecItemNotFound }; poser(q, ((v as NSDictionary)[kSecValueData as String] as! Data)); return errSecSuccess }
@discardableResult func fauxAjouter(_ q: CFDictionary, _ r: UnsafeMutablePointer<CFTypeRef?>?) -> OSStatus { if let s = refus(q, false) { return s }; if la(q) { return errSecDuplicateItem }; poser(q, ((q as NSDictionary)[kSecValueData as String] as! Data)); return errSecSuccess }
@discardableResult func fauxEffacer(_ q: CFDictionary) -> OSStatus { if let s = refus(q, la(q)) { return s }; guard la(q) else { return errSecItemNotFound }; poser(q, nil); return errSecSuccess }
enum ErreurBaseHumalis: Error { case coffre(OSStatus) }
func lu(_ c: String = "jeton") -> String { Coffre.lire(c).map { String(decoding: $0, as: UTF8.self) } ?? "rien" }
func ou(_ c: String = "jeton") -> String { (recents[c] != nil ? "récent" : "") + (anciens[c] != nil ? "ancien" : "") }
func cle() -> String { do { return try CleBaseHumalis.lire("base:cle").map { String(decoding: $0, as: UTF8.self) } ?? "aucune" } catch { return "illisible" } }
func dire(_ t: String) { print("§" + t) }
`;

const SOURCE = programme('source "s" :', '>adresse "https://api.exemple.fr"', '>session astratra', '', 'page "accueil" :', '>titre "A"');

/** Le coffre produit, et la clé des bases locales, branchés sur les deux tiroirs. */
async function jouer(suite: string): Promise<string[]> {
  const { application } = compiler(SOURCE);
  const fichiers = genererProjetApple(application!, { nom: 'Essai', source: 'a.humalis' }).fichiers as Map<string, unknown>;
  const coffre = [...fichiers.values()].map((t) => /^enum Coffre \{[\s\S]*?^\}/m.exec(typeof t === 'string' ? t : '')?.[0]).find(Boolean)!;
  const comptes = Object.values(await import('../src/cibles/apple/donnees-comptes.js')).map((t) => /^private enum CleBaseHumalis \{[\s\S]*?^\}/m.exec(typeof t === 'string' ? t : '')?.[0]).find(Boolean)!;
  const faux = `${coffre}\n${comptes}`.replace(/SecItemCopyMatching\(/g, 'fauxCopier(').replace(/SecItemUpdate\(/g, 'fauxChanger(').replace(/SecItemAdd\(/g, 'fauxAjouter(').replace(/SecItemDelete\(/g, 'fauxEffacer(').replace(/SecKeychainGetUserInteractionAllowed\(/g, 'fauxPermis(').replace(/SecKeychainSetUserInteractionAllowed\(/g, 'fauxPermettre(');
  const d = mkdtempSync(join(tmpdir(), 'humalis-trousseau-recent-'));
  try {
    mkdirSync(join(d, 'cache'));
    writeFileSync(join(d, 'main.swift'), `${FAUX}${faux}\n${suite}`);
    const c = spawnSync('swiftc', ['-swift-version', '6', '-module-cache-path', join(d, 'cache'), '-o', join(d, 'essai'), join(d, 'main.swift')], { encoding: 'utf8', timeout: 200_000 });
    expect(c.status, c.stderr.split('\n').filter((l) => /error:/.test(l)).slice(0, 8).join('\n')).toBe(0);
    const r = spawnSync(join(d, 'essai'), [], { encoding: 'utf8', timeout: 30_000, env: { ...process.env, HOME: d, CFFIXED_USER_HOME: d } });
    return r.stdout.split('\n').filter((l) => l.startsWith('§')).map((l) => l.slice(1));
  } finally { rmSync(d, { recursive: true, force: true }); }
}

describe.skipIf(!avecSwift)('le trousseau récent du Mac (exécuté)', () => {
  it('range dans le récent, et reprend ce que l’ancien gardait : personne n’est déconnecté', async () => {
    expect(await jouer(`
Coffre.ecrire("jeton", Data("un".utf8)); dire(lu() + ", " + ou())
Coffre.effacer("jeton"); dire(lu() + ", " + ou())
anciens["jeton"] = Data("hier".utf8); dire(lu() + ", " + ou()); dire(lu() + ", " + ou())
anciens["autre"] = Data("vieux".utf8); Coffre.ecrire("autre", Data("neuf".utf8)); dire(lu("autre") + ", " + ou("autre"))
anciens["base:cle"] = Data("k".utf8); dire(cle() + ", " + ou("base:cle")); CleBaseHumalis.effacer("base:cle"); dire(cle())
try CleBaseHumalis.creer("base:cle", Data("k2".utf8)); dire(cle() + ", " + ou("base:cle"))
`)).toEqual(['un, récent', 'rien, ', 'hier, récent', 'hier, récent', 'neuf, récent', 'k, récent', 'aucune', 'k2, récent']);
  }, 260_000);

  it('un ancien trousseau qui voudrait un mot de passe : la session ne demande rien, et une session fermée ne revient jamais', async () => {
    expect(await jouer(`
anciens["jeton"] = Data("hier".utf8); ancienFerme = true
dire(lu() + ", questions \\(questions)")
Coffre.ecrire("jeton", Data("neuf".utf8)); dire(lu())
Coffre.effacer("jeton"); dire(lu() + ", questions \\(questions)")
ancienFerme = false; dire(lu())
Coffre.ecrire("jeton", Data("encore".utf8)); dire(lu())
`)).toEqual(['rien, questions 0', 'neuf', 'rien, questions 0', 'rien', 'encore']);
  }, 260_000);

  it('la clé d’une base locale refusée n’est pas une clé perdue : la base n’est pas refaite', async () => {
    expect(await jouer(`
anciens["base:cle"] = Data("k".utf8); ancienFerme = true; dire(cle()); ancienFerme = false; dire(cle())
`)).toEqual(['illisible', 'k']);
  }, 260_000);

  it('une application sans profil n’y a pas droit : tout reste dans l’ancien', async () => {
    expect(await jouer(`
sansDroit = true
anciens["autre"] = Data("vieux".utf8); dire(lu("autre") + ", " + ou("autre"))
Coffre.ecrire("jeton", Data("un".utf8)); dire(lu() + ", " + ou()); Coffre.effacer("jeton"); dire(lu() + ", " + ou())
try CleBaseHumalis.creer("base:cle", Data("k".utf8)); dire(cle() + ", " + ou("base:cle"))
`)).toEqual(['vieux, ancien', 'un, ancien', 'rien, ', 'k, ancien']);
  }, 260_000);
});
