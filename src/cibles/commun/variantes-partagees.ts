/**
 * Un composant dessiné s'écrit une fois par endroit où il se pose : son CSS y donne d'autres styles. Bien souvent, seuls les numéros des
 * styles changent. Ces copies-là n'en font plus qu'une, qui reçoit le numéro de sa variante et lit ses styles dans un « jeu » : la liste
 * du style de chaque variante, à cette place. Une copie dont la structure change reste à part.
 *
 * Travaille sur le code produit, quand tout est écrit : « StylesDessines.s12 » y nomme encore chaque style.
 */
export interface EcritureDesVariantes {
  /** Les fichiers des composants, et eux seuls : le nom du composant dans le premier groupe. */
  fichier: RegExp;
  /** Le nom d'une copie, partout où il est cité (sans indicateur « g »). */
  nom: RegExp;
  /** La déclaration de la copie, avec sa variante en premier paramètre ; rien si sa forme n'est pas connue. */
  declarer: (code: string, nom: string) => string | undefined;
  /** Ce qui précède le nom quand il se déclare, et ne s'appelle pas. */
  declaration: RegExp;
  /** Le premier argument d'un appel. */
  argument: (valeur: string) => string;
  /** La variante à donner quand elle dépend de celle de l'appelant. */
  selon: (variantes: number[]) => string;
}

export interface VariantesPartagees { fichiers: Map<string, string>; retires: string[]; jeux: string[][] }

type Trou = { genre: 'style' | 'composant' | 'local'; texte: string };
interface Copie { chemin: string; nom: string; morceaux: string[]; trous: Trou[] }

export function partagerLesVariantes(fichiers: ReadonlyMap<string, string>, ecriture: EcritureDesVariantes): VariantesPartagees {
  const jetons = new RegExp(`\\bStylesDessines\\.[sv]\\d+\\b|\\b(?:${ecriture.nom.source})\\b|\\b(?:etat_?|largeur|anime)\\d+\\b`, 'g');
  const decouper = (chemin: string, nom: string, code: string): Copie => {
    const morceaux: string[] = [], trous: Trou[] = [];
    let fin = 0;
    for (const m of code.matchAll(jetons)) {
      morceaux.push(code.slice(fin, m.index));
      trous.push({ genre: m[0].startsWith('StylesDessines.') ? 'style' : /^(?:etat_?|largeur|anime)\d+$/.test(m[0]) ? 'local' : 'composant', texte: m[0] });
      fin = m.index + m[0].length;
    }
    morceaux.push(code.slice(fin));
    return { chemin, nom, morceaux, trous };
  };

  const copies = new Map<string, Copie>();
  for (const [chemin, code] of fichiers) {
    const nom = ecriture.fichier.exec(chemin)?.[1];
    if (nom !== undefined && ecriture.declarer(code, nom) !== undefined) copies.set(nom, decouper(chemin, nom, code));
  }
  // Un nom cité autrement que par un appel (un type, une chaîne) garde sa copie : on ne saurait pas où écrire la variante.
  const cite = new RegExp(`\\b(${ecriture.nom.source})\\b(?!\\()`, 'g');
  for (const [chemin, code] of fichiers) for (const m of code.matchAll(cite)) if (ecriture.fichier.exec(chemin)?.[1] !== m[1]) copies.delete(m[1]!);

  // Deux copies se valent quand leur texte se vaut, et que les composants qu'elles posent se valent aussi : on recommence jusqu'à l'équilibre.
  let chef = new Map([...copies.keys()].map((n) => [n, n]));
  const empreinte = (c: Copie): string => {
    const locaux = new Map<string, number>();
    const trous = c.trous.map((t) => {
      if (t.genre === 'style') return 's';
      if (t.genre === 'composant') return t.texte === c.nom ? 'soi' : chef.get(t.texte) ?? t.texte;
      if (!locaux.has(t.texte)) locaux.set(t.texte, locaux.size);
      return `l${locaux.get(t.texte)}`;
    });
    return JSON.stringify([c.nom.replace(/\d+$/, ''), c.morceaux, trous]);
  };
  for (;;) {
    const parEmpreinte = new Map<string, string>(), neuf = new Map<string, string>();
    for (const c of copies.values()) {
      const e = empreinte(c);
      if (!parEmpreinte.has(e)) parEmpreinte.set(e, c.nom);
      neuf.set(c.nom, parEmpreinte.get(e)!);
    }
    const stable = [...neuf].every(([n, c]) => chef.get(n) === c);
    chef = neuf;
    if (stable) break;
  }
  const groupes = new Map<string, Copie[]>();
  for (const [nom, c] of chef) { const g = groupes.get(c); if (g) g.push(copies.get(nom)!); else groupes.set(c, [copies.get(nom)!]); }
  const variante = new Map<string, { chef: string; rang: number }>();
  for (const [c, g] of groupes) if (g.length > 1) g.forEach((x, rang) => variante.set(x.nom, { chef: c, rang }));

  const jeux: string[][] = [], numeros = new Map<string, number>();
  const jeu = (refs: string[]): number => {
    const cle = refs.join(' ');
    let n = numeros.get(cle);
    if (n === undefined) { numeros.set(cle, (n = jeux.length)); jeux.push(refs); }
    return n;
  };
  const sortie = new Map<string, string>(), retires: string[] = [];
  /** Un appel : le nom du chef, puis la variante devant les autres arguments. */
  const appel = (nom: string, valeur: string, suite: string): string => {
    if (!suite.startsWith('(')) throw new Error(`« ${nom} » n'est pas appelé.`);
    return `${nom}(${ecriture.argument(valeur)}${/^\(\s*\)/.test(suite) ? '' : ', '}`;
  };
  const ecrire = (membres: Copie[]): string => {
    const [premier] = membres as [Copie, ...Copie[]];
    const code: string[] = [premier.morceaux[0]!];
    premier.trous.forEach((t, i) => {
      let suite = premier.morceaux[i + 1]!;
      const cites = membres.map((m) => m.trous[i]!.texte);
      if (t.genre === 'style') code.push(cites.every((c) => c === cites[0]) ? t.texte : `StylesDessines.j(${jeu(cites.map((c) => c.slice('StylesDessines.'.length)))}, variante)`);
      else if (t.genre === 'composant' && variante.has(t.texte) && suite.startsWith('(') && !ecriture.declaration.test(code.at(-1)!)) {
        const rangs = cites.map((c) => variante.get(c)!.rang);
        code.push(appel(variante.get(t.texte)!.chef, rangs.every((r) => r === rangs[0]) ? String(rangs[0]) : ecriture.selon(rangs), suite));
        suite = suite.slice(1);
      } else code.push(t.texte);
      code.push(suite);
    });
    return code.join('');
  };
  for (const [c, g] of groupes) {
    if (g.length < 2) continue;
    sortie.set(g[0]!.chemin, ecriture.declarer(ecrire(g), c)!);
    for (const x of g.slice(1)) retires.push(x.chemin);
  }
  if (!variante.size) return { fichiers: sortie, retires, jeux };
  const partis = new Set(retires);
  for (const [chemin, code] of fichiers) {
    if (sortie.has(chemin) || partis.has(chemin) || !ecriture.nom.test(code)) continue;
    const neuf = ecrire([decouper(chemin, ecriture.fichier.exec(chemin)?.[1] ?? '', code)]);
    if (neuf !== code) sortie.set(chemin, neuf);
  }
  return { fichiers: sortie, retires, jeux };
}
