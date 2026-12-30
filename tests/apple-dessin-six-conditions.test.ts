/** Six conditions de style sur un même élément : Swift doit pouvoir analyser la page, et chaque cas garder son style. */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';
import { avecSwift } from './aide-serveur-natif.js';

const LETTRES = ['ka', 'kb', 'kc', 'kd', 'ke', 'kf'];
const page = () => `utiliser style "./e.css"

page "accueil" en pleine fenetre dessinee pour 900 par 700 :
    variable noms = ["un", "deux"]
${LETTRES.map((l) => `    variable etat_${l} = faux`).join('\n')}
    titre "A"
    pour chaque nom dans noms :
        texte nom avec style "t" ${LETTRES.map((l) => `et style "${l}" si etat_${l}`).join(' ')}
`;
const CSS = `.t{color:#111}.ka{color:#a00}.kb{background:#0b0}.kc{font-size:20px}.kd{margin:4px}.ke{border:1px solid #00f}.kf{opacity:.5}`;

it.skipIf(!avecSwift)('la page se compile sans que Swift renonce', () => {
  const { application, diagnostics } = compiler(page());
  expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  const r = genererProjetApple(application!, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./e.css', CSS]]) } as never) as unknown as { fichiers: Map<string, unknown>; diagnostics: { gravite: string; message: string }[] };
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  const d = mkdtempSync(join(tmpdir(), 'humalis-six-'));
  try {
    const f = [...r.fichiers].filter(([n, t]) => /\/(Humalis|Pages)\/\w+\.swift$/.test(n) && typeof t === 'string').map(([n, t]) => { const c = join(d, n.split('/').pop()!); writeFileSync(c, String(t)); return c; });
    const s = spawnSync('swiftc', ['-typecheck', '-swift-version', '6', '-module-cache-path', join(d, 'cache'), ...f], { encoding: 'utf8', timeout: 300_000 });
    expect(s.stderr.split('\n').filter((l) => /error:/.test(l))).toEqual([]);
  } finally { rmSync(d, { recursive: true, force: true }); }
}, 400_000);
