/**
 * La signature posée automatiquement par le compilateur dans les pages et les
 * applications produites : le seul nom « Humalis », sans version ni aucune
 * donnée propre au projet ou à la machine.
 */
export const SIGNATURE_HUMALIS = 'Humalis';

/** La balise `<meta>` inscrite dans le `<head>` des pages HTML produites. */
export const BALISE_GENERATEUR = `<meta name="generator" content="${SIGNATURE_HUMALIS}">`;

/** Les éléments permis dans l'en-tête : tout autre élément, ou un texte, ouvre le corps de la page. */
const ELEMENTS_ENTETE = new Set(['base', 'link', 'meta', 'noscript', 'script', 'style', 'template', 'title']);
/** Les éléments dont le contenu n'est pas lu comme des balises (un script qui écrit « <head> » ou « <meta …> »). */
const CONTENU_BRUT = new Set(['noscript', 'script', 'style', 'template', 'title']);

interface Meta {
  debut: number;
  fin: number;
  attributs: Map<string, string>;
}

/** Ce que l'en-tête d'un document dit, lu comme un navigateur le lirait : sans les commentaires ni le contenu des scripts. */
interface Entete {
  doctype?: number;
  html?: number;
  head?: number;
  metas: Meta[];
}

const estEspace = (c: number): boolean => c === 0x20 || c === 0x09 || c === 0x0a || c === 0x0c || c === 0x0d;
const estLettre = (c: number): boolean => (c >= 0x41 && c <= 0x5a) || (c >= 0x61 && c <= 0x7a);

/** Une balise ouvrante à la position `debut` (sur « < ») : son nom, ses attributs (le premier gagne) et la fin de la balise. */
function baliseOuvrante(html: string, debut: number): { nom: string; fin: number; attributs: Map<string, string> } | undefined {
  const n = html.length;
  let k = debut + 1;
  while (k < n && !estEspace(html.charCodeAt(k)) && html[k] !== '/' && html[k] !== '>') k++;
  const nom = html.slice(debut + 1, k).toLowerCase();
  const attributs = new Map<string, string>();
  for (;;) {
    while (k < n && (estEspace(html.charCodeAt(k)) || html[k] === '/')) k++;
    if (k >= n) return undefined;
    if (html[k] === '>') return { nom, fin: k + 1, attributs };
    const debutNom = k;
    k++;
    while (k < n && !estEspace(html.charCodeAt(k)) && html[k] !== '/' && html[k] !== '>' && html[k] !== '=') k++;
    const attribut = html.slice(debutNom, k).toLowerCase();
    while (k < n && estEspace(html.charCodeAt(k))) k++;
    let valeur = '';
    if (html[k] === '=') {
      k++;
      while (k < n && estEspace(html.charCodeAt(k))) k++;
      const guillemet = html[k];
      if (guillemet === '"' || guillemet === "'") {
        const fin = html.indexOf(guillemet, k + 1);
        if (fin < 0) return undefined;
        valeur = html.slice(k + 1, fin);
        k = fin + 1;
      } else {
        const debutValeur = k;
        while (k < n && !estEspace(html.charCodeAt(k)) && html[k] !== '>') k++;
        valeur = html.slice(debutValeur, k);
      }
    }
    if (!attributs.has(attribut)) attributs.set(attribut, valeur);
  }
}

/**
 * Lit le début du document jusqu'à la fin de l'en-tête (`</head>`, `<body>`, un autre élément ou un texte), en
 * sautant les commentaires et le contenu des scripts, styles et titres. Le travail s'arrête à l'en-tête : une page
 * de plusieurs mégaoctets n'est pas parcourue en entier.
 */
function lireEntete(html: string): Entete {
  const entete: Entete = { metas: [] };
  const n = html.length;
  // L'indicateur d'ordre des octets (BOM) n'est pas un texte de la page.
  let i = html.charCodeAt(0) === 0xfeff ? 1 : 0;
  while (i < n) {
    const j = html.indexOf('<', i);
    if (j < 0) break;
    // Un texte avant la balise : le corps commence (seuls des blancs sont permis dans l'en-tête).
    for (let k = i; k < j; k++) if (!estEspace(html.charCodeAt(k))) return entete;
    if (html.startsWith('<!--', j)) {
      const fin = html.indexOf('-->', j + 2);
      if (fin < 0) return entete;
      i = fin + 3;
      continue;
    }
    const suivant = html.charCodeAt(j + 1);
    if (html[j + 1] === '!' || html[j + 1] === '?') {
      const fin = html.indexOf('>', j);
      if (fin < 0) return entete;
      if (/^<!doctype\b/i.test(html.slice(j, j + 10))) entete.doctype = fin + 1;
      i = fin + 1;
      continue;
    }
    if (html[j + 1] === '/') {
      const fin = html.indexOf('>', j);
      if (fin < 0) return entete;
      const nom = /^<\/([a-zA-Z][^\s/>]*)/.exec(html.slice(j, fin + 1))?.[1]?.toLowerCase();
      if (nom === 'head' || nom === 'html' || nom === 'body') return entete;
      i = fin + 1;
      continue;
    }
    if (!estLettre(suivant)) return entete;
    const balise = baliseOuvrante(html, j);
    if (!balise) return entete;
    if (balise.nom === 'html') {
      entete.html ??= balise.fin;
    } else if (balise.nom === 'head') {
      if (entete.head !== undefined) return entete;
      entete.head = balise.fin;
    } else if (!ELEMENTS_ENTETE.has(balise.nom)) {
      return entete;
    } else if (balise.nom === 'meta') {
      entete.metas.push({ debut: j, fin: balise.fin, attributs: balise.attributs });
    } else if (CONTENU_BRUT.has(balise.nom)) {
      const fermeture = new RegExp(`</${balise.nom}(?=[\\s/>])`, 'gi');
      fermeture.lastIndex = balise.fin;
      const trouvee = fermeture.exec(html);
      if (!trouvee) return entete;
      const fin = html.indexOf('>', trouvee.index);
      if (fin < 0) return entete;
      i = fin + 1;
      continue;
    }
    i = balise.fin;
  }
  return entete;
}

const nomDeMeta = (meta: Meta): string | undefined => meta.attributs.get('name')?.toLowerCase();

/** Vrai si l'en-tête porte déjà la signature de Humalis (pas dans un commentaire ni un script). La balise d'un autre outil ne compte pas. */
export function porteLaSignature(html: string): boolean {
  return estSignee(lireEntete(html));
}

const estSignee = (entete: Entete): boolean =>
  entete.metas.some((meta) => nomDeMeta(meta) === 'generator' && meta.attributs.get('content')?.trim() === SIGNATURE_HUMALIS);

/** Le retour à la ligne et le retrait juste avant `position` (« \n    »), pour écrire la balise à la même marge. */
function margeAvant(html: string, position: number): string {
  let k = position;
  while (k > 0 && (html[k - 1] === ' ' || html[k - 1] === '\t')) k--;
  if (html[k - 1] !== '\n') return '';
  k--;
  if (html[k - 1] === '\r') k--;
  return html.slice(k, position);
}

/** Le retour à la ligne et le retrait juste après `position`. */
function margeApres(html: string, position: number): string {
  const marge = /^\r?\n[ \t]*/.exec(html.slice(position, position + 200));
  return marge ? marge[0] : '';
}

/**
 * Inscrit `<meta name="generator" content="Humalis">` une seule fois dans l'en-tête d'une page HTML : après la
 * balise viewport, sinon après celle du jeu de caractères, sinon au début de `<head>`. Un document sans `<head>`
 * écrit (permis en HTML) la reçoit après `<html>` ou `<!doctype>`. Un fragment (ni doctype, ni `<html>`, ni
 * `<head>`) n'est pas une page : il reste tel quel. La balise `generator` d'un autre outil est
 * gardée, et la signature s'ajoute à côté : rien ne la retire.
 */
export function signerHtml(html: string): string {
  const entete = lireEntete(html);
  if (estSignee(entete)) return html;
  const inserer = (position: number, texte: string) => html.slice(0, position) + texte + html.slice(position);

  const viewport = entete.metas.find((meta) => nomDeMeta(meta) === 'viewport');
  const charset = entete.metas.find((meta) => meta.attributs.has('charset') || meta.attributs.get('http-equiv')?.toLowerCase() === 'content-type');
  const apres = viewport ?? charset;
  if (apres) return inserer(apres.fin, `${margeAvant(html, apres.debut)}${BALISE_GENERATEUR}`);

  const ouverture = entete.head ?? entete.html ?? entete.doctype;
  if (ouverture === undefined) return html;
  const marge = margeApres(html, ouverture);
  return inserer(ouverture + marge.length, `${BALISE_GENERATEUR}${marge}`);
}
