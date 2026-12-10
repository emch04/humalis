// Les codes stables des messages (décidé avec le mainteneur le 17 novembre 2026).
//   npx tsx scripts/generer-codes.mjs            → src/analyse/codes-erreurs.ts, depuis catalogue/ et catalogue/codes.ts
//   npx tsx scripts/generer-codes.mjs --numeroter → catalogue/codes.ts : un code pour chaque entrée qui n'en a pas
// tests/erreurs.test.ts vérifie que les deux fichiers sont à jour.
// Un code existant garde le sens du plus ancien diagnostic. Deux entrées ne partagent un code que si leurs
// messages observés ont le même gabarit. Un motif seul ne suffit pas pour réutiliser un code. Les codes
// retirés restent réservés ; tout nouveau code se place après le plus grand numéro déjà attribué.
import { readFileSync, writeFileSync } from 'node:fs';
import { ENTREES_ERREURS } from '../catalogue/erreurs.ts';
import { diagnostiquer } from '../catalogue/verification.ts';
import { gabaritDuMessage } from '../src/analyse/codes.ts';

/** Le message réel de chaque entrée atteignable : celui que son programme fautif produit. */
export function messagesDuCatalogue() {
  const messages = new Map();
  for (const e of ENTREES_ERREURS) {
    // Un message de la commande : celui qu'elle écrit.
    if (e.exemple !== undefined) {
      messages.set(e.id, e.exemple);
      continue;
    }
    if (!e.atteignable) continue;
    const d = diagnostiquer(e.fautif, e.fichiers).filter((x) => (e.id.startsWith('accessibilite-') ? x.categorie === 'accessibilite' : x.categorie !== 'accessibilite'));
    const m = d.find((x) => x.message.includes(e.motif));
    if (m) messages.set(e.id, m.message);
  }
  return messages;
}

/** Le gabarit d'une entrée : celui de son message réel, sinon de son motif. */
export const gabaritDe = (entree, messages) => gabaritDuMessage(messages.get(entree.id) ?? entree.motif);

export async function genererCodes(codes) {
  const messages = messagesDuCatalogue();
  const gabarits = new Map();
  const entreesParCode = new Map();
  for (const e of ENTREES_ERREURS) {
    const code = codes[e.id];
    if (!code) continue;
    const gabarit = messages.has(e.id) ? gabaritDe(e, messages) : undefined;
    const autre = entreesParCode.get(code);
    if (autre && (gabarit === undefined || gabarit !== autre.gabarit)) {
      throw new Error(`${code} est partagé par « ${autre.id} » et « ${e.id} » sans message commun vérifié.`);
    }
    entreesParCode.set(code, { id: e.id, gabarit });
    if (gabarit === undefined) continue;
    const precedent = gabarits.get(gabarit);
    if (precedent && precedent !== code) throw new Error(`Le même gabarit a deux codes : ${precedent} et ${code}.`);
    gabarits.set(gabarit, code);
  }
  const motifs = ENTREES_ERREURS.filter((e) => codes[e.id]).map((e) => [e.motif, codes[e.id]]).sort((a, b) => b[0].length - a[0].length || a[1].localeCompare(b[1]));
  const lignes = [...gabarits].sort((a, b) => a[1].localeCompare(b[1]) || a[0].localeCompare(b[0]));
  return `/**
 * Produit par scripts/generer-codes.mjs depuis catalogue/ : ne pas modifier à la main.
 * Le gabarit de chaque message et son code ; puis les motifs, le plus long d'abord, pour ce que le gabarit ne retrouve pas.
 */
export const CODES_DES_GABARITS: readonly (readonly [string, string])[] = [
${lignes.map(([g, c]) => `  [${JSON.stringify(g)}, ${JSON.stringify(c)}],`).join('\n')}
];

export const CODES_DES_MOTIFS: readonly (readonly [string, string])[] = [
${motifs.map(([m, c]) => `  [${JSON.stringify(m)}, ${JSON.stringify(c)}],`).join('\n')}
];
`;
}

/**
 * Une entrée sans code reprend celui d'un gabarit vérifié ou reçoit un nouveau numéro : le premier libre de sa plage
 * réservée (catalogue/codes.ts, PLAGES_RESERVEES) si son nom en a le préfixe, sinon le suivant du plus grand pris hors
 * des plages, en sautant les plages.
 */
export function numeroter(codes, retires, plages = []) {
  const messages = messagesDuCatalogue();
  const parGabarit = new Map();
  for (const e of ENTREES_ERREURS) if (codes[e.id] && messages.has(e.id)) parGabarit.set(gabaritDe(e, messages), codes[e.id]);
  const numero = (c) => Number(c.slice(4));
  const dansUnePlage = (n) => plages.some((p) => n >= p.debut && n <= p.fin);
  const pris = new Set([...Object.values(codes), ...Object.values(retires)].map(numero));
  let plusGrand = Math.max(0, ...[...pris].filter((n) => !dansUnePlage(n)));
  const suivant = (id) => {
    const plage = plages.find((p) => p.prefixes.some((prefixe) => id.startsWith(prefixe)));
    if (plage) {
      for (let n = plage.debut; n <= plage.fin; n++) if (!pris.has(n)) { pris.add(n); return n; }
      throw new Error(`la plage ${plage.debut}-${plage.fin} (${plage.zone}) est pleine.`);
    }
    do plusGrand++; while (dansUnePlage(plusGrand) || pris.has(plusGrand));
    pris.add(plusGrand);
    return plusGrand;
  };
  const nouveaux = { ...codes };
  for (const e of ENTREES_ERREURS) {
    if (nouveaux[e.id]) continue;
    const g = messages.has(e.id) ? gabaritDe(e, messages) : undefined;
    const code = (g === undefined ? undefined : parGabarit.get(g)) ?? 'HUM-' + String(suivant(e.id)).padStart(4, '0');
    if (g !== undefined) parGabarit.set(g, code);
    nouveaux[e.id] = code;
  }
  return nouveaux;
}

if (process.argv[1]?.endsWith('generer-codes.mjs')) {
  const { CODES, CODES_RETIRES, PLAGES_RESERVEES } = await import('../catalogue/codes.ts');
  const ajouter = process.argv.includes('--numeroter');
  const codes = ajouter ? numeroter(CODES, CODES_RETIRES, PLAGES_RESERVEES) : CODES;
  const produit = await genererCodes(codes);
  if (ajouter) {
    const texte = readFileSync(new URL('../catalogue/codes.ts', import.meta.url), 'utf8');
    const debut = texte.indexOf('export const CODES');
    const fin = texte.indexOf('};', debut) + 2;
    const table = 'export const CODES: Record<string, string> = {\n' + ENTREES_ERREURS.map((e) => '  ' + JSON.stringify(e.id) + ': ' + JSON.stringify(codes[e.id]) + ',').join('\n') + '\n};';
    writeFileSync(new URL('../catalogue/codes.ts', import.meta.url), texte.slice(0, debut) + table + texte.slice(fin));
    console.log('catalogue/codes.ts : ' + ENTREES_ERREURS.length + ' entrées.');
  }
  writeFileSync(new URL('../src/analyse/codes-erreurs.ts', import.meta.url), produit);
  console.log('src/analyse/codes-erreurs.ts écrit.');
}
