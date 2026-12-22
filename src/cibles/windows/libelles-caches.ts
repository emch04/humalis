/**
 * Un style qui cache le libellé d'un champ (« .recherche .humalis-champ { font-size: 0 } ») : ce qui entoure le champ, une
 * liste de classes par bloc, du plus lointain au plus proche. Le libellé reste le nom que lit le Narrateur.
 */
export function libellesCaches(css: string): string[][][] {
  const caches: string[][][] = [];
  for (const m of css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!/(^|;)\s*(font-size\s*:\s*0(px)?|display\s*:\s*none|visibility\s*:\s*hidden|opacity\s*:\s*0|clip(-path)?\s*:[^;]*(rect|inset)\([^;]*)\s*(!important\s*)?(;|$)/.test(m[2]!.trim())) continue;
    for (const selecteur of m[1]!.split(',')) {
      const lu = /^(.*?)\s*(?:\.humalis-champ|label)(\s*>?\s*span(?::first-child)?)?$/s.exec(selecteur.trim());
      // Tout le champ caché (« display: none ») n'est pas un libellé caché.
      if (!lu || (!lu[2] && !/font-size/.test(m[2]!))) continue;
      const autour = lu[1]!.split(/[\s>]+/).filter(Boolean);
      if (autour.every((a) => /^(\.[\w-]+)+$/.test(a))) caches.push(autour.map((a) => a.slice(1).split('.')));
    }
  }
  return caches;
}

/** Vrai si un champ posé dans ces blocs (leurs classes, du plus lointain au plus proche) a son libellé caché. */
export function libelleEstCache(caches: string[][][], blocs: string[][]): boolean {
  return caches.some((autour) => {
    let i = 0;
    for (const classes of blocs) if (i < autour.length && autour[i]!.every((c) => classes.includes(c))) i++;
    return i === autour.length;
  });
}
