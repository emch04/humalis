/**
 * Une fonction qu'un seul système appelle (« sur macos : » autour de son bouton) ne se compile que pour lui : le code d'un paiement écrit
 * pour le Mac n'est pas dans l'application livrée pour l'iPhone, même si aucun bouton ne l'y appelle.
 */
const CIBLES = new Set(['os(macOS)', 'os(iOS)']);

export function sousLaMemeCible(code: string): string {
  const lignes = code.split('\n');
  // La cible de chaque ligne : celle du « #if » qui l'entoure, ou rien.
  const cible: (string | undefined)[] = [], pile: string[] = [];
  for (const l of lignes) {
    const t = l.trim();
    if (t.startsWith('#if ')) pile.push(t.slice(4));
    else if (t.startsWith('#else')) pile[pile.length - 1] = '';
    else if (t === '#endif') pile.pop();
    cible.push(pile.find((c) => CIBLES.has(c)));
  }
  const fonctions = lignes.flatMap((l, debut) => {
    const [, marge, nom] = /^(\s*)private func (\w+)\(/.exec(l) ?? [];
    if (nom === undefined || cible[debut]) return [];
    const fin = lignes.indexOf(`${marge}}`, debut);
    return fin < 0 ? [] : [{ nom, debut, fin, marge: marge! }];
  });
  const prises = new Map<(typeof fonctions)[number], string>();
  // Une fonction appelée seulement par une autre déjà prise la suit : on recommence tant que quelque chose change.
  for (let change = true; change;) {
    change = false;
    for (const f of fonctions) {
      if (prises.has(f)) continue;
      const appel = new RegExp(`\\b${f.nom}\\(`);
      const ou = lignes.flatMap((l, i) => (i < f.debut || i > f.fin) && appel.test(l) ? [cible[i]] : []);
      if (!ou.length || !ou[0] || ou.some((c) => c !== ou[0])) continue;
      prises.set(f, ou[0]);
      for (let i = f.debut; i <= f.fin; i++) cible[i] = ou[0];
      change = true;
    }
  }
  for (const [f, c] of [...prises].sort(([a], [b]) => b.debut - a.debut)) {
    lignes.splice(f.fin + 1, 0, `${f.marge}#endif`);
    lignes.splice(f.debut, 0, `${f.marge}#if ${c}`);
  }
  return lignes.join('\n');
}
