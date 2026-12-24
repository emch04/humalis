import { describe, expect, it } from 'vitest';
import { sousLaMemeCible } from '../src/cibles/apple/sous-la-cible.js';

/** Le code d'un paiement écrit pour le Mac ne se compile pas dans l'application de l'iPhone. */
const CODE = `struct Page: View {
  var body: some View {
    #if os(macOS)
    Button { quandPayer() }
    Button { quandLesDeux() }
    #else
    Button { quandLesDeux() }
    #endif
    Button { quandAutre() }
    #if !os(watchOS)
    Button { quandAilleurs() }
    #endif
  }

  private func quandPayer() {
    preparer()
    ouvrir("checkout")
  }

  private func preparer() {
    n = 1
  }

  private func quandLesDeux() {
    n = 2
  }

  private func quandAutre() {
    n = 3
  }

  private func quandAilleurs() {
    n = 4
  }
}`;
/** Ce que compile une cible : les lignes hors des « #if » qui ne sont pas les siens. */
const pour = (code: string, cible: string) => {
  const pile: boolean[] = [];
  return code.split('\n').filter((l) => {
    const t = l.trim();
    if (t.startsWith('#if ')) { pile.push(t.startsWith('#if !') ? t.slice(5) !== `os(${cible})` : t.slice(4) === `os(${cible})`); return false; }
    if (t === '#else') { pile.push(!pile.pop()); return false; }
    if (t === '#endif') { pile.pop(); return false; }
    return pile.every(Boolean);
  }).join('\n');
};

describe('une fonction appelée sur un seul système', () => {
  const rendu = sousLaMemeCible(CODE);
  it('n’est pas dans l’application de l’autre, ni celles qu’elle seule appelle', () => {
    expect(pour(rendu, 'iOS')).not.toMatch(/checkout|quandPayer|preparer/);
    expect(pour(rendu, 'macOS')).toMatch(/private func quandPayer[\s\S]*checkout[\s\S]*private func preparer/);
  });
  it('celles que les deux emploient restent partout, chacune une fois', () => {
    for (const os of ['iOS', 'macOS']) for (const f of ['quandLesDeux', 'quandAutre', 'quandAilleurs']) expect(pour(rendu, os).match(new RegExp(`private func ${f}\\(`, 'g')), `${os} ${f}`).toHaveLength(1);
  });
  it('rien ne se perd, et le refaire ne change rien', () => {
    expect(rendu.split('\n').filter((l) => !/^\s*#(if os\(macOS\)|endif)$/.test(l))).toEqual(CODE.split('\n').filter((l) => !/^\s*#(if os\(macOS\)|endif)$/.test(l)));
    expect(sousLaMemeCible(rendu)).toBe(rendu);
  });
});
