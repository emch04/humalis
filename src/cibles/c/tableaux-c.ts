/**
 * Les tableaux de données dans programme.c : chaque nœud du plan devient un descripteur statique (HNoeudT) et un appel
 * à ht_tableau, avec ses entrées et les valeurs du programme qu'il lie. Le moteur est dans humalis-tableaux.c
 * (execution-tableaux.ts) ; le SQL de chaque nœud vient de src/cibles/commun/tableaux-sql.ts, comme pour Node.
 */
import type { ColonneTableau, LectureTableauRI, NoeudTableau } from '../../ri/tableaux.js';
import type { Valeur } from '../../ri/types.js';
import { camel } from '../web/noms.js';
import { expressionSql, fragmentSql } from '../commun/tableaux-sql.js';
import { chaineC } from './noms.js';

export interface OutilsTableauC {
  x: (v: Valeur) => string;
  /** Une déclaration statique de programme.c (avant les fonctions). */
  statique: (declaration: string) => void;
  numero: () => number;
  tableau: (type: string, elements: string[]) => string;
}

const texteOuNul = (t: string | undefined) => (t === undefined ? 'NULL' : chaineC(t));

function colonnesC(colonnes: ColonneTableau[], o: OutilsTableauC): string {
  if (!colonnes.length) return 'NULL';
  const nom = `ht_colonnes_${o.numero()}`;
  const lignes = colonnes.map((c) => {
    const js = camel(c.nom);
    return `{${chaineC(c.nom)}, ${chaineC(c.type)}, ${js !== c.nom ? chaineC(js) : 'NULL'}, ${texteOuNul(c.source)}}`;
  });
  o.statique(`static const HColT ${nom}[] = {${lignes.join(', ')}};`);
  return nom;
}

/** L'appel qui construit le tableau d'un nœud (et, avant lui, son descripteur statique). */
export function tableauC(noeud: NoeudTableau, o: OutilsTableauC): string {
  const champs: string[] = [`.op = ${chaineC(noeud.op)}`, `.ligne = ${noeud.ligne}`, `.ncol = ${noeud.colonnes.length}`, `.col = ${colonnesC(noeud.colonnes, o)}`];
  const valeurs = noeud.valeurs.map(o.x);
  let source = 'H_RIEN_V';
  let autre = 'H_RIEN_V';
  let tables: string[] = [];
  const sql = fragmentSql(noeud);
  if (sql !== undefined) champs.push(`.sql = ${chaineC(sql)}`);
  switch (noeud.op) {
    case 'lire': {
      valeurs.unshift(o.x(noeud.chemin));
      const f = noeud.fichier;
      const options = noeud.options ?? {};
      if (f) champs.push(`.format = ${chaineC(f.format)}`);
      const separateur = f?.separateur ?? options.separateur;
      if (separateur) champs.push(`.separateur = ${chaineC(separateur)}`);
      if (f?.virguleDecimale || options.virguleDecimale) champs.push('.virgule = 1');
      if (f?.sansEntete || options.sansEntete) champs.push('.sans_entete = 1');
      break;
    }
    case 'liste':
      valeurs.unshift(o.x(noeud.liste));
      break;
    case 'source':
      valeurs.unshift(o.x(noeud.valeur));
      break;
    case 'premiers':
      valeurs.unshift(o.x(noeud.nombre));
      break;
    case 'croise':
      champs.push(
        `.lignes_nom = ${chaineC(noeud.lignes.nom)}`, `.lignes_sql = ${chaineC(expressionSql(noeud.lignes.valeur, noeud.ligne))}`,
        `.entetes_type = ${chaineC(noeud.entetes.type)}`, `.entetes_sql = ${chaineC(expressionSql(noeud.entetes.valeur, noeud.ligne))}`,
        `.calcul_type = ${chaineC(noeud.calcul.type)}`, `.calcul_sql = ${chaineC(expressionSql(noeud.calcul.valeur, noeud.ligne, '{filtre}'))}`,
      );
      break;
    case 'sql': {
      champs.push(`.requete = ${chaineC(noeud.requete)}`, `.ntables = ${noeud.tables.length}`);
      if (noeud.tables.length) {
        const noms = `ht_tables_${o.numero()}`;
        o.statique(`static const char *const ${noms}[] = {${noeud.tables.map((t) => chaineC(t.nom)).join(', ')}};`);
        champs.push(`.tables = ${noms}`);
      }
      tables = noeud.tables.map((t) => tableauC(t.noeud, o));
      break;
    }
    default:
      break;
  }
  if ('source' in noeud) source = tableauC(noeud.source, o);
  if (noeud.op === 'joindre') autre = tableauC(noeud.autre, o);
  const nom = `ht_noeud_${o.numero()}`;
  o.statique(`static const HNoeudT ${nom} = {${champs.join(', ')}};`);
  return `ht_tableau(&${nom}, ${source}, ${autre}, ${valeurs.length}, ${o.tableau('HValeur', valeurs)}, ${tables.length}, ${o.tableau('HValeur', tables)})`;
}

/** Une lecture d'un tableau : « nombre de t », « t.prix », « somme de t.prix », la ligne d'un résumé… */
export function lectureTableauC(lecture: LectureTableauRI, noeud: NoeudTableau, o: OutilsTableauC): string {
  const t = tableauC(noeud, o);
  switch (lecture.genre) {
    case 'nombre': return `ht_nombre(${t})`;
    case 'colonne': return `ht_colonne(${t}, ${chaineC(lecture.colonne)})`;
    case 'agregat': return `ht_agregat(${t}, ${chaineC(lecture.operation)}, ${chaineC(lecture.colonne)})`;
    case 'manquants': return `ht_manquants(${t}, ${chaineC(lecture.colonne)})`;
    case 'fiche': return `ht_fiche(${t})`;
    case 'liste': return `ht_liste(${t})`;
  }
}
