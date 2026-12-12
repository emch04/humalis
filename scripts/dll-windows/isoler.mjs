/**
 * Un moteur qui choisit ses noyaux selon le processeur compile certains fichiers pour AVX2, AVX-512, les entiers d'ARMv8.2…
 * Ces fichiers contiennent aussi des fonctions communes (en-têtes du moteur, libc++), compilées avec les mêmes
 * instructions. L'éditeur de liens ne garde qu'un exemplaire de chacune : si c'est celui d'AVX-512, tout le programme
 * l'appelle, et il s'arrête (« instruction illégale ») sur un PC qui ne l'a pas. Vu avec ONNX Runtime et un modèle
 * compressé. On donne donc à chaque jeu d'instructions ses propres exemplaires, en les renommant.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const MARQUE = '.jeu_';

/** Les objets de la construction et leurs options de processeur, lus dans build.ninja. */
export function jeuxParObjet(ninja) {
  const jeux = new Map();
  for (const m of ninja.matchAll(/^build ((?:\$.|[^\s:$])+\.obj?): \S*COMPILER\S* .*\n((?: {2}.*\n)+)/gm)) {
    const options = m[2].match(/(?<=\s)-m(?:arch=\S+|cpu=\S+|avx\S*|sse\S*|ssse3|fma|f16c|bmi\S*|aes|pclmul|amx\S*|popcnt)/g) ?? [];
    jeux.set(m[1].replace(/\$(.)/g, '$1'), [...new Set(options)].sort().join(' '));
  }
  return jeux;
}

/**
 * Ce qu'il faut renommer dans chaque objet d'un jeu d'instructions particulier. `definis` : pour chaque objet, ses
 * symboles publics [type, nom]. Les données modifiables (un singleton, sa garde) restent communes.
 */
export function renommages(jeux, definis) {
  const bases = [...new Set(jeux.values())].sort((a, b) => a.split(' ').filter(Boolean).length - b.split(' ').filter(Boolean).length || a.localeCompare(b));
  const base = bases[0] ?? '';
  const vus = new Map();
  for (const [objet, symboles] of definis) for (const [, nom] of symboles) vus.set(nom, (vus.get(nom) ?? new Set()).add(jeux.get(objet)));
  const faits = new Map();
  for (const [objet, symboles] of definis) {
    const jeu = jeux.get(objet);
    if (jeu === base) continue;
    const suffixe = MARQUE + createHash('sha256').update(jeu).digest('hex').slice(0, 8);
    const commun = (nom) => !nom.includes(MARQUE) && (vus.get(nom).size > 1 || /^_ZN?K?St/.test(nom));
    const code = new Set(symboles.filter(([type, nom]) => (type === 'T' || (type === 'R' && nom.startsWith('_ZTV'))) && commun(nom)).map(([, nom]) => nom));
    const liste = [...code, ...symboles.map(([, nom]) => nom).filter((nom) => nom.startsWith('.refptr.') && code.has(nom.slice(8)))];
    if (liste.length > 0) faits.set(objet, liste.sort().map((nom) => [nom, nom + suffixe]));
  }
  return faits;
}

/** Les symboles publics de chaque objet. */
function symbolesDe(llvm, dossier, objets) {
  const definis = new Map(objets.map((o) => [o, []]));
  for (let i = 0; i < objets.length; i += 100) {
    const sortie = execFileSync(join(llvm, 'bin', 'llvm-nm'), ['-A', '--defined-only', '--extern-only', ...objets.slice(i, i + 100)], { cwd: dossier, encoding: 'utf8', maxBuffer: 1e9, stdio: ['ignore', 'pipe', 'ignore'] });
    for (const m of sortie.matchAll(/^(.*?):\s*[0-9a-f]+ ([A-Za-z]) (\S+)$/gm)) definis.get(m[1])?.push([m[2], m[3]]);
  }
  return definis;
}

/**
 * Renomme dans les objets de `dossier` ; rend le nombre de symboles renommés (0 : plus rien n'est commun). Les objets
 * gardent leur date (sinon Ninja les recompile) ; les bibliothèques qui les contiennent sont effacées, pour être refaites.
 */
export function isoler(llvm, dossier) {
  const jeux = new Map([...jeuxParObjet(readFileSync(join(dossier, 'build.ninja'), 'utf8'))].filter(([o]) => existsSync(join(dossier, o))));
  const faits = renommages(jeux, symbolesDe(llvm, dossier, [...jeux.keys()]));
  const liste = join(dossier, 'isoler.txt');
  for (const [objet, noms] of faits) {
    writeFileSync(liste, noms.map(([a, b]) => `${a} ${b}`).join('\n'));
    execFileSync(join(llvm, 'bin', 'llvm-objcopy'), ['--preserve-dates', `--redefine-syms=${liste}`, objet], { cwd: dossier, stdio: 'inherit' });
  }
  rmSync(liste, { force: true });
  if (faits.size > 0) {
    for (const f of readdirSync(dossier, { recursive: true })) if (/(^|\/)lib[^/]+\.a$/.test(f)) rmSync(join(dossier, f));
  }
  return [...faits.values()].reduce((n, f) => n + f.length, 0);
}
