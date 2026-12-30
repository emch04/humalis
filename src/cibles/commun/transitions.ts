/** Une même propriété CSS peut piloter plusieurs valeurs du dessin. */
const champs = new Map(Object.entries({
  transform: 'ec tx ty ro2 mt', scale: 'ec', translate: 'tx ty', rotate: 'ro2', opacity: 'op',
  color: 'c', background: 'fo', 'background-color': 'fo', 'box-shadow': 'om', 'border-radius': 'ar',
  border: 'bd', 'border-color': 'bd', 'border-width': 'bd', 'font-size': 't', 'font-weight': 'g',
  'letter-spacing': 'tr', 'line-height': 'li', padding: 'pa pm', margin: 'ma', width: 'la', height: 'ha',
  'min-width': 'lm', 'min-height': 'hm', 'max-width': 'lM', 'max-height': 'hM', left: 'le',
  top: 'to', right: 'ri', bottom: 'bo', gap: 'gl gc', 'row-gap': 'gl', 'column-gap': 'gc',
  'backdrop-filter': 'bl', 'flex-grow': 'fg', 'flex-shrink': 'fs', 'flex-basis': 'fb',
}));
const tous = [...new Set([...champs.values()].flatMap(v => v.split(' ')))];
const temps = (m: string) => /^-?(?:\d*\.)?\d+m?s$/.test(m) ? parseFloat(m) / (m.endsWith('ms') ? 1000 : 1) : undefined;

export class Transitions {
  private noms = ['all'];
  private durees = [0];
  private delais = [0];
  private courbes = ['ease'];

  lire(p: string, valeurs: string[][]): void {
    const parties = valeurs.map(mots => {
      const t = mots.map(temps).filter((x): x is number => x !== undefined && Number.isFinite(x));
      const courbe = mots.find(m => /^(linear|ease(-in|-out|-in-out)?|cubic-bezier\(.*\))$/.test(m));
      const nom = mots.find(m => m !== courbe && temps(m) === undefined && m !== 'normal');
      return { nom: nom ?? 'all', d: t[0] ?? 0, r: t[1] ?? 0, c: courbe ?? 'ease' };
    });
    if (p === 'transition' || p === 'transition-property') this.noms = parties.map(x => x.nom);
    if (p === 'transition' || p === 'transition-duration') this.durees = parties.map(x => Math.max(0, x.d));
    if (p === 'transition' || p === 'transition-delay') this.delais = parties.map(x => p === 'transition' ? x.r : x.d);
    if (p === 'transition' || p === 'transition-timing-function') this.courbes = parties.map(x => x.c);
  }

  resultat(courbes: Record<string, number[]>): Record<string, number[]> | undefined {
    const r: Record<string, number[]> = {};
    this.noms.forEach((nom, i) => {
      const d = this.durees[i % this.durees.length]!, retard = this.delais[i % this.delais.length]!;
      const c = this.courbes[i % this.courbes.length]!;
      const points = courbes[c] ?? c.slice(13, -1).split(',').map(Number);
      const valide = points.length === 4 && points.every(Number.isFinite) && [points[0]!, points[2]!].every(x => x >= 0 && x <= 1);
      for (const cle of nom === 'all' ? tous : champs.get(nom)?.split(' ') ?? []) {
        if (d + retard > 0) r[cle] = [d, retard, ...(valide ? points : courbes.ease!)];
        else delete r[cle];
      }
    });
    return Object.keys(r).length ? r : undefined;
  }
}
