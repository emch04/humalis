// Revue de sécurité 4.0.0, zone 6 (R400-Z6-1) : un dépôt piégé ouvert dans l'éditeur ne doit pas bloquer le serveur de
// langage ni l'hôte des extensions de VS Code. Le dépôt : une chaîne de fichiers dont chacun utilise le précédent
// (« utiliser fichier »). À chaque frappe, chaque survol, la recherche du fichier principal relisait et réanalysait toute
// la chaîne à chaque niveau : un temps qui croît comme le carré du nombre de fichiers (17 s par frappe pour 320 fichiers).
//
// Rejouer : npm run build && npx vitest run tests/revue-400/z6-serveur-de-langage.test.ts
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { lireProjet, principalQuiUtilise } from '../../editeur/vscode/src/langage/projet.js';
import { verifierAvec } from '../../editeur/vscode/src/diagnostics.js';

const nom = (prefixe: string, k: number) => `${prefixe}${String(k).padStart(4, '0')}.humalis`;

/** Une chaîne : chaque fichier utilise le précédent ; le premier est celui qu'on ouvre. */
function chaine(dossier: string, n: number, prefixe = 'f'): void {
  for (let k = 0; k <= n; k++) {
    const corps = Array.from({ length: 20 }, (_, i) => `    texte "ligne ${i} du composant ${k}"`).join('\n');
    writeFileSync(join(dossier, nom(prefixe, k)), `${k > 0 ? `utiliser fichier "./${nom(prefixe, k - 1)}"\n\n` : ''}composant "${prefixe}${k}" :\n${corps}\n`);
  }
}

/** Un lecteur du disque qui compte ses lectures. */
function lecteurCompte() {
  const lectures = new Map<string, number>();
  const lire = (chemin: string) => {
    lectures.set(chemin, (lectures.get(chemin) ?? 0) + 1);
    try {
      return statSync(chemin).isFile() ? readFileSync(chemin, 'utf8') : undefined;
    } catch {
      return undefined;
    }
  };
  // La recherche du fichier principal remonte jusqu'à quatre dossiers au-dessus : on ne liste que le dossier de
  // l'essai, sinon les fichiers .humalis du dossier temporaire partagé (écrits par d'autres essais pendant la suite)
  // changent le nombre de lectures.
  const lister = (d: string) => {
    if (d !== dossier && !d.startsWith(dossier + sep)) return [];
    try {
      return readdirSync(d);
    } catch {
      return [];
    }
  };
  const total = () => [...lectures.values()].reduce((a, b) => a + b, 0);
  return { lire, lister, total, lectures };
}

/** Le vrai serveur de langage (« humalis editeur --stdio », dist/) : le temps des diagnostics d'un fichier ouvert. */
function diagnosticsDuServeur(racine: string, fichier: string, limite: number): Promise<{ ms: number; nombre: number } | 'bloque'> {
  return new Promise((fin) => {
    const lsp = spawn(process.execPath, ['dist/cli.js', 'editeur', '--stdio'], { stdio: ['pipe', 'pipe', 'ignore'] });
    const envoyer = (m: unknown) => {
      const c = Buffer.from(JSON.stringify(m));
      lsp.stdin.write(Buffer.concat([Buffer.from(`Content-Length: ${c.length}\r\n\r\n`), c]));
    };
    let tampon = Buffer.alloc(0);
    let debut = 0;
    const minuterie = setTimeout(() => { lsp.kill('SIGKILL'); fin('bloque'); }, limite);
    lsp.stdout.on('data', (d: Buffer) => {
      tampon = Buffer.concat([tampon, d]);
      for (;;) {
        const i = tampon.indexOf('\r\n\r\n');
        if (i < 0) return;
        const n = Number(/Content-Length: (\d+)/.exec(tampon.subarray(0, i).toString())![1]);
        if (tampon.length < i + 4 + n) return;
        const m = JSON.parse(tampon.subarray(i + 4, i + 4 + n).toString()) as { id?: number; method?: string; params?: { diagnostics: unknown[] } };
        tampon = tampon.subarray(i + 4 + n);
        if (m.id === 1) {
          envoyer({ jsonrpc: '2.0', method: 'initialized', params: {} });
          debut = Date.now();
          envoyer({ jsonrpc: '2.0', method: 'textDocument/didOpen', params: { textDocument: { uri: pathToFileURL(fichier).href, languageId: 'humalis', version: 1, text: readFileSync(fichier, 'utf8') } } });
        } else if (m.method === 'textDocument/publishDiagnostics') {
          clearTimeout(minuterie);
          lsp.kill();
          fin({ ms: Date.now() - debut, nombre: m.params!.diagnostics.length });
        }
      }
    });
    envoyer({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { processId: null, rootUri: pathToFileURL(racine).href, capabilities: {} } });
  });
}

let dossier: string;
beforeAll(() => {
  dossier = mkdtempSync(join(tmpdir(), 'humalis-r400-z6-lsp-'));
});
afterAll(() => rmSync(dossier, { recursive: true, force: true }));

describe('R400-Z6-1 : une chaîne de fichiers « utiliser fichier » ne bloque pas le serveur de langage', () => {
  it('le vrai serveur (humalis editeur --stdio) répond vite sur le premier fichier d’une chaîne de 600', async () => {
    const ici = join(dossier, 'serveur');
    mkdirSync(ici);
    chaine(ici, 600);
    // Avant la correction : environ 27 s pour 400 fichiers, une minute pour 600, à chaque frappe et à chaque survol ;
    // après : 2 s sans autre charge, une dizaine sous la charge de la suite complète.
    const resultat = await diagnosticsDuServeur(ici, join(ici, nom('f', 0)), 40_000);
    expect(resultat).not.toBe('bloque');
    expect((resultat as { ms: number }).ms).toBeLessThan(20_000);
  }, 60_000);

  it('chaque fichier de la chaîne n’est lu qu’un petit nombre de fois (diagnostics et index de l’éditeur)', () => {
    const ici = join(dossier, 'lectures');
    mkdirSync(ici);
    const n = 120;
    chaine(ici, n);
    const ouvert = join(ici, nom('f', 0));
    const { lire, lister, total } = lecteurCompte();
    // La racine trouvée est le bout de la chaîne : le comportement reste celui d'avant.
    expect(basename(principalQuiUtilise(ouvert, lire, lister)!)).toBe(nom('f', n));
    expect(total()).toBeLessThanOrEqual(3 * (n + 1));

    const index = lecteurCompte();
    const projet = lireProjet(readFileSync(ouvert, 'utf8'), ouvert, index.lire, [], index.lister);
    expect(projet.fichiers).toHaveLength(n + 1);
    expect(index.total()).toBeLessThanOrEqual(5 * (n + 1));

    const diag = lecteurCompte();
    verifierAvec(diag.lire, diag.lister)(readFileSync(ouvert, 'utf8'), ouvert);
    expect(diag.total()).toBeLessThanOrEqual(5 * (n + 1));
  });

  it('des chaînes leurres rangées avant la bonne ne font pas croître le travail comme un cube', () => {
    // Chaque niveau de la bonne chaîne (z…) passait d'abord par tous les leurres (a…), chacun relu avec ce qu'il utilise.
    const ici = join(dossier, 'leurres');
    mkdirSync(ici);
    chaine(ici, 60, 'a');
    chaine(ici, 60, 'z');
    const ouvert = join(ici, nom('z', 0));
    const { lire, lister, total } = lecteurCompte();
    expect(basename(principalQuiUtilise(ouvert, lire, lister)!)).toBe(nom('z', 60));
    expect(total()).toBeLessThanOrEqual(3 * 122);
  });

  it('deux fichiers qui s’utilisent l’un l’autre, et un fichier qui s’utilise lui-même, se terminent', () => {
    const ici = join(dossier, 'cycles');
    mkdirSync(ici);
    writeFileSync(join(ici, 'a.humalis'), 'utiliser fichier "./b.humalis"\nutiliser fichier "./a.humalis"\n\npage "a" :\n    texte "a"\n');
    writeFileSync(join(ici, 'b.humalis'), 'utiliser fichier "./a.humalis"\n\ncomposant "b" :\n    texte "b"\n');
    const { lire, lister, total } = lecteurCompte();
    const racine = principalQuiUtilise(join(ici, 'b.humalis'), lire, lister);
    expect(racine).toBe(join(ici, 'a.humalis'));
    expect(total()).toBeLessThan(20);
    const projet = lireProjet(readFileSync(join(ici, 'a.humalis'), 'utf8'), join(ici, 'a.humalis'), lire, [], lister);
    expect(projet.fichiers.map((f) => basename(f.chemin!))).toEqual(['a.humalis', 'b.humalis']);
  });
});
