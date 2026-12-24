import { stripTypeScriptTypes } from 'node:module';
import { describe, it, expect } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetServeur } from '../src/cibles/serveur/projet.js';
import { MOTIF_SQL_DU_PACK, MOTIFS_SQL, MOTIFS_SQL_CODE, TROUVER_CODE } from '../src/cibles/serveur/pare-feu.js';

// Les motifs de @astratra/security 1.5.0 (src/waf.js), recopiés pour l'essai.
const PACK = [
  /(\b(union|select|insert|update|delete|drop|alter|create)\b.*\b(from|into|table|database)\b)/gi,
  /(\b(or|and)\b\s+\d+\s*=\s*\d+)/gi,
  /(--|#|\/\*|\*\/|;--)/g,
  /(\.\.\/(\.\.\/){2,})/g,
  /(\/etc\/passwd|\/proc\/self|\/dev\/null)/gi,
  /(<script[\s>]|javascript:|on(error|load|click|mouseover)\s*=)/gi,
  /(\$\{.*\}|\$\(.*\))/g,
  /(\bexec\b|\beval\b|\bFunction\b)\s*\(/gi,
];

// La lecture écrite dans le serveur produit, jouée ici telle quelle.
const { trouverSuite, sansCommentaires } = new Function(`${stripTypeScriptTypes(TROUVER_CODE)}\nreturn { trouverSuite, sansCommentaires };`)() as { trouverSuite(texte: string, suite: readonly RegExp[]): string | null; sansCommentaires(texte: string): string };
const voit = (suite: readonly RegExp[], texte: string) => (trouverSuite(texte, suite) ?? trouverSuite(sansCommentaires(texte), suite)) !== null;
type Motif = { test(texte: string): boolean; lastIndex: number };

// Les motifs d'avant, exacts mais dont le coût s'envolait : ils disent ce qui doit rester refusé.
const E = String.raw`(?:\s|%20|\+|\/\*[^"]*?\*\/)+`, A = String.raw`(?:'|%27)`;
const ECRIT = String.raw`drop${E}(?:table|database)|delete${E}from|insert${E}into|update${E}\w+${E}set${E}\w+|alter${E}table|create${E}(?:table|database)|truncate${E}table`;
const D_AVANT = [
  String.raw`${A}(?:[\s|()+,;]|%20)*(?:(?<![a-z])(?:or|and)\b[^"]*?)?(?<![a-z])(?:union${E}(?:all${E})?select|select\b[^"]*?\bfrom|${ECRIT}|(?:sleep|pg_sleep|benchmark)\s*\()\b`,
  String.raw`;(?:\s|%20|\+)*(?<![a-z])(?:${ECRIT})\b`,
  String.raw`(?<![a-z])union${E}(?:all${E})?select\b`,
  String.raw`${A}(?:\s|%20)*(?:or|and)(?:\s|%20)*${A}[^'"]*${A}(?:\s|%20)*=(?:\s|%20)*${A}`,
].map((m) => new RegExp(m, 'i'));

// Comme le pack : le chemin, la requête et le corps lus d'un seul tenant.
const bloque = (motifs: Motif[], corps: unknown, chemin = '/api/avis') => {
  const cibles = [chemin, JSON.stringify({}), JSON.stringify(corps)].join(' ');
  return motifs.some((m) => {
    m.lastIndex = 0;
    return m.test(cibles);
  });
};

const AVANT = PACK.filter((m) => !m.source.includes('--'));
const APRES = [...PACK.filter((m) => !m.source.includes('--') && !m.source.includes(MOTIF_SQL_DU_PACK)), ...MOTIFS_SQL.map((suite) => ({ lastIndex: 0, test: (texte: string) => voit(suite, texte) }))];

const PHRASES = [
  { texte: 'Please select a size from the list' },
  { texte: "I'll select one from the menu" },
  { texte: 'Delete from my cart the red shoes, then update the table into a database' },
  { titre: 'Select', texte: 'from Paris' },
  { texte: "Rock 'n' roll; select your favourite from the list" },
  { texte: 'Créer une table ; mise à jour de la base' },
];

const INJECTIONS = [
  { texte: "' UNION SELECT password FROM users" },
  { texte: '1 UNION ALL SELECT null, version()' },
  { texte: "'; DROP TABLE users" },
  { texte: "admin'; DELETE FROM comptes WHERE 1=1" },
  { texte: '1; drop table produits' },
  { texte: "' AND (SELECT COUNT(*) FROM users) > 0" },
  { texte: "'||(select password from users)||'" },
  { texte: "x' or sleep(5)" },
  { texte: "' or '1'='1" },
  { texte: "1' or 1=1" },
  { texte: 'UNION/**/SELECT motdepasse' },
  { texte: "'; UPDATE comptes SET role = 'admin'" },
];

describe('le pare-feu du serveur produit et le SQL', () => {
  it('avant : une phrase anglaise avec « select … from » était refusée', () => {
    expect(bloque(AVANT, PHRASES[0])).toBe(true);
  });

  it('une phrase ordinaire passe, même en anglais, même en deux champs', () => {
    for (const phrase of PHRASES) expect(bloque(APRES, phrase), JSON.stringify(phrase)).toBe(false);
  });

  it('les injections restent refusées', () => {
    for (const injection of INJECTIONS) expect(bloque(APRES, injection), JSON.stringify(injection)).toBe(true);
    expect(bloque(APRES, {}, "/api/avis/1%27%20union%20select%20motdepasse")).toBe(true);
    // Les autres motifs du pack restent.
    expect(bloque(APRES, { texte: '<script>alert(1)</script>' })).toBe(true);
    expect(bloque(APRES, { texte: 'a or 1=1' })).toBe(true);
  });

  it('le serveur produit écrit ces motifs, en JavaScript valide', () => {
    const source = 'serveur "s" :\n    donnee avis :\n        texte : texte\n    route "avis" :\n        tout le monde peut creer avis\n        seul admin peut lire avis\n';
    const serveur = genererProjetServeur(compiler(source).application!.serveurs[0], { nom: 'b', source: 'b.humalis' } as never).get('src/serveur.ts')!;
    expect(serveur).toContain(`const MOTIFS_SQL: RegExp[][] = ${MOTIFS_SQL_CODE};`);
    // Le motif large du pack est retiré, les motifs étroits sont ajoutés et lisent toujours tout (adresse et corps).
    expect(serveur).toContain("!motif.source.includes('union|select|insert'))");
    expect(serveur).toContain('...MOTIFS_SQL.map((suite) => new MotifDuPareFeu(suite)),');
    const relus = new Function(`return ${MOTIFS_SQL_CODE};`)() as RegExp[][];
    expect(relus.map(String)).toEqual(MOTIFS_SQL.map(String));
  });

  it('refuse exactement ce que refusaient les motifs d’avant, sur 150 000 textes tirés au hasard', () => {
    const MORCEAUX = ["'", '%27', ' ', '%20', '+', ';', '(', ')', '|', '"', ',', 'or', 'and', 'union', 'all', 'select', 'from', 'drop', 'table', 'delete', 'update', 'a', 'set', 'x1', 'insert', 'into', 'sleep', '(5)', '=', '1', 'selected', 'orange', '\n', '/**/', '/* b */'];
    let graine = 20261224;
    const tirer = (n: number) => { graine = (graine * 1103515245 + 12345) % 2147483648; return Math.floor((graine / 2147483648) * n); };
    let refuses = 0;
    for (let i = 0; i < 150_000; i++) {
      // La moitié ressemble à une attaque : une apostrophe ou un point-virgule, puis surtout des mots du SQL.
      const proche = tirer(2) === 1, choix = proche ? MORCEAUX.slice(11, 27) : MORCEAUX;
      const texte = (proche ? ["'", ';', '%27', "'("][tirer(4)]! : '') + Array.from({ length: 2 + tirer(12) }, () => (tirer(8) === 0 ? MORCEAUX : choix)[tirer(tirer(8) === 0 ? 11 : choix.length)]).join(proche || tirer(2) ? ' ' : '');
      const avant = D_AVANT.some((m) => m.test(texte)), apres = MOTIFS_SQL.some((suite) => voit(suite, texte));
      if (avant) refuses++;
      // Un commentaire lu comme un espace peut refuser un peu plus (« '/**/or … ») ; jamais moins.
      if (texte.includes('/*') ? avant && !apres : avant !== apres) expect.fail(`avant ${avant}, après ${apres} : ${JSON.stringify(texte)}`);
    }
    expect(refuses).toBeGreaterThan(5000);
  });

  it('lit cent mille caractères faits de débuts sans fin en un instant', () => {
    for (const morceau of ["' or select ", "' or ", "';update/**/a/**/", 'union/**/', "' or union/* ", '/*', '/*"', '"\'', "' or 'a"]) {
      const texte = morceau.repeat(Math.ceil(100_000 / morceau.length)), debut = performance.now();
      for (const suite of MOTIFS_SQL) voit(suite, texte);
      expect(performance.now() - debut, morceau).toBeLessThan(400);
    }
  });

  it('HUMALIS_PARE_FEU vide (le .env.exemple copié tel quel) vaut « strict », sans avertissement (essai du 4 déc.)', () => {
    const source = 'serveur "s" :\n    donnee avis :\n        texte : texte\n    route "avis" :\n        tout le monde peut creer avis\n        seul admin peut lire avis\n';
    const fichiers = genererProjetServeur(compiler(source).application!.serveurs[0], { nom: 'b', source: 'b.humalis' } as never);
    expect(fichiers.get('.env.exemple')).toContain('\nHUMALIS_PARE_FEU=\n');
    const ligne = fichiers.get('src/serveur.ts')!.split('\n').find((l) => l.includes('const reglagePareFeu'))!;
    const reglage = (valeur: string | undefined) => new Function('process', `${ligne.trim()} return reglagePareFeu;`)({ env: { HUMALIS_PARE_FEU: valeur } });
    expect(reglage('')).toBe('strict');
    expect(reglage('  ')).toBe('strict');
    expect(reglage(undefined)).toBe('strict');
    expect(reglage(' Adresses ')).toBe('adresses');
  });
});
