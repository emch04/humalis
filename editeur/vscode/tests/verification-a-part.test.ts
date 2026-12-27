import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { VerificationAPart } from '../src/verification-a-part.js';

const dossier = mkdtempSync(join(tmpdir(), 'fil-'));
afterAll(() => rmSync(dossier, { recursive: true, force: true }));
const ecrire = (nom: string, code: string) => { const f = join(dossier, nom); writeFileSync(f, code); return f; };
/** Un faux fil : il répond le texte reçu, après un court délai ; « meurs » l'arrête. */
const FIL = ecrire('fil.js', `const { parentPort } = require('node:worker_threads');
parentPort.on('message', (d) => { if (d.source === 'meurs') process.exit(1); setTimeout(() => parentPort.postMessage({ numero: d.numero, diagnostics: [{ ligne: 1, message: 'fil ' + d.source, gravite: 'erreur' }] }), 20); });`);
const ici = ({ source }: { source: string }) => [{ ligne: 1, message: `ici ${source}`, gravite: 'erreur' as const }];
const demande = (source: string) => ({ source, ouverts: new Map<string, string>() });

describe('la vérification dans un fil à part', () => {
  it('rend la réponse du fil, et seulement la dernière demande d’un document', async () => {
    const v = new VerificationAPart(FIL, ici);
    const recus: string[] = [];
    await new Promise<void>((fini) => {
      for (const s of ['a1', 'a2', 'a3']) v.demander('a', demande(s), (d) => recus.push(d[0]!.message));
      v.demander('b', demande('b1'), (d) => { recus.push(d[0]!.message); fini(); });
    });
    v.fermer();
    // La première était déjà partie ; la deuxième n'a jamais servi.
    expect(recus).toEqual(['fil a1', 'fil a3', 'fil b1']);
  });

  it('sans son fichier, vérifie ici tout de suite', () => {
    const recus: string[] = [];
    new VerificationAPart(join(dossier, 'absent.js'), ici).demander('a', demande('x'), (d) => recus.push(d[0]!.message));
    expect(recus).toEqual(['ici x']);
  });

  it('un fil qui s’arrête ne perd aucune demande', async () => {
    const v = new VerificationAPart(FIL, ici);
    const recus: string[] = [];
    await new Promise<void>((fini) => {
      v.demander('a', demande('meurs'), (d) => recus.push(d[0]!.message));
      v.demander('b', demande('y'), (d) => { recus.push(d[0]!.message); fini(); });
    });
    expect(recus).toEqual(['ici meurs', 'ici y']);
    v.demander('c', demande('z'), (d) => recus.push(d[0]!.message));
    expect(recus.at(-1)).toBe('ici z');
  });
});
