/**
 * Écrit Humalis/Humalis.sublime-syntax, la grammaire de coloration de
 * Sublime Text dans son format natif (YAML, version 2), depuis celle de
 * l'extension VS Code (editeur/vscode/syntaxes/humalis.tmLanguage.json,
 * elle-même tirée du vocabulaire du compilateur). La conversion est écrite
 * ici, à la main : une règle « match » reste une règle, une règle « begin …
 * end » pousse un contexte que sa fin retire, un « include » vise le contexte
 * du même nom. Les essais de coloration sont dans Humalis/tests.
 *
 *     node editeur/sublime/generer.mjs              # écrit
 *     node editeur/sublime/generer.mjs --verifier   # dit seulement si c'est à jour
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ici = dirname(fileURLToPath(import.meta.url));
const source = join(ici, '..', 'vscode', 'syntaxes', 'humalis.tmLanguage.json');
const sortie = join(ici, 'Humalis', 'Humalis.sublime-syntax');

/**
 * Le moteur d'expressions de Sublime refuse les regards en arrière de
 * longueur variable (« (?<=^[ ]*) »), que VS Code accepte : la grammaire
 * entière serait rejetée. On les remplace par la même suite, prise dans la
 * correspondance (« (?:^[ ]*) ») : seuls des espaces en début de ligne
 * prennent en plus la couleur de la tournure, ce qui ne se voit pas.
 */
const pourSublime = (motif) => motif.replace(/\(\?<=\^\[ \]\*/g, '(?:^[ ]*');

/** Les captures numérotées d'une règle : { 1: 'portée', … }, sans celles qui n'ont pas de nom. */
function captures(liste) {
  if (!liste) return undefined;
  const r = {};
  for (const [numero, capture] of Object.entries(liste)) if (capture.name) r[numero] = capture.name;
  return Object.keys(r).length > 0 ? r : undefined;
}

/** Le nom de contexte visé par un « include » de TextMate. */
function inclure(cible) {
  if (cible === '$self' || cible === '$base') return 'main';
  if (cible.startsWith('#')) return cible.slice(1);
  return `scope:${cible}`;
}

/** Une règle de TextMate en règle (ou suite de règles) de Sublime. */
function regle(r) {
  if (r.include) return { include: inclure(r.include) };
  if (r.match !== undefined) {
    return sansVide({ match: pourSublime(r.match), scope: r.name, captures: captures(r.captures) });
  }
  // « begin … end » : la règle du début pousse un contexte, que la règle de la fin retire. La fin passe avant les
  // règles intérieures, comme dans TextMate où elle l'emporte à position égale.
  const debut = { match: pourSublime(r.begin), captures: captures(r.beginCaptures ?? r.captures) };
  const interieur = r.patterns ?? [];
  // Un bloc qui ne contient qu'une autre langue (le CSS de « style : ») : « embed », avec sa sortie.
  if (interieur.length === 1 && interieur[0].include && !interieur[0].include.startsWith('#') && !interieur[0].include.startsWith('$')) {
    return sansVide({ ...debut, embed: inclure(interieur[0].include), embed_scope: r.contentName, escape: pourSublime(r.end), escape_captures: captures(r.endCaptures ?? r.captures) });
  }
  const contexte = [];
  if (r.name) contexte.push({ meta_scope: r.name });
  if (r.contentName) contexte.push({ meta_content_scope: r.contentName });
  contexte.push(sansVide({ match: pourSublime(r.end), captures: captures(r.endCaptures ?? r.captures), pop: true }));
  contexte.push(...interieur.flatMap(regle));
  return sansVide({ ...debut, push: contexte });
}

function sansVide(objet) {
  return Object.fromEntries(Object.entries(objet).filter(([, v]) => v !== undefined));
}

/** Les règles d'une entrée du dépôt de TextMate : une règle seule, ou ses « patterns ». */
const regles = (entree) => (entree.match !== undefined || entree.begin !== undefined ? [entree] : entree.patterns ?? []).flatMap(regle);

// Le YAML écrit à la main : textes entre apostrophes (les barres obliques des expressions restent telles quelles),
// listes et dictionnaires imbriqués, deux espaces par niveau.
const texte = (v) => (typeof v === 'boolean' || typeof v === 'number' ? String(v) : `'${String(v).replace(/'/g, "''")}'`);

function lignesDictionnaire(objet, retrait, puce = '') {
  const lignes = [];
  Object.entries(objet).forEach(([cle, v], i) => {
    const avant = i === 0 ? retrait + puce : retrait + ' '.repeat(puce.length);
    if (Array.isArray(v)) {
      lignes.push(`${avant}${cle}:`, ...lignesListe(v, avant.replace(/[^ ]/g, ' ') + '  '));
    } else if (v !== null && typeof v === 'object') {
      lignes.push(`${avant}${cle}:`, ...lignesDictionnaire(v, avant.replace(/[^ ]/g, ' ') + '  '));
    } else {
      lignes.push(`${avant}${cle}: ${texte(v)}`);
    }
  });
  return lignes;
}

function lignesListe(liste, retrait) {
  return liste.flatMap((e) => (e !== null && typeof e === 'object' ? lignesDictionnaire(e, retrait, '- ') : [`${retrait}- ${texte(e)}`]));
}

const grammaire = JSON.parse(readFileSync(source, 'utf8'));
const contextes = { main: grammaire.patterns.flatMap(regle) };
for (const [nom, entree] of Object.entries(grammaire.repository ?? {})) contextes[nom] = regles(entree);

const contenu = [
  '%YAML 1.2',
  '---',
  "# Fichier produit par editeur/sublime/generer.mjs depuis la grammaire de l'extension VS Code : ne pas le modifier à la main.",
  `name: ${texte(grammaire.name)}`,
  `scope: ${texte(grammaire.scopeName)}`,
  'version: 2',
  'file_extensions:',
  `  - ${texte('humalis')}`,
  'contexts:',
  ...Object.entries(contextes).flatMap(([nom, liste]) => [`  ${nom}:`, ...lignesListe(liste, '    ')]),
  '',
].join('\n');

if (process.argv.includes('--verifier')) {
  if (!existsSync(sortie) || readFileSync(sortie, 'utf8') !== contenu) {
    console.error('Humalis.sublime-syntax n’est plus à jour : lancez « node editeur/sublime/generer.mjs ».');
    process.exit(1);
  }
  console.error('Humalis.sublime-syntax est à jour.');
} else {
  writeFileSync(sortie, contenu);
  console.error('Humalis.sublime-syntax écrit.');
}
