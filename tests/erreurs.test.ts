import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { ENTREES_ERREURS } from '../catalogue/erreurs';
import { CODES, CODES_RETIRES } from '../catalogue/codes';
import { codeDuMessage } from '../src/analyse/codes';
import { gabaritDe, genererCodes, messagesDuCatalogue } from '../scripts/generer-codes.mjs';

/**
 * Les codes stables des messages (17 novembre 2026). Chaque message du compilateur a un code « HUM-0000 » ; deux
 * messages différents n'ont jamais le même ; un code retiré n'est jamais redonné.
 */
const messages = messagesDuCatalogue();

describe('les codes des messages', () => {
  it('chaque entrée du catalogue a un code, de la forme HUM-0000', () => {
    const sans = ENTREES_ERREURS.filter((e) => !/^HUM-\d{4}$/.test(CODES[e.id] ?? '')).map((e) => e.id);
    expect(sans, 'npx tsx scripts/generer-codes.mjs --numeroter').toEqual([]);
  });

  it('aucun code pour une entrée qui n’existe plus (elle va dans CODES_RETIRES)', () => {
    const ids = new Set(ENTREES_ERREURS.map((e) => e.id));
    expect(Object.keys(CODES).filter((id) => !ids.has(id))).toEqual([]);
  });

  it('deux messages différents n’ont jamais le même code ; le même message garde le même', () => {
    const gabaritsDuCode = new Map<string, Set<string>>();
    const codesDuGabarit = new Map<string, Set<string>>();
    for (const e of ENTREES_ERREURS) {
      const g = gabaritDe(e, messages);
      const c = CODES[e.id]!;
      gabaritsDuCode.set(c, (gabaritsDuCode.get(c) ?? new Set()).add(g));
      codesDuGabarit.set(g, (codesDuGabarit.get(g) ?? new Set()).add(c));
    }
    expect([...gabaritsDuCode].filter(([, g]) => g.size > 1).map(([c, g]) => `${c} : ${[...g].join(' | ')}`)).toEqual([]);
    expect([...codesDuGabarit].filter(([, c]) => c.size > 1).map(([g, c]) => `${g} : ${[...c].join(', ')}`)).toEqual([]);
  });

  it.each([
    ['comparaison-ou-incomplete', 'comparaison-que-manquant'],
    ['vide-type', 'contient-sans-texte-ni-liste'],
    ['connexion-google-sans-serveur', 'connexion-apple-sans-serveur'],
    ['fidelite-tampons-entiers', 'fidelite-objectif-entier'],
    ['site-double', 'langues-deux-blocs'],
    ['site-ligne-double', 'site-hors-ligne-double'],
    ['site-ligne-double', 'site-erreurs-double'],
    ['site-apres-page', 'langues-apres-les-pages'],
    ['apres-creation-double', 'payee-double'],
    ['liens-profonds-deux-fois', 'mises-a-jour-deux-fois'],
    ['bas-en-double', 'glisse-double'],
    ['partage-deux-fois', 'capture-double-app'],
    ['partage-deux-fois', 'comptes-du-serveur-double'],
    ['partage-deux-fois', 'documentation-deux-fois'],
    ['receveur-seul', 'droit-service-seul'],
    ['decalage-sans-nombre', 'operation-nombre-attendu'],
    ['programme-deux-fois', 'embarque-micrologiciel-double'],
    ['embarque-messagerie-double', 'embarque-bluetooth-double'],
  ])('distingue les diagnostics %s et %s', (a, b) => {
    expect(CODES[a]).not.toBe(CODES[b]);
    expect(codeDuMessage(messages.get(a)!)).toBe(CODES[a]);
    expect(codeDuMessage(messages.get(b)!)).toBe(CODES[b]);
  });

  it('ne partage un code qu’entre des entrées qui produisent le même gabarit vérifié', () => {
    const groupes = new Map<string, typeof ENTREES_ERREURS[number][]>();
    for (const e of ENTREES_ERREURS) {
      const code = CODES[e.id]!;
      const groupe = groupes.get(code) ?? [];
      groupe.push(e);
      groupes.set(code, groupe);
    }
    const collisions = [...groupes.values()].filter((groupe) => groupe.length > 1 &&
      (groupe.some((e) => !messages.has(e.id)) || new Set(groupe.map((e) => gabaritDe(e, messages))).size !== 1));
    expect(collisions.map((groupe) => groupe.map((e) => e.id))).toEqual([]);
  });

  it('le générateur refuse une collision et garde le code historique du premier diagnostic', async () => {
    expect(CODES['embarque-messagerie-double']).toBe('HUM-1323');
    await expect(genererCodes({ ...CODES, 'embarque-bluetooth-double': 'HUM-1323' })).rejects.toThrow(/HUM-1323.*message commun/);
    expect(CODES['capture-double-app']).toBe(CODES['capture-double-serveur']);
    expect(CODES['donnees-changer']).toBe('HUM-0740');
    expect(messages.get('donnees-liste')).toBe(messages.get('donnees-changer'));
  });

  it('un code retiré n’est jamais redonné', () => {
    const retires = new Set(Object.values(CODES_RETIRES));
    expect(Object.values(CODES).filter((c) => retires.has(c))).toEqual([]);
  });

  it('le message que produit chaque programme fautif retrouve le code de son entrée', () => {
    const faux: string[] = [];
    for (const e of ENTREES_ERREURS) {
      const message = messages.get(e.id);
      if (message !== undefined && codeDuMessage(message) !== CODES[e.id]) faux.push(`${e.id} : ${codeDuMessage(message)} au lieu de ${CODES[e.id]}`);
    }
    expect(faux).toEqual([]);
  });

  it('un message inconnu n’a pas de code (rien n’est inventé)', () => {
    expect(codeDuMessage('un message que le compilateur ne produit pas')).toBeUndefined();
  });

  it('src/analyse/codes-erreurs.ts est à jour (npx tsx scripts/generer-codes.mjs)', async () => {
    expect(readFileSync(new URL('../src/analyse/codes-erreurs.ts', import.meta.url), 'utf8')).toBe(await genererCodes(CODES));
  });
});
