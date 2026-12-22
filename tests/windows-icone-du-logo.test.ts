import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';
import { rolldown } from 'rolldown';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

// « site : logo "./logo.png" » donne l'icône de l'application Windows, avec ou sans version ; un logo que Windows ne lit pas est signalé.

let dossierCli = '', cli = '';
beforeAll(async () => {
  dossierCli = mkdtempSync(join(tmpdir(), 'cli-icone-'));
  cli = join(dossierCli, 'cli.mjs');
  const paquet = await rolldown({ input: fileURLToPath(new URL('../src/cli.ts', import.meta.url)), platform: 'node', external: ['./editeur/serveur.js'] });
  try { await paquet.write({ file: cli, format: 'esm', codeSplitting: false }); } finally { await paquet.close(); }
}, 60_000);
afterAll(() => { if (dossierCli) rmSync(dossierCli, { recursive: true, force: true }); });

const crc = (o: Buffer): number => { let c = ~0; for (const x of o) { c ^= x; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0); } return ~c >>> 0; };
const png = (n: number): Buffer => {
  const bloc = (nom: string, d: Buffer) => { const t = Buffer.concat([Buffer.from(nom), d]), l = Buffer.alloc(4), f = Buffer.alloc(4); l.writeUInt32BE(d.length); f.writeUInt32BE(crc(t)); return Buffer.concat([l, t, f]); };
  const h = Buffer.alloc(13); h.writeUInt32BE(n, 0); h.writeUInt32BE(n, 4); h[8] = 8; h[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), bloc('IHDR', h), bloc('IDAT', deflateSync(Buffer.alloc(n * (n * 4 + 1), 0))), bloc('IEND', Buffer.alloc(0))]);
};
const compiler = (site: string[], fichiers: Record<string, Buffer>) => {
  const d = mkdtempSync(join(tmpdir(), 'humalis-icone-'));
  try {
    for (const [n, c] of Object.entries(fichiers)) writeFileSync(join(d, n), c);
    writeFileSync(join(d, 'a.humalis'), ['site :', ...site.map((l) => `    ${l}`), '', 'page "accueil" :', '    titre "A"', ''].join('\n'));
    const r = spawnSync(process.execPath, [cli, 'compile', join(d, 'a.humalis'), '--cible', 'windows', '--sortie', join(d, 'w')], { encoding: 'utf8', timeout: 90_000 });
    const projet = existsSync(join(d, 'w/A.csproj')) ? readFileSync(join(d, 'w/A.csproj'), 'utf8') : '';
    return { statut: r.status, dit: r.stdout + r.stderr, icone: /<ApplicationIcon>/.test(projet) };
  } finally { rmSync(d, { recursive: true, force: true }); }
};

describe('l’icône de l’application Windows', () => {
  it('vient du logo du bloc « site », sans qu’une version soit écrite', () => {
    const r = compiler(['nom "Essai"', 'logo "./logo.png"'], { 'logo.png': png(512) });
    expect(r.statut, r.dit).toBe(0);
    expect(r.icone).toBe(true);
    expect(r.dit).not.toMatch(/Avertissement[^\n]*logo/);
  }, 100_000);
  it('un logo trop petit ou d’un autre genre est signalé, avec ce qu’il faut', () => {
    const r = compiler(['nom "Essai"', 'logo "./logo.png"'], { 'logo.png': png(64) });
    expect(r.statut, r.dit).toBe(0);
    expect(r.icone).toBe(false);
    expect(r.dit).toMatch(/Avertissement, ligne 1 : le logo « \.\/logo\.png » ne peut pas devenir l'icône Windows : un PNG carré de 256×256 au moins, ou un ICO/);
  }, 100_000);
});
