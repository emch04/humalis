/**
 * Les motifs SQL du pare-feu du serveur produit.
 *
 * Le pack `@astratra/security` refuse toute requête où « select », « update »,
 * « delete »… sont suivis plus loin de « from », « into » ou « table » :
 * « Please select a size from the list » était refusé, même écrit en deux
 * champs différents (le pare-feu lit le chemin, la requête et le corps d'un
 * seul tenant). Le stockage passe par des requêtes paramétrées : ces motifs
 * ne sont qu'une seconde barrière. Ils gardent ce qui fait une injection : une
 * apostrophe qui sort d'une chaîne, ou un point-virgule qui ouvre une seconde
 * instruction, suivis d'une vraie instruction SQL ; « union select » partout.
 * Un motif ne déborde pas d'une valeur JSON sur la suivante.
 *
 * Tout ceci se lit avant la connexion : le coût suit la longueur de la demande, jamais son carré. Un motif « un début, n'importe
 * quoi, une fin » relirait la suite à chaque début ; écrit comme une suite de motifs courts, chacun cherché après le
 * précédent, il se lit une fois.
 */

/** Un espace ou son écriture dans une adresse (%20, +) ; un commentaire SQL (UNION/**\/SELECT) est lu comme un espace. */
const ESPACE = String.raw`(?:\s|%20|\+)+`;
/** L'apostrophe qui ferme une chaîne SQL, telle quelle ou dans une adresse, et ce qui la sépare de la suite. */
const APOSTROPHE = String.raw`(?:'|%27)`;
const SORTIE = String.raw`${APOSTROPHE}(?:[\s|()+,;]|%20)*`;

/** Les instructions qui écrivent ou détruisent. */
const ECRITURES = [
  String.raw`drop${ESPACE}(?:table|database)`,
  String.raw`delete${ESPACE}from`,
  String.raw`insert${ESPACE}into`,
  String.raw`update${ESPACE}\w+${ESPACE}set${ESPACE}\w+`,
  String.raw`alter${ESPACE}table`,
  String.raw`create${ESPACE}(?:table|database)`,
  String.raw`truncate${ESPACE}table`,
].join('|');

const UNION = String.raw`union${ESPACE}(?:all${ESPACE})?select`;
/** Ce qui suit une apostrophe dans une injection : une écriture, une lecture ajoutée, une attente (« select … from » est à part). */
const APRES_APOSTROPHE = String.raw`(?<![a-z])(?:${UNION}|${ECRITURES}|(?:sleep|pg_sleep|benchmark)\s*\()\b`;
const motif = (source: string) => new RegExp(source, 'gi');
const LOGIQUE = motif(String.raw`${SORTIE}(?<![a-z])(?:or|and)\b`);

export const MOTIFS_SQL: readonly (readonly RegExp[])[] = [
  // « ' UNION SELECT … », « '; DROP TABLE … », et les mêmes après « or » ou « and ».
  [motif(SORTIE + APRES_APOSTROPHE)],
  [LOGIQUE, motif(APRES_APOSTROPHE)],
  // « '||(select … from …) », « ' AND (SELECT COUNT(*) FROM …) ».
  [motif(String.raw`${SORTIE}(?<![a-z])select\b`), motif(String.raw`\bfrom\b`)],
  [LOGIQUE, motif(String.raw`(?<![a-z])select\b`), motif(String.raw`\bfrom\b`)],
  // « 1; DROP TABLE produits » : une seconde instruction qui écrit.
  [motif(String.raw`;(?:\s|%20|\+)*(?<![a-z])(?:${ECRITURES})\b`)],
  // « 1 UNION SELECT … », même sans apostrophe.
  [motif(String.raw`(?<![a-z])${UNION}\b`)],
  // « ' or '1'='1 ».
  [motif(String.raw`${APOSTROPHE}(?:\s|%20)*(?:or|and)(?:\s|%20)*${APOSTROPHE}[^'"]*${APOSTROPHE}(?:\s|%20)*=(?:\s|%20)*${APOSTROPHE}`)],
];

/** La lecture d'une suite de motifs, écrite dans le serveur produit. */
export const TROUVER_CODE = String.raw`/** Le texte sans ses commentaires SQL, lus comme un espace ; un commentaire ne passe pas d'une valeur JSON à l'autre. */
function sansCommentaires(texte: string): string {
  let sortie = '';
  let lu = 0;
  let guillemet = -1;
  for (;;) {
    const debut = texte.indexOf('/*', lu);
    const fin = debut < 0 ? -1 : texte.indexOf('*/', debut + 2);
    if (fin < 0) return sortie + texte.slice(lu);
    if (guillemet < debut) guillemet = texte.indexOf('"', debut);
    if (guillemet < 0) guillemet = texte.length;
    if (guillemet < fin) {
      sortie += texte.slice(lu, guillemet);
      lu = guillemet;
    } else {
      sortie += texte.slice(lu, debut) + ' ';
      lu = fin + 2;
    }
  }
}

/** Les motifs trouvés l'un après l'autre dans une même valeur (sans guillemet entre eux) : le texte reconnu, ou null. Chaque valeur est lue une fois. */
function trouverSuite(texte: string, suite: readonly RegExp[]): string | null {
  const premier = suite[0]!;
  let depuis = 0;
  while (depuis <= texte.length) {
    premier.lastIndex = depuis;
    const debut = premier.exec(texte);
    if (!debut) return null;
    if (suite.length === 1) return debut[0];
    const fin = debut.index + debut[0].length;
    const guillemet = texte.indexOf('"', fin);
    const borne = guillemet < 0 ? texte.length : guillemet;
    const valeur = texte.slice(debut.index, borne);
    let place = fin - debut.index;
    const trouve = suite.slice(1).every((motif) => {
      motif.lastIndex = place;
      const suivant = motif.exec(valeur);
      if (suivant) place = suivant.index + suivant[0].length;
      return suivant !== null;
    });
    if (trouve) return valeur.slice(0, place);
    // Un autre début dans cette valeur aurait moins de suite que celui-ci : la valeur suivante.
    depuis = borne + 1;
  }
  return null;
}
`;

/** Le motif du pack qu'ils remplacent : on le reconnaît à sa liste de mots. */
export const MOTIF_SQL_DU_PACK = 'union|select|insert';

/** Les motifs, écrits en JavaScript dans le serveur produit. */
export const MOTIFS_SQL_CODE = `[${MOTIFS_SQL.map((suite) => `[${suite.map(String).join(', ')}]`).join(', ')}]`;
