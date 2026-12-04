// Revue de sécurité 4.0.0, zone 6 (R400-Z6-5) : pour lire un document pendant la frappe, l'éditeur vide une ligne
// fautive et relit tout le fichier, jusqu'à 50 fois. Un fichier .humalis piégé de 470 Ko avec une centaine de lignes
// fautives coûtait donc 50 analyses complètes, 11 s, à chaque survol, chaque complétion, chaque coloration (et dans
// VS Code, dans l'hôte des extensions). Le travail total est maintenant borné, quelle que soit la taille du fichier.
//
// Rejouer : npm run build && npx vitest run tests/revue-400/z6-lecture-tolerante.test.ts
import { describe, it, expect, afterAll } from 'vitest';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { lireDocument } from '../../editeur/vscode/src/langage/document.js';
import { analyser } from '../../src/lexer/lexer.js';
import { analyserSyntaxe } from '../../src/parser/parser.js';

const piege = (n: number) => 'page "a" :\n    titre "A"\n' + Array.from({ length: n }, (_, i) => (i % 200 === 0 ? '    ))) faute' : `    texte "ligne ${i}"`)).join('\n') + '\n';

describe('R400-Z6-5 : la lecture tolérante d’un document fautif est bornée', () => {
  it('un fichier de 470 Ko avec 100 lignes fautives coûte au plus une dizaine d’analyses, pas cinquante', () => {
    const source = piege(20_000);
    // Le temps d'une analyse complète du même texte, mesuré ici : l'essai ne dépend pas de la charge de la machine.
    const sansFaute = source.replace(/    \)\)\) faute/g, '    texte "x"');
    let analyse = Infinity;
    for (let k = 0; k < 3; k++) {
      const d = performance.now();
      analyserSyntaxe(analyser(sansFaute));
      analyse = Math.min(analyse, performance.now() - d);
    }
    const debut = performance.now();
    lireDocument(source);
    // Avant la correction : 50 analyses complètes (environ 11 s).
    expect((performance.now() - debut) / analyse).toBeLessThan(12);
  }, 120_000);

  it('un petit fichier garde toutes ses relectures : chaque ligne fautive est vidée, le reste est lu', () => {
    const source = piege(2_000);
    const lu = lireDocument(source);
    expect(lu.programme).toBeDefined();
    expect([...lu.lignesVidees].sort((a, b) => a - b)).toEqual(Array.from({ length: 10 }, (_, k) => 3 + 200 * k));
    expect(lireDocument('page "a" :\n    titre "A"\n    ))) x\n    texte "b"\n').lignesVidees).toEqual(new Set([3]));
  }, 60_000);
});

describe('R400-Z6-5 : le vrai serveur de langage (humalis editeur --stdio)', () => {
  const dossier = mkdtempSync(join(tmpdir(), 'humalis-r400-z6-lecture-'));
  afterAll(() => rmSync(dossier, { recursive: true, force: true }));

  it('répond au survol d’un fichier de 940 Ko avec 200 lignes fautives en moins de 10 s', async () => {
    const fichier = join(dossier, 'piege.humalis');
    const texte = piege(40_000);
    writeFileSync(fichier, texte);
    const ms = await new Promise<number | 'bloque'>((fin) => {
      const lsp = spawn(process.execPath, ['dist/cli.js', 'editeur', '--stdio'], { stdio: ['pipe', 'pipe', 'ignore'] });
      const envoyer = (m: unknown) => {
        const c = Buffer.from(JSON.stringify(m));
        lsp.stdin.write(Buffer.concat([Buffer.from(`Content-Length: ${c.length}\r\n\r\n`), c]));
      };
      let tampon = Buffer.alloc(0);
      let debut = 0;
      const minuterie = setTimeout(() => { lsp.kill('SIGKILL'); fin('bloque'); }, 90_000);
      lsp.stdout.on('data', (d: Buffer) => {
        tampon = Buffer.concat([tampon, d]);
        for (;;) {
          const i = tampon.indexOf('\r\n\r\n');
          if (i < 0) return;
          const n = Number(/Content-Length: (\d+)/.exec(tampon.subarray(0, i).toString())![1]);
          if (tampon.length < i + 4 + n) return;
          const m = JSON.parse(tampon.subarray(i + 4, i + 4 + n).toString()) as { id?: number; method?: string };
          tampon = tampon.subarray(i + 4 + n);
          if (m.id === 1) {
            envoyer({ jsonrpc: '2.0', method: 'initialized', params: {} });
            envoyer({ jsonrpc: '2.0', method: 'textDocument/didOpen', params: { textDocument: { uri: pathToFileURL(fichier).href, languageId: 'humalis', version: 1, text: texte } } });
          } else if (m.method === 'textDocument/publishDiagnostics' && debut === 0) {
            debut = Date.now();
            envoyer({ jsonrpc: '2.0', id: 2, method: 'textDocument/hover', params: { textDocument: { uri: pathToFileURL(fichier).href }, position: { line: 3, character: 6 } } });
          } else if (m.id === 2) {
            clearTimeout(minuterie);
            lsp.kill();
            fin(Date.now() - debut);
          }
        }
      });
      envoyer({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { processId: null, rootUri: pathToFileURL(dossier).href, capabilities: {} } });
    });
    expect(ms).not.toBe('bloque');
    // Avant la correction : environ 26 s sans autre charge.
    expect(ms as number).toBeLessThan(10_000);
  }, 120_000);
});
