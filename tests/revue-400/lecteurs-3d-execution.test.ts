import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { JEUX3D_SWIFT } from '../../src/cibles/apple/jeux3d.js';
import { REALISTE_SWIFT_SOURCE } from '../../src/cibles/apple/rendu-realiste.js';
import { JEUX3D_JS } from '../../src/cibles/commun/jeux3d-web.js';
import { REALISTE_JS_SOURCE } from '../../src/cibles/commun/rendu-realiste-web.js';


function binaireFormat(magic: string, json: unknown, corps: Uint8Array = new Uint8Array(0)): Uint8Array {
  let texte = JSON.stringify(json);
  while (new TextEncoder().encode(texte).length % 4 !== 0) texte += ' ';
  const enc = new TextEncoder().encode(texte);
  const out = new Uint8Array(12 + enc.length + corps.length);
  for (let i = 0; i < 4; i++) out[i] = magic.charCodeAt(i);
  const v = new DataView(out.buffer);
  v.setUint32(4, 1, true);
  v.setUint32(8, enc.length, true);
  out.set(enc, 12);
  out.set(corps, 12 + enc.length);
  return out;
}

function binaireHlut(taille: number, octetsDonnees: number): Uint8Array {
  const out = new Uint8Array(12 + octetsDonnees);
  out[0] = 0x48; out[1] = 0x4c; out[2] = 0x55; out[3] = 0x54;
  const v = new DataView(out.buffer);
  v.setUint32(4, 1, true);
  v.setUint32(8, taille >>> 0, true);
  return out;
}

function extraireLecteursWeb() {
  const debut = JEUX3D_JS.indexOf('// ─── Décodage hors fil principal');
  const finWorker = JEUX3D_JS.indexOf('function obtenirWorkerDecodage()');
  const debutDec = JEUX3D_JS.indexOf('function decoderEnArrierePlan');
  const finDec = JEUX3D_JS.indexOf('const morceauxCaches = new Map();');
  const debutHmod = JEUX3D_JS.indexOf('// ─── Les modèles (.hmod');
  const finHterr = JEUX3D_JS.indexOf('const terrainsCaches = new Map();');
  const tout = `${JEUX3D_JS.slice(debut, finWorker)}
${JEUX3D_JS.slice(debutDec, finDec).split('\n').filter((l) => !l.includes('// @!vent')).join('\n')}
${JEUX3D_JS.slice(debutHmod, finHterr).split('\n').filter((l) => !l.includes('// @!vent')).join('\n')}
return { SOURCE_WORKER_DECODAGE, lireHscene, construireHmodDepuisJson, construireHterrDepuisJson, lireHmod, lireHciel, lireHterr };`;
  return new Function('signalerErreur', tout)(() => {}) as {
    SOURCE_WORKER_DECODAGE: string;
    lireHscene: (octets: ArrayBuffer, adresse: string) => unknown;
    construireHmodDepuisJson: (json: unknown, octets: ArrayBuffer) => unknown;
    construireHterrDepuisJson: (json: unknown, octets: ArrayBuffer) => unknown;
    lireHmod: (octets: ArrayBuffer, adresse: string) => unknown;
    lireHciel: (octets: ArrayBuffer, adresse: string) => unknown;
    lireHterr: (octets: ArrayBuffer, adresse: string) => unknown;
  };
}

function extraireSwiftHlut(): string {
  const idx = REALISTE_SWIFT_SOURCE.indexOf('let taille = Int(donnees.withUnsafeBytes');
  const fin = REALISTE_SWIFT_SOURCE.indexOf('} else {', idx);
  const debutBloc = REALISTE_SWIFT_SOURCE.indexOf('if let url = Bundle.main.url', idx - 220);
  return REALISTE_SWIFT_SOURCE.slice(debutBloc, fin)
    .replace('if let url = Bundle.main.url(forResource: nom, withExtension: nil), let donnees = try? Data(contentsOf: url),', 'if');
}

function extraireWebHlut(buf: ArrayBuffer): { taille: number } {
  const debut = REALISTE_JS_SOURCE.indexOf('.then((buf) => {');
  const fin = REALISTE_JS_SOURCE.indexOf('.catch((e) =>', debut);
  const bloc = REALISTE_JS_SOURCE.slice(debut + '.then((buf) => {'.length, fin)
    .replace('redessiner();', '')
    .replace(/gl\.deleteTexture\([^;]*\);/g, '')
    .replace(/etalonnage = \{[^}]*tableEnTexture\(([^,]+),([^)]+\))\)([^}]*)\};/g, 'return { taille: $1, vue: $2 };')
    .replace(/\n\s*\}\)\s*$/g, '');
  return new Function('buf', bloc)(buf) as { taille: number };
}

function extraireSwiftLecteurs(): string {
  const debut = JEUX3D_SWIFT.indexOf('import SwiftUI');
  const fin = JEUX3D_SWIFT.indexOf('final class DureesR3Humalis');
  // Le bloc des lumières de studio (projecteur, panneau) n'est pas un lecteur : retiré, comme dans une application sans
  // projecteur ; il est compilé pour de vrai par l'essai de la cible Apple.
  const sansStudio = JEUX3D_SWIFT.slice(debut, fin).replace(/\/\/ @studio:debut[\s\S]*?\/\/ @studio:fin\n?/g, '');
  const extrait = sansStudio
    .split('\n')
    .filter((l) => !l.includes('// @!vent') && !l.includes('// @!fines') && !l.includes('// @!realiste'))
    .join('\n');
  const blocHlut = extraireSwiftHlut()
    .replace('etalonnage = table(taille, &texels)', 'etalonnage = true')
    .replace('tailleEtalonnage = Double(taille)', 'tailleEtalonnage = taille')
    .replace('etalonnageLu = true', 'print("ok taille=\\(taille) octets=\\(texels.count)")');
  return extrait + String.raw`
typealias BoiteJeu = Int
struct Moteur3dHumalis { func touche(_ b: BoiteJeu) -> Bool { false } }
enum ValeurHumalis: Equatable { case rien; subscript(_ k: String) -> ValeurHumalis { .rien }; var enNombre: Double { 0 } }
enum JeuHumalis {
    static func couleurRVB(_ c: String) -> (Float, Float, Float)? { nil }
}

func testerHlut(_ donnees: Data) {
    var etalonnage = false
    var tailleEtalonnage = 0
    ${blocHlut}
    }
    if !etalonnage { print("refus") }
}

let args = CommandLine.arguments
let genre = args[1]
let donnees = try Data(contentsOf: URL(fileURLWithPath: args[2]))
switch genre {
case "hmod":
    let m = Modele3dHumalis(donnees)
    if let m {
        if args.count > 3 && args[3] == "geom" {
            let g = m.geometrie()
            print("ok pts=\(g.points.count)")
        } else {
            print("ok prims=\(m.primitives.count) imgs=\(m.images.count)")
        }
    } else {
        print("nil")
    }
case "hterr":
    if let t = Terrain3dHumalis(donnees) {
        if args.count > 3 && args[3] == "tuiles" {
            if let dev = MTLCreateSystemDefaultDevice() {
                let p = Terrain3dHumalis.Placement(ressource: "t", ox: 0, oy: 0, oz: 0, largeur: 100, profondeur: 100, hauteur: 20)
                let tuiles = t.construireTuiles(dev, p)
                print("ok tuiles=\(tuiles.count)")
            } else {
                print("ok cols=\(t.colonnes)")
            }
        } else {
            print("ok cols=\(t.colonnes) norm=\(t.normales.count)")
        }
    } else {
        print("nil")
    }
case "hciel":
    if let dev = MTLCreateSystemDefaultDevice() {
        let c = Ciel3dHumalis(donnees, appareil: dev)
        print(c == nil ? "nil" : "ok")
    } else {
        print("no-mtl")
    }
case "hscene":
    let s = Hscene3dHumalis(donnees)
    print(s == nil ? "nil" : "ok formes=\(s!.formes.count)")
case "hlut":
    testerHlut(donnees)
default:
    print("inconnu")
}
`;
}

let dossier: string;
let binSwift: string;

describe('R400-Z3-5 — Lecteurs d’exécution 3D (.hmod, .hterr, .hciel, .hscene, .hlut)', () => {
  beforeAll(() => {
    const baseTmp = tmpdir();
    mkdirSync(baseTmp, { recursive: true });
    dossier = mkdtempSync(join(baseTmp, 'lecteurs-3d-'));
    const src = join(dossier, 'lecteurs.swift');
    binSwift = join(dossier, 'lecteurs-swift');
    writeFileSync(src, extraireSwiftLecteurs());
    // swiftc de Xcode, son cache de modules dans le dossier temporaire (pas dans le dossier personnel).
    const r = spawnSync('xcrun', ['swiftc', '-module-cache-path', join(tmpdir(), 'swift-modcache'), '-O', src, '-o', binSwift], { encoding: 'utf8' });
    expect(r.status, r.stderr).toBe(0);
  }, 60_000);

  afterAll(() => {
    if (dossier) rmSync(dossier, { recursive: true, force: true });
  });

  const jouerSwift = (genre: string, octets: Uint8Array, extra?: string) => {
    const f = join(dossier, `${genre}-${Math.random().toString(36).slice(2)}.bin`);
    writeFileSync(f, octets);
    return spawnSync(binSwift, extra ? [genre, f, extra] : [genre, f], { encoding: 'utf8', timeout: 10_000 });
  };

  it('Swift Modele3dHumalis : en-tête .hmod tronqué ne plante pas', () => {
    const tronque = new Uint8Array(24);
    tronque.set([0x48, 0x4d, 0x4f, 0x44], 0);
    new DataView(tronque.buffer).setUint32(8, 999999, true);
    const r1 = jouerSwift('hmod', tronque);
    expect(r1.signal, `status=${r1.status} out=${r1.stdout} err=${r1.stderr}`).toBeNull();
    expect(r1.status, `out=${r1.stdout} err=${r1.stderr}`).toBe(0);
    expect(r1.stdout.trim()).toBe('nil');
  });

  it('Swift Modele3dHumalis : offset positions OOB ne plante pas', () => {
    const oobPos = binaireFormat('HMOD', {
      maillages: [[{ positions: [100_000_000, 3], normales: [0, 0], uvs: [0, 0], indices: [0, 0] }]],
      materiaux: [], images: [], noeuds: [], racines: [], peaux: [], animations: [],
    });
    const r2 = jouerSwift('hmod', oobPos);
    expect(r2.signal, `status=${r2.status} out=${r2.stdout} err=${r2.stderr}`).toBeNull();
    expect(r2.status, `out=${r2.stdout} err=${r2.stderr}`).toBe(0);
    expect(r2.stdout.trim()).toBe('nil');
  });

  it('Swift Modele3dHumalis : image OOB, fines vides et cycle de nœuds refusés proprement', () => {
    const oobImg = binaireFormat('HMOD', {
      maillages: [], materiaux: [], images: [{ debut: 500000, longueur: 64, type: 'image/png' }],
      noeuds: [], racines: [], peaux: [], animations: [],
    });
    const r3 = jouerSwift('hmod', oobImg);
    expect(r3.signal, r3.stderr).toBeNull();
    expect(r3.status, r3.stderr).toBe(0);
    expect(r3.stdout.trim()).toBe('nil');

    const finesCourtes = binaireFormat('HMOD', {
      maillages: [], materiaux: [{ vernis: 0.5, couleurVelours: [] }],
      images: [], noeuds: [], racines: [], peaux: [], animations: [],
    });
    const r4 = jouerSwift('hmod', finesCourtes);
    expect(r4.signal, r4.stderr).toBeNull();
    expect(r4.status, r4.stderr).toBe(0);
    expect(r4.stdout.trim()).toBe('nil');

    const cycle = binaireFormat('HMOD', {
      maillages: [], materiaux: [], images: [],
      noeuds: [{ enfants: [0], t: [0, 0, 0], r: [0, 0, 0, 1], s: [1, 1, 1] }],
      racines: [0], peaux: [], animations: [],
    });
    const r5 = jouerSwift('hmod', cycle, 'geom');
    expect(r5.signal, r5.stderr).toBeNull();
    expect(r5.status, r5.stderr).toBe(0);
    expect(r5.stdout.trim()).toBe('nil');
  });

  it('Swift Terrain3dHumalis, Ciel3dHumalis et Hscene3dHumalis refusent offset OOB/négatif ou normales manquantes', () => {
    const oobTerr = binaireFormat('HTER', {
      colonnes: 2, lignes: 2,
      hauteurs: [50_000_000, 4], normales: [0, 0],
    });
    const r1 = jouerSwift('hterr', oobTerr);
    expect(r1.signal, r1.stderr).toBeNull();
    expect(r1.status, r1.stderr).toBe(0);
    expect(r1.stdout.trim()).toBe('nil');

    const sansNorm = binaireFormat('HTER', {
      colonnes: 2, lignes: 2,
      hauteurs: [0, 4], normales: [0, 0],
    }, new Uint8Array(16));
    const r2 = jouerSwift('hterr', sansNorm, 'tuiles');
    expect(r2.signal, r2.stderr).toBeNull();
    expect(r2.status, r2.stderr).toBe(0);
    expect(r2.stdout.trim()).toBe('nil');

    const negCiel = binaireFormat('HCIE', {
      tailleFond: 1, fond: [-1_000_000, 24],
      tailleReflets: 1, reflets: [[0, 24]],
      horizon: [0.5, 0.5, 0.5], ambiante: [0.2, 0.2, 0.2],
    }, new Uint8Array(64));
    const r3 = jouerSwift('hciel', negCiel);
    if (r3.stdout.trim() !== 'no-mtl') {
      expect(r3.signal, r3.stderr).toBeNull();
      expect(r3.status, r3.stderr).toBe(0);
      expect(r3.stdout.trim()).toBe('nil');
    }

    const tronqueHscn = new Uint8Array(24);
    tronqueHscn.set([0x48, 0x53, 0x43, 0x4e], 0);
    new DataView(tronqueHscn.buffer).setUint32(8, 0, true);
    const r4 = jouerSwift('hscene', tronqueHscn);
    expect(r4.signal, r4.stderr).toBeNull();
    expect(r4.status, r4.stderr).toBe(0);
    expect(r4.stdout.trim()).toBe('nil');
  });

  it('Web JS lireHmod, lireHterr, lireHciel, lireHscene refusent en français (jamais RangeError/TypeError) les binaires piégés', () => {
    const web = extraireLecteursWeb();

    // 1. Tampon trop court (< 12 octets) ou longueur d'en-tête OOB ou JSON invalide
    const fauxLong = new Uint8Array(16);
    fauxLong.set([0x48, 0x53, 0x43, 0x4e], 0);
    new DataView(fauxLong.buffer).setUint32(8, 999999, true);
    for (const fn of [
      () => web.lireHmod(new ArrayBuffer(3), 'm.hmod'),
      () => web.lireHterr(new ArrayBuffer(3), 't.hterr'),
      () => web.lireHciel(new ArrayBuffer(3), 'c.hciel'),
      () => web.lireHscene(new ArrayBuffer(3), 's.hscene'),
      () => web.lireHscene(fauxLong.buffer.slice(0), 's.hscene'),
    ]) {
      expect(fn).toThrow();
      try { fn(); } catch (e) {
        expect((e as Error).name, (e as Error).message).toBe('Error');
        expect((e as Error).message).not.toMatch(/RangeError|DataView|bounds|JSON|offset|multiple|SyntaxError/i);
      }
    }

    // 2. Offset non aligné (alignement % 4 !== 0) ou OOB
    const desaligne = binaireFormat('HMOD', {
      maillages: [[{ positions: [1, 3], normales: [0, 0], uvs: [0, 0], indices: [0, 0] }]],
      materiaux: [], images: [], noeuds: [], racines: [], peaux: [], animations: [],
    }, new Uint8Array(64));
    expect(() => web.lireHmod(desaligne.buffer.slice(0), 'm.hmod')).toThrow();
    try { web.lireHmod(desaligne.buffer.slice(0), 'm.hmod'); } catch (e) {
      expect((e as Error).name).toBe('Error');
      expect((e as Error).message).not.toMatch(/multiple of 4|RangeError|outside the bounds/i);
    }

    // 3. Terrain aux dimensions géantes ou normales manquantes
    const badTerr = binaireFormat('HTER', {
      colonnes: 2, lignes: 2, hauteurs: [0, 4], normales: [0, 0],
    }, new Uint8Array(16));
    expect(() => web.lireHterr(badTerr.buffer.slice(0), 't.hterr')).toThrow();
    const geantTerr = binaireFormat('HTER', {
      colonnes: 50_000, lignes: 50_000, hauteurs: [0, 0], normales: [0, 0],
    }, new Uint8Array(0));
    expect(() => web.lireHterr(geantTerr.buffer.slice(0), 'g.hterr')).toThrow();

    // 4. Contrôle positif : binaires valides lus proprement
    const hscnOk = binaireFormat('HSCN', { formes: [{ g: 'cube', x: 1, y: 2, z: 3 }] });
    const sc = web.lireHscene(hscnOk.buffer.slice(0), 'ok.hscene') as { formes: unknown[] };
    expect(sc.formes.length).toBe(1);
    const hterrOk = binaireFormat('HTER', {
      colonnes: 2, lignes: 2, hauteurs: [0, 4], normales: [16, 12],
    }, new Uint8Array(16 + 48));
    const tr = web.lireHterr(hterrOk.buffer.slice(0), 'ok.hterr') as { colonnes: number; hauteurs: Float32Array; normales: Float32Array };
    expect(tr.colonnes).toBe(2);
    expect(tr.hauteurs.length).toBe(4);
    expect(tr.normales.length).toBe(12);
    expect(jouerSwift('hterr', hterrOk).stdout.trim()).toBe('ok cols=2 norm=12');
    const hmodOk = binaireFormat('HMOD', {
      maillages: [[{ positions: [0, 9], normales: [0, 9], uvs: [0, 6], indices: [36, 3], materiau: 0 }]],
      materiaux: [{ couleur: [1, 1, 1, 1], metal: 0, rugosite: 1 }],
      images: [],
      noeuds: [{ enfants: [], t: [0, 0, 0], r: [0, 0, 0, 1], s: [1, 1, 1], maillage: 0 }],
      racines: [0], peaux: [],
      animations: [{ nom: 'a', duree: 1, canaux: [{ noeud: -1, chemin: 't', temps: [0, 1], valeurs: [0, 1] }] }],
    }, new Uint8Array(64));
    expect(jouerSwift('hmod', hmodOk, 'geom').stdout.trim()).toBe('ok pts=9');
    expect(jouerSwift('hscene', hscnOk).stdout.trim()).toBe('ok formes=1');
  });

  it('Swift et Web JS .hlut refusent taille 0, >256, débordement 32/64 bits ou tampon trop court, et acceptent taille=2 valide', () => {
    const hlutZero = binaireHlut(0, 0);
    const r0 = jouerSwift('hlut', hlutZero);
    expect(r0.signal, r0.stderr).toBeNull();
    expect(r0.status, r0.stderr).toBe(0);
    expect(r0.stdout.trim()).toBe('refus');

    for (const bad of [binaireHlut(257, 32), binaireHlut(2_000_000, 32), binaireHlut(0x80000001, 32)]) {
      const r = jouerSwift('hlut', bad);
      expect(r.signal, r.stderr).toBeNull();
      expect(r.status, r.stderr).toBe(0);
      expect(r.stdout.trim()).toBe('refus');
    }

    const hlutValide = binaireHlut(2, 2 * 2 * 2 * 4);
    expect(jouerSwift('hlut', hlutValide).stdout.trim()).toBe('ok taille=2 octets=32');
    expect(extraireWebHlut(hlutValide.buffer.slice(0)).taille).toBe(2);

    for (const [taille, octets] of [[0, 0], [1, 4], [257, 32], [16, 4]] as const) {
      const h = binaireHlut(taille, octets);
      expect(() => extraireWebHlut(h.buffer.slice(0))).toThrow();
      try { extraireWebHlut(h.buffer.slice(0)); } catch (e) {
        expect((e as Error).name).toBe('Error');
        expect((e as Error).message).not.toMatch(/RangeError|Invalid typed array/i);
      }
    }
  });
});
