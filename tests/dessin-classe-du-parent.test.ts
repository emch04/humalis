/**
 * « bloc avec style "fiche" et style "seule" si correction » : la classe change aussi ce que montre un composant qui garde des données,
 * placé dans la fiche (« .fiche:not(.seule) .code »). Sa vue est à part : l'appel lui donne la condition, et ses données restent.
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';

const compteur = (nom: string, classe: string, dedans = '') => `composant "${nom}" :
    variable vus = 0
    bloc avec style "${classe}" :
        texte "Contenu de ${nom}"
${dedans}        bouton "Compter {vus}" avec nom "compter"
        quand l'utilisateur clique sur "compter" :
            changer vus par vus + 1
`;
const FICHE = (dedans: string) => `composant "Fiche" :
    parametre correction
    variable ouverte = faux
    bloc avec style "fiche" et style "seule" si correction :
${dedans}
    quand la page se charge :
        changer ouverte par vrai
`;
const PAGES = `page "accueil" en pleine fenetre dessinee pour 1440 par 900 :
    Fiche avec correction faux

page "correction" en pleine fenetre dessinee pour 1440 par 900 :
    Fiche avec correction vrai
`;
const CSS = '.fiche { display:flex; }\n.fiche:not(.seule) .carte .code { display:none; }\n.seule > :not(.carte) { display:none; }';

type Generer = (a: never, o: never) => { fichiers: Map<string, unknown> };
function produire(generer: unknown, source: string, css = CSS): Map<string, string> {
  const { application, diagnostics } = compiler(`utiliser style "./c.css"\n\n${source}`);
  expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  const { fichiers } = (generer as Generer)(application as never, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./c.css', css]]) } as never);
  return new Map([...fichiers].map(([c, t]) => [c, String(t)]));
}
const fichier = (f: Map<string, string>, quoi: RegExp) => [...f].filter(([c]) => quoi.test(c)).map(([, t]) => t).join('\n');
/** Les styles « caché » de la table : « display: none ». */
function caches(f: Map<string, string>): Set<string> {
  // Android range ses styles dans une liste ; Apple et Windows les nomment un par un.
  const liste = fichier(f, /StylesDessines\.kt$/).split('\n').filter((l) => /^ +"\{/.test(l));
  if (liste.length) return new Set(liste.flatMap((l, i) => (l.includes('\\"d\\":\\"none') ? [`s${i}`] : [])));
  return new Set([...[...f.values()].join('\n').matchAll(/\b(s\d+) = [^\n]*?(?:Lire|lire)\([^\n]*?\\?"d\\?":\\?"none\\?"/g)].map((m) => m[1]!));
}

const ESSAI = [FICHE('        Chiffres\n        bloc avec style "carte" :\n            Code'), compteur('Chiffres', 'chiffres'), compteur('Code', 'code'), PAGES].join('\n');

const CIBLES = [
  { nom: 'Apple', generer: genererProjetApple, ext: 'swift', recoit: /var duParent1: Bool = false/, donne: /ComposantCodeDessin\d+\(duParent1: correction\)/, choix: /\(duParent1 \? (.+?) : (.+?)\)+ *\{/ },
  { nom: 'Android', generer: genererProjetAndroid, ext: 'kt', recoit: /duParent1: Boolean = false/, donne: /CodeDessine\d+\(nav, .*duParent1 = vrai\(correction\)\)/, choix: /\(if \(duParent1\) (.+?) else (.+?)\)/ },
  { nom: 'Windows', generer: genererProjetWindows, ext: 'cs', recoit: /private readonly Func<bool> duParent1;/, donne: /CodeDessine\d+\(\(\) => V\.B\(correction\(\)\), placeDessin/, choix: /\(duParent1\(\) \? (.+?) : (.+?)\)/ },
] as const;

describe.each(CIBLES)('$nom : un composant à données suit la classe de son parent', ({ generer, ext, recoit, donne, choix }) => {
  const f = produire(generer, ESSAI);
  const de = (nom: string) => fichier(f, new RegExp(`${nom}Dessine?\\d+\\.${ext}$`));

  it('il reçoit la condition, et choisit entre montré et caché', () => {
    for (const [nom, vraiCache] of [['Code', false], ['Chiffres', true]] as const) {
      const code = de(nom), sans = caches(f);
      expect(code).toMatch(recoit);
      const lu = choix.exec(code)!;
      expect(lu, code).not.toBeNull();
      const cache = (style: string) => [...style.matchAll(/\bs\(?(\d+)/g)].some((m) => sans.has(`s${m[1]}`));
      expect([cache(lu[1]!), cache(lu[2]!)]).toEqual([vraiCache, !vraiCache]);
    }
  });

  it('la fiche la lui donne, et le rapport ne dit plus que la condition se perd', () => {
    expect(de('Fiche')).toMatch(donne);
    expect(fichier(f, /DESSIN|CSS-SUR/)).not.toContain('avec style … si … autour d’un composant');
  });

  it('dans un composant à données placé dans un autre, elle passe de l’un à l’autre', () => {
    const g = produire(generer, [FICHE('        Carte'), compteur('Carte', 'carte', '        Code\n'), compteur('Code', 'code'), PAGES].join('\n'));
    const carte = fichier(g, new RegExp(`CarteDessine?\\d+\\.${ext}$`));
    expect(carte).toMatch(recoit);
    expect(carte).toMatch(/CodeDessine?\d+\((nav, .*duParent1 = duParent1|duParent1: duParent1|\(\) => duParent1\(\))/);
    expect(fichier(g, new RegExp(`/?CodeDessine?\\d+\\.${ext}$|ComposantCodeDessin\\d+\\.${ext}$`))).toMatch(choix);
  });

  it('à travers un composant sans données qui reçoit la même valeur sous le même nom', () => {
    const g = produire(generer, [FICHE('        Enveloppe avec correction correction'), 'composant "Enveloppe" :\n    parametre correction\n    bloc avec style "carte" :\n        texte "Correction {correction}"\n        Code\n', compteur('Code', 'code'), PAGES].join('\n'));
    expect(fichier(g, new RegExp(`CodeDessine?\\d+\\.${ext}$`))).toMatch(choix);
  });

  it('un autre paramètre du même nom ne la remplace pas : elle n’est pas donnée, et le rapport le dit', () => {
    const g = produire(generer, [FICHE('        Enveloppe avec correction ouverte'), 'composant "Enveloppe" :\n    parametre correction\n    bloc avec style "carte" :\n        texte "Correction {correction}"\n        Code\n', compteur('Code', 'code'), PAGES].join('\n'));
    expect(fichier(g, new RegExp(`CodeDessine?\\d+\\.${ext}$`))).not.toContain('duParent');
    expect(fichier(g, /DESSIN|CSS-SUR/)).toContain('autour d’un composant');
  });

  it('dans une boucle, chaque ligne donne la sienne', () => {
    const g = produire(generer, ['page "accueil" en pleine fenetre dessinee pour 1440 par 900 :\n    variable lignes = ["a", "b"]\n    pour chaque ligne dans lignes :\n        bloc avec style "fiche" et style "seule" si ligne est egal a "a" :\n            bloc avec style "carte" :\n                Code\n', compteur('Code', 'code')].join('\n'));
    expect(fichier(g, new RegExp(`CodeDessine?\\d+\\.${ext}$`))).toMatch(choix);
    expect(fichier(g, new RegExp(`PageAccueil\\.${ext}$`))).toMatch(/CodeDessine?\d+\(.*ligne.*"a"/);
  });
});

it.skipIf(process.platform !== 'darwin' || spawnSync('swiftc', ['--version']).status !== 0)('le projet Apple se compile (Swift 6, Mac)', () => {
  const d = mkdtempSync(join(tmpdir(), 'humalis-parent-'));
  try {
    const sources: string[] = [];
    for (const [nom, texte] of produire(genererProjetApple, [FICHE('        Chiffres\n        Carte'), compteur('Chiffres', 'chiffres'), compteur('Carte', 'carte', '        Code\n'), compteur('Code', 'code'), PAGES].join('\n'))) {
      if (!/\/(Humalis|Pages|Composants)\/\w+\.swift$/.test(nom)) continue;
      const f = join(d, nom);
      mkdirSync(dirname(f), { recursive: true });
      writeFileSync(f, texte);
      sources.push(f);
    }
    const r = spawnSync('swiftc', ['-typecheck', '-swift-version', '6', '-module-cache-path', join(d, 'cache'), ...sources], { encoding: 'utf8', timeout: 300_000 });
    expect(r.status, r.stderr.split('\n').filter((l) => l.includes('error:')).join('\n')).toBe(0);
  } finally {
    rmSync(d, { recursive: true, force: true });
  }
}, 400_000);
