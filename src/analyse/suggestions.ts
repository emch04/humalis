import { noterRapprochement } from './corrections.js';
/** Compare deux noms sans tenir compte de la casse ni des accents. */
const normaliserNom = (nom: string): string => nom.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/**
 * Distance d'édition : insertion, suppression, remplacement d'un caractère, ou échange de deux voisins.
 * `plafond` : au-delà, la distance exacte n'intéresse pas, et `plafond + 1` est rendu sans calcul quand les longueurs
 * diffèrent déjà de plus (la distance ne peut pas être plus petite que cet écart). Sans lui, un mot inconnu de quelques
 * centaines de milliers de lettres était comparé lettre à lettre à chaque nom connu : des dizaines de secondes de
 * compilation et un éditeur bloqué à chaque frappe (revue de sécurité 4.0.0, R400-Z6-3).
 */
export function distanceEdition(a: string, b: string, plafond = Infinity): number {
  const gauche = normaliserNom(a);
  const droite = normaliserNom(b);
  if (Math.abs(gauche.length - droite.length) > plafond) return plafond + 1;
  let avant: number[] = [];
  let precedente = Array.from({ length: droite.length + 1 }, (_, i) => i);
  for (let i = 1; i <= gauche.length; i++) {
    const courante = [i];
    for (let j = 1; j <= droite.length; j++) {
      courante[j] = Math.min(courante[j - 1] + 1, precedente[j] + 1, precedente[j - 1] + (gauche[i - 1] === droite[j - 1] ? 0 : 1));
      // « totla » pour « total » : deux lettres voisines échangées, une seule faute de frappe.
      if (i > 1 && j > 1 && gauche[i - 1] === droite[j - 2] && gauche[i - 2] === droite[j - 1]) courante[j] = Math.min(courante[j], avant[j - 2] + 1);
    }
    avant = precedente;
    precedente = courante;
  }
  return precedente[droite.length];
}

export function nomProche(nom: string, connus: Iterable<string>): string | undefined {
  let meilleur: string | undefined;
  let distance = nom.length > 5 ? 2 : 1;
  // Le nom cherché n'est mis en forme qu'une fois, et un nom connu trop court ou trop long n'est pas comparé (R400-Z6-3).
  const normal = normaliserNom(nom);
  for (const connu of connus) {
    const autre = normaliserNom(connu);
    if (Math.abs(normal.length - autre.length) > distance) continue;
    const courante = distanceEdition(normal, autre, distance);
    if (courante < distance && normal !== autre) {
      meilleur = connu;
      distance = courante;
    } else if (courante === distance && meilleur === undefined && normal !== autre) {
      meilleur = connu;
    }
  }
  return meilleur;
}

export function proposerNom(nom: string, connus: Iterable<string>): string {
  const liste = [...connus];
  // « prix » pour « Prix », « eleve » pour « élève » : le même mot à une majuscule ou un accent près.
  const normal = normaliserNom(nom);
  const jumeau = liste.find((connu) => connu !== nom && normaliserNom(connu) === normal);
  if (jumeau) {
    noterRapprochement(nom, jumeau);
    return ` Peut-être « ${jumeau} » ? Un nom garde ses majuscules et ses accents : « ${nom} » et « ${jumeau} » sont deux noms différents.`;
  }
  const proche = nomProche(nom, liste);
  if (proche) noterRapprochement(nom, proche);
  return proche ? ` Peut-être « ${proche} » ?` : '';
}
