import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { crc32, deflateRawSync } from 'node:zlib';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { programme } from '../src/outils/poids/binaires.js';
import { lireApplication, type EntreePoids } from '../src/outils/poids/lire.js';
import { peserCommande } from '../src/outils/poids/commande.js';
import { comparer, enTexte, juger, lireBudget, lireRapport, lireTaille, peser, type RapportPoids } from '../src/outils/poids/rapport.js';

let d = '';
beforeAll(() => { d = mkdtempSync(join(tmpdir(), 'poids-')); });
afterAll(() => rmSync(d, { recursive: true, force: true }));

/** Un programme d'Apple : son en-tête, sa table de noms, puis du vide. */
const machO = (taille: number, noms: number, cible = 1): Buffer => {
  const b = Buffer.alloc(taille);
  b.writeUInt32LE(0xfeedfacf, 0); b.writeUInt32LE(0x0100000c, 4); b.writeUInt32LE(2, 16); b.writeUInt32LE(24 + 24, 20);
  b.writeUInt32LE(0x2, 32); b.writeUInt32LE(24, 36); b.writeUInt32LE(0, 44); b.writeUInt32LE(noms, 52);
  b.writeUInt32LE(0x32, 56); b.writeUInt32LE(24, 60); b.writeUInt32LE(cible, 64);
  return b;
};
const poser = (racine: string, fichiers: Record<string, Buffer | string>): string => {
  const ici = join(d, racine);
  for (const [nom, contenu] of Object.entries(fichiers)) { mkdirSync(dirname(join(ici, nom)), { recursive: true }); writeFileSync(join(ici, nom), contenu); }
  return ici;
};
const archive = (nom: string, fichiers: Record<string, Buffer>, abimer: (b: Buffer, central: number) => void = () => {}): string => {
  const corps: Buffer[] = [], table: Buffer[] = [];
  let place = 0;
  for (const [n, c] of Object.entries(fichiers)) {
    const serre = deflateRawSync(c), nomB = Buffer.from(n);
    const t = Buffer.alloc(30); t.writeUInt32LE(0x04034b50, 0); t.writeUInt16LE(8, 8); t.writeUInt16LE(nomB.length, 26);
    const e = Buffer.alloc(46); e.writeUInt32LE(0x02014b50, 0); e.writeUInt16LE(8, 10); e.writeUInt32LE(crc32(c), 16); e.writeUInt32LE(serre.length, 20); e.writeUInt32LE(c.length, 24); e.writeUInt16LE(nomB.length, 28); e.writeUInt32LE(place, 42);
    corps.push(t, nomB, serre); table.push(e, nomB); place += 30 + nomB.length + serre.length;
  }
  const central = Buffer.concat(table), fin = Buffer.alloc(22);
  fin.writeUInt32LE(0x06054b50, 0); fin.writeUInt16LE(table.length / 2, 8); fin.writeUInt16LE(table.length / 2, 10); fin.writeUInt32LE(central.length, 12); fin.writeUInt32LE(place, 16);
  const tout = Buffer.concat([...corps, central, fin]);
  abimer(tout, place);
  writeFileSync(join(d, nom), tout);
  return join(d, nom);
};
const pese = (adresse: string): RapportPoids => { const a = lireApplication(adresse); try { return peser(a); } finally { a.fermer(); } };

describe('peser une application', () => {
  it('Mac : les noms des fonctions laissés dans le programme, et l’application copiée dans ses widgets', () => {
    const r = pese(poser('Boutique.app', {
      'Contents/MacOS/Boutique': machO(12_000_000, 8_000_000), 'Contents/PlugIns/Widgets.appex/Contents/MacOS/Widgets': machO(11_000_000, 0),
      'Contents/Resources/fond.png': Buffer.alloc(200_000, 1), 'Contents/Resources/texte.ttf': Buffer.alloc(50_000, 2),
      'Contents/Info.plist': '<plist><dict><key>CFBundleShortVersionString</key>\n<string>2.1.0</string></dict></plist>',
    }));
    expect([r.plateforme, r.architectures, r.extensions, r.version]).toEqual(['macos', ['arm64'], ['Widgets'], '2.1.0']);
    expect(r.avis.map((a) => a.code)).toEqual(['extension-lourde', 'debogage']);
    expect(r.avis[1]!.octets).toBe(8_000_000);
    expect([r.morceaux.images, r.morceaux.polices, r.morceaux.code]).toEqual([200_000, 50_000, 12_000_000]);
  });

  it('une application propre n’a rien à regarder ; un lien ne se compte pas deux fois', () => {
    const app = poser('Propre.app', { 'Contents/MacOS/Propre': machO(12_000_000, 300_000), 'Contents/PlugIns/Widgets.appex/Contents/MacOS/Widgets': machO(1_500_000, 0), 'Contents/Frameworks/Lib.framework/Versions/A/Lib': machO(3_000_000, 0) });
    symlinkSync('A', join(app, 'Contents/Frameworks/Lib.framework/Versions/Current'));
    const r = pese(app);
    expect(r.avis).toEqual([]);
    expect(r.total).toBe(16_500_000);
    expect(r.morceaux.bibliotheques).toBe(3_000_000);
  });

  it('Android : le code trié ou non, d’après la marque du compilateur, où qu’elle soit', () => {
    const dex = (marque: string) => Buffer.concat([Buffer.from('dex\n039\0'), Buffer.alloc(1_048_570), Buffer.from(marque), Buffer.alloc(2000)]);
    const brut = pese(archive('brut.apk', { 'classes.dex': dex('~~D8{"compilation-mode":"release"}'), 'classes2.dex': dex(''), 'lib/arm64-v8a/lib.so': Buffer.alloc(100) }));
    expect([brut.plateforme, brut.architectures, brut.avis.map((a) => a.code)]).toEqual(['android', ['arm64-v8a'], ['code-non-trie']]);
    expect(pese(archive('trie.apk', { 'classes.dex': dex('~~D8{}'), 'classes2.dex': dex('~~R8{}') })).avis).toEqual([]);
    expect(brut.installe).toBeGreaterThan(brut.total);
  });

  it('le même fichier deux fois, et les cartes de débogage d’un site', () => {
    const image = Buffer.alloc(300_000, 7);
    const r = pese(poser('site', { 'index.html': '<!doctype html>', 'a/logo.png': image, 'b/logo.png': image, 'autre.png': Buffer.alloc(300_000, 8), 'app.js': 'x', 'app.js.map': Buffer.alloc(400_000) }));
    expect(r.plateforme).toBe('web');
    expect(r.avis.map((a) => [a.code, a.octets])).toEqual([['debogage', 400_000], ['doublon', 300_000]]);
    expect(r.avis[1]!.message).toContain('« a/logo.png », « b/logo.png »');
  });

  it.each([
    ['une table coupée', (b: Buffer, c: number) => { b.writeUInt16LE(60_000, c + 28); }, /archive abîmée/],
    ['une table hors du fichier', (b: Buffer) => { b.writeUInt32LE(0x7fffffff, b.length - 6); }, /sort du fichier/],
    ['une taille plus grande que l’archive', (b: Buffer, c: number) => { b.writeUInt32LE(0x7ffffff0, c + 20); }, /plus gros que l'archive/],
    ['plus de fichiers que la table n’en a', (b: Buffer) => { b.writeUInt16LE(500, b.length - 12); }, /archive abîmée/],
    ['un contenu qui ne se décompresse pas', (b: Buffer) => { b.fill(0xff, 41, 60); }, /ne se décompresse pas/],
    ['pas de table du tout', (b: Buffer) => { b.fill(0, b.length - 22); }, /table des fichiers manque/],
  ])('une archive piégée (%s) : une phrase, jamais un plantage', (_nom, abimer, message) => {
    expect(() => pese(archive('piege.apk', { 'classes.dex': Buffer.from(Array.from({ length: 5000 }, (_, i) => (i * 7919) % 251)) }, abimer))).toThrow(message);
  });

  it('ce qui n’est pas une application le dit', () => {
    writeFileSync(join(d, 'note.txt'), 'bonjour');
    mkdirSync(join(d, 'vide'), { recursive: true });
    expect(() => pese(join(d, 'note.txt'))).toThrow(/n'est pas une application/);
    expect(() => pese(join(d, 'vide'))).toThrow(/dossier vide/);
    expect(() => pese(join(d, 'rien.app'))).toThrow(/introuvable/);
  });

  it('un en-tête de programme menteur ne fait rien lire hors du fichier', () => {
    const entree = (b: Buffer): EntreePoids => ({ chemin: 'x', taille: b.length, serre: b.length, empreinte: () => '', lire: (p, l) => { expect(l).toBeLessThanOrEqual(4 * 1024 * 1024); return b.subarray(p, p + l); } });
    const mach = machO(4096, 0xffffffff);
    expect(programme(entree(mach))!.debogage).toBe(4096);
    mach.writeUInt32LE(0xffffffff, 20);
    expect(programme(entree(mach))).toBeUndefined();
    const elf = Buffer.alloc(128); elf.writeUInt32BE(0x7f454c46, 0); elf[4] = 2; elf[5] = 1; elf.writeUInt16LE(183, 18); elf.writeBigUInt64LE(0xffffffffffn, 40); elf.writeUInt16LE(64, 58); elf.writeUInt16LE(9000, 60);
    expect(programme(entree(elf))).toEqual({ genre: 'elf', architectures: ['arm64'], debogage: 0 });
    const classe = Buffer.alloc(100); classe.writeUInt32BE(0xcafebabe, 0); classe.writeUInt32BE(65, 4);
    expect(programme(entree(classe))).toBeUndefined();
  });
});

describe('comparer et tenir un budget', () => {
  const base = (): RapportPoids => ({ format: 1, application: 'A.app', plateforme: 'macos', forme: 'app', architectures: ['arm64'], extensions: [], total: 50_000_000, installe: 50_000_000, morceaux: { code: 50_000_000, bibliotheques: 0, extensions: 0, images: 0, polices: 0, medias: 0, debogage: 0, autres: 0 }, plusGros: [], avis: [] });
  const de = (total: number, suite: Partial<RapportPoids> = {}): RapportPoids => ({ ...base(), total, morceaux: { ...base().morceaux, code: total }, ...suite });

  it('sans réglage : avertir à + 10 %, ne jamais bloquer', () => {
    expect(juger(de(54_000_000), base())).toMatchObject({ avertit: [], bloque: [] });
    expect(juger(de(90_000_000), base())).toMatchObject({ avertit: ["L'application a pris 40,0 Mo (+ 80,0 %) depuis la référence."], bloque: [] });
  });
  it('le budget du projet bloque, sur la hausse ou sur le poids', () => {
    expect(juger(de(65_000_000), base(), { avertir: 5, bloquer: 25 }).bloque).toHaveLength(1);
    expect(juger(de(56_000_000), base(), { avertir: 5, bloquer: 25 }).avertit).toHaveLength(1);
    expect(juger(de(56_000_000), undefined, { maximum: 55_000_000 }).bloque[0]).toContain('55,0 Mo au plus');
  });
  it('une toute petite application qui prend quelques octets ne dérange personne', () => {
    expect(juger(de(700_000), { ...base(), total: 400_000 }).avertit).toEqual([]);
  });
  it.each([
    ['une autre plateforme', { plateforme: 'ios' as const }, /pour macos, celle-ci pour ios/], ['un autre format', { forme: 'zip' as const }, /un \.app, celle-ci un \.zip/],
    ['un processeur de plus', { architectures: ['arm64', 'x86_64'] }, /processeurs/], ['des widgets en plus', { extensions: ['Widgets'] }, /extensions ne sont pas les mêmes/],
  ])('%s : il le dit, et ne conclut pas', (_nom, suite, note) => {
    const v = juger(de(500_000_000, suite), base(), { bloquer: 25 });
    expect(v.note).toMatch(note);
    expect([v.bloque, v.avertit, v.comparaison]).toEqual([[], [], undefined]);
  });
  it('ce qui a grossi, morceau par morceau', () => {
    const apres = de(53_000_000); apres.morceaux = { ...apres.morceaux, code: 49_000_000, images: 4_000_000 };
    expect(comparer(base(), apres).morceaux).toEqual([{ morceau: 'images', ecart: 4_000_000 }, { morceau: 'code', ecart: -1_000_000 }]);
    expect(enTexte(apres, juger(apres, base()))).toContain('Depuis la référence : + 3,0 Mo (+ 6,0 %)\n  Images : + 4,0 Mo\n  Code : − 1,0 Mo');
  });
  it('les tailles et le budget s’écrivent simplement ; une faute s’explique', () => {
    expect([lireTaille('80 Mo'), lireTaille('1,5Go'), lireTaille('900 ko'), lireTaille('80'), lireTaille('-3 Mo')]).toEqual([80e6, 1.5e9, 900e3, undefined, undefined]);
    expect(lireBudget('{ "android": { "avertir": 10, "bloquer": 25, "maximum": "30 Mo" } }')).toEqual({ android: { avertir: 10, bloquer: 25, maximum: 30e6 } });
    for (const [texte, message] of [['{', /JSON valide/], ['[]', /une fiche/], ['{"linux":{}}', /linux/], ['{"ios":{"avertir":"10"}}', /pourcentage/], ['{"ios":{"maximum":30}}', /80 Mo/], ['{"ios":{"avertir":20,"bloquer":10}}', /bloque avant/], ['{"ios":{"max":1}}', /ne connaît pas/]] as const) expect(() => lireBudget(texte), texte).toThrow(message);
  });
  it('un rapport se relit ; un autre fichier est refusé', () => {
    expect(lireRapport(JSON.stringify(base()))).toEqual(base());
    for (const texte of ['non', 'null', '{}', '{"format":1,"total":3}']) expect(() => lireRapport(texte)).toThrow(/référence/);
  });
});

describe('« humalis peser »', () => {
  const lancer = (projet: string, ...a: string[]) => { const dit: string[] = []; const code = peserCommande(a, projet, (t) => dit.push(t), (t) => dit.push(t)); return { code, dit: dit.join('\n') }; };
  const site = (projet: string, taille: number) => { poser(projet, { 'dist/index.html': '<!doctype html>', 'dist/app.js': Buffer.alloc(taille, 120) }); return join(d, projet); };

  it('une hausse avertit, bloque si le budget le dit, et s’accepte avec sa raison', () => {
    const projet = site('suivi', 10_000_000);
    expect(lancer(projet, 'dist', '--accepter', 'première version').code).toBe(0);
    expect(JSON.parse(readFileSync(join(projet, 'poids/web.json'), 'utf8'))).toMatchObject({ format: 1, application: 'dist', raison: 'première version' });
    site('suivi', 14_000_000);
    expect(lancer(projet, 'dist')).toMatchObject({ code: 0, dit: expect.stringContaining('Attention : L\'application a pris 4,0 Mo') });
    expect(lancer(projet, 'dist', '--exiger').code).toBe(1);
    writeFileSync(join(projet, 'poids.json'), '{ "web": { "bloquer": 25 } }');
    expect(lancer(projet, 'dist')).toMatchObject({ code: 1, dit: expect.stringContaining('Bloqué :') });
    expect(lancer(projet, 'dist', '--accepter', 'une vidéo de plus').code).toBe(0);
    expect(lancer(projet, 'dist')).toMatchObject({ code: 0, dit: expect.stringContaining('Même poids que la référence.') });
  });
  it('« --limite » bloque même une hausse acceptée, et le rapport ne dit rien de l’ordinateur', () => {
    const projet = site('limite', 3_000_000);
    expect(lancer(projet, 'dist', '--limite', '2 Mo', '--accepter', 'voulu').code).toBe(1);
    expect(lancer(projet, join(projet, 'dist'), '--json', 'sortie/rapport.json').code).toBe(0);
    expect(readFileSync(join(projet, 'sortie/rapport.json'), 'utf8')).not.toContain(d);
  });
  it.each([
    [[], 2, /Utilisation/], [['dist', '--limite', 'beaucoup'], 2, /80 Mo/], [['dist', '--accepter'], 2, /attend une valeur/], [['dist', '--accepter', ' '], 2, /raison/], [['dist', '--vite'], 2, /pas attendu/],
    [['absent.app'], 1, /introuvable/], [['dist', '--reference', 'absente.json'], 1, /La référence « absente.json » est illisible/], [['dist', '--budget', 'absent.json'], 1, /Le budget « absent.json » est illisible/],
  ])('%j : %i, et une phrase claire', (a, code, message) => {
    const r = lancer(site('fautes', 1000), ...a);
    expect([r.code, message.test(r.dit)]).toEqual([code, true]);
    expect(existsSync(join(d, 'fautes', 'poids'))).toBe(false);
  });
});
