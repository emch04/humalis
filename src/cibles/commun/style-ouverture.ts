/**
 * « .humalis-ouverture { background: #e1262d; } » : la couleur de l'ouverture, écrite dans la feuille de style du projet
 * comme pour le site. Les applications la donnent aussi à l'écran que le système montre avant elles. « display: none »
 * retire l'ouverture (dans une feuille « sur macos », « sur site »…).
 */
export interface StyleOuverture { clair?: string; sombre?: string; cachee: boolean }

export function styleOuverture(feuilles: string[]): StyleOuverture {
  const style: StyleOuverture = { cachee: false };
  for (const feuille of feuilles) {
    const css = feuille.replace(/\/\*[\s\S]*?\*\//g, '');
    const regle = /(^|[{};])\s*\.humalis-ouverture\s*\{([^{}]*)\}/g;
    for (let m = regle.exec(css); m; m = regle.exec(css)) {
      regle.lastIndex -= 1;
      const dans = mediaAutour(css, m.index + m[1]!.length);
      const sombre = /prefers-color-scheme\s*:\s*dark/.test(dans);
      // Une règle d'une autre condition (une largeur, l'impression) ne dit rien du lancement.
      if (dans && !sombre) continue;
      const couleur = /(?:^|;)\s*background(?:-color)?\s*:\s*#([0-9a-f]{6}|[0-9a-f]{3})\s*(?:!important\s*)?(?:;|$)/i.exec(m[2]!)?.[1];
      if (couleur) style[sombre ? 'sombre' : 'clair'] = `#${(couleur.length === 3 ? [...couleur].map((c) => c + c).join('') : couleur).toLowerCase()}`;
      const affichage = /(?:^|;)\s*display\s*:\s*([a-z-]+)/i.exec(m[2]!)?.[1];
      if (affichage && !sombre) style.cachee = affichage === 'none';
    }
  }
  return style;
}

/** L'« @… » qui entoure cette place, ou rien. */
function mediaAutour(css: string, place: number): string {
  const ouverts: number[] = [];
  for (let i = 0; i < place; i++) {
    if (css[i] === '{') ouverts.push(i);
    else if (css[i] === '}') ouverts.pop();
  }
  const o = ouverts[0];
  if (o === undefined) return '';
  return css.slice(Math.max(css.lastIndexOf('}', o), css.lastIndexOf(';', o)) + 1, o).trim();
}
