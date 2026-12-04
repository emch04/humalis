import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { XML_SWIFT } from '../../src/cibles/apple/xml.js';
import { XML_KT } from '../../src/cibles/android/xml.js';
import { XML_CS } from '../../src/cibles/windows/xml.js';

const SWIFTC = '/Applications/Xcode.app/Contents/Developer/Toolchains/XcodeDefault.xctoolchain/usr/bin/swiftc';
const SDK = '/Applications/Xcode.app/Contents/Developer/Platforms/MacOSX.platform/Developer/SDKs/MacOSX.sdk';
const JAVAC = '/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home/bin/javac';
const JAVA = '/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home/bin/java';

const SWIFT_HARNAIS = String.raw`
import Foundation
import Observation
protocol AffichableHumalis { var enTexteHumalis: String { get } }
enum ErreurHumalis: LocalizedError {
    case refus(String)
    var errorDescription: String? { if case .refus(let message) = self { return message }; return nil }
}
` + XML_SWIFT + String.raw`

let args = CommandLine.arguments
let mode = args[1]
if mode == "fichier" {
    let contenu = try String(contentsOfFile: args[2], encoding: .utf8)
    let debut = Date()
    do {
        _ = try XmlHumalis.lire(contenu, 12)
        let ms = Date().timeIntervalSince(debut) * 1000
        print("statut=0 ms=\(String(format: "%.1f", ms))")
    } catch {
        let ms = Date().timeIntervalSince(debut) * 1000
        print("statut=1 ms=\(String(format: "%.1f", ms)) err=\(error.localizedDescription)")
    }
}
`;

let dossier: string;
let binSwift: string;

describe('R400-Z3-4 — ReDoS O(n²) et contournement DOCTYPE dans XML natifs (Apple / Android / Windows)', () => {
  beforeAll(() => {
    const baseTmp = '/Volumes/MacSSD/Dev/humalis-revue-z3/.revue/tmp';
    mkdirSync(baseTmp, { recursive: true });
    dossier = mkdtempSync(join(baseTmp, 'xml-redos-'));
    const srcSwift = join(dossier, 'xml.swift');
    binSwift = join(dossier, 'xml-swift');
    writeFileSync(srcSwift, SWIFT_HARNAIS);
    const modCache = join(baseTmp, 'swift-modcache');
    mkdirSync(modCache, { recursive: true });
    const cs = spawnSync(SWIFTC, ['-sdk', SDK, '-module-cache-path', modCache, '-O', srcSwift, '-o', binSwift], {
      encoding: 'utf8',
      env: { ...process.env, CLANG_MODULE_CACHE_PATH: modCache, SWIFT_MODULE_CACHE_PATH: modCache },
    });
    expect(cs.status, cs.stderr).toBe(0);
  }, 60_000);

  afterAll(() => {
    if (dossier) rmSync(dossier, { recursive: true, force: true });
  });

  it('Apple XmlHumalis.lire reste linéaire (< 500 ms) sur 25 000 « <!-- », « <? » ou « <![CDATA[ » non fermés', () => {
    for (const [nom, contenu] of [
      ['comm.xml', '<!--'.repeat(25_000)],
      ['pi.xml', '<?'.repeat(25_000)],
      ['cdata.xml', '<![CDATA['.repeat(15_000)],
    ] as const) {
      const f = join(dossier, nom);
      writeFileSync(f, contenu);
      const r = spawnSync(binSwift, ['fichier', f], { encoding: 'utf8', timeout: 15_000 });
      expect(r.status, r.stderr).toBe(0);
      const m = /ms=([0-9.]+)/.exec(r.stdout);
      expect(m, r.stdout).not.toBeNull();
      expect(Number(m![1]), `${nom}: ${r.stdout}`).toBeLessThan(500);
      expect(r.stdout).toMatch(/statut=1 /);
    }
  }, 30_000);

  it('Apple XmlHumalis.lire refuse un <!DOCTYPE précédé d’un attribut contenant « <!-- » et un « --> » ultérieur', () => {
    const piege = '<r><a x="<!--"/><!DOCTYPE r [<!ENTITY lol "piege">]><b y="-->">&lol;</b></r>';
    const f = join(dossier, 'doctype-attribut.xml');
    writeFileSync(f, piege);
    const r = spawnSync(binSwift, ['fichier', f], { encoding: 'utf8', timeout: 10_000 });
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).toMatch(/statut=1 .*DOCTYPE/i);
  });

  it('Android Regex XML (java.util.regex) reste linéaire (< 500 ms) sur 25 000 « <!-- » non fermés et Windows évite le ReDoS', () => {
    const kt = XML_KT;
    const regexMatch = /balisesSpeciales\s*=\s*Regex\("""([\s\S]*?)"""\)/.exec(kt);
    if (regexMatch) {
      const patternJava = regexMatch[1]!.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
      const javaSrc = `
import java.util.regex.*;
public class SondeXml {
  public static void main(String[] args) {
    Pattern p = Pattern.compile("${patternJava}");
    StringBuilder sb = new StringBuilder();
    for (int i = 0; i < 25000; i++) sb.append("<!--");
    String s = sb.toString();
    long t0 = System.nanoTime();
    Matcher m = p.matcher(s);
    boolean found = false;
    while (m.find()) { if (m.group().equals("<!DOCTYPE")) found = true; }
    double ms = (System.nanoTime() - t0) / 1e6;
    System.out.println("ms=" + ms + " found=" + found);
  }
}
`;
      const fJava = join(dossier, 'SondeXml.java');
      writeFileSync(fJava, javaSrc);
      expect(spawnSync(JAVAC, [fJava], { cwd: dossier, encoding: 'utf8' }).status).toBe(0);
      const run = spawnSync(JAVA, ['-cp', dossier, 'SondeXml'], { encoding: 'utf8', timeout: 15_000 });
      expect(run.status, run.stderr).toBe(0);
      const m = /ms=([0-9.]+)/.exec(run.stdout);
      expect(m, run.stdout).not.toBeNull();
      expect(Number(m![1]), run.stdout).toBeLessThan(500);
    }
    expect(kt).not.toMatch(/<!--\.\*\?-->/);
    expect(kt).toContain('verifierSansDoctype');
    expect(XML_CS).not.toMatch(/<!--\.\*\?-->/);
    expect(XML_CS).toContain('VerifierSansDoctype');
  }, 30_000);

  it('essais négatifs renforcés : tolère <!DOCTYPE dans commentaire/CDATA/PI sans ralentir', () => {
    const bon = '<!-- <!DOCTYPE ex> --><?pi <!DOCTYPE ?><r a="ok"><![CDATA[<!DOCTYPE]]>ok</r>';
    const f = join(dossier, 'valide.xml');
    writeFileSync(f, bon);
    const r = spawnSync(binSwift, ['fichier', f], { encoding: 'utf8', timeout: 10_000 });
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).toMatch(/statut=0 /);
  });
});
