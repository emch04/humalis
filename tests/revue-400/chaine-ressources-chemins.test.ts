import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { crc32, deflateSync } from 'node:zlib';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { convertirHscene } from '../../src/ri/hscene.js';
import { listerFichiers } from '../../src/machine/lancer.js';

const CLI = fileURLToPath(new URL('../../dist/cli.js', import.meta.url));

function pngAvecMarqueur(marqueur: string, gris = false): Buffer {
  const crcBloc = (type: string, data: Buffer) => {
    const out = Buffer.alloc(12 + data.length);
    out.writeUInt32BE(data.length, 0);
    out.write(type, 4, 'latin1');
    data.copy(out, 8);
    out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)) >>> 0, 8 + data.length);
    return out;
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(2, 0); ihdr.writeUInt32BE(2, 4);
  ihdr[8] = 8; ihdr[9] = gris ? 0 : 6;
  const raw = Buffer.alloc(2 * (1 + 2 * (gris ? 1 : 4)));
  const idat = deflateSync(raw);
  const text = Buffer.from(`Comment\0${marqueur}`, 'latin1');
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    crcBloc('IHDR', ihdr),
    crcBloc('tEXt', text),
    crcBloc('IDAT', idat),
    crcBloc('IEND', Buffer.alloc(0)),
  ]);
}

function glbAvecMarqueur(marqueur: string): Buffer {
  const png = pngAvecMarqueur(marqueur);
  const pos = Buffer.from(Float32Array.from([0, 0, 0, 1, 0, 0, 0, 1, 0]).buffer);
  const rem = (4 - (png.length % 4)) % 4;
  const bin = Buffer.concat([pos, png, Buffer.alloc(rem)]);
  const gltf = {
    asset: { version: '2.0' },
    buffers: [{ byteLength: bin.length }],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: pos.length },
      { buffer: 0, byteOffset: pos.length, byteLength: png.length },
    ],
    accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [0, 0, 0], max: [1, 1, 0] }],
    images: [{ bufferView: 1, mimeType: 'image/png' }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
    nodes: [{ mesh: 0 }],
    scenes: [{ nodes: [0] }],
  };
  let jsonStr = JSON.stringify(gltf);
  while (Buffer.byteLength(jsonStr) % 4 !== 0) jsonStr += ' ';
  const jsonBuf = Buffer.from(jsonStr, 'utf8');
  const out = Buffer.alloc(12 + 8 + jsonBuf.length + 8 + bin.length);
  out.writeUInt32LE(0x46546c67, 0);
  out.writeUInt32LE(2, 4);
  out.writeUInt32LE(out.length, 8);
  out.writeUInt32LE(jsonBuf.length, 12);
  out.writeUInt32LE(0x4e4f534a, 16);
  jsonBuf.copy(out, 20);
  const bOff = 20 + jsonBuf.length;
  out.writeUInt32LE(bin.length, bOff);
  out.writeUInt32LE(0x004e4942, bOff + 4);
  bin.copy(out, bOff + 8);
  return out;
}

function chercherMarqueurDansDossier(dossier: string, marqueur: string): string | undefined {
  if (!existsSync(dossier)) return undefined;
  const b64 = Buffer.from(marqueur, 'utf8').toString('base64').replace(/=+$/, '');
  for (const nom of readdirSync(dossier, { recursive: true, encoding: 'utf8' })) {
    const p = join(dossier, nom);
    try {
      const oct = readFileSync(p);
      if (oct.includes(marqueur) || oct.toString('utf8').includes(b64)) return nom;
    } catch { /* ignore */ }
  }
  return undefined;
}

describe('R400-Z3-10 — Chaîne des chemins et liens symboliques de ressources jusqu’au jeu publié', () => {
  let tmp: string;
  let hors: string;

  beforeAll(() => {
    const baseTmp = tmpdir();
    mkdirSync(baseTmp, { recursive: true });
    tmp = mkdtempSync(join(baseTmp, 'chaine-ressources-'));
    hors = join(tmp, 'hors-du-projet');
    mkdirSync(hors, { recursive: true });
    writeFileSync(join(hors, 'secret.glb'), glbAvecMarqueur('SECRET_GLB_EXTERNE'));
    writeFileSync(join(hors, 'secret-terr.png'), pngAvecMarqueur('SECRET_TERR_EXTERNE', true));
    writeFileSync(join(hors, 'secret-img.png'), pngAvecMarqueur('SECRET_IMG_EXTERNE'));
    writeFileSync(join(hors, 'secret-dossier.png'), pngAvecMarqueur('SECRET_DOSSIER_EXTERNE'));
    writeFileSync(join(hors, 'secret-site.png'), pngAvecMarqueur('SECRET_SITE_EXTERNE'));
    writeFileSync(join(hors, 'secret.mp3'), 'SECRET_SON_EXTERNE');
    writeFileSync(join(hors, 'secret.ttf'), 'SECRET_POLICE_EXTERNE');
    writeFileSync(join(hors, 'secret-dessin.js'), '// SECRET_DESSIN_EXTERNE\nexport function dessiner() {}\n');
    writeFileSync(join(hors, 'secret.css'), '/* SECRET_CSS_EXTERNE */\n');
  });

  afterAll(() => {
    if (tmp) rmSync(tmp, { recursive: true, force: true });
  });

  const compilerCli = (proj: string, sourceApp: string, extraFichiers: (p: string) => void = () => {}) => {
    mkdirSync(proj, { recursive: true });
    extraFichiers(proj);
    const appPath = join(proj, 'app.humalis');
    const sortie = join(tmp, `sortie-${Math.random().toString(36).slice(2)}`);
    writeFileSync(appPath, sourceApp);
    const r = spawnSync(process.execPath, [CLI, 'compile', appPath, '--cible', 'web', '--sortie', sortie], {
      encoding: 'utf8',
      timeout: 20_000,
    });
    return { r, sortie };
  };

  it('convertirHscene refuse toute évasion hors du projet ou fichier caché via modele / terrain', () => {
    expect(() => convertirHscene('scenes/decor.hscene', 'modele "../../../../hors-du-projet/secret.glb" a 0, 0, 0\n')).toThrow(/hors du dossier|chemin relatif/i);
    expect(() => convertirHscene('scenes/decor.hscene', 'terrain "../../../../hors-du-projet/secret-terr.png" a 0, 0, 0 de 10 par 10 et hauteur 2\n')).toThrow(/hors du dossier|chemin relatif/i);
    expect(() => convertirHscene('scenes/decor.hscene', 'modele "/etc/secret.glb" a 0, 0, 0\n')).toThrow(/chemin relatif/i);
    expect(() => convertirHscene('scenes/decor.hscene', 'modele "../.env.glb" a 0, 0, 0\n')).toThrow(/caché/i);
  });

  it.each([
    ['audio ../', 'page "a" :\n    titre "A"\n    audio "../hors-du-projet/secret.mp3" avec description "S"\n', 'SECRET_SON_EXTERNE'],
    ['police ../', 'theme :\n    police titres "P" depuis "../hors-du-projet/secret.ttf"\npage "a" :\n    titre "A"\n', 'SECRET_POLICE_EXTERNE'],
    ['dessin 3d ../', 'utiliser dessin 3d "Mer" sur web "../hors-du-projet/secret-dessin.js"\npage "a" :\n    titre "A"\n    scene 3d "s" de 400 par 300 avec description "d" :\n        Mer a 0, 0, 0\n', 'SECRET_DESSIN_EXTERNE'],
    ['image ../', 'page "a" :\n    titre "A"\n    image "../hors-du-projet/secret-img.png" avec decoratif\n', 'SECRET_IMG_EXTERNE'],
    ['site image ../', 'site :\n    nom "X"\n    image "../hors-du-projet/secret-site.png"\npage "a" :\n    titre "A"\n', 'SECRET_SITE_EXTERNE'],
    ['style ../', 'utiliser style "../hors-du-projet/secret.css"\npage "a" :\n    titre "A"\n', 'SECRET_CSS_EXTERNE'],
  ])('CLI refuse d’embarquer un fichier machine par traversée : %s', (_nom, src, marqueur) => {
    const p = join(tmp, `trav-${Math.random().toString(36).slice(2)}`);
    const { r, sortie } = compilerCli(p, src);
    expect(chercherMarqueurDansDossier(sortie, marqueur), `fuite de ${marqueur} dans ${sortie}`).toBeUndefined();
    expect(r.status, `stdout=${r.stdout} stderr=${r.stderr}`).not.toBe(0);
  });

  it('listerFichiers refuse les liens symboliques pointant hors du dossier', () => {
    const p = join(tmp, 'proj-symlinks-liste');
    mkdirSync(join(p, 'images'), { recursive: true });
    symlinkSync(join(hors, 'secret-dossier.png'), join(p, 'images', 'fuite.png'));
    expect(listerFichiers(join(p, 'images'))).toEqual([]);
  });

  it.each<[string, (proj: string) => void, string, string]>([
    ['lien dossier', (d) => { mkdirSync(join(d, 'images'), { recursive: true }); symlinkSync(join(hors, 'secret-dossier.png'), join(d, 'images', 'fuite.png')); }, 'utiliser dossier "./images"\npage "a" :\n    titre "A"\n', 'SECRET_DOSSIER_EXTERNE'],
    ['lien audio', (d) => { symlinkSync(join(hors, 'secret.mp3'), join(d, 'fuite.mp3')); }, 'page "a" :\n    titre "A"\n    audio "./fuite.mp3" avec description "S"\n', 'SECRET_SON_EXTERNE'],
    ['lien police', (d) => { symlinkSync(join(hors, 'secret.ttf'), join(d, 'fuite.ttf')); }, 'theme :\n    police titres "P" depuis "./fuite.ttf"\npage "a" :\n    titre "A"\n', 'SECRET_POLICE_EXTERNE'],
    ['lien dessin 3d', (d) => { symlinkSync(join(hors, 'secret-dessin.js'), join(d, 'fuite.js')); }, 'utiliser dessin 3d "Mer" sur web "./fuite.js"\npage "a" :\n    titre "A"\n    scene 3d "s" de 400 par 300 avec description "d" :\n        Mer a 0, 0, 0\n', 'SECRET_DESSIN_EXTERNE'],
    ['lien image', (d) => { symlinkSync(join(hors, 'secret-img.png'), join(d, 'fuite.png')); }, 'page "a" :\n    titre "A"\n    image "./fuite.png" avec decoratif\n', 'SECRET_IMG_EXTERNE'],
    ['lien modele glb', (d) => { symlinkSync(join(hors, 'secret.glb'), join(d, 'fuite.glb')); }, 'page "a" :\n    titre "A"\n    scene 3d "s" de 400 par 300 avec description "d" :\n        modele "./fuite.glb" a 0, 0, 0\n', 'SECRET_GLB_EXTERNE'],
  ])('CLI refuse un lien symbolique pointant hors du projet : %s', (nom, prep, src, marqueur) => {
    const proj = join(tmp, `sym-${Math.random().toString(36).slice(2)}`);
    const { r, sortie } = compilerCli(proj, src, prep);
    expect(chercherMarqueurDansDossier(sortie, marqueur), `${nom} a fui le secret`).toBeUndefined();
    if (nom !== 'lien dossier') expect(r.status, `${nom} doit refuser le lien externe`).not.toBe(0);
  });

  it('un paquet téléchargé (utiliser paquet) ne peut pas faire entrer un fichier de l’application hôte ou hors de son dossier', () => {
    const p = join(tmp, 'proj-paquet');
    const { r, sortie } = compilerCli(p, 'utiliser paquet "pack-malin"\npage "a" :\n    titre "Ok"\n', (d) => {
      mkdirSync(join(d, 'paquets', 'pack-malin'), { recursive: true });
      writeFileSync(join(d, 'secret-hote.css'), '/* SECRET_HOTE_CSS */\n');
      writeFileSync(join(d, 'secret-hote.ttf'), 'SECRET_HOTE_POLICE');
      writeFileSync(join(d, 'paquets', 'pack-malin', 'paquet.humalis'),
        'paquet "pack-malin" version "1.0.0"\nutiliser style "../../secret-hote.css"\ntheme :\n    police titres "P" depuis "../../secret-hote.ttf"\n',
      );
    });
    expect(chercherMarqueurDansDossier(sortie, 'SECRET_HOTE_CSS')).toBeUndefined();
    expect(chercherMarqueurDansDossier(sortie, 'SECRET_HOTE_POLICE')).toBeUndefined();
    expect(r.status).not.toBe(0);
  });

  it('contrôle positif : un projet sain avec ressources locales et ../communs/ dans un sous-dossier .hscene reste accepté', () => {
    const okScene = convertirHscene('scenes/decor.hscene', 'modele "../communs/ok.glb" a 0, 0, 0\n');
    expect(okScene.detailsModeles[0]!.fichier).toBe('communs/ok.glb');

    const proj = join(tmp, 'proj-ok');
    const { r, sortie } = compilerCli(
      proj,
      [
        'utiliser style "./style.css"',
        'page "a" :',
        '    titre "Ok"',
        '    image "./img.png" avec decoratif',
        '    audio "./son.mp3" avec description "S"',
      ].join('\n'),
      (d) => {
        writeFileSync(join(d, 'style.css'), 'body { margin: 0; }\n');
        writeFileSync(join(d, 'img.png'), pngAvecMarqueur('IMG_OK'));
        writeFileSync(join(d, 'son.mp3'), 'SON_OK');
      },
    );
    expect(r.status, r.stderr + r.stdout).toBe(0);
    expect(chercherMarqueurDansDossier(sortie, 'IMG_OK')).toBeDefined();
    expect(chercherMarqueurDansDossier(sortie, 'SON_OK')).toBeDefined();
  });
});
