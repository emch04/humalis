import type { FonctionRI } from '../../ri/types.js';

export function parametresNoyau(fonction: FonctionRI) {
  let suivant = 0;
  return fonction.parametres.map((p) => ({
    nom: p.nom,
    tampon: p.type.genre === 'liste' ? `humalisEntree${suivant++}` : undefined,
  }));
}

/** Le résultat absent déclenche le corps Humalis, dans la fonction qui a reçu les paramètres. */
export function appelNoyauNatifJs(fonction: FonctionRI, nom: (s: string) => string): string[] {
  const contenu = fonction.calculNatif?.web?.contenu;
  if (contenu === undefined) return [];
  const parametres = parametresNoyau(fonction);
  const arguments_ = parametres.map((p) => nom(p.nom)).join(', ');
  const listes = parametres.map((p, i) => p.tampon ? i : -1).filter((i) => i >= 0);
  const liste = fonction.retour.genre === 'liste';
  const entier = fonction.retour.genre === 'nombre' && fonction.retour.entier;
  const entiers = fonction.retour.genre === 'liste' && fonction.retour.de.genre === 'nombre' && fonction.retour.de.entier;
  return [
    `const $sortieCarte = await noyauNatifHumalis(${JSON.stringify(contenu)}, [${arguments_}], ${JSON.stringify(listes)}, ${liste});`,
    `if ($sortieCarte !== undefined${entier ? ' && Number.isSafeInteger($sortieCarte)' : entiers ? ' && $sortieCarte.every(Number.isSafeInteger)' : ''}) return $sortieCarte;`,
  ];
}
