/**
 * Un lecteur XML strict pour les fichiers de robots et de mondes (URDF, MJCF, SDF), qui viennent parfois d'ailleurs
 * (plan Z5 § 8) : aucune déclaration DOCTYPE (donc aucune entité définie par le fichier, ni externe), seulement les
 * cinq entités du XML et les références numériques, aucune instruction de traitement hors de l'en-tête, une taille et
 * une profondeur bornées. Les erreurs disent la ligne du fichier.
 */

export interface ElementXml {
  nom: string;
  attributs: Record<string, string>;
  enfants: ElementXml[];
  texte: string;
  ligne: number;
}

export const BORNES_XML = { octets: 16 * 1024 * 1024, profondeur: 128, elements: 200_000 } as const;

const ENTITES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: '\'' };
const NOM = /[A-Za-z_:][A-Za-z0-9_:.-]*/y;

export class ErreurXml extends Error {}

/** Lit un document XML ; `fichier` sert aux messages. */
export function lireXml(source: string, fichier: string): ElementXml {
  const refuser = (ligne: number, raison: string): never => { throw new ErreurXml(`${fichier}, ligne ${ligne} : ${raison}`); };
  if (source.length > BORNES_XML.octets) refuser(1, `le fichier dépasse ${BORNES_XML.octets / 1024 / 1024} Mo.`);
  let i = 0;
  let ligne = 1;
  let compte = 0;
  const avancer = (n: number) => {
    for (let k = 0; k < n; k++) if (source.charCodeAt(i + k) === 10) ligne++;
    i += n;
  };
  const commence = (texte: string) => source.startsWith(texte, i);
  const blancs = () => { while (i < source.length && /\s/.test(source[i]!)) avancer(1); };
  const decoder = (brut: string, l: number) => brut.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[A-Za-z]+);|&/g, (tout, nom?: string) => {
    if (!nom) return refuser(l, 'un « & » seul : écrivez « &amp; ».');
    if (nom.startsWith('#x') || nom.startsWith('#')) {
      const code = nom.startsWith('#x') ? parseInt(nom.slice(2), 16) : parseInt(nom.slice(1), 10);
      if (!(code > 0 && code <= 0x10ffff) || (code >= 0xd800 && code <= 0xdfff)) refuser(l, `la référence « ${tout} » n'est pas un caractère.`);
      return String.fromCodePoint(code);
    }
    if (!Object.hasOwn(ENTITES, nom)) refuser(l, `l'entité « ${tout} » n'est pas permise (seules &amp; &lt; &gt; &quot; &apos; le sont).`);
    return ENTITES[nom]!;
  });
  const nom = (): string => {
    NOM.lastIndex = i;
    const m = NOM.exec(source);
    if (!m) refuser(ligne, 'un nom d\'élément ou d\'attribut est attendu.');
    avancer(m![0].length);
    return m![0];
  };
  // Le prologue : l'en-tête XML, des commentaires ; jamais de DOCTYPE.
  const prologue = () => {
    for (;;) {
      blancs();
      if (commence('<?xml')) {
        const fin = source.indexOf('?>', i);
        if (fin < 0) refuser(ligne, 'l\'en-tête XML n\'est pas fermé.');
        avancer(fin + 2 - i);
      } else if (commence('<!--')) {
        const fin = source.indexOf('-->', i + 4);
        if (fin < 0) refuser(ligne, 'un commentaire n\'est pas fermé.');
        avancer(fin + 3 - i);
      } else if (commence('<!DOCTYPE') || commence('<!ENTITY')) {
        refuser(ligne, 'les déclarations DOCTYPE et ENTITY sont refusées (elles pourraient lire d\'autres fichiers ou faire grossir le document).');
      } else if (commence('<?')) {
        refuser(ligne, 'les instructions de traitement sont refusées.');
      } else return;
    }
  };
  const element = (profondeur: number): ElementXml => {
    if (profondeur > BORNES_XML.profondeur) refuser(ligne, `plus de ${BORNES_XML.profondeur} éléments imbriqués.`);
    if (++compte > BORNES_XML.elements) refuser(ligne, `plus de ${BORNES_XML.elements} éléments.`);
    const l = ligne;
    avancer(1);
    const n = nom();
    const attributs: Record<string, string> = {};
    for (;;) {
      blancs();
      if (commence('/>')) { avancer(2); return { nom: n, attributs, enfants: [], texte: '', ligne: l }; }
      if (commence('>')) { avancer(1); break; }
      const a = nom();
      blancs();
      if (!commence('=')) refuser(ligne, `l'attribut « ${a} » n'a pas de valeur.`);
      avancer(1);
      blancs();
      const q = source[i];
      if (q !== '"' && q !== '\'') refuser(ligne, `la valeur de « ${a} » s'écrit entre guillemets.`);
      const fin = source.indexOf(q!, i + 1);
      if (fin < 0) refuser(ligne, `la valeur de « ${a} » n'est pas fermée.`);
      const brut = source.slice(i + 1, fin);
      if (brut.includes('<')) refuser(ligne, `la valeur de « ${a} » contient « < ».`);
      if (Object.hasOwn(attributs, a)) refuser(ligne, `l'attribut « ${a} » est donné deux fois.`);
      attributs[a] = decoder(brut, ligne);
      avancer(fin + 1 - i);
    }
    const enfants: ElementXml[] = [];
    let texte = '';
    for (;;) {
      if (i >= source.length) refuser(l, `l'élément « ${n} » n'est pas fermé.`);
      if (commence('</')) {
        avancer(2);
        const fin = nom();
        if (fin !== n) refuser(ligne, `« </${fin}> » ferme « <${n}> » (ouvert ligne ${l}).`);
        blancs();
        if (!commence('>')) refuser(ligne, `« </${fin} » n'est pas fermé.`);
        avancer(1);
        return { nom: n, attributs, enfants, texte: texte.trim(), ligne: l };
      }
      if (commence('<!--')) {
        const fin = source.indexOf('-->', i + 4);
        if (fin < 0) refuser(ligne, 'un commentaire n\'est pas fermé.');
        avancer(fin + 3 - i);
      } else if (commence('<![CDATA[')) {
        const fin = source.indexOf(']]>', i);
        if (fin < 0) refuser(ligne, 'une section CDATA n\'est pas fermée.');
        texte += source.slice(i + 9, fin);
        avancer(fin + 3 - i);
      } else if (commence('<!') || commence('<?')) {
        refuser(ligne, 'les déclarations et les instructions de traitement sont refusées dans le document.');
      } else if (commence('<')) {
        enfants.push(element(profondeur + 1));
      } else {
        const fin = source.indexOf('<', i);
        const brut = source.slice(i, fin < 0 ? source.length : fin);
        texte += decoder(brut, ligne);
        avancer(brut.length);
      }
    }
  };
  prologue();
  if (!commence('<')) refuser(ligne, 'le document ne commence pas par un élément.');
  const racine = element(1);
  for (;;) {
    blancs();
    if (commence('<!--')) {
      const fin = source.indexOf('-->', i + 4);
      if (fin < 0) refuser(ligne, 'un commentaire n\'est pas fermé.');
      avancer(fin + 3 - i);
      continue;
    }
    break;
  }
  if (i < source.length) refuser(ligne, 'du contenu suit l\'élément racine.');
  return racine;
}

export const enfants = (e: ElementXml, nom: string): ElementXml[] => e.enfants.filter((x) => x.nom === nom);
export const enfant = (e: ElementXml, nom: string): ElementXml | undefined => e.enfants.find((x) => x.nom === nom);
