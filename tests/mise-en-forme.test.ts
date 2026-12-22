import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { adresseDeLien, analyserMiseEnForme, htmlMisEnForme, lignesDuCode, type BlocMisEnForme } from '../src/cibles/commun/mise-en-forme.js';
import { MISE_EN_FORME_CS } from '../src/cibles/commun/mise-en-forme-cs.js';
import { MISE_EN_FORME_KT } from '../src/cibles/commun/mise-en-forme-kotlin.js';
import { MISE_EN_FORME_SWIFT } from '../src/cibles/commun/mise-en-forme-swift.js';
import { outilsJvm } from './aide-kotlin-jvm.js';

/**
 * « texte m.contenu avec mise en forme » : l'analyse, ses attaques, et la même réponse en Swift, en Kotlin et en C#.
 * Le texte vient d'une IA ou d'un serveur : il peut tout contenir.
 */
const morceau = (m: BlocMisEnForme['morceaux'][number]) => ` ${m.gras ? 'G' : ''}${m.italique ? 'I' : ''}${m.code ? 'C' : ''}${m.lien ? `<${m.lien}>` : ''}${JSON.stringify(m.texte)}`;
const ligne = (b: BlocMisEnForme) => `${'  '.repeat(b.retrait)}${b.genre}${b.genre === 'titre' || b.genre === 'tableau' || b.numerote ? b.nombre : ''}${b.genre === 'code' ? ` ${JSON.stringify(b.code)}` : ''}${b.morceaux.map(morceau).join('')}${b.genre === 'tableau' ? ` ${b.colonnes.map((c) => c[0]).join('')}${b.rangees.map((r) => ` /${r.map((c) => c.map(morceau).join('') || ' ·').join(' |')}`).join('')}` : ''}`;
const lu = (texte: string) => analyserMiseEnForme(texte).map(ligne);
const liens = (texte: string) => analyserMiseEnForme(texte).flatMap((b) => [...b.morceaux, ...b.rangees.flat(2)]).filter((m) => m.lien).map((m) => m.lien);
/** Ce que la personne lit. */
const visible = (texte: string) => analyserMiseEnForme(texte).map((b) => b.code + b.morceaux.map((m) => m.texte).join('') + b.rangees.map((r) => r.map((c) => c.map((m) => m.texte).join('')).join(' ')).join('\n')).join('\n');

const CAS: [string, string[]][] = [
  ['Un **gras**, un *italique*, un `code` et ***les deux***.', ['paragraphe "Un " G"gras" ", un " I"italique" ", un " C"code" " et " GI"les deux" "."']],
  ['__gras__ et _italique_, mais snake_case_reste et 5*3=15', ['paragraphe G"gras" " et " I"italique" ", mais snake_case_reste et 5*3=15"']],
  ['2 * 3 * 4, \\*pas\\* en italique, hôtel 5*', ['paragraphe "2 * 3 * 4, *pas* en italique, hôtel 5*"']],
  ['**Titre :** suite\nà la ligne', ['paragraphe G"Titre :" " suite\\nà la ligne"']],
  ['# Un #\n### C#\nTexte', ['titre1 "Un"', 'titre3 "C#"', 'paragraphe "Texte"']],
  ['- a\n  - b\n    1. c\n- d', ['point "a"', '  point "b"', '    point1 "c"', 'point "d"']],
  ['1. un\n1. deux\n\n   suite\n2. trois', ['point1 "un"', 'point2 "deux"', '  paragraphe "suite"', 'point3 "trois"']],
  ['Né en\n1998. Il pleuvait.', ['paragraphe "Né en\\n1998. Il pleuvait."']],
  ['Avant\n```js\n  const a = "<b>**";\n```\nAprès', ['paragraphe "Avant"', 'code "  const a = \\"<b>**\\";"', 'paragraphe "Après"']],
  ['~~~\n```\n~~~', ['code "```"']],
  ['- a\n  ```\n  x\n  ```\n- b', ['point "a"', '  code "x"', 'point "b"']],
  ['a\n\n---\n\nb', ['paragraphe "a"', 'trait', 'paragraphe "b"']],
  ['Voir [le **guide**](https://exemple.org/a_(b) "Guide").', ['paragraphe "Voir " <https://exemple.org/a_(b)>"le " G<https://exemple.org/a_(b)>"guide" "."']],
  ['Voir https://exemple.org/a_b. (https://exemple.org)', ['paragraphe "Voir " <https://exemple.org/a_b>"https://exemple.org/a_b" ". (" <https://exemple.org>"https://exemple.org" ")"']],
  ['[écrire](mailto:a@exemple.org) ou [appeler](tel:+33-1.23)', ['paragraphe <mailto:a@exemple.org>"écrire" " ou " <tel:+33-1.23>"appeler"']],
  ['Image ![secret](https://pisteur.example/x.png) ignorée', ['paragraphe "Image  ignorée"']],
  ['``un ` accent`` et ` a `', ['paragraphe C"un ` accent" " et " C"a"']],
  ['\r\n- a\r\n- b\r', ['point "a"', 'point "b"']],
  // Les tableaux : les côtés, le gras et les liens d'une cellule, une barre écrite, une rangée plus courte ou trop longue.
  ['| Série | Points |\n|---|---:|\n| **A** | 12 |\n| `b` | [ici](https://a.b) |\n\nFin', ['tableau2 gd / "Série" | "Points" / G"A" | "12" / C"b" | <https://a.b>"ici"', 'paragraphe "Fin"']],
  ['Voici :\na | b | c\n:- | :-: | -:\n1 | 2\n1 | 2 | 3 | 4\nFin', ['paragraphe "Voici :"', 'tableau3 gcd / "a" | "b" | "c" / "1" | "2" / "1" | "2" | "3"', 'paragraphe "Fin"']],
  ['| a \\| b |  |\n| --- | --- |\n|| x |', ['tableau2 gg / "a | b" | · / · | "x"']],
  ['- point\n\n  | a | b |\n  |---|---|\n  | 1 | 2 |\n- suite', ['point "point"', '  tableau2 gg / "a" | "b" / "1" | "2"', 'point "suite"']],
  ['a | b\nc | d', ['paragraphe "a | b\\nc | d"']],
  ['| a | b |\n|---|\nfin', ['paragraphe "| a | b |\\n|---|\\nfin"']],
  ['a\n---|---\nb', ['paragraphe "a\\n---|---\\nb"']],
  ['| a |\n|:--|\n| 1 |', ['tableau1 g / "a" / "1"']],
  ['', []],
];

/** Chaque texte de la page, les attaques et un tirage de fragments : le même au même départ. */
function corpus(): string[] {
  const fragments = ['**', '*', '_', '__', '***', '`', '``', '```', '\n```\n', '~~~', '[', ']', '](', '(', ')', '![', '<', '>', '"', '\\', ' ', '  ', '\n', '\n\n', '\r\n', '\t', '# ', '#', '- ', '-', '+ ', '1. ', '12) ', '7.', '---', '    ', 'a', 'mot', 'é', '日本', '🙂', '5', '.', ',', '!', 'https://a.b', 'https://', 'HTTPS://x.y/_z_', 'mailto:a@b', 'tel:12', 'javascript:alert(1)', ' ', '‮', '\u0000', '&lt;', '<b>', '|', ' | ', '\n|', '|\n', '\n|---|---|\n', '\n|:-:|--:|\n', '\\|'];
  let graine = 20_261_217;
  const hasard = (n: number) => { graine = (Math.imul(graine, 1_103_515_245) + 12_345) & 0x7fffffff; return (graine >> 8) % n; };
  const tires = Array.from({ length: 4000 }, () => Array.from({ length: 1 + hasard(24) }, () => fragments[hasard(fragments.length)]).join(''));
  const phrase = '# Réponse\nVoici **trois** *points* :\n\n1. `npm` et [le guide](https://exemple.org/a "t")\n   - sous\n2. fin\n\n```js\nlet a = 1;\n```\nMerci **beaucoup** ![x](https://p.q)';
  // Les limites : la profondeur des parenthèses et des listes, les longueurs, les numéros, les clôtures.
  const limites = [
    ...[1, 2, 3, 4, 5].map((n) => `[x](https://a.b/${'('.repeat(n)}c${')'.repeat(n)}) y`), ...[1, 2, 4, 5, 6, 7, 8].map((n) => Array.from({ length: n }, (_, i) => `${'  '.repeat(i)}${i % 2 ? '-' : '1.'} p${i}`).join('\n') + '\n\n       suite\n\n  fin'),
    ...[0, 1, 2, 3, 4, 5, 6, 7, 8].map((n) => `- a\n   - b\n      - c\n\n${' '.repeat(n)}suite\n${' '.repeat(n)}- d`), ...['12345678', '123456789', '1234567890', '0', '007'].map((n) => `${n}. x\n${n}) y`), ...[5, 6, 7].map((n) => `${'#'.repeat(n)} t`),
    ...[2030, 2047, 2048, 2049, 2060].flatMap((n) => [`[x](${'https://a.b/'.padEnd(n, 'c')}) z`, `${'https://a.b/'.padEnd(n, 'c')} z`]), ...[39, 40, 41].map((n) => `[x](${'tel:'.padEnd(n, '1')})`),
    ...[3, 4, 5].flatMap((n) => [`\`\`\`\`\na\n${'`'.repeat(n)}\nb\n\nc`, `   ${'~'.repeat(n)} js\n     a\n b\n${'~'.repeat(n)}`, `\`\`\`\na\n${'`'.repeat(n - 2)}`]), '``` a`b\nc', '~~~ a`b\nc', ...['* * *', '- - -', '**', '__', '--', '* *', '-*-', '___ '].flatMap((l) => [l, `a\n${l}`, `a\n\n${l}\nb`]),
    ...['\u00a0', '\u2003', '\u202f', '\u3000', '\u200b', 'ª', '×', 'À', '—', '。', '👍', '\ufe0f'].flatMap((c) => [`a${c}**b**${c}c`, `**${c}b** **c${c}** _${c}d_ _e${c}_`, `a${c}_b_${c}c`, `a${c}https://x.y${c}z`, `\`${c}a${c}\``, `- ${c}a${c}`]), 'a`b', 'a*b', '(`b', '(*b', '(_b', 'a\\`b`', '\\`\`b``', '****a****', '**a *b** c*', '*a **b* c**', '__a _b__ c_', '***a* b**', '***a** b*', '**a\nb', '*a\nb** c',
    '[[a](https://b.c) d](https://e.f)', '[![a](b)](https://c.d)', '![a](b', 'x ![a\nb', '[a](<https://b.c>)', '[a](<>)', '[a](  https://b.c  "t"  )', '[a](https://b.c "t" x)', '[a](https://b.c "t', '[a](https://b.c\n)', 'xhttps://a.b', 'HTTPS://A.B/C).', 'https://a.b/c*d', 'https://a.b/(c)).', 'https://a.b?!\u00bb',
  ];
  limites.push(...['subject=x', 'SUBJECT=x&body=y', 'body=', 'subject=x&', 'subjectx=1', 'body=a=b'].map((q) => `[x](mailto:a@b.c?${q})`));
  const lignes = ['- a', '* b', '+ c', '1. d', '3) e', 'f', '', '```', '~~~', '# g', '---', '**h', '> i', '| a | b |', '|---|---|', 'a | **b**', '|:-:|', '--- | ---:'];
  const listes = Array.from({ length: 2500 }, () => Array.from({ length: 2 + hasard(12) }, () => ' '.repeat(hasard(9)) + lignes[hasard(lignes.length)]).join('\n'));
  return [...limites, ...listes, ...CAS.map(([t]) => t), ...ADRESSES.map((a) => `[x](${a})`), ...Array.from(phrase, (_, i) => phrase.slice(0, i + 1)), ...tires];
}

/** Des adresses qui ne doivent jamais devenir un lien. */
const ADRESSES = [
  'javascript:alert(1)', 'JavaScript:alert(1)', ' javascript:alert(1)', 'java\tscript:alert(1)', 'java\u0000script:alert(1)', '\u0001javascript:alert(1)', 'javascript&colon;alert(1)', '&#106;avascript:alert(1)', '%6aavascript:alert(1)',
  'data:text/html,<script>alert(1)</script>', 'data:text/html;base64,PHNjcmlwdD4=', 'vbscript:msgbox(1)', 'file:///etc/passwd', 'blob:https://a.b/1', 'intent://x#Intent;end', 'app://x', 'ftp://a.b', 'http://exemple.org', '//exemple.org', '/interne', '#ancre', '?a=1',
  'https:exemple.org', 'https:/exemple.org', 'https://', 'https:///chemin', 'https://?x', 'https://banque.example@pirate.example', 'https://a:b@c.d', 'https://a%2eb', 'https:\\\\exemple.org', 'https://exemple.org\\@pirate.example', 'https://exemple.org/‮gnp.exe', 'https://exemple.org/​', 'https://exem­ple.org', 'https://exemple.org/"onmouseover="alert(1)', "https://exemple.org/'x", 'https://exemple.org/<b>', 'https://exemple.org/`x', '﻿https://exemple.org',
  'mailto:', 'mailto:a', 'mailto:@b', 'mailto:a@b@c', 'mailto:a@', 'mailto:?to=a@b', 'mailto:a@b?attach=/etc/passwd', 'mailto:a@b?subject=x&ATTACH=c', 'mailto:a@b?bcc=c@d', 'mailto:a@b?subject', 'mailto:a@b?', 'mailto:a@b?%61ttach=x', 'tel:', 'tel:*21*0600000000#', 'tel:%2A21', 'tel:+', 'tel:abc', `tel:${'1'.repeat(60)}`, `https://exemple.org/${'a'.repeat(3000)}`,
];

describe('« avec mise en forme » : ce qui est lu', () => {
  for (const [texte, attendu] of CAS) it(JSON.stringify(texte).slice(0, 70), () => expect(lu(texte)).toEqual(attendu));
});

describe('« avec mise en forme » : un texte pas encore fini', () => {
  it('le gras, l’italique, le code et le bloc ouverts s’appliquent déjà', () => {
    expect(lu('Voici **le rés')).toEqual(['paragraphe "Voici " G"le rés"']);
    expect(lu('Voici *le rés')).toEqual(['paragraphe "Voici " I"le rés"']);
    expect(lu('Tape `npm ins')).toEqual(['paragraphe "Tape " C"npm ins"']);
    expect(lu('```js\nlet a')).toEqual(['code "let a"']);
    expect(lu('```js\nlet a\n``')).toEqual(['code "let a"']);
  });
  it('un signe à moitié écrit attend la suite', () => {
    for (const t of ['Voici **', 'Voici *', 'Voici `', 'Voici\n`', 'Voici\n``', 'Voici\n-', 'Voici\n**', 'Voici ![sch', 'Voici ![sch](https://p.q']) expect(visible(t).trim(), t).toBe('Voici');
    expect(lu('Le **gras*')).toEqual(['paragraphe "Le " G"gras"']);
    expect(lu('Voir [le guide](https://exem')).toEqual(['paragraphe "Voir le guide"']);
  });
  it('ailleurs que sur la dernière ligne, un signe seul est du texte', () => {
    expect(lu('a **b\n\nc')).toEqual(['paragraphe "a **b"', 'paragraphe "c"']);
    expect(lu('l`été\nest là')).toEqual(['paragraphe "l`été\\nest là"']);
  });
  it('un tableau se dessine dès sa première ligne, sans montrer ses barres', () => {
    const t = 'Voici :\n\n| Série | Points |\n|:--|--:|\n| **A** | 12 |\n| B | 7 |';
    for (let i = t.indexOf('|') + 1; i <= t.length; i++) expect(visible(t.slice(0, i)), t.slice(0, i)).not.toMatch(/[|*]|--/);
    expect(lu('| Série | Poi')).toEqual(['tableau2 gg / "Série" | "Poi"']);
    expect(lu('| Série | Points |\n|:--|--')).toEqual(['tableau2 gg / "Série" | "Points"']);
    // Une ligne finie qui n'a qu'une barre au début reste du texte.
    expect(lu('|x| = 3')).toEqual(['paragraphe "|x| = 3"']);
  });
  it('lettre après lettre, ce qui est déjà écrit ne bouge plus', () => {
    const t = 'Bonjour, voici **le point** du *jour* :\n\n- `a` puis **b**\n- fin\n\n```js\nlet x = `y`;\n```\n\nMerci **à toi**.';
    let avant = '';
    for (let i = 1; i <= t.length; i++) {
      const v = visible(t.slice(0, i));
      // Aucun signe de mise en forme ne se montre, même un instant, et rien de lu ne disparaît.
      if (!t.slice(0, i).includes('```')) expect(v, t.slice(0, i)).not.toMatch(/[*`]/);
      expect(v.startsWith(avant.trimEnd()), `${JSON.stringify(avant)} → ${JSON.stringify(v)}`).toBe(true);
      avant = v;
    }
  });
});

describe('« avec mise en forme » : une différence dans un bloc de code', () => {
  const texteDe = (x: ReturnType<typeof lignesDuCode>[number]): string => (typeof x === 'string' ? x : x.e.map((e) => texteDe(e)).join(''));
  it('ce qui part et ce qui arrive ont chacun leur classe, et le texte ne change pas', () => {
    const code = '@@ -1,2 +1,3 @@\n const a = 1;\n- return a.b;\n+ if (!a) return 0;\n+ return a.b;';
    expect(lignesDuCode(code).map(texteDe).join('')).toBe(code);
    expect(lignesDuCode(code).filter((x) => typeof x !== 'string').map((x) => (x as { a: { class: string } }).a.class)).toEqual(['humalis-mef-retire', 'humalis-mef-ajoute', 'humalis-mef-ajoute']);
  });
  it('un autre code, ou une liste de tirets, reste d’un seul tenant', () => {
    for (const code of ['', 'const a = 1;\n+ 2', '- un\n- deux', 'total\n+ 1']) expect(lignesDuCode(code)).toEqual([code]);
  });
  it('une ligne piégée reste du texte', () => {
    expect(htmlMisEnForme('```diff\n+ <img src=x onerror=alert(1)>\n```')).toBe('<pre tabindex="0"><code><span class="humalis-mef-ajoute">+ &lt;img src=x onerror=alert(1)&gt;</span></code></pre>');
  });
});

describe('« avec mise en forme » : un tableau dans la page', () => {
  it('de vrais titres de colonne, les côtés, et le HTML d’une cellule reste du texte', () => {
    expect(htmlMisEnForme('| a | b |\n|---|:-:|\n| <b> |')).toBe('<div class="humalis-mef-tableau" tabindex="0"><table><thead><tr><th scope="col">a</th><th scope="col" class="humalis-mef-centre">b</th></tr></thead><tbody><tr><td>&lt;b&gt;</td><td class="humalis-mef-centre"></td></tr></tbody></table></div>');
  });
  it('un tableau de plus de 64 colonnes reste du texte', () => {
    const large = (n: number) => `${'|a'.repeat(n)}|\n${'|-'.repeat(n)}|\n`;
    expect(analyserMiseEnForme(large(64))[0]!.genre).toBe('tableau');
    expect(analyserMiseEnForme(large(65))[0]!.genre).toBe('paragraphe');
  });
});

describe('« avec mise en forme » : les attaques', () => {
  it('aucune adresse piégée ne devient un lien, et son texte se lit quand même', () => {
    for (const a of ADRESSES) {
      expect(adresseDeLien(a), JSON.stringify(a)).toBe('');
      for (const t of [`[x](${a})`, `[x](<${a}>)`, `a ${a} b`]) for (const l of liens(t)) expect(l, t).toMatch(/^https:\/\/[^/?#@%\\\s]+([/?#][^\s\\<>"'`]*)?$/);
    }
  });
  it('un lien trop long ou mal fini reste du texte', () => {
    expect(liens('[x](javascript:alert(1))')).toEqual([]);
    expect(visible('[x](javascript:alert(1))')).toBe('x');
    expect(liens('[x](https://a.b\njavascript:alert(1))')).toEqual(['https://a.b']);
  });
  it('le HTML reste du texte, au caractère près', () => {
    for (const t of ['<script>alert(1)</script>', '<img src=x onerror=alert(1)>', '&lt;b&gt; &amp; &#x3c;', '</p><style>']) expect(visible(t)).toBe(t);
  });
  it('un très long texte ou une imbrication très profonde prend un temps proportionnel', () => {
    const faire: [string, (n: number) => string][] = [
      ['étoiles', (n) => '*a '.repeat(n)], ['emphases mêlées', (n) => '**a *b _c __d '.repeat(n / 4)], ['longue suite', (n) => '*'.repeat(n) + 'a'], ['crochets', (n) => '['.repeat(n)], ['crochets fermés', (n) => '['.repeat(n) + ']'.repeat(n)],
      ['liens ouverts', (n) => '[a]('.repeat(n)], ['images', (n) => '![a'.repeat(n) + '](b)'.repeat(n)], ['titres de lien', (n) => '[](a "'.repeat(n)], ['accents', (n) => Array.from({ length: Math.floor(Math.sqrt(n)) }, (_, i) => `${'`'.repeat(i + 1)} `).join('')],
      ['adresses collées', (n) => 'https://'.repeat(n)], ['listes profondes', (n) => Array.from({ length: n / 20 }, (_, i) => `${' '.repeat(i % 400)}- x`).join('\n')], ['clôtures', (n) => '```\n'.repeat(n)], ['dièses', (n) => `# ${'#'.repeat(n)}a`], ['barres inversées', (n) => '\\'.repeat(n)], ['lignes', (n) => 'a\n'.repeat(n)], ['espaces', (n) => ' '.repeat(n)],
      ['barres', (n) => '|'.repeat(n)], ['lignes de barres', (n) => '|a|b\n'.repeat(n / 5)], ['tableau long', (n) => `${'|a'.repeat(60)}\n${'|-'.repeat(60)}\n${'|\n'.repeat(n)}`], ['tirets de tableau', (n) => `a|b\n${'-'.repeat(n)}|-x\n`],
    ];
    for (const [nom, f] of faire) {
      const duree = (n: number) => { const t = f(n); return Math.min(...[0, 1].map(() => { const d = performance.now(); analyserMiseEnForme(t); return performance.now() - d; })); };
      duree(20_000);
      const petit = duree(40_000), grand = duree(320_000);
      // Huit fois plus long : bien loin des soixante-quatre fois d'un temps au carré, sur une machine chargée aussi.
      expect(grand, `${nom} : ${petit.toFixed(1)} ms puis ${grand.toFixed(1)} ms`).toBeLessThan(Math.max(250, petit * 30));
    }
  }, 60_000);
  it('un tirage de 4 000 textes : jamais d’erreur, jamais un lien hors des trois sortes', () => {
    for (const t of corpus()) for (const l of liens(t)) expect(l, JSON.stringify(t)).toMatch(/^(https:\/\/|mailto:|tel:)/i);
  });
});

describe('« avec mise en forme » : la même réponse dans chaque langue', () => {
  const hexa = (t: string) => Array.from({ length: t.length }, (_, i) => t.charCodeAt(i).toString(16).padStart(4, '0')).join('');
  const ecrit = (m: BlocMisEnForme['morceaux'][number]) => `${m.gras ? 'G' : ''}${m.italique ? 'I' : ''}${m.code ? 'C' : ''}:${hexa(m.texte)}:${hexa(m.lien)}`;
  const textes = corpus();
  const attendu = textes.map((t) => analyserMiseEnForme(t).map((b) => [b.genre, b.retrait, b.nombre, b.numerote ? 1 : 0, hexa(b.code), ...b.morceaux.map((m) => ecrit(m)), ...(b.genre === 'tableau' ? [b.colonnes.join(','), ...b.rangees.map((r) => `/${r.map((c) => c.map(ecrit).join('+')).join(';')}`)] : [])].join(' ')).join('|'));
  const comparer = (nom: string, preparer: (dossier: string) => [string, string[]]) => {
    const dossier = mkdtempSync(join(tmpdir(), `humalis-mef-${nom}-`));
    try {
      writeFileSync(join(dossier, 'textes.txt'), textes.map(hexa).join('\n'));
      const [commande, args] = preparer(dossier);
      const r = spawnSync(commande, args, { cwd: dossier, encoding: 'utf8', timeout: 120_000, maxBuffer: 64 << 20 });
      const rendu = r.stdout.replace(/\r/g, '').split('\n').slice(0, textes.length);
      expect(r.status, r.stderr).toBe(0);
      for (const [i, t] of textes.entries()) expect(rendu[i], JSON.stringify(t)).toBe(attendu[i]);
    } finally { rmSync(dossier, { recursive: true, force: true }); }
  };
  const construire = (commande: string, args: string[], cwd: string, env: NodeJS.ProcessEnv = process.env) => {
    const r = spawnSync(commande, args, { cwd, encoding: 'utf8', timeout: 180_000, env });
    expect(r.status, r.stdout + r.stderr).toBe(0);
  };

  it.skipIf(spawnSync('swiftc', ['--version']).status !== 0)('Swift', () => comparer('swift', (d) => {
    writeFileSync(join(d, 'main.swift'), `import Foundation
${MISE_EN_FORME_SWIFT}
func ecrit(_ m: MorceauMisEnForme) -> String { "\\(m.gras ? "G" : "")\\(m.italique ? "I" : "")\\(m.code ? "C" : ""):\\(hexa(m.texte)):\\(hexa(m.lien))" }
func hexa(_ t: String) -> String { t.utf16.map { String(format: "%04x", $0) }.joined() }
for ligne in try! String(contentsOfFile: "textes.txt", encoding: .utf8).split(separator: "\\n", omittingEmptySubsequences: false) {
    let c = Array(ligne)
    let t = String(decoding: stride(from: 0, to: c.count, by: 4).map { UInt16(String(c[$0..<($0 + 4)]), radix: 16)! }, as: UTF16.self)
    print(MiseEnFormeHumalis.analyser(t).map { b in (["\\(b.genre)", "\\(b.retrait)", "\\(b.nombre)", b.numerote ? "1" : "0", hexa(b.code)] + b.morceaux.map(ecrit) + (b.genre == "tableau" ? [b.colonnes.joined(separator: ",")] + b.rangees.map { r in "/" + r.map { c in c.map(ecrit).joined(separator: "+") }.joined(separator: ";") } : [])).joined(separator: " ") }.joined(separator: "|"))
}
`);
    construire('swiftc', ['-swift-version', '6', '-module-cache-path', join(d, 'cache'), 'main.swift', '-o', 'essai'], d);
    return [join(d, 'essai'), []];
  }), 240_000);
  const jvm = outilsJvm();
  it.skipIf('raison' in jvm)('Kotlin', () => comparer('kotlin', (d) => {
    if ('raison' in jvm) return ['true', []];
    writeFileSync(join(d, 'Essai.kt'), `${MISE_EN_FORME_KT}
fun ecrit(m: MorceauMisEnForme) = (if (m.gras) "G" else "") + (if (m.italique) "I" else "") + (if (m.code) "C" else "") + ":" + hexa(m.texte) + ":" + hexa(m.lien)
fun hexa(t: String) = t.map { it.code.toString(16).padStart(4, '0') }.joinToString("")
fun main() {
    val sortie = StringBuilder()
    for (ligne in java.io.File("textes.txt").readText().split('\\n')) {
        val t = ligne.chunked(4).filter { it.isNotEmpty() }.map { it.toInt(16).toChar() }.joinToString("")
        sortie.append(MiseEnForme.analyser(t).joinToString("|") { b -> (listOf(b.genre, "\${b.retrait}", "\${b.nombre}", if (b.numerote) "1" else "0", hexa(b.code)) + b.morceaux.map { ecrit(it) } + (if (b.genre == "tableau") listOf(b.colonnes.joinToString(",")) + b.rangees.map { r -> "/" + r.joinToString(";") { c -> c.joinToString("+") { ecrit(it) } } } else emptyList())).joinToString(" ") }).append('\\n')
    }
    print(sortie)
}
`);
    construire(jvm.commande, [...jvm.options, '-cp', jvm.dependances.join(delimiter), '-d', 'essai.jar', 'Essai.kt'], d);
    return [jvm.java, ['-cp', ['essai.jar', ...jvm.dependances].join(delimiter), 'EssaiKt']];
  }), 240_000);
  const DOTNET = process.env.HUMALIS_DOTNET ?? 'dotnet';
  it.skipIf(!spawnSync(DOTNET, ['--list-sdks'], { encoding: 'utf8' }).stdout?.split('\n').some((l) => /^10\./.test(l)))('C#', () => comparer('cs', (d) => {
    writeFileSync(join(d, 'Essai.csproj'), '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><TargetFramework>net10.0</TargetFramework><OutputType>Exe</OutputType><Nullable>enable</Nullable></PropertyGroup></Project>');
    writeFileSync(join(d, 'Program.cs'), `using System;
using System.Collections.Generic;
using System.Linq;
static string Ecrit(MorceauMisEnForme m) => (m.Gras ? "G" : "") + (m.Italique ? "I" : "") + (m.Code ? "C" : "") + ":" + Hexa(m.Texte) + ":" + Hexa(m.Lien);
static string Hexa(string t) => string.Concat(t.Select(c => ((int)c).ToString("x4")));
var sortie = new System.Text.StringBuilder();
foreach (var ligne in System.IO.File.ReadAllText("textes.txt").Split('\\n'))
{
    var t = string.Concat(Enumerable.Range(0, ligne.Length / 4).Select(i => (char)Convert.ToInt32(ligne.Substring(i * 4, 4), 16)));
    sortie.Append(string.Join("|", MiseEnForme.Analyser(t).Select(b => string.Join(" ", new[] { b.Genre, b.Retrait.ToString(), b.Nombre.ToString(), b.Numerote ? "1" : "0", Hexa(b.Code) }.Concat(b.Morceaux.Select(Ecrit)).Concat(b.Genre == "tableau" ? new[] { string.Join(",", b.Colonnes) }.Concat(b.Rangees.Select(r => "/" + string.Join(";", r.Select(c => string.Join("+", c.Select(Ecrit)))))) : Array.Empty<string>()))))).Append('\\n');
}
Console.Write(sortie);
${MISE_EN_FORME_CS}`);
    construire(DOTNET, ['build', '-v', 'q', '-o', 'sortie', '-p:UseSharedCompilation=false'], d, { ...process.env, DOTNET_CLI_TELEMETRY_OPTOUT: '1', DOTNET_NOLOGO: '1' });
    return [DOTNET, [join('sortie', 'Essai.dll')]];
  }), 240_000);
});
