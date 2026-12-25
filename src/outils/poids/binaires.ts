/** Les en-têtes des programmes : la plateforme, l'architecture, et ce qui ne sert qu'au débogage. Rien n'est lu hors des bornes. */
import type { EntreePoids } from './lire.js';

export interface Programme {
  genre: 'macho' | 'elf' | 'pe';
  architectures: string[];
  /** Ce que le système d'Apple dit de sa cible. */
  plateforme?: 'macos' | 'ios' | 'simulateur';
  /** Les noms des fonctions et les tables de débogage, en octets. */
  debogage: number;
}

const ARCHITECTURES_MACHO: Record<number, string> = { 0x0100000c: 'arm64', 0x01000007: 'x86_64', 0x0200000c: 'arm64_32', 12: 'armv7' };

function machO(e: EntreePoids, base: number, limite: number): Programme | undefined {
  const tete = e.lire(base, 32);
  if (tete.length < 32 || tete.readUInt32LE(0) !== 0xfeedfacf) return undefined;
  const nombre = tete.readUInt32LE(16), long = tete.readUInt32LE(20);
  if (long > 4 * 1024 * 1024 || nombre > 20_000) return undefined;
  const c = e.lire(base + 32, long);
  const p: Programme = { genre: 'macho', architectures: [ARCHITECTURES_MACHO[tete.readUInt32LE(4)] ?? 'autre'], debogage: 0 };
  for (let i = 0, n = 0; n < nombre && i + 8 <= c.length; n++) {
    const ordre = c.readUInt32LE(i), taille = c.readUInt32LE(i + 4);
    if (taille < 8 || i + taille > c.length) break;
    if (ordre === 0x2 && taille >= 24) p.debogage += c.readUInt32LE(i + 12) * 16 + c.readUInt32LE(i + 20);
    else if (ordre === 0x19 && taille >= 72 && c.toString('latin1', i + 8, i + 24).startsWith('__DWARF')) p.debogage += Number(c.readBigUInt64LE(i + 48));
    else if (ordre === 0x32 && taille >= 12) { const cible = c.readUInt32LE(i + 8); p.plateforme = cible === 1 || cible === 6 ? 'macos' : cible === 2 ? 'ios' : cible === 7 ? 'simulateur' : undefined; }
    i += taille;
  }
  p.debogage = Math.min(p.debogage, limite);
  return p;
}

function elf(e: EntreePoids): Programme | undefined {
  const t = e.lire(0, 64);
  if (t.length < 64 || t.readUInt32BE(0) !== 0x7f454c46 || t[5] !== 1) return undefined;
  const long64 = t[4] === 2;
  const machine = t.readUInt16LE(18);
  const p: Programme = { genre: 'elf', architectures: [machine === 183 ? 'arm64' : machine === 62 ? 'x86_64' : machine === 40 ? 'armv7' : machine === 3 ? 'x86' : 'autre'], debogage: 0 };
  const place = long64 ? Number(t.readBigUInt64LE(40)) : t.readUInt32LE(32);
  const taille = t.readUInt16LE(long64 ? 58 : 46), nombre = t.readUInt16LE(long64 ? 60 : 48), noms = t.readUInt16LE(long64 ? 62 : 50);
  if (!place || taille < (long64 ? 64 : 40) || nombre > 10_000 || noms >= nombre || place + taille * nombre > e.taille) return p;
  const sections = e.lire(place, taille * nombre);
  if (sections.length < taille * nombre) return p;
  const lue = (i: number) => ({ nom: sections.readUInt32LE(i * taille), genre: sections.readUInt32LE(i * taille + 4), debut: long64 ? Number(sections.readBigUInt64LE(i * taille + 24)) : sections.readUInt32LE(i * taille + 16), long: long64 ? Number(sections.readBigUInt64LE(i * taille + 32)) : sections.readUInt32LE(i * taille + 20) });
  const table = lue(noms);
  if (table.long > 1024 * 1024 || table.debut + table.long > e.taille) return p;
  const textes = e.lire(table.debut, table.long);
  for (let i = 0; i < nombre; i++) {
    const s = lue(i);
    if (s.nom >= textes.length) continue;
    const finNom = textes.indexOf(0, s.nom);
    const nom = textes.toString('latin1', s.nom, finNom < 0 ? textes.length : finNom);
    // Une section sans contenu (SHT_NOBITS) ne pèse rien.
    if (s.genre !== 8 && (nom.startsWith('.debug_') || nom === '.symtab' || nom === '.strtab')) p.debogage += s.long;
  }
  p.debogage = Math.min(p.debogage, e.taille);
  return p;
}

function pe(e: EntreePoids): Programme | undefined {
  const t = e.lire(0, 64);
  if (t.length < 64 || t.toString('latin1', 0, 2) !== 'MZ') return undefined;
  const s = e.lire(t.readUInt32LE(60), 6);
  if (s.length < 6 || s.toString('latin1', 0, 4) !== 'PE\0\0') return undefined;
  const machine = s.readUInt16LE(4);
  return { genre: 'pe', architectures: [machine === 0xaa64 ? 'arm64' : machine === 0x8664 ? 'x86_64' : machine === 0x14c ? 'x86' : 'autre'], debogage: 0 };
}

/** Le programme écrit dans ce fichier ; rien pour une image, une police, un texte. */
export function programme(e: EntreePoids): Programme | undefined {
  if (e.taille < 64) return undefined;
  const debut = e.lire(0, 8);
  if (debut.length < 8) return undefined;
  const signe = debut.readUInt32BE(0);
  if (signe === 0xcffaedfe) return machO(e, 0, e.taille);
  if (signe === 0x7f454c46) return elf(e);
  if (debut.toString('latin1', 0, 2) === 'MZ') return pe(e);
  // Un programme universel : une tranche par architecture. (Une classe Java a la même signature, avec un grand nombre à la suite.)
  if (signe === 0xcafebabe && debut.readUInt32BE(4) <= 8) {
    const nombre = debut.readUInt32BE(4), t = e.lire(8, nombre * 20);
    const tranches: Programme[] = [];
    for (let i = 0; i + 20 <= t.length; i += 20) { const lue = machO(e, t.readUInt32BE(i + 8), t.readUInt32BE(i + 12)); if (lue) tranches.push(lue); }
    if (tranches.length) return { genre: 'macho', architectures: tranches.map((x) => x.architectures[0]!).sort(), plateforme: tranches[0]!.plateforme, debogage: tranches.reduce((n, x) => n + x.debogage, 0) };
  }
  return undefined;
}

/** Ce que le compilateur d'Android écrit dans le code : « ~~R8 » quand le code inutile a été retiré, « ~~D8 » sinon. */
export function outilAndroid(e: EntreePoids): 'r8' | 'd8' | undefined {
  let d8 = false;
  for (let p = 0; p < e.taille; p += 1 << 20) {
    const m = e.lire(p, (1 << 20) + 8);
    if (m.includes('~~R8{')) return 'r8';
    if (m.includes('~~D8{')) d8 = true;
  }
  return d8 ? 'd8' : undefined;
}
