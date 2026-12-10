/**
 * « humalis documenter <fichier-ou-paquet> » : la documentation d'un fichier ou d'un paquet Humalis, tirée du code.
 * Chaque `fonction` et chaque `type` qui n'est pas `interne`, avec ses paramètres, ses types, ses contrats
 * (« exige que … », « entre … et … »), les commentaires `#` posés juste au-dessus, et les `test` qui l'appellent,
 * montrés comme exemples. En Markdown, ou en JSON (--json) pour un autre outil.
 */
import { analyser } from '../lexer/lexer.js';
import { analyserSyntaxe } from '../parser/parser.js';
import type { DefinitionFonction, DeclarationType, Expression, Instruction, Programme, TypeAnnote } from '../parser/ast.js';
import { commentaireAuDessus } from '../cibles/serveur/openapi.js';

export interface FonctionDocumentee {
  nom: string;
  parametres: { nom: string; type?: string }[];
  retour?: string;
  contrats: string[];
  description?: string;
  exemples: string[];
  ligne: number;
}

export interface TypeDocumente {
  nom: string;
  champs: { nom: string; type: string }[];
  formes?: { nom: string; champs: { nom: string; type: string }[] }[];
  methodes: FonctionDocumentee[];
  description?: string;
  ligne: number;
}

export interface Documentation {
  titre: string;
  version?: string;
  fonctions: FonctionDocumentee[];
  types: TypeDocumente[];
}

/** Un type écrit comme dans le langage : « nombre entre 0 et 100 », « liste de textes », « client ou rien ». */
export function ecrireType(t: TypeAnnote): string {
  let base: string;
  switch (t.genre) {
    case 'liste':
    case 'ensemble':
    case 'suite':
    case 'tableau':
      base = `${t.genre} de ${ecrireType(t.de)}`;
      break;
    case 'tuple':
      base = `(${t.elements.map(ecrireType).join(', ')})`;
      break;
    case 'nomme':
      base = t.arguments?.length ? `${t.nom} de ${t.arguments.map(ecrireType).join(' et ')}` : t.nom;
      break;
    case 'sorte':
      base = t.nom;
      break;
    default:
      base = t.entier ? `${t.genre} entier` : t.genre;
      if (t.unite) base = t.unite;
      if (t.bornes) base += ` entre ${t.bornes.min} et ${t.bornes.max}`;
  }
  return t.ouRien ? `${base} ou rien` : base;
}

const PREFIXE_CONTRAT = "ce qui est exigé n'est pas tenu : ";

/** Les « exige que … » d'une fonction (le parseur en fait une condition qui refuse avec ce message). */
function contratsDe(corps: Instruction[]): string[] {
  const contrats: string[] = [];
  for (const i of corps) {
    if (i.type !== 'Condition' || i.alors.length !== 1) continue;
    const refus = i.alors[0]!;
    if (refus.type !== 'Refus' || refus.message.type !== 'Chaine') continue;
    const texte = (refus.message as Extract<Expression, { type: 'Chaine' }>).parties.map((p) => p.valeur).join('');
    if (texte.startsWith(PREFIXE_CONTRAT)) contrats.push(`exige que ${texte.slice(PREFIXE_CONTRAT.length).replace(/\.$/, '')}`);
  }
  return contrats;
}

/** Le texte d'un bloc écrit à partir de sa ligne : la ligne, puis les lignes plus décalées qui suivent. */
function blocEcrit(lignes: string[], ligne: number): string {
  const premiere = lignes[ligne - 1];
  if (premiere === undefined) return '';
  const decalage = premiere.length - premiere.trimStart().length;
  const lus = [premiere];
  for (let i = ligne; i < lignes.length; i++) {
    const l = lignes[i]!;
    if (l.trim() !== '' && l.length - l.trimStart().length <= decalage) break;
    lus.push(l);
  }
  while (lus.length && lus.at(-1)!.trim() === '') lus.pop();
  return lus.map((l) => l.slice(decalage)).join('\n');
}

/** Lit le fichier et rend sa documentation. */
export function documenter(source: string, nomFichier: string): Documentation {
  const programme: Programme = analyserSyntaxe(analyser(source), { garderMethodes: true });
  const lignes = source.split(/\r?\n/);
  const essais = programme.tests.filter((t) => !t.page && !t.monde).map((t) => blocEcrit(lignes, t.ligne));
  const fonction = (f: DefinitionFonction): FonctionDocumentee => {
    const description = commentaireAuDessus(source, f.ligne);
    return {
      nom: f.nom,
      parametres: f.parametres.map((p) => ({ nom: p.nom, ...(p.type ? { type: ecrireType(p.type) } : {}) })),
      ...(f.retour ? { retour: ecrireType(f.retour) } : {}),
      contrats: contratsDe(f.corps),
      ...(description ? { description } : {}),
      exemples: essais.filter((e) => new RegExp(`\\b${f.nom}\\s*\\(`).test(e)),
      ligne: f.ligne,
    };
  };
  const type = (t: DeclarationType): TypeDocumente => {
    const description = commentaireAuDessus(source, t.ligne);
    return {
      nom: t.nom,
      champs: t.champs.map((c) => ({ nom: c.nom, type: ecrireType(c.type) })),
      ...(t.formes?.length ? { formes: t.formes.map((f) => ({ nom: f.nom, champs: f.champs.map((c) => ({ nom: c.nom, type: ecrireType(c.type) })) })) } : {}),
      methodes: (t.methodes ?? []).filter((m) => !m.interne).map(fonction),
      ...(description ? { description } : {}),
      ligne: t.ligne,
    };
  };
  return {
    titre: programme.paquet?.nom ?? nomFichier.replace(/\.humalis$/, ''),
    ...(programme.paquet ? { version: programme.paquet.version } : {}),
    fonctions: programme.fonctions.filter((f) => !f.interne && !f.nom.includes('.')).map(fonction),
    types: (programme.typesDeclares ?? []).filter((t) => !t.interne && !t.role).map(type),
  };
}

const signature = (f: FonctionDocumentee) =>
  `fonction ${f.nom}${f.parametres.length ? ` avec ${f.parametres.map((p) => (p.type ? `${p.nom} (${p.type})` : p.nom)).join(' et ')}` : ''}${f.retour ? ` rend ${f.retour}` : ''}`;

function fonctionMarkdown(f: FonctionDocumentee, niveau: string): string {
  return [
    `${niveau} ${f.nom}`,
    '',
    '```humalis',
    signature(f),
    '```',
    ...(f.description ? ['', f.description] : []),
    ...(f.contrats.length ? ['', ...f.contrats.map((c) => `- ${c}`)] : []),
    ...(f.exemples.length ? ['', 'Exemples :', '', ...f.exemples.flatMap((e) => ['```humalis', e, '```'])] : []),
    '',
  ].join('\n');
}

/** La documentation en Markdown. */
export function enMarkdown(doc: Documentation): string {
  const parties = [`# ${doc.titre}${doc.version ? ` ${doc.version}` : ''}`, ''];
  if (doc.types.length) {
    parties.push('## Types', '');
    for (const t of doc.types) {
      parties.push(`### ${t.nom}`, '');
      if (t.description) parties.push(t.description, '');
      if (t.champs.length) parties.push('| Champ | Type |', '|---|---|', ...t.champs.map((c) => `| \`${c.nom}\` | ${c.type} |`), '');
      for (const f of t.formes ?? []) parties.push(`- forme **${f.nom}**${f.champs.length ? ` : ${f.champs.map((c) => `\`${c.nom}\` (${c.type})`).join(', ')}` : ''}`);
      if (t.formes?.length) parties.push('');
      for (const m of t.methodes) parties.push(fonctionMarkdown(m, '####'));
    }
  }
  if (doc.fonctions.length) {
    parties.push('## Fonctions', '');
    for (const f of doc.fonctions) parties.push(fonctionMarkdown(f, '###'));
  }
  if (!doc.types.length && !doc.fonctions.length) parties.push('Ce fichier ne montre ni fonction ni type (hors « interne »).', '');
  return parties.join('\n');
}
