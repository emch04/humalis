/**
 * Les vues identiques d'un composant dessiné, réunies (Android et Windows).
 *
 * Un composant qui garde des données se dessine à l'endroit de chaque appel : sa vue reçoit son nom avant que son code existe.
 * Un menu présent sur quarante pages donnait donc quarante copies du même code. Une fois tout écrit, les copies se comparent :
 * une seule reste, et chaque appel la nomme.
 */

/** Les états de survol et les largeurs mesurées d'une vue, numérotés depuis 1 : leur compteur court sur toute l'application. */
export function etatsNumerotes(code: string): string {
  const numeros = new Map([...new Set([...code.matchAll(/\b((?:etat|largeur)\d+) (?:=>|->)/g)].map((m) => m[1]!))].map((nom, i) => [nom, `${nom.replace(/\d+$/, '')}_${i + 1}`] as const));
  return numeros.size === 0 ? code : code.replace(/(?<![.\w])(?:etat|largeur)\d+\b/g, (nom) => numeros.get(nom) ?? nom);
}

/** « ComposantMenuDessine12Corps » nomme la vue « ComposantMenuDessine12 ». */
const VUE = /\bComposant\w*Dessine\d+/g;

/** Réunit les vues identiques parmi « vues » (nom de la vue → chemin de son fichier), et corrige leurs noms dans tous les fichiers. */
export function partagerLesDessins(fichiers: Map<string, string | Uint8Array>, vues: ReadonlyMap<string, string>): void {
  const textes = new Map<string, string>();
  for (const [nom, chemin] of vues) {
    const code = fichiers.get(chemin);
    if (typeof code === 'string') textes.set(nom, etatsNumerotes(code));
  }
  const garde = new Map<string, string>();
  const derniere = (nom: string): string => { let n = nom; while (garde.has(n)) n = garde.get(n)!; return n; };
  const nommer = (code: string): string => code.replace(VUE, derniere);
  // Deux menus qui contiennent chacun leur copie d'un même profil deviennent identiques une fois le profil réuni : on recommence.
  for (let avant = -1; avant !== garde.size; ) {
    avant = garde.size;
    const vus = new Map<string, string>();
    for (const [nom, code] of textes) {
      const cle = `${nom.replace(/\d+$/, '')}\n${code.replace(VUE, (n) => (n === nom ? '@' : n))}`;
      const premiere = vus.get(cle);
      if (premiere === undefined) vus.set(cle, nom);
      else garde.set(nom, premiere);
    }
    for (const nom of garde.keys()) textes.delete(nom);
    if (garde.size !== avant) for (const [nom, code] of textes) textes.set(nom, nommer(code));
  }
  for (const nom of garde.keys()) fichiers.delete(vues.get(nom)!);
  for (const [nom, code] of textes) fichiers.set(vues.get(nom)!, code);
  if (garde.size === 0) return;
  const reunis = new Set(vues.values());
  for (const [chemin, code] of fichiers) if (typeof code === 'string' && !reunis.has(chemin) && code.includes('Dessine')) fichiers.set(chemin, nommer(code));
}
