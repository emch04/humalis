import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crc32, deflateSync } from 'node:zlib';
import { compiler } from '../../src/compilateur.js';
import { genererProjetGodot } from '../../src/cibles/godot/projet.js';
import { BINAIRE } from '../../src/cibles/binaire.js';
import { decoderPngRgba } from '../../src/image/png.js';

// L'icône du jeu exporté (suites de G9, décision du responsable du 8 décembre) : quand le programme a un bloc « site »
// avec un logo PNG carré, l'icône du jeu en est tirée, dans toutes les tailles que chaque plateforme demande (macOS :
// .icns de 16 à 1024 ; Windows : .ico de 16 à 256 ; Android : 192, et l'icône adaptative de 432 ; iOS : 1024 opaque ;
// le projet : 1024, dont Godot tire la fenêtre et le web). Sinon, l'icône neutre (une manette sur le fond de la scène).

const cli = new URL('../../dist/cli.js', import.meta.url).pathname;

/** Un PNG RGBA 8 bits, écrit ici à la main (sans le code essayé) : chaque point donné par `couleur(x, y)`. */
function png(largeur: number, hauteur: number, couleur: (x: number, y: number) => [number, number, number, number]): Buffer {
  const lignes = Buffer.alloc(hauteur * (1 + largeur * 4));
  for (let y = 0; y < hauteur; y++) for (let x = 0; x < largeur; x++) lignes.set(couleur(x, y), y * (1 + largeur * 4) + 1 + x * 4);
  const morceau = (type: string, contenu: Buffer) => {
    const b = Buffer.alloc(12 + contenu.length);
    b.writeUInt32BE(contenu.length, 0);
    b.write(type, 4, 'latin1');
    contenu.copy(b, 8);
    b.writeUInt32BE(crc32(b.subarray(4, 8 + contenu.length)) >>> 0, 8 + contenu.length);
    return b;
  };
  const entete = Buffer.alloc(13);
  entete.writeUInt32BE(largeur, 0);
  entete.writeUInt32BE(hauteur, 4);
  entete[8] = 8;
  entete[9] = 6;
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), morceau('IHDR', entete), morceau('IDAT', deflateSync(lignes)), morceau('IEND', Buffer.alloc(0))]);
}

/** Un logo rond, rouge, sur un fond transparent. */
const ROND = (n = 1024) => png(n, n, (x, y) => (Math.hypot(x + 0.5 - n / 2, y + 0.5 - n / 2) < n * 0.4 ? [230, 30, 40, 255] : [0, 0, 0, 0]));
/** Un logo opaque jusqu'au bord : un fond bleu, un carré jaune au milieu. */
const PLEIN = (n = 1024) => png(n, n, (x, y) => (Math.abs(x - n / 2) < n / 6 && Math.abs(y - n / 2) < n / 6 ? [250, 210, 40, 255] : [20, 60, 160, 255]));

const JEU = (site: string) => `${site}page "jeu" :
    titre "Jeu"
    scene "jeu" de 640 par 360 avec description "Un rond qui bouge" et fond "#1d3557" :
        cercle a 320, 180 de rayon 20 avec couleur jaune
`;
const SITE = (logo: string) => `site :\n    nom "Le jeu du rond"\n    logo "${logo}"\n\n`;

function projet(texte: string, images?: Map<string, Buffer>) {
  const r = compiler(texte);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return genererProjetGodot(r.application!, { nom: 'rond', source: 'rond.humalis', ...(images ? { images: new Map([...images].map(([c, o]) => [c, o.toString('base64')])) } : {}) });
}

/** Les octets d'un fichier binaire produit. */
const octets = (fichiers: Map<string, string>, chemin: string): Buffer => {
  const c = fichiers.get(chemin);
  expect(c, chemin).toBeDefined();
  expect(c!.startsWith(BINAIRE), chemin).toBe(true);
  return Buffer.from(c!.slice(BINAIRE.length), 'base64');
};
const image = (b: Buffer) => decoderPngRgba(b)!;
const point = (i: { largeur: number; rgba: Uint8Array }, x: number, y: number) => [...i.rgba.subarray((y * i.largeur + x) * 4, (y * i.largeur + x) * 4 + 4)];

/** Les entrées d'un .icns : type → côté de son PNG. */
function lireIcns(b: Buffer): Record<string, number> {
  expect(b.toString('latin1', 0, 4)).toBe('icns');
  expect(b.readUInt32BE(4)).toBe(b.length);
  const entrees: Record<string, number> = {};
  for (let i = 8; i < b.length;) {
    const type = b.toString('latin1', i, i + 4);
    const longueur = b.readUInt32BE(i + 4);
    const contenu = image(b.subarray(i + 8, i + longueur));
    expect(contenu.largeur).toBe(contenu.hauteur);
    entrees[type] = contenu.largeur;
    i += longueur;
  }
  return entrees;
}

/** Le PNG d'une entrée d'un .icns, décodé. */
function entreeIcns(b: Buffer, cherche: string) {
  for (let i = 8; i < b.length;) {
    const longueur = b.readUInt32BE(i + 4);
    if (b.toString('latin1', i, i + 4) === cherche) return image(b.subarray(i + 8, i + longueur));
    i += longueur;
  }
  throw new Error(`entrée ${cherche} absente`);
}

/** Les images d'un .ico : leur côté, lu dans le répertoire et dans le PNG de chacune. */
function lireIco(b: Buffer): number[] {
  expect([b.readUInt16LE(0), b.readUInt16LE(2)]).toEqual([0, 1]);
  const cotes: number[] = [];
  for (let k = 0; k < b.readUInt16LE(4); k++) {
    const e = 6 + k * 16;
    const cote = b[e] || 256;
    expect(b[e + 1] || 256).toBe(cote);
    expect(b.readUInt16LE(e + 6)).toBe(32);
    const contenu = image(b.subarray(b.readUInt32LE(e + 12), b.readUInt32LE(e + 12) + b.readUInt32LE(e + 8)));
    expect([contenu.largeur, contenu.hauteur]).toEqual([cote, cote]);
    cotes.push(cote);
  }
  return cotes;
}

/** Les options d'un préréglage d'exportation, par son nom. */
function options(presets: string, nom: string): Map<string, string> {
  const debut = presets.indexOf(`name="${nom}"`);
  const sec = presets.indexOf('.options]', debut);
  const fin = presets.indexOf('\n[preset.', sec);
  return new Map(presets.slice(sec, fin === -1 ? undefined : fin).split('\n').filter((l) => l.includes('=') && !l.startsWith(';')).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)] as const));
}

describe('icône du jeu Godot — sans logo', () => {
  it('l’icône neutre d’aujourd’hui : icon.svg sur le fond de la scène, aucune icône propre aux préréglages', () => {
    const { fichiers, diagnostics } = projet(JEU(''));
    expect(diagnostics).toEqual([]);
    expect(fichiers.get('icon.svg')).toContain('fill="#1d3557"');
    expect(fichiers.get('project.godot')).toContain('config/icon="res://icon.svg"');
    expect([...fichiers.keys()].filter((f) => f.startsWith('icones/'))).toEqual([]);
    const presets = fichiers.get('export_presets.cfg')!;
    expect(options(presets, 'macOS').get('application/icon')).toBeUndefined();
    expect(options(presets, 'Android').get('launcher_icons/main_192x192')).toBeUndefined();
  });
});

describe('icône du jeu Godot — tirée du logo du bloc « site »', () => {
  const { fichiers, diagnostics } = projet(JEU(SITE('./logo.png')), new Map([['./logo.png', ROND()]]));

  it('aucun avertissement ; l’icône du projet est le logo en 1024 (la manette n’est plus écrite)', () => {
    expect(diagnostics).toEqual([]);
    expect(fichiers.has('icon.svg')).toBe(false);
    expect(fichiers.get('project.godot')).toContain('config/icon="res://icones/icone.png"');
    const icone = image(octets(fichiers, 'icones/icone.png'));
    expect([icone.largeur, icone.hauteur]).toEqual([1024, 1024]);
    expect(point(icone, 512, 512)).toEqual([230, 30, 40, 255]);
    expect(point(icone, 3, 3)[3]).toBe(0);
  });

  it('macOS : un .icns de 16 à 1024 points (et leurs versions Retina), donné au préréglage', () => {
    expect(lireIcns(octets(fichiers, 'icones/macos.icns'))).toEqual({ icp4: 16, icp5: 32, icp6: 64, ic07: 128, ic08: 256, ic09: 512, ic10: 1024, ic11: 32, ic12: 64, ic13: 256, ic14: 512 });
    expect(options(fichiers.get('export_presets.cfg')!, 'macOS').get('application/icon')).toBe('"res://icones/macos.icns"');
  });

  it('macOS : le logo sur un carré arrondi de la couleur du fond, aux proportions de macOS (824 sur 1024), sans plaque grise', () => {
    const grande = entreeIcns(octets(fichiers, 'icones/macos.icns'), 'ic10');
    // Hors du carré arrondi (marge de 100 points, coins de rayon 185) : transparent.
    for (const [x, y] of [[50, 512], [512, 50], [974, 512], [512, 974], [110, 110], [914, 914]]) expect(point(grande, x, y)[3], `${x}, ${y}`).toBe(0);
    // Dedans : le fond de la scène (le logo est transparent), puis le logo au milieu.
    expect(point(grande, 512, 110)).toEqual([29, 53, 87, 255]);
    expect(point(grande, 120, 512)).toEqual([29, 53, 87, 255]);
    expect(point(grande, 512, 512)).toEqual([230, 30, 40, 255]);
    // Un logo opaque jusqu'au bord : son bord fait le fond du carré.
    const plein = projet(JEU(SITE('./logo.png')), new Map([['./logo.png', PLEIN()]])).fichiers;
    const pleine = entreeIcns(octets(plein, 'icones/macos.icns'), 'ic10');
    expect(point(pleine, 512, 110)).toEqual([20, 60, 160, 255]);
    expect(point(pleine, 110, 110)[3]).toBe(0);
    // Les petites tailles sont tirées du même dessin.
    expect(point(entreeIcns(octets(fichiers, 'icones/macos.icns'), 'icp4'), 0, 0)[3]).toBe(0);
  });

  it('Windows : un .ico de 16 à 256 points, posé dans le .exe par Godot lui-même (sans rcedit)', () => {
    expect(lireIco(octets(fichiers, 'icones/windows.ico'))).toEqual([16, 24, 32, 48, 64, 128, 256]);
    const w = options(fichiers.get('export_presets.cfg')!, 'Windows');
    expect(w.get('application/icon')).toBe('"res://icones/windows.ico"');
    expect(w.get('application/modify_resources')).toBe('true');
  });

  it('Android (APK et Play Store) : 192 points, et l’icône adaptative de 432 (le logo dans la zone sûre, le fond, la silhouette)', () => {
    expect([image(octets(fichiers, 'icones/android-192.png')).largeur]).toEqual([192]);
    const avant = image(octets(fichiers, 'icones/android-premier-plan.png'));
    expect(avant.largeur).toBe(432);
    expect(point(avant, 216, 216)).toEqual([230, 30, 40, 255]);
    // Le logo tient dans les 66 points du milieu sur 108 (264 sur 432) : rien au-delà.
    expect(point(avant, 216, 216 - 140)[3]).toBe(0);
    expect(point(avant, 216, 216 - 100)[3]).toBe(255);
    const fond = image(octets(fichiers, 'icones/android-fond.png'));
    // Un logo transparent se pose sur le fond de la scène (#1d3557), comme l'icône neutre.
    expect(point(fond, 0, 0)).toEqual([29, 53, 87, 255]);
    expect(point(fond, 431, 431)).toEqual([29, 53, 87, 255]);
    const silhouette = image(octets(fichiers, 'icones/android-monochrome.png'));
    expect(point(silhouette, 216, 216)).toEqual([255, 255, 255, 255]);
    expect(point(silhouette, 2, 2)[3]).toBe(0);
    for (const preset of ['Android', 'Play Store']) {
      const a = options(fichiers.get('export_presets.cfg')!, preset);
      expect(a.get('launcher_icons/main_192x192'), preset).toBe('"res://icones/android-192.png"');
      expect(a.get('launcher_icons/adaptive_foreground_432x432'), preset).toBe('"res://icones/android-premier-plan.png"');
      expect(a.get('launcher_icons/adaptive_background_432x432'), preset).toBe('"res://icones/android-fond.png"');
      expect(a.get('launcher_icons/adaptive_monochrome_432x432'), preset).toBe('"res://icones/android-monochrome.png"');
    }
  });

  it('iOS : 1024 points, opaques (l’App Store refuse la transparence), dont Godot tire les autres tailles', () => {
    // Sans canal alpha du tout (type de couleur 2, RVB) : l'App Store refuse même un alpha tout opaque.
    expect(octets(fichiers, 'icones/ios-1024.png')[25]).toBe(2);
    const ios = image(octets(fichiers, 'icones/ios-1024.png'));
    expect(ios.largeur).toBe(1024);
    for (let i = 3; i < ios.rgba.length; i += 4 * 997) expect(ios.rgba[i]).toBe(255);
    expect(point(ios, 0, 0)).toEqual([29, 53, 87, 255]);
    expect(point(ios, 512, 512)).toEqual([230, 30, 40, 255]);
    expect(options(fichiers.get('export_presets.cfg')!, 'iOS').get('icons/icon_1024x1024')).toBe('"res://icones/ios-1024.png"');
  });

  it('un logo opaque jusqu’au bord : son bord fait le fond de l’icône adaptative et d’iOS ; pas de silhouette', () => {
    const plein = projet(JEU(SITE('./logo.png')), new Map([['./logo.png', PLEIN()]])).fichiers;
    expect(point(image(octets(plein, 'icones/android-fond.png')), 10, 10)).toEqual([20, 60, 160, 255]);
    expect(point(image(octets(plein, 'icones/ios-1024.png')), 0, 0)).toEqual([20, 60, 160, 255]);
    expect(plein.has('icones/android-monochrome.png')).toBe(false);
    expect(options(plein.get('export_presets.cfg')!, 'Android').get('launcher_icons/adaptive_monochrome_432x432')).toBeUndefined();
  });

  it('un petit logo (256 points) donne aussi toutes les tailles, agrandi pour les plus grandes', () => {
    const petit = projet(JEU(SITE('./logo.png')), new Map([['./logo.png', ROND(256)]])).fichiers;
    expect(image(octets(petit, 'icones/icone.png')).largeur).toBe(1024);
    expect(point(image(octets(petit, 'icones/icone.png')), 512, 512)).toEqual([230, 30, 40, 255]);
    expect(lireIco(octets(petit, 'icones/windows.ico'))).toEqual([16, 24, 32, 48, 64, 128, 256]);
  });
});

describe('icône du jeu Godot — les logos qui ne servent pas d’icône', () => {
  const avertissements = (texte: string, images?: Map<string, Buffer>) => {
    const { fichiers, diagnostics } = projet(texte, images);
    expect(fichiers.get('icon.svg')).toContain('<svg');
    expect(fichiers.get('project.godot')).toContain('config/icon="res://icon.svg"');
    return diagnostics.map((d) => `${d.gravite} ${d.ligne} ${d.message}`);
  };

  it('un logo SVG, pas carré, ou illisible : un avertissement à la ligne du bloc « site », et l’icône neutre', () => {
    expect(avertissements(JEU(SITE('./logo.svg')), new Map([['./logo.svg', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>')]]))).toEqual([
      'avertissement 1 le logo « ./logo.svg » ne peut pas servir d’icône au jeu, qui demande un PNG carré (1024 × 1024 de préférence) : le jeu exporté garde l’icône neutre (une manette).',
    ]);
    expect(avertissements(JEU(SITE('./logo.png')), new Map([['./logo.png', png(300, 200, () => [0, 0, 0, 255])]]))[0]).toContain('ne peut pas servir d’icône au jeu, qui demande un PNG carré');
    expect(avertissements(JEU(SITE('./logo.png')), new Map([['./logo.png', Buffer.from('pas une image')]]))[0]).toContain('ne peut pas servir d’icône au jeu');
  });

  it('un logo en ligne (https://…) : un avertissement, et l’icône neutre', () => {
    expect(avertissements(JEU(SITE('https://exemple.org/logo.png')))).toEqual([
      'avertissement 1 le logo « https://exemple.org/logo.png » n’est pas un fichier posé à côté du jeu : le jeu exporté garde l’icône neutre (une manette).',
    ]);
  });
});

describe.skipIf(!existsSync(cli))('icône du jeu Godot — la commande', () => {
  it('lit le logo à côté du fichier Humalis ; un logo absent est refusé avec la ligne du bloc « site »', () => {
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-godot-icone-'));
    try {
      writeFileSync(join(dossier, 'rond.humalis'), JEU(SITE('./logo.png')));
      writeFileSync(join(dossier, 'logo.png'), ROND());
      const fini = spawnSync(process.execPath, [cli, 'compile', 'rond.humalis', '--cible', 'godot', '--sortie', 'sortie', '--sans-importer'], { cwd: dossier, encoding: 'utf8' });
      expect(fini.status, fini.stderr).toBe(0);
      for (const f of ['icone.png', 'macos.icns', 'windows.ico', 'android-192.png', 'android-premier-plan.png', 'android-fond.png', 'android-monochrome.png', 'ios-1024.png']) expect(existsSync(join(dossier, 'sortie/icones', f)), f).toBe(true);
      expect(readFileSync(join(dossier, 'sortie/project.godot'), 'utf8')).toContain('config/icon="res://icones/icone.png"');
      rmSync(join(dossier, 'logo.png'));
      const sans = spawnSync(process.execPath, [cli, 'compile', 'rond.humalis', '--cible', 'godot', '--sortie', 'autre', '--sans-importer'], { cwd: dossier, encoding: 'utf8' });
      expect(sans.status).toBe(1);
      expect(sans.stderr).toMatch(/ligne 1\b.*« \.\/logo\.png » \(logo du bloc « site »\) est introuvable/);
      expect(existsSync(join(dossier, 'autre'))).toBe(false);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  });
});
