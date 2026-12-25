/**
 * La part d'un widget : seulement le Swift dont il se sert.
 *
 * Une extension est un programme à part, rangé dans l'application : tout ce qu'elle compile s'ajoute au poids téléchargé et se charge dans la
 * petite mémoire que le système lui laisse. On part donc de ses propres fichiers, on suit chaque nom qu'ils citent, et on ne garde que les
 * déclarations atteintes. Un nom cité ailleurs avec un autre sens fait garder une déclaration de trop, jamais une de moins.
 */

/** Une déclaration de premier niveau, avec ses commentaires et ses attributs ; ou une ligne `#if`, `#else`, `#endif`, `import`, toujours gardée. */
interface Morceau { texte: string; noms: string[]; genre: 'fixe' | 'declaration' | 'extension'; etendu?: string; conforme?: boolean }

const DECLARATION = /^(?:@[\w.]+(?:\([^)]*\))?\s+)*(?:(?:public|internal|private|fileprivate|open|nonisolated(?:\(unsafe\))?|final|indirect|prefix|infix|postfix)\s+)*(struct|class|enum|extension|func|let|var|protocol|actor|typealias|macro|precedencegroup|operator)\s+([^\s(<:={]+)/;
const DIRECTIVE = /^#(?:(?:if|elseif|else|endif)\b|sourceLocation\(\))/;

/** Le code d'une ligne sans ses commentaires ni le contenu de ses textes (les interpolations restent) ; `dans` suit un texte de plusieurs lignes. */
interface Suivi { bloc: number; texte: string | null }
function epurer(ligne: string, suivi: Suivi): string {
  let net = '';
  let i = 0;
  const interpolations: Array<{ fin: string; profondeur: number }> = [];
  let ouvert: string | null = suivi.texte;
  while (i < ligne.length) {
    if (suivi.bloc) {
      if (ligne.startsWith('*/', i)) { suivi.bloc -= 1; i += 2; } else if (ligne.startsWith('/*', i)) { suivi.bloc += 1; i += 2; } else i += 1;
      continue;
    }
    if (ouvert !== null) {
      const diese = ouvert.length - ouvert.replace(/#/g, '').length;
      if (ligne.startsWith(ouvert, i)) { i += ouvert.length; ouvert = null; net += '"'; continue; }
      if (ligne[i] === '\\' && ligne.startsWith('#'.repeat(diese) + '(', i + 1)) {
        interpolations.push({ fin: ouvert, profondeur: 0 });
        ouvert = null;
        net += ' (';
        i += 2 + diese;
        continue;
      }
      i += ligne[i] === '\\' && !diese ? 2 : 1;
      continue;
    }
    if (ligne.startsWith('//', i)) break;
    if (ligne.startsWith('/*', i)) { suivi.bloc = 1; i += 2; continue; }
    const debut = /^(#*)("""|")/.exec(ligne.slice(i, i + 8));
    if (debut) { ouvert = debut[2] + debut[1]; i += debut[0].length; net += '"'; continue; }
    const c = ligne[i]!;
    const derniere = interpolations[interpolations.length - 1];
    if (derniere) {
      if (c === '(') derniere.profondeur += 1;
      else if (c === ')' && derniere.profondeur-- === 0) { interpolations.pop(); ouvert = derniere.fin; net += ')'; i += 1; continue; }
    }
    net += c;
    i += 1;
  }
  suivi.texte = ouvert;
  return net;
}

/** Le code sans textes ni commentaires. */
function net(code: string): string {
  const suivi: Suivi = { bloc: 0, texte: null };
  return code.split('\n').map((l) => epurer(l, suivi)).join('\n');
}

const mots = (code: string): Set<string> => new Set(net(code).match(/[\p{L}_][\p{L}\p{N}_]*/gu) ?? []);

/** Les membres qu'une extension ajoute : c'est par eux qu'on la cite (`.itemHumalis(…)`). */
function membres(code: string): string[] {
  return [...net(code).matchAll(/\b(?:func|var|let|case|typealias|struct|class|enum)\s+([\p{L}_][\p{L}\p{N}_]*)/gu)].map((m) => m[1]!);
}

/** Les déclarations d'un fichier, dans l'ordre. Un fichier qui ne se lit pas ainsi (écrit à la main, autre style) reste d'un seul tenant. */
function decouper(code: string): Morceau[] {
  const lignes = code.split('\n');
  const morceaux: Morceau[] = [];
  const suivi: Suivi = { bloc: 0, texte: null };
  let attente: string[] = [];
  let profondeur = 0;
  let courant: Morceau | null = null;
  for (const ligne of lignes) {
    const libre = !suivi.bloc && suivi.texte === null;
    const code = epurer(ligne, suivi);
    if (courant === null || (profondeur === 0 && libre)) {
      if (DIRECTIVE.test(ligne) || /^import\b/.test(ligne) || /^@\w+(?:\([^)]*\))?\s+import\b/.test(ligne)) {
        morceaux.push({ texte: [...attente, ligne].join('\n'), noms: [], genre: 'fixe' });
        attente = [];
        courant = null;
        continue;
      }
      const d = libre ? DECLARATION.exec(ligne) : null;
      if (d) {
        const extension = d[1] === 'extension';
        courant = { texte: [...attente, ligne].join('\n'), noms: extension ? [] : [d[2]!.replace(/[^\p{L}\p{N}_].*$/u, '') || d[2]!], genre: extension ? 'extension' : 'declaration', ...(extension ? { etendu: d[2]!.split('.')[0]!, conforme: /^extension\s+[^{]*:/.test(code) } : {}) };
        attente = [];
        morceaux.push(courant);
      } else if (courant && /^[)}\]{]|^\s+\S/.test(ligne)) courant.texte += `\n${ligne}`; // la suite d'une expression, ou l'accolade à la ligne
      else { attente.push(ligne); if (ligne.trim() === '' && attente.every((l) => l.trim() === '')) attente = ['']; if (attente.some((l) => l.trim())) courant = null; }
    } else courant.texte += `\n${ligne}`;
    for (const c of code) if (c === '{' || c === '(' || c === '[') profondeur += 1; else if (c === '}' || c === ')' || c === ']') profondeur -= 1;
    if (profondeur < 0) return [{ texte: code, noms: [], genre: 'fixe' }];
  }
  if (profondeur !== 0 || suivi.bloc || suivi.texte !== null || attente.some((l) => l.trim() && !/^\s*(?:\/\/|\/?\*)/.test(l))) return [];
  return morceaux;
}

/** Un « sac de constantes » (StylesDessines) : une constante par ligne, dont on ne garde que celles qui sont citées. */
const SAC = /^enum (StylesDessines) \{$/m;
const CONSTANTE = /^ {4}(?:@MainActor )?static (?:let|var) (\w+)/;

export interface PartDesWidgets { fichiers: Map<string, string>; texte: string }

/**
 * @param sources les fichiers Swift de l'application, par chemin
 * @param depart le code propre à l'extension
 */
export function partDesWidgets(sources: Map<string, string>, depart: string[]): PartDesWidgets {
  const fichiers = new Map<string, Morceau[]>();
  const parNom = new Map<string, Array<{ chemin: string; morceau: Morceau }>>();
  const extensions = new Map<string, Array<{ chemin: string; morceau: Morceau }>>();
  const toujours: Array<{ chemin: string; morceau: Morceau }> = [];
  const parMembre = new Map<string, Array<{ chemin: string; morceau: Morceau }>>();
  const nouveauxMembres: Array<{ chemin: string; morceau: Morceau }> = [];
  const constantes = new Map<string, { ligne: string }>();
  const ranger = (table: Map<string, Array<{ chemin: string; morceau: Morceau }>>, nom: string, x: { chemin: string; morceau: Morceau }) => { const l = table.get(nom); if (l) l.push(x); else table.set(nom, [x]); };
  let partage: { variables: Map<string, string> } | null = null;

  for (const [chemin, code] of sources) {
    let morceaux = decouper(code);
    if (!morceaux.length) {
      // Illisible pièce par pièce : gardé entier dès qu'un de ses noms est cité.
      morceaux = [{ texte: code, noms: [...code.matchAll(new RegExp(DECLARATION.source, 'gm'))].map((m) => m[2]!), genre: 'declaration' }];
    }
    fichiers.set(chemin, morceaux);
    for (const morceau of morceaux) {
      const x = { chemin, morceau };
      for (const nom of morceau.noms) ranger(parNom, nom, x);
      if (morceau.genre === 'extension') {
        ranger(extensions, morceau.etendu!, x);
        nouveauxMembres.push(x);
      }
      if (/\b(?:prefix|infix|postfix) (?:func|operator)\b|^precedencegroup/m.test(morceau.texte)) toujours.push(x);
      if (SAC.test(morceau.texte)) {
        const reste: string[] = [];
        for (const ligne of morceau.texte.split('\n')) { const c = CONSTANTE.exec(ligne); if (c) constantes.set(c[1]!, { ligne }); else reste.push(ligne); }
        morceau.texte = reste.join('\n');
      } else if (/final class Partage \{$/m.test(morceau.texte)) {
        partage = { variables: new Map() };
        morceau.texte = seulement(morceau.texte, partage.variables);
      }
    }
  }

  // Une extension d'un type à nous suit ce type (plus bas) ; celle d'un type du système (`View`, `String`) se cite par ses membres.
  for (const x of nouveauxMembres) if (!parNom.has(x.morceau.etendu!)) for (const nom of membres(x.morceau.texte)) ranger(parMembre, nom, x);

  const gardes = new Set<Morceau>();
  const nomsVus = new Set<string>();
  const lignesSac: string[] = [];
  const lignesPartage: string[] = [];
  const file: string[] = [];
  const citer = (code: string) => { for (const m of mots(code)) if (!nomsVus.has(m)) { nomsVus.add(m); file.push(m); } };
  const garder = ({ morceau }: { morceau: Morceau }) => {
    if (gardes.has(morceau)) return;
    gardes.add(morceau);
    citer(morceau.texte);
    // Une extension d'un type gardé peut porter sa conformité sans que rien ne la cite.
    for (const nom of morceau.noms) for (const e of extensions.get(nom) ?? []) garder(e);
  };
  toujours.forEach(garder);
  depart.forEach(citer);
  const suivre = () => { while (file.length) {
    const nom = file.pop()!;
    parNom.get(nom)?.forEach(garder);
    parMembre.get(nom)?.forEach(garder);
    const constante = constantes.get(nom);
    if (constante) { lignesSac.push(constante.ligne); citer(constante.ligne); }
    const variable = partage?.variables.get(nom);
    if (variable) { lignesPartage.push(variable); citer(variable); }
  } };
  suivre();
  // Une conformité ajoutée à un type du système (`extension Date: …`) ne se cite pas : gardée si le protocole est à nous et atteint.
  for (const [type, liste] of extensions) if (!parNom.has(type)) for (const e of liste) if (e.morceau.conforme && !gardes.has(e.morceau) && [...mots(e.morceau.texte.slice(0, e.morceau.texte.indexOf('{')))].some((m) => m !== type && nomsVus.has(m) && parNom.has(m))) garder(e);
  suivre();

  const rendus = new Map<string, string>();
  for (const [chemin, morceaux] of fichiers) {
    if (!morceaux.some((m) => gardes.has(m))) continue;
    let code = morceaux.filter((m) => m.genre === 'fixe' || gardes.has(m)).map((m) => {
      if (SAC.test(m.texte)) return m.texte.replace(SAC, (t) => `${t}\n${lignesSac.join('\n')}`);
      if (/final class Partage \{$/m.test(m.texte)) return m.texte.replace(REPERE_PARTAGE, lignesPartage.map((l) => l.split(COUPURE)[0]!).join('\n')).replace(REPERE_DEPART, lignesPartage.map((l) => l.split(COUPURE)[1]!).filter(Boolean).join('\n')).replace(REPERE_GROUPE, lignesPartage.map((l) => l.split(COUPURE)[2]!).filter(Boolean).join('\n'));
      return m.texte;
    }).join('\n');
    // Les gardes restées vides s'en vont.
    for (let avant = ''; avant !== code;) { avant = code; code = code.replace(/^#if [^\n]*\n(?:\s*\n)*(?:#else\n(?:\s*\n)*)?#endif\n?/gm, ''); }
    code = code.replace(/^\n+/, '').replace(/\n+$/, '\n').replace(/\n{3,}/g, '\n\n');
    rendus.set(chemin, code.endsWith('\n') ? code : `${code}\n`);
  }
  return { fichiers: rendus, texte: [...rendus.values(), ...depart].join('\n') };
}

const COUPURE = '\u0000';
const REPERE_PARTAGE = '  // humalis:variables';
const REPERE_DEPART = '    // humalis:depart';
const REPERE_GROUPE = '    // humalis:groupe';

/**
 * Les variables partagées : chacune se lit au départ (Memoire) et depuis le groupe d'applications. On garde la classe, et on range à part, pour
 * chaque variable, sa déclaration et ses deux lignes de lecture. Ce qui vide les valeurs à la fin d'une session ne regarde que l'application.
 */
function seulement(classe: string, variables: Map<string, string>): string {
  const lignes = classe.split('\n');
  const declarations = new Map<string, string>();
  const lectures = new Map<string, string>();
  const groupe = new Map<string, string>();
  const reste: string[] = [];
  let dansOubli = false;
  let depart = false;
  let repere = false;
  for (const ligne of lignes) {
    if (dansOubli) { if (ligne === '  }') dansOubli = false; continue; }
    if (/^ {2}func oublier\w*\(\) \{$/.test(ligne)) { dansOubli = true; while (reste.length && /^ {2}(?:\/\*\*|\*|\/\/)/.test(reste[reste.length - 1]!)) reste.pop(); continue; }
    if (/^ {4}Session\.commun\.quand/.test(ligne)) continue;
    const variable = /^ {2}(?:@\w+ )?(?:var|let) (\w+)/.exec(ligne);
    if (variable && variable[1] !== 'relecture') { declarations.set(variable[1]!, ligne); if (!repere) { reste.push(REPERE_PARTAGE); repere = true; } continue; }
    const lue = /\b(\w+) = lue \}$/.exec(ligne);
    if (lue && /^ {4}if let lue: /.test(ligne)) { lectures.set(lue[1]!, ligne); if (!depart) { reste.push(REPERE_DEPART); depart = true; } continue; }
    if (lue && /^ {4}if let donnees = GroupeHumalis/.test(ligne)) { if (!groupe.size) reste.push(REPERE_GROUPE); groupe.set(lue[1]!, ligne); continue; }
    reste.push(ligne);
  }
  for (const [nom, declaration] of declarations) variables.set(nom, [declaration, lectures.get(nom) ?? '', groupe.get(nom) ?? ''].join(COUPURE));
  return reste.join('\n');
}
