// Revue de sécurité 4.0.0, zone 6 (R400-Z6-2) : un texte long et sans espace (ou fait d'espaces) dans un fichier
// .humalis faisait revenir en arrière les expressions de la typographie française (src/ri/typographie.ts) à chaque
// position : un temps quadratique. Une chaîne de 150 000 caractères bloquait 46 s les diagnostics de l'éditeur, à chaque
// frappe ; et la même chose pour « humalis compile », « humalis lancer » et le serveur de langage.
//
// Rejouer : npm run build && npx vitest run tests/revue-400/z6-typographie-redos.test.ts
import { describe, it, expect, afterAll } from 'vitest';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { espacerEnFrancais } from '../../src/ri/typographie.js';
import { compilerProjet } from '../../src/fichiers.js';

const FINE = ' ';
const INSECABLE = ' ';
const N = 60_000;

/** Les entrées piégées : un long mot, une longue suite d'espaces (ordinaires, insécables, fines), de signes, de guillemets. */
const PIEGES: Record<string, string> = {
  mot: 'a'.repeat(N),
  accents: 'é'.repeat(N),
  espaces: ' '.repeat(N) + 'x',
  insecables: INSECABLE.repeat(N) + 'x',
  fines: FINE.repeat(N) + 'x',
  melange: ` ${INSECABLE}${FINE}`.repeat(N / 3) + 'x',
  signes: 'a' + '?'.repeat(N) + 'x',
  guillemets: '«'.repeat(N),
  deuxPoints: 'a:'.repeat(N / 2),
  presqueAdresse: 'w'.repeat(N) + 'ww:/',
};

const mesurer = (f: () => unknown) => {
  const debut = performance.now();
  f();
  return performance.now() - debut;
};

describe('R400-Z6-2 : la typographie française en temps linéaire', () => {
  for (const [nom, texte] of Object.entries(PIEGES)) {
    it(`« ${nom} » (${texte.length} caractères) s'espace en moins d'une demi-seconde`, () => {
      expect(mesurer(() => espacerEnFrancais(texte))).toBeLessThan(500);
    });
  }

  it('compiler un programme dont un texte fait 150 000 caractères prend moins de 3 s', () => {
    const source = `page "a" :\n    titre "A"\n    texte "${'é'.repeat(150_000)}"\n`;
    let resultat: ReturnType<typeof compilerProjet> | undefined;
    // Avant la correction : environ 12 s.
    expect(mesurer(() => { resultat = compilerProjet(undefined, () => undefined, source); })).toBeLessThan(3_000);
    expect(resultat!.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  });

  it('le comportement ne change pas : espaces fines et insécables, adresses et heures intactes', () => {
    expect(espacerEnFrancais('Bonjour ! Quoi? Prix: 12 « oui »')).toBe(`Bonjour${FINE}! Quoi${FINE}? Prix${INSECABLE}: 12 «${FINE}oui${FINE}»`);
    expect(espacerEnFrancais('Voir http://exemple.org/a?b=1; puis www.exemple.org! Fin;')).toBe(`Voir http://exemple.org/a?b=1; puis www.exemple.org! Fin${FINE};`);
    expect(espacerEnFrancais('à 9:30 ; a?b')).toBe(`à 9:30${FINE}; a?b`);
    expect(espacerEnFrancais('x \u00a0 ;  y\u00a0\u202f!')).toBe(`x${FINE};  y${FINE}!`);
    expect(espacerEnFrancais('http://a http://b')).toBe('http://a http://b');
    expect(espacerEnFrancais('! suite', true)).toBe(`${FINE}! suite`);
    expect(espacerEnFrancais('')).toBe('');
  });
});

describe('R400-Z6-2 : le vrai serveur de langage (humalis editeur --stdio) face au même fichier', () => {
  const dossier = mkdtempSync(join(tmpdir(), 'humalis-r400-z6-typo-'));
  afterAll(() => rmSync(dossier, { recursive: true, force: true }));

  it('les diagnostics d’un fichier ouvert avec un texte de 150 000 caractères arrivent en moins de 5 s', async () => {
    const fichier = join(dossier, 'piege.humalis');
    const texte = `page "a" :\n    titre "A"\n    texte "${'é'.repeat(150_000)}"\n`;
    writeFileSync(fichier, texte);
    const ms = await new Promise<number | 'bloque'>((fin) => {
      const lsp = spawn(process.execPath, ['dist/cli.js', 'editeur', '--stdio'], { stdio: ['pipe', 'pipe', 'ignore'] });
      const envoyer = (m: unknown) => {
        const c = Buffer.from(JSON.stringify(m));
        lsp.stdin.write(Buffer.concat([Buffer.from(`Content-Length: ${c.length}\r\n\r\n`), c]));
      };
      let tampon = Buffer.alloc(0);
      let debut = 0;
      const minuterie = setTimeout(() => { lsp.kill('SIGKILL'); fin('bloque'); }, 60_000);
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
            debut = Date.now();
            envoyer({ jsonrpc: '2.0', method: 'textDocument/didOpen', params: { textDocument: { uri: pathToFileURL(fichier).href, languageId: 'humalis', version: 1, text: texte } } });
          } else if (m.method === 'textDocument/publishDiagnostics') {
            clearTimeout(minuterie);
            lsp.kill();
            fin(Date.now() - debut);
          }
        }
      });
      envoyer({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { processId: null, rootUri: pathToFileURL(dossier).href, capabilities: {} } });
    });
    expect(ms).not.toBe('bloque');
    expect(ms as number).toBeLessThan(5_000);
  }, 70_000);
});
