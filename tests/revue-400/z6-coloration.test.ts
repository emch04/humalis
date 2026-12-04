// Revue de sécurité 4.0.0, zone 6 (R400-Z6-4) : la coloration sémantique, que VS Code et le serveur de langage
// recalculent à chaque frappe, prenait un temps quadratique sur un fichier .humalis piégé : chaque ligne remontait le
// fichier pour trouver ses blocs, chaque nom parcourait tous les symboles, et « {…} » dans un texte revenait en arrière
// à chaque accolade. 100 000 « { » dans un texte : 8 s ; 20 000 variables : 4 s ; 2 000 blocs imbriqués : 18 s.
// Dans VS Code, ce calcul tourne dans l'hôte des extensions : toutes les extensions sont bloquées pendant ce temps.
//
// Rejouer : npm run build && npx vitest run tests/revue-400/z6-coloration.test.ts
import { describe, it, expect, afterAll } from 'vitest';
import { spawn } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { lireProjet } from '../../editeur/vscode/src/langage/projet.js';
import { indexer, symbolesDe, variableVisible, baseInterpolation, type Index, type Symbole } from '../../editeur/vscode/src/langage/portees.js';
import { jetonsSemantiques, type JetonSemantique, type ModificateurJeton, type TypeJeton } from '../../editeur/vscode/src/langage/semantique.js';
import { dansStyle, jetonsDeLigne, texteJeton } from '../../editeur/vscode/src/langage/document.js';
import { blocsProches, entetes, genreBloc } from '../../editeur/vscode/src/langage/blocs.js';
import { principal } from '../../editeur/vscode/src/langage/projet.js';

const PIEGES: Record<string, string> = {
  accolades: `page "a" :\n    titre "A"\n    texte "${'{'.repeat(60_000)}"\n`,
  variables: Array.from({ length: 8_000 }, (_, i) => `variable v${i} = v${i ? i - 1 : 0} + 1`).join('\n') + '\npage "a" :\n    titre "{v1}"\n',
  imbrication: 'page "a" :\n' + Array.from({ length: 900 }, (_, i) => ' '.repeat(4 * (i + 1)) + 'si vrai :').join('\n') + '\n' + ' '.repeat(4 * 901) + 'texte "x"\n',
  grandePage: 'page "a" :\n    variable n = 1\n' + Array.from({ length: 20_000 }, (_, i) => `    texte "{n} ${i}"`).join('\n') + '\n',
};

const index = (source: string, chemin = '/projet/a.humalis') => indexer(lireProjet(source, chemin, () => undefined, [], () => []));

/** La fonction d'avant la correction (2781f568), gardée comme référence : les jetons ne doivent pas changer. */
function reference(index: Index): JetonSemantique[] {
  const typeDe = (s: Symbole): { type: TypeJeton; readonly: boolean } | undefined => {
    switch (s.genre) {
      case 'variable': case 'partagee': case 'boucle': return { type: 'variable', readonly: false };
      case 'calcul': return { type: 'variable', readonly: true };
      case 'parametrePage': case 'parametreComposant': case 'parametreFonction': return { type: 'parameter', readonly: false };
      case 'donnee': return { type: 'type', readonly: false };
      case 'champDonnee': return { type: 'property', readonly: false };
      default: return undefined;
    }
  };
  const { chemin, doc } = principal(index.projet);
  const lignes = doc.lignes;
  const resultat: JetonSemantique[] = [];
  const marquer = (ligne: number, colonne: number, longueur: number, s: Symbole | undefined, declaration: boolean) => {
    const t = s && typeDe(s);
    if (!t) return;
    const modificateurs: ModificateurJeton[] = [];
    if (declaration) modificateurs.push('declaration');
    if (t.readonly) modificateurs.push('readonly');
    resultat.push({ ligne, colonne, longueur, type: t.type, modificateurs });
  };
  for (let ligne = 1; ligne <= lignes.length; ligne++) {
    const texte = lignes[ligne - 1];
    if (texte.trim() === '' || dansStyle(lignes, ligne)) continue;
    const references = index.references.get(ligne);
    const enRoute = genreBloc(lignes, entetes(lignes, ligne)) === 'route';
    for (const j of jetonsDeLigne(texte, ligne)) {
      if (j.type === 'CHAINE') {
        const motif = /\{([^}]*)\}/g;
        for (let m = motif.exec(j.valeur); m; m = motif.exec(j.valeur)) {
          const base = baseInterpolation(m[1]);
          if (base === '') continue;
          const decalage = m[1].indexOf(base);
          marquer(ligne, j.colonne + 1 + m.index + 1 + decalage, base.length, variableVisible(index, base, ligne), false);
        }
        continue;
      }
      if (j.type !== 'IDENTIFIANT' && j.type !== 'MOT_CLE') continue;
      const nom = texteJeton(j);
      const declare = index.symboles.find((s) => s.fichier === chemin && s.ligne === ligne && s.colonne === j.colonne);
      if (declare) marquer(ligne, j.colonne, nom.length, declare, true);
      else if (texte[j.colonne - 2] === '.') resultat.push({ ligne, colonne: j.colonne, longueur: nom.length, type: 'property', modificateurs: [] });
      else if (references?.has(nom) || references?.has(j.valeur)) marquer(ligne, j.colonne, nom.length, variableVisible(index, references.has(nom) ? nom : j.valeur, ligne), false);
      else if (index.composantsPlaces.get(ligne)?.has(nom)) resultat.push({ ligne, colonne: j.colonne, longueur: nom.length, type: 'class', modificateurs: [] });
      else if (enRoute) marquer(ligne, j.colonne, nom.length, symbolesDe(index, 'donnee').find((s) => s.nom === nom), false);
    }
  }
  return resultat;
}

/** Tous les fichiers .humalis d'un dossier, de proche en proche. */
function humalisDe(dossier: string): string[] {
  return readdirSync(dossier).flatMap((nom) => {
    const c = join(dossier, nom);
    if (nom === 'node_modules' || nom.startsWith('.')) return [];
    return statSync(c).isDirectory() ? humalisDe(c) : nom.endsWith('.humalis') ? [c] : [];
  });
}

describe('R400-Z6-4 : la coloration sémantique en temps linéaire', () => {
  for (const [nom, source] of Object.entries(PIEGES)) {
    it(`« ${nom} » (${source.length} caractères) se colorie en moins de 500 ms`, () => {
      const i = index(source);
      const debut = performance.now();
      jetonsSemantiques(i);
      expect(performance.now() - debut).toBeLessThan(500);
    });
  }

  it('l’index des symboles d’une page de 20 000 variables se construit en moins d’une seconde (survol, complétion, coloration)', () => {
    // L'index est refait à chaque survol, chaque complétion, chaque coloration ; avant : environ 12 s.
    const source = 'page "a" :\n' + Array.from({ length: 20_000 }, (_, i) => `    variable v${i} = ${i}`).join('\n') + '\n';
    const projet = lireProjet(source, '/projet/a.humalis', () => undefined, [], () => []);
    const debut = performance.now();
    const i = indexer(projet);
    expect(performance.now() - debut).toBeLessThan(1_000);
    expect(i.symboles.filter((s) => s.genre === 'variable')).toHaveLength(20_000);
    expect(i.symboles.every((s) => s.genre !== 'variable' || s.entete === 1)).toBe(true);
  });

  it('le bloc le plus proche de chaque ligne est celui que donnait entetes(), sur chaque exemple du dépôt', () => {
    const sources = humalisDe('exemples').map((c) => readFileSync(c, 'utf8'));
    sources.push('page "a" :\n    variable a = 1\n    si vrai :\n        variable b = 2\n        # commentaire\n\n          # plus loin\n        variable c = 3\n    variable d = 4\n  x\n\ty\n');
    for (const source of sources) {
      const lignes = source.split('\n');
      const blocs = blocsProches(lignes);
      for (let ligne = 1; ligne <= lignes.length; ligne++) expect(blocs[ligne], `ligne ${ligne}`).toBe(entetes(lignes, ligne)[0]);
    }
  });

  it('les jetons sont exactement ceux d’avant, sur chaque exemple du dépôt et des sources construites pour l’occasion', () => {
    const sources = humalisDe('exemples').map((c) => [c, readFileSync(c, 'utf8')] as const);
    sources.push(['/projet/route.humalis', 'serveur "s" :\n    donnee note :\n        texte : texte\n    route "notes" :\n        connecte peut lire note\n        note\nstyle :\n    a { color: red }\npage "a" :\n    titre "{x.y} {{z}} { w } {"\n    variable x = 1\n    si x est egal a 1 :\n        texte "{x}"\n        variable x = 2\n        texte "{x}"\n']);
    sources.push(['/projet/accolades.humalis', `page "a" :\n    variable a = 1\n    texte "{a{a}{ a }{}{a.b}}{a"\n`]);
    expect(sources.length).toBeGreaterThan(40);
    for (const [chemin, source] of sources) {
      const i = index(source, chemin.startsWith('/') ? chemin : join(process.cwd(), chemin));
      expect(jetonsSemantiques(i), chemin).toEqual(reference(i));
    }
  });
});

describe('R400-Z6-4 : le vrai serveur de langage (humalis editeur --stdio)', () => {
  const dossier = mkdtempSync(join(tmpdir(), 'humalis-r400-z6-coloration-'));
  afterAll(() => rmSync(dossier, { recursive: true, force: true }));

  it('répond à « semanticTokens/full » sur 100 000 « { » en moins de 3 s', async () => {
    const fichier = join(dossier, 'piege.humalis');
    const texte = `page "a" :\n    titre "A"\n    texte "${'{'.repeat(100_000)}"\n`;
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
            envoyer({ jsonrpc: '2.0', method: 'textDocument/didOpen', params: { textDocument: { uri: pathToFileURL(fichier).href, languageId: 'humalis', version: 1, text: texte } } });
          } else if (m.method === 'textDocument/publishDiagnostics' && debut === 0) {
            debut = Date.now();
            envoyer({ jsonrpc: '2.0', id: 2, method: 'textDocument/semanticTokens/full', params: { textDocument: { uri: pathToFileURL(fichier).href } } });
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
    expect(ms as number).toBeLessThan(3_000);
  }, 70_000);
});
