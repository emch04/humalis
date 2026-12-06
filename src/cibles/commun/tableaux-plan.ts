/**
 * Le plan d'un nœud de tableau, en données (JSON) : ce que les exécuteurs de repli natifs (Swift, Kotlin, C#)
 * interprètent, là où le programme Node compile des fonctions JavaScript (tableaux-js.ts).
 *
 * Le plan d'un nœud ne contient ni ses entrées (`source`, `autre`, les tables d'une requête SQL), écrites à part par
 * chaque cible, ni ses valeurs : celles-ci forment un tableau, dans l'ordre du descripteur JavaScript (le chemin d'une
 * lecture, la liste d'« en tableau de », le tableau d'une source ou le nombre de « les n premiers de » d'abord, puis
 * les paramètres du nœud), et une expression `{ genre: 'valeur', rang: n }` lit la n-ième valeur du nœud après ces
 * entrées. Les expressions de ligne (src/ri/tableaux.ts) y sont telles quelles : elles sont déjà des données.
 */
import type { NoeudTableau } from '../../ri/tableaux.js';

/** Une colonne du plan : [nom, type, nom de la fiche (s'il diffère), nom dans le fichier (s'il diffère)]. */
export type ColonnePlan = [string, string, string | null, string | null];

/** Le plan d'un nœud : son opération, sa ligne Humalis, ses colonnes et ce que son opération lit. */
export type PlanNoeud = { op: NoeudTableau['op']; ligne: number; colonnes: ColonnePlan[]; entrees: number } & Record<string, unknown>;

/**
 * Le plan d'un nœud. `nomJs` donne le nom d'un champ de fiche dans la cible (le même que le nom de colonne, sauf
 * quand la cible le renomme) ; `entrees` : combien de valeurs viennent avant les paramètres du nœud.
 */
export function planStatique(noeud: NoeudTableau, nomJs: (nom: string) => string = (n) => n): PlanNoeud {
  const colonnes: ColonnePlan[] = noeud.colonnes.map((c) => {
    const js = nomJs(c.nom);
    return [c.nom, c.type, js !== c.nom ? js : null, c.source ?? null];
  });
  const base = { op: noeud.op, ligne: noeud.ligne, colonnes };
  switch (noeud.op) {
    case 'lire': {
      const f = noeud.fichier;
      const o = noeud.options ?? {};
      return {
        ...base, entrees: 1,
        ...(f ? { format: f.format } : {}),
        ...(f?.separateur ?? o.separateur ? { separateur: f?.separateur ?? o.separateur } : {}),
        ...(f?.virguleDecimale || o.virguleDecimale ? { virguleDecimale: true } : {}),
        ...(f?.sansEntete || o.sansEntete ? { sansEntete: true } : {}),
      };
    }
    case 'liste':
    case 'source':
    case 'premiers':
      return { ...base, entrees: 1 };
    case 'filtre':
      return { ...base, entrees: 0, test: noeud.test };
    case 'tri':
      return { ...base, entrees: 0, cles: noeud.cles };
    case 'colonnes':
      return { ...base, entrees: 0 };
    case 'renommer':
      return { ...base, entrees: 0, ancien: noeud.ancien, nouveau: noeud.nouveau };
    case 'calculs':
      return { ...base, entrees: 0, calculs: noeud.calculs };
    case 'resume':
      return { ...base, entrees: 0, cles: noeud.cles, calculs: noeud.calculs, ...(noeud.parFrequence ? { parFrequence: true } : {}) };
    case 'joindre':
      return { ...base, entrees: 0, paires: noeud.paires, reliant: noeud.reliant, jointure: noeud.jointure };
    case 'sansManquants':
      return { ...base, entrees: 0, noms: noeud.noms.length ? noeud.noms : noeud.colonnes.map((c) => c.nom) };
    case 'remplir':
      return { ...base, entrees: 0, colonne: noeud.colonne };
    case 'statistiques':
      return { ...base, entrees: 0, mesurees: noeud.mesurees };
    case 'croise':
      return { ...base, entrees: 0, lignes: noeud.lignes, entetes: noeud.entetes, calcul: noeud.calcul };
    case 'sql':
      return { ...base, entrees: 0, requete: noeud.requete, tables: noeud.tables.map((t) => t.nom) };
  }
}
