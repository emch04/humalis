/** Minuscules, sans accents : « Inférieure » devient « inferieure ». */
export function normaliser(mot: string): string {
  // Sans accent, rien à décomposer : la lecture d'une grande application passe ici des millions de fois.
  if (!/[^\x00-\x7f]/.test(mot)) return mot.toLowerCase();
  return mot
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
}
