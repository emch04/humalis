/** Les formes canoniques enregistrées et transportées en JSON. */
export function estDecimalJson(valeur: unknown): valeur is string {
  if (typeof valeur !== 'string' || valeur.length > 31) return false;
  const lu = /^(-?)(0|[1-9][0-9]*)(?:[.]([0-9]*[1-9]))?$/.exec(valeur);
  if (!lu || lu[0] !== valeur || valeur === '-0') return false;
  const fraction = lu[3] ?? '';
  return fraction.length <= 28 && (lu[2] + fraction).replace(/^0+/, '').length <= 28;
}

export function estOctetsJson(valeur: unknown): valeur is number[] {
  return Array.isArray(valeur) && valeur.every((nombre) => Number.isInteger(nombre) && nombre >= 0 && nombre <= 255);
}
