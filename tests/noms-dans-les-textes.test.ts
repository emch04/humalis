import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { sansTextes } from '../src/cibles/commun/sans-textes.js';
import { NOMS_IMPORTES } from '../src/cibles/moteur/page.js';

/**
 * Un mot d'un texte n'est pas un outil du moteur. « noter t.n », ou un texte qui finit par « scene. », faisait importer
 * un outil nommé t ou scene : absent du projet, la page ne démarrait pas (« does not provide an export named 't' »).
 */
const fichiers = (source: string) => {
  const r = compiler(source);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return genererProjetMoteur(r.application!, { nom: 'essai', source: 'essai.humalis' }) as Map<string, string>;
};
/** Chaque nom importé d'un module du projet existe dans ce module. */
const introuvables = (projet: Map<string, string>) => {
  const manques: string[] = [];
  for (const [chemin, code] of projet) {
    if (!/^src\/.*\.js$/.test(chemin)) continue;
    for (const [, noms, de] of code.matchAll(/^import \{ ([^}]+) \} from '(\.[^']+)';$/gm)) {
      const cible = new URL(de!, 'http://x/' + chemin).pathname.slice(1);
      const module = projet.get(cible);
      for (const nom of noms!.split(', ').map((n) => n.split(' as ')[0]!)) {
        if (module === undefined || !new RegExp(`(export (async )?(function\\*?|const|let|class) ${nom.replace('$', '\\$')}\\b)|(export \\{[^}]*(?<![\\w$])${nom.replace('$', '\\$')}(?![\\w$])[^}]*\\})`).test(module)) manques.push(`${chemin} : ${nom} de ${cible}`);
      }
    }
  }
  return manques;
};

describe('un mot dans un texte', () => {
  it('« noter t.n » n’importe rien de plus', () => {
    expect(introuvables(fichiers(`page "accueil" :
    titre "Taches"
    variable taches = [fiche avec n 1]
    bouton "Voir"
    quand l'utilisateur clique sur "Voir" :
        pour chaque t dans taches :
            noter t.n
`))).toEqual([]);
  });

  it('aucun nom d’outil, écrit dans un texte, n’est pris pour l’outil', () => {
    const phrases = NOMS_IMPORTES().filter((n) => /^[a-z]+$/i.test(n)).map((n) => `    texte "Un mot : ${n}. Puis ${n}, et (${n}) ; {compte} ${n}."\n    texte "L'${n}."`);
    expect(phrases.length).toBeGreaterThan(50);
    expect(introuvables(fichiers(`page "accueil" :\n    titre "Mots"\n    variable compte = 0\n${phrases.join('\n')}\n`))).toEqual([]);
  });
});

describe('le code sans ses textes', () => {
  it('retire les textes, les commentaires et les expressions régulières, garde le code des trous', () => {
    expect(sansTextes("a('l\\'utilisateur. t(x)', \"langue.\", b)")).toBe("a('', \"\", b)");
    expect(sansTextes('`mot t. ${x.map((y) => `${y.z} fin.`)} langue.` + c')).toBe('`${x.map((y) => `${y.z}`)}` + c');
    expect(sansTextes('a = { b: 1 } // langue.\nc /* t. */ d')).toBe('a = { b: 1 } \nc   d');
    expect(sansTextes("x = y / 2 / z; s.replace(/['/]t\\//g, '') ; return /'/.test(a)")).toBe("x = y / 2 / z; s.replace(/ /g, '') ; return / /.test(a)");
    expect(sansTextes('`${{ a: { b: 1 } }.a}` + f(1)')).toBe('`${{ a: { b: 1 } }.a}` + f(1)');
  });
  it('rend tel quel un code qui ne finit pas', () => {
    for (const c of ["a('ouvert", '`ouvert ${a', 'a = /ouvert', 'b /* ouvert']) expect(sansTextes(c)).toBe(c);
  });
});
