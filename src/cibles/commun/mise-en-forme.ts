/**
 * « texte m.contenu avec mise en forme » : le gras, l'italique, le code, les listes, les titres et les liens de l'écriture
 * courante des IA (« **gras** », « `code` », « - point »), lus dans une valeur.
 *
 * Le texte vient d'une IA ou d'un serveur : rien de ce qu'il contient n'est cru. L'analyse ne rend que des textes et quelques
 * adresses vérifiées ; chaque cible en fait ses propres éléments, jamais du HTML relu. Elle se fait en un temps
 * proportionnel à la longueur, quelle que soit l'imbrication.
 *
 * Elle lit aussi un texte qui n'est pas fini (une réponse écrite peu à peu) : un gras ou un bloc de code ouvert s'applique
 * déjà à la dernière ligne, et un signe à moitié écrit attend la suite au lieu d'apparaître puis de disparaître.
 *
 * La même analyse est écrite en Swift, en Kotlin et en C# ; les mêmes textes y sont joués (tests/mise-en-forme.test.ts).
 */

export interface MorceauMisEnForme {
  texte: string;
  gras: boolean;
  italique: boolean;
  code: boolean;
  /** Une adresse https, mailto ou tel, vérifiée ; vide sinon. */
  lien: string;
}

export interface BlocMisEnForme {
  genre: 'paragraphe' | 'titre' | 'point' | 'code' | 'trait' | 'tableau';
  /** La profondeur dans une liste : 0 hors d'une liste, ou pour un point de premier niveau. */
  retrait: number;
  /** Un titre : 1 à 6. Un point numéroté : son numéro ; 0 pour une puce. */
  nombre: number;
  /** Un point numéroté. */
  numerote: boolean;
  /** Un bloc de code : son texte. */
  code: string;
  morceaux: MorceauMisEnForme[];
  /** Un tableau : le côté où se range chaque colonne (gauche, centre ou droite). `nombre` les compte. */
  colonnes: string[];
  /** Un tableau : ses rangées, la première pour les titres ; une rangée peut être plus courte que les titres. */
  rangees: MorceauMisEnForme[][][];
}

/**
 * L'adresse d'un lien écrit dans le texte, si elle est sûre ; vide sinon. Seulement https (avec un nom de serveur, sans
 * « compte@ » qui déguise l'adresse), mailto vers une adresse, et tel vers un numéro (ni « * » ni « # » : un code d'opérateur).
 */
export function adresseDeLien(adresse: string): string {
  if (adresse.length > 2048) return '';
  for (let i = 0; i < adresse.length; i++) {
    const c = adresse.charCodeAt(i);
    // Espaces, caractères de contrôle, caractères invisibles ou qui changent le sens de lecture, guillemets, barre inversée.
    if (c <= 32 || (c >= 127 && c <= 160) || c === 34 || c === 39 || c === 60 || c === 62 || c === 92 || c === 96 || c === 173 || (c >= 0x2000 && c <= 0x206f) || c === 0x3000 || c === 0xfeff) return '';
  }
  const bas = adresse.slice(0, 8).toLowerCase();
  if (bas === 'https://') {
    let fin = 8;
    while (fin < adresse.length && !'/?#'.includes(adresse[fin])) fin++;
    const serveur = adresse.slice(8, fin);
    return serveur === '' || serveur.startsWith('.') || serveur.startsWith(':') || serveur.includes('@') || serveur.includes('%') ? '' : adresse;
  }
  if (bas.startsWith('mailto:')) {
    const question = adresse.indexOf('?');
    const destinataire = adresse.slice(7, question < 0 ? adresse.length : question);
    const arobase = destinataire.indexOf('@');
    if (arobase <= 0 || arobase >= destinataire.length - 1 || destinataire.indexOf('@', arobase + 1) >= 0) return '';
    // Un objet et un texte, rien d'autre : « attach= » joindrait un fichier de l'appareil, « bcc= » un destinataire caché.
    if (question >= 0) for (const reglage of adresse.slice(question + 1).split('&')) if (!/^(subject|body)=/i.test(reglage)) return '';
    return adresse;
  }
  if (bas.startsWith('tel:')) {
    let chiffres = 0;
    for (let i = 4; i < adresse.length; i++) {
      if (adresse[i] >= '0' && adresse[i] <= '9') chiffres++;
      else if (!'+-.()'.includes(adresse[i])) return '';
    }
    return chiffres > 0 && adresse.length <= 40 ? adresse : '';
  }
  return '';
}

/** Un signe lu dans une ligne de texte. « c » : t texte, k code, * ou _ un signe d'emphase, [ ou ! une ouverture, ] une fermeture. */
interface Signe {
  c: string;
  debut: number;
  fin: number;
  nombre: number;
  ouvre: boolean;
  ferme: boolean;
  fermeGras: boolean;
  fermeItalique: boolean;
  ouvreGras: boolean;
  ouvreItalique: boolean;
  /** Une ouverture de lien ou d'image : le rang du signe qui la ferme, ou -1. */
  jusqua: number;
  lien: string;
}

/** Une lettre ou un chiffre, de toute écriture ; par unité UTF-16, pour que chaque cible compte pareil. */
function estMot(c: number): boolean {
  if (c < 192) return (c >= 48 && c <= 57) || (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || c === 170 || c === 181 || c === 186;
  return c !== 215 && c !== 247 && !(c >= 0x2000 && c <= 0x2bff) && !(c >= 0x3000 && c <= 0x303f) && !(c >= 0xd800 && c <= 0xf8ff) && c < 0xfe00;
}

function estBlanc(c: number): boolean {
  return c === 32 || c === 9 || c === 10 || c === 160 || (c >= 0x2000 && c <= 0x200a) || c === 0x202f || c === 0x3000;
}

/** Un signe de ponctuation ASCII : « \* » l'écrit tel quel. */
function estSigne(c: number): boolean {
  return (c >= 33 && c <= 47) || (c >= 58 && c <= 64) || (c >= 91 && c <= 96) || (c >= 123 && c <= 126);
}

/**
 * « (adresse) » ou « (adresse "titre") », à partir de la parenthèse ouvrante. Rend la position après la parenthèse
 * fermante ; -1 : ce n'est pas un lien ; -2 : le texte s'arrête au milieu. L'adresse lue est dans `lue`.
 */
function lireDestination(t: string, depart: number, lue: { adresse: string }): number {
  const n = t.length;
  let i = depart + 1;
  while (i < n && t[i] === ' ') i++;
  const debut = i;
  let profondeur = 0;
  for (; i < n; i++) {
    const c = t.charCodeAt(i);
    if (c === 40) {
      profondeur++;
      if (profondeur > 3) return -1;
    } else if (c === 41) {
      if (profondeur === 0) break;
      profondeur--;
    } else if (c === 10) return -1;
    else if (c === 32) break;
  }
  if (i >= n) return -2;
  lue.adresse = t.slice(debut, i);
  if (lue.adresse.length > 2 && lue.adresse[0] === '<' && lue.adresse[lue.adresse.length - 1] === '>') lue.adresse = lue.adresse.slice(1, -1);
  while (i < n && t[i] === ' ') i++;
  if (i >= n) return -2;
  if (t[i] === '"') {
    i++;
    while (i < n && t[i] !== '"' && t[i] !== '\n') i++;
    if (i >= n) return -2;
    if (t[i] !== '"') return -1;
    i++;
    while (i < n && t[i] === ' ') i++;
    if (i >= n) return -2;
  }
  return t[i] === ')' ? i + 1 : -1;
}

/** Où s'arrête une adresse écrite seule dans le texte (« voir https://exemple.org/page. »). */
function finDAdresse(t: string, depart: number): number {
  let i = depart;
  let profondeur = 0;
  for (; i < t.length; i++) {
    const c = t.charCodeAt(i);
    if (c <= 32 || c === 34 || c === 42 || c === 60 || c === 62 || (c >= 91 && c <= 94) || c === 96 || (c >= 123 && c <= 160) || c === 171 || c === 187 || (c >= 0x2000 && c <= 0x206f) || c === 0x3000) break;
    if (c === 40) profondeur++;
    else if (c === 41) {
      if (profondeur === 0) break;
      profondeur--;
    }
  }
  while (i > depart && ".,;:!?'_".includes(t[i - 1])) i--;
  return i;
}

/** Le texte d'un bloc, en morceaux. « enCours » : le bloc est le dernier, la suite peut encore arriver. */
function morceauxDuTexte(t: string, enCours: boolean): MorceauMisEnForme[] {
  const n = t.length;
  const derniereLigne = enCours ? t.lastIndexOf('\n') + 1 : n + 1;
  const signes: Signe[] = [];
  const ajouter = (c: string, debut: number, fin: number, nombre: number): Signe => {
    const s: Signe = { c, debut, fin, nombre, ouvre: false, ferme: false, fermeGras: false, fermeItalique: false, ouvreGras: false, ouvreItalique: false, jusqua: -1, lien: '' };
    signes.push(s);
    return s;
  };
  // Chaque suite d'accents graves et la suivante de même longueur : un code se ferme par autant d'accents qu'il s'ouvre.
  const suivante = new Map<number, number>();
  {
    const parLongueur = new Map<number, number>();
    let i = n - 1;
    while (i >= 0) {
      if (t[i] !== '`') {
        i--;
        continue;
      }
      let j = i;
      while (j >= 0 && t[j] === '`') j--;
      const longueur = i - j;
      suivante.set(j + 1, parLongueur.get(longueur) ?? -1);
      parLongueur.set(longueur, j + 1);
      i = j;
    }
  }

  // 1. Les signes, de gauche à droite.
  const ouvertes: number[] = [];
  let i = 0;
  let debutTexte = 0;
  const finirTexte = (fin: number) => {
    if (fin > debutTexte) ajouter('t', debutTexte, fin, 0);
  };
  while (i < n) {
    const c = t[i];
    const avant = i > 0 ? t.charCodeAt(i - 1) : 32;
    if (c === '\\' && i + 1 < n && estSigne(t.charCodeAt(i + 1))) {
      finirTexte(i);
      debutTexte = i + 1;
      i += 2;
      // « \` » : toute la suite d'accents est du texte.
      if (t[i - 1] === '`') while (i < n && t[i] === '`') i++;
    } else if (c === '`') {
      let j = i;
      while (j < n && t[j] === '`') j++;
      const fermante = suivante.get(i) ?? -1;
      if (fermante >= 0) {
        finirTexte(i);
        ajouter('k', j, fermante, 0);
        i = fermante + (j - i);
        debutTexte = i;
      } else if (i >= derniereLigne && !estMot(avant)) {
        finirTexte(i);
        if (j < n) ajouter('k', j, n, 0);
        i = n;
        debutTexte = n;
      } else i = j;
    } else if (c === '*' || c === '_') {
      let j = i;
      while (j < n && t[j] === c) j++;
      const apres = j < n ? t.charCodeAt(j) : 32;
      finirTexte(i);
      const s = ajouter(c, i, j, j - i);
      s.ouvre = !estBlanc(apres) && (c === '*' || !estMot(avant));
      s.ferme = !estBlanc(avant) && (c === '*' || !estMot(apres));
      i = j;
      debutTexte = i;
    } else if (c === '[' || (c === '!' && i + 1 < n && t[i + 1] === '[')) {
      finirTexte(i);
      const fin = c === '[' ? i + 1 : i + 2;
      ouvertes.push(signes.length);
      ajouter(c, i, fin, 0);
      i = fin;
      debutTexte = i;
    } else if (c === ']') {
      const ouvrante = ouvertes.pop();
      if (ouvrante === undefined || i + 1 >= n || t[i + 1] !== '(') {
        i++;
        continue;
      }
      const lue = { adresse: '' };
      let fin = lireDestination(t, i + 1, lue);
      // L'adresse n'est pas finie d'écrire : le texte s'affiche déjà, sans lien.
      if (fin === -2 && i >= derniereLigne) {
        fin = n;
        lue.adresse = '';
      }
      if (fin < 0) {
        i++;
        continue;
      }
      finirTexte(i);
      const s = signes[ouvrante];
      s.jusqua = signes.length;
      s.lien = adresseDeLien(lue.adresse);
      ajouter(']', i, fin, 0);
      // Un lien n'en contient pas un autre : les ouvertures d'avant restent du texte.
      if (s.c === '[') ouvertes.length = 0;
      i = fin;
      debutTexte = i;
    } else if ((c === 'h' || c === 'H') && !estMot(avant) && t.slice(i, i + 8).toLowerCase() === 'https://') {
      const fin = finDAdresse(t, i);
      const adresse = adresseDeLien(t.slice(i, fin));
      if (adresse === '') {
        // Déjà lue jusqu'au bout : on ne la relit pas (« https://https://https://… »).
        i = fin > i + 8 ? fin : i + 8;
        continue;
      }
      finirTexte(i);
      ajouter('t', i, fin, 0).lien = adresse;
      i = fin;
      debutTexte = i;
    } else i++;
  }
  finirTexte(n);

  // 2. Le gras et l'italique : chaque ouverture attend sa fermeture ; une plus récente remplace celle qui attendait.
  const attente: { [cle: string]: number } = { '*g': -1, '*i': -1, _g: -1, _i: -1 };
  const annuler = (cle: string) => {
    const s = signes[attente[cle]];
    if (cle[1] === 'g') {
      s.ouvreGras = false;
      s.nombre += 2;
    } else {
      s.ouvreItalique = false;
      s.nombre += 1;
    }
    attente[cle] = -1;
  };
  for (let k = 0; k < signes.length; k++) {
    const s = signes[k];
    if (s.c !== '*' && s.c !== '_') continue;
    const g = s.c + 'g';
    const it = s.c + 'i';
    if (s.ferme) {
      if (s.nombre >= 2 && attente[g] >= 0) {
        s.fermeGras = true;
        s.nombre -= 2;
        attente[g] = -1;
      }
      if (s.nombre >= 1 && attente[it] >= 0) {
        s.fermeItalique = true;
        s.nombre -= 1;
        attente[it] = -1;
      }
    }
    if (s.ouvre) {
      if (s.nombre >= 2) {
        if (attente[g] >= 0) annuler(g);
        s.ouvreGras = true;
        s.nombre -= 2;
        attente[g] = k;
      }
      if (s.nombre >= 1) {
        if (attente[it] >= 0) annuler(it);
        s.ouvreItalique = true;
        s.nombre -= 1;
        attente[it] = k;
      }
    }
    // Le dernier signe du texte, à moitié écrit (« mot ** », « **gras* ») : il attend la suite.
    if (enCours && s.fin === n && s.nombre > 0 && (s.debut === 0 || estBlanc(t.charCodeAt(s.debut - 1)) || attente[g] >= 0 || attente[it] >= 0)) s.nombre = 0;
  }
  for (const cle of ['*g', '*i', '_g', '_i']) {
    if (attente[cle] < 0) continue;
    const s = signes[attente[cle]];
    if (s.debut < derniereLigne || (s.debut > 0 && estMot(t.charCodeAt(s.debut - 1)))) annuler(cle);
  }

  // 3. Les morceaux.
  const morceaux: MorceauMisEnForme[] = [];
  let gras = 0;
  let italique = 0;
  let lien = '';
  let finLien = -1;
  const ecrire = (texte: string, code: boolean, propre: string) => {
    if (texte === '') return;
    const adresse = finLien >= 0 ? lien : propre;
    const dernier = morceaux[morceaux.length - 1];
    if (dernier !== undefined && dernier.gras === gras > 0 && dernier.italique === italique > 0 && dernier.code === code && dernier.lien === adresse) dernier.texte += texte;
    else morceaux.push({ texte, gras: gras > 0, italique: italique > 0, code, lien: adresse });
  };
  for (let k = 0; k < signes.length; k++) {
    const s = signes[k];
    if (s.c === 't') ecrire(t.slice(s.debut, s.fin), false, s.lien);
    else if (s.c === 'k') {
      let code = t.slice(s.debut, s.fin).replaceAll('\n', ' ');
      if (code.length > 2 && code[0] === ' ' && code[code.length - 1] === ' ' && [...code].some((l) => !estBlanc(l.charCodeAt(0)))) code = code.slice(1, -1);
      ecrire(code, true, '');
    } else if (s.c === '[') {
      if (s.jusqua < 0) ecrire('[', false, '');
      else {
        lien = s.lien;
        finLien = s.jusqua;
      }
    } else if (s.c === '!') {
      // Une image est ignorée, avec sa description : rien n'est demandé à un autre serveur.
      if (s.jusqua >= 0) k = s.jusqua;
      else if (s.debut >= derniereLigne) break;
      else ecrire('![', false, '');
    } else if (s.c === ']') {
      if (k === finLien) finLien = -1;
    } else {
      if (s.fermeGras) gras--;
      if (s.fermeItalique) italique--;
      ecrire(s.c.repeat(s.nombre), false, '');
      if (s.ouvreGras) gras++;
      if (s.ouvreItalique) italique++;
    }
  }
  return morceaux;
}

/** Sans les espaces ni les tabulations du début et de la fin. */
function rogner(t: string): string {
  let debut = 0;
  let fin = t.length;
  while (debut < fin && (t[debut] === ' ' || t[debut] === '\t')) debut++;
  while (fin > debut && (t[fin - 1] === ' ' || t[fin - 1] === '\t')) fin--;
  return t.slice(debut, fin);
}

/**
 * Les cellules d'une ligne « | a | b | » : « \| » est une barre dans une cellule. Au-delà de 64, ce n'est plus un tableau qu'on
 * lit, et la soixante-cinquième suffit à le dire.
 */
function cellulesDe(ligne: string): string[] {
  const cellules: string[] = [];
  let cellule = '';
  let fermee = false;
  for (let i = ligne[0] === '|' ? 1 : 0; i < ligne.length && cellules.length <= 64; i++) {
    fermee = false;
    if (ligne[i] === '\\' && ligne[i + 1] === '|') {
      cellule += '|';
      i++;
    } else if (ligne[i] === '|') {
      cellules.push(rogner(cellule));
      cellule = '';
      fermee = true;
    } else cellule += ligne[i];
  }
  if (!fermee && cellules.length <= 64) cellules.push(rogner(cellule));
  return cellules;
}

/** Le côté d'une colonne, lu dans la ligne sous les titres (« :--- », « :-: », « ---: ») ; vide : ce n'est pas cette ligne. */
function coteDe(cellule: string): string {
  const debut = cellule[0] === ':' ? 1 : 0;
  const fin = cellule.length > debut && cellule[cellule.length - 1] === ':' ? cellule.length - 1 : cellule.length;
  if (fin <= debut) return '';
  for (let i = debut; i < fin; i++) if (cellule[i] !== '-') return '';
  return fin === cellule.length ? 'gauche' : debut === 1 ? 'centre' : 'droite';
}

/**
 * Les colonnes d'un tableau qui commencerait à cette ligne ; vide : ce n'en est pas un. Sans la ligne des tirets, encore à
 * écrire, une ligne « | a | b | » en fin de texte est déjà un tableau : ses barres n'apparaissent pas pour disparaître ensuite.
 */
function colonnesDuTableau(titres: string, suite: string | undefined, derniere: boolean): string[] {
  if (titres.indexOf('|') < 0) return [];
  const cellules = cellulesDe(titres);
  if (cellules.length > 64) return [];
  const pasEncore = suite === undefined || (derniere && suite === '');
  if (pasEncore) return titres[0] === '|' && titres.length > 1 && (titres[1] === ' ' || titres[titres.length - 1] === '|') ? cellules.map(() => 'gauche') : [];
  if (suite.indexOf('|') < 0) return [];
  if (derniere && titres[0] === '|') {
    let i = 0;
    while (i < suite.length && '|-: \t'.includes(suite[i])) i++;
    if (i === suite.length && suite[0] === '|') return cellules.map((_, k) => coteDe(cellulesDe(suite)[k] ?? '') || 'gauche');
  }
  const cotes = cellulesDe(suite).map(coteDe);
  return cotes.length === cellules.length && cotes.every((c) => c !== '') && (cotes.length > 1 || titres[0] === '|') ? cotes : [];
}

/** Les blocs d'un texte : paragraphes, titres, points de liste, blocs de code, tableaux et traits de séparation. */
export function analyserMiseEnForme(source: string): BlocMisEnForme[] {
  const lignes = source.replaceAll('\r\n', '\n').replaceAll('\r', '\n').replaceAll('\0', '').split('\n');
  const blocs: BlocMisEnForme[] = [];
  const textes: string[][] = [];
  // Les décalages des listes ouvertes, de la plus large à la plus rentrée, et le dernier numéro de chacune (0 : des puces).
  const listes: number[] = [];
  const numeros: number[] = [];
  let ouvert = -1;
  const poser = (genre: BlocMisEnForme['genre'], retrait: number, nombre: number, numerote: boolean, texte: string[]): number => {
    blocs.push({ genre, retrait, nombre, numerote, code: '', morceaux: [], colonnes: [], rangees: [] });
    textes.push(texte);
    return blocs.length - 1;
  };
  const refermer = (garder: number) => {
    listes.length = garder;
    numeros.length = garder;
  };
  /** Sous un point de liste, un texte décalé lui appartient ; sinon la liste est finie. */
  const retraitDe = (decalage: number): number => {
    let garder = listes.length;
    while (garder > 0 && (decalage < 2 || listes[garder - 1] >= decalage)) garder--;
    refermer(garder);
    return garder;
  };
  for (let i = 0; i < lignes.length; i++) {
    const ligne = lignes[i];
    const derniere = i === lignes.length - 1;
    let debut = 0;
    let decalage = 0;
    while (debut < ligne.length && (ligne[debut] === ' ' || ligne[debut] === '\t')) {
      decalage += ligne[debut] === '\t' ? 4 : 1;
      debut++;
    }
    let fin = ligne.length;
    while (fin > debut && (ligne[fin - 1] === ' ' || ligne[fin - 1] === '\t')) fin--;
    const reste = ligne.slice(debut, fin);
    if (reste === '') {
      ouvert = -1;
      continue;
    }
    const c = reste[0];
    let memes = 0;
    while (memes < reste.length && reste[memes] === c) memes++;

    // La dernière ligne n'est qu'un signe à moitié écrit : il attend la suite.
    if (derniere && memes === reste.length && memes <= 2 && '`~-_*|'.includes(c)) continue;

    // Un bloc de code : jusqu'à la même clôture, ou jusqu'à la fin si elle n'est pas encore écrite.
    if ((c === '`' || c === '~') && memes >= 3 && (c === '~' || reste.indexOf('`', memes) < 0)) {
      const b = poser('code', retraitDe(decalage), 0, false, []);
      const contenu: string[] = [];
      for (i++; i < lignes.length; i++) {
        const l = lignes[i];
        let p = 0;
        while (p < l.length && (l[p] === ' ' || l[p] === '\t')) p++;
        let q = p;
        while (q < l.length && l[q] === c) q++;
        let r = q;
        while (r < l.length && (l[r] === ' ' || l[r] === '\t')) r++;
        if (q > p && r === l.length && (q - p >= memes || i === lignes.length - 1)) break;
        // Le code perd le décalage de sa clôture.
        let retire = 0;
        while (retire < decalage && retire < p && l[retire] === ' ') retire++;
        contenu.push(l.slice(retire));
      }
      blocs[b].code = contenu.join('\n');
      ouvert = -1;
      continue;
    }

    // Un trait de séparation : « --- », « * * * ».
    if (c === '-' || c === '*' || c === '_') {
      let signes = 0;
      let p = 0;
      while (p < reste.length && (reste[p] === c || reste[p] === ' ' || reste[p] === '\t')) {
        if (reste[p] === c) signes++;
        p++;
      }
      if (p === reste.length && signes >= 3) {
        refermer(0);
        poser('trait', 0, 0, false, []);
        ouvert = -1;
        continue;
      }
    }

    if (c === '#' && memes <= 6 && (memes === reste.length || reste[memes] === ' ' || reste[memes] === '\t')) {
      let f = reste.length;
      while (f > memes && reste[f - 1] === '#') f--;
      // « # Titre ## » : les signes de la fin ne comptent que détachés (« # C# » garde le sien).
      if (f > memes && reste[f - 1] !== ' ' && reste[f - 1] !== '\t') f = reste.length;
      refermer(0);
      poser('titre', 0, memes, false, [rogner(reste.slice(memes, f))]);
      ouvert = -1;
      continue;
    }

    // Un point de liste : « - », « * », « + », « 1. », « 1) ».
    let marque = 0;
    let numero = 0;
    let numerote = false;
    if (c === '-' || c === '*' || c === '+') marque = 1;
    else {
      let p = 0;
      while (p < reste.length && p < 9 && reste[p] >= '0' && reste[p] <= '9') {
        numero = numero * 10 + reste.charCodeAt(p) - 48;
        p++;
      }
      if (p > 0 && p < reste.length && (reste[p] === '.' || reste[p] === ')')) {
        marque = p + 1;
        numerote = true;
      }
    }
    if (marque > 0 && marque < reste.length && reste[marque] !== ' ' && reste[marque] !== '\t') marque = 0;
    // « … en » puis « 1998. Il … » : un nombre au milieu d'un paragraphe n'ouvre une liste que s'il vaut 1.
    if (numerote && numero !== 1 && ouvert >= 0 && blocs[ouvert].genre === 'paragraphe' && listes.length === 0) marque = 0;
    if (marque > 0) {
      let garder = listes.length;
      while (garder > 1 && listes[garder - 1] > decalage) garder--;
      refermer(garder);
      // Six niveaux au plus : au-delà, les points restent au dernier.
      if (garder === 0 || (decalage >= listes[garder - 1] + 2 && garder < 6)) {
        listes.push(decalage);
        numeros.push(0);
      }
      const rang = listes.length - 1;
      const valeur = !numerote ? 0 : numeros[rang] > 0 ? numeros[rang] + 1 : numero;
      numeros[rang] = valeur;
      ouvert = poser('point', rang, valeur, numerote, [rogner(reste.slice(marque))]);
      continue;
    }

    // Un tableau : une ligne de titres, une ligne de tirets, puis une rangée par ligne qui a une barre.
    const suite = i + 1 < lignes.length ? rogner(lignes[i + 1]) : undefined;
    const colonnes = colonnesDuTableau(reste, suite, i + 2 >= lignes.length);
    if (colonnes.length > 0) {
      const b = poser('tableau', retraitDe(decalage), colonnes.length, false, []);
      const rangees: string[][] = [cellulesDe(reste)];
      for (i += 2; i < lignes.length && lignes[i].indexOf('|') >= 0; i++) rangees.push(cellulesDe(rogner(lignes[i])).slice(0, colonnes.length));
      const fini = i < lignes.length;
      i--;
      blocs[b].colonnes = colonnes;
      blocs[b].rangees = rangees.map((r, y) => r.map((t, x) => morceauxDuTexte(t, !fini && y === rangees.length - 1 && x === r.length - 1)));
      ouvert = -1;
      continue;
    }

    // Du texte : la suite du paragraphe ou du point ouvert, sinon un paragraphe.
    if (ouvert >= 0) textes[ouvert].push(reste);
    else ouvert = poser('paragraphe', retraitDe(decalage), 0, false, [reste]);
  }
  for (let b = 0; b < blocs.length; b++) blocs[b].morceaux = morceauxDuTexte(textes[b].join('\n'), b === blocs.length - 1);
  return blocs.filter((b) => b.genre === 'code' || b.genre === 'trait' || b.genre === 'point' || b.genre === 'tableau' || b.morceaux.length > 0);
}

/** Un nœud de page : sa balise, ses attributs, et ses enfants (des textes ou d'autres nœuds). */
export interface NoeudMisEnForme {
  b: string;
  a: { [nom: string]: string };
  e: (string | NoeudMisEnForme)[];
}

/**
 * Le texte d'un bloc de code. Une différence (des lignes « + », « - », « @@ » ou décalées d'une espace, dont une au moins
 * est ajoutée) reçoit une ligne par élément : l'application colore ce qui part et ce qui arrive. Le texte, lui, reste
 * exactement le même, copie comprise. Une simple liste de tirets n'est pas une différence.
 */
export function lignesDuCode(code: string): (NoeudMisEnForme | string)[] {
  const lignes = code.split('\n');
  if (!lignes.some((l) => l.startsWith('+')) || !lignes.every((l) => l === '' || '+-@ '.includes(l[0]))) return [code];
  return lignes.map((l, i): string | NoeudMisEnForme => {
    const fin = i < lignes.length - 1 ? '\n' : '';
    const sorte = l.startsWith('+') ? 'ajoute' : l.startsWith('-') ? 'retire' : '';
    return sorte === '' ? l + fin : { b: 'span', a: { class: `humalis-mef-${sorte}` }, e: [l + fin] };
  });
}

/** Les blocs en éléments de page : de vraies listes imbriquées, des titres sous ceux de la page, des liens vérifiés. */
export function arbreMisEnForme(blocs: BlocMisEnForme[]): NoeudMisEnForme[] {
  const racine: NoeudMisEnForme[] = [];
  const n = (b: string, a: { [nom: string]: string }, e: (string | NoeudMisEnForme)[]): NoeudMisEnForme => ({ b, a, e });
  const enLigne = (morceaux: MorceauMisEnForme[]): (string | NoeudMisEnForme)[] => {
    const sortie: (string | NoeudMisEnForme)[] = [];
    for (let i = 0; i < morceaux.length; i++) {
      const lien = morceaux[i].lien;
      const enfants: (string | NoeudMisEnForme)[] = [];
      for (; i < morceaux.length && morceaux[i].lien === lien; i++) {
        const m = morceaux[i];
        let e: string | NoeudMisEnForme = m.texte;
        if (m.code) e = n('code', { class: 'humalis-code-ligne' }, [e]);
        if (m.italique) e = n('em', {}, [e]);
        if (m.gras) e = n('strong', {}, [e]);
        enfants.push(e);
      }
      i--;
      if (lien === '') sortie.push(...enfants);
      else sortie.push(n('a', { href: lien, target: '_blank', rel: 'noopener noreferrer nofollow' }, enfants));
    }
    return sortie;
  };
  // Les listes ouvertes, de la plus large à la plus rentrée ; chacune finit par son point en cours.
  let listes: NoeudMisEnForme[] = [];
  const poser = (noeud: NoeudMisEnForme) => {
    if (listes.length === 0) racine.push(noeud);
    else {
      const points = listes[listes.length - 1].e;
      (points[points.length - 1] as NoeudMisEnForme).e.push(noeud);
    }
  };
  for (const bloc of blocs) {
    if (bloc.genre === 'point') {
      const sorte = bloc.numerote ? 'ol' : 'ul';
      listes = listes.slice(0, bloc.retrait + 1);
      if (listes.length === bloc.retrait + 1 && listes[bloc.retrait].b !== sorte) listes.pop();
      if (listes.length <= bloc.retrait) {
        const liste = n(sorte, bloc.numerote && bloc.nombre !== 1 ? { start: String(bloc.nombre) } : {}, []);
        poser(liste);
        listes.push(liste);
      }
      listes[listes.length - 1].e.push(n('li', {}, enLigne(bloc.morceaux)));
      continue;
    }
    listes = listes.slice(0, bloc.retrait);
    if (bloc.genre === 'trait') poser(n('hr', {}, []));
    else if (bloc.genre === 'tableau') {
      const rangee = (r: MorceauMisEnForme[][], balise: string) => n('tr', {}, bloc.colonnes.map((cote, x) => {
        const a: { [nom: string]: string } = balise === 'th' ? { scope: 'col' } : {};
        if (cote !== 'gauche') a.class = `humalis-mef-${cote}`;
        return n(balise, a, enLigne(r[x] ?? []));
      }));
      const parties = [n('thead', {}, [rangee(bloc.rangees[0], 'th')])];
      if (bloc.rangees.length > 1) parties.push(n('tbody', {}, bloc.rangees.slice(1).map((r) => rangee(r, 'td'))));
      poser(n('div', { class: 'humalis-mef-tableau', tabindex: '0' }, [n('table', {}, parties)]));
    }
    else if (bloc.genre === 'code') poser(n('pre', { tabindex: '0' }, [n('code', {}, lignesDuCode(bloc.code))]));
    else if (bloc.genre === 'titre') poser(n(`h${Math.min(6, bloc.nombre + 2)}`, { class: `humalis-mef-titre-${bloc.nombre}` }, enLigne(bloc.morceaux)));
    else poser(n('p', {}, enLigne(bloc.morceaux)));
  }
  return racine;
}

const echapper = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/** Le HTML écrit à la compilation, pour la valeur de départ : chaque texte et chaque attribut échappés. */
export function htmlMisEnForme(texte: string): string {
  const ecrire = (x: string | NoeudMisEnForme): string =>
    typeof x === 'string' ? echapper(x) : x.b === 'hr' ? '<hr>' : `<${x.b}${Object.entries(x.a).map(([nom, v]) => ` ${nom}="${echapper(v)}"`).join('')}>${x.e.map(ecrire).join('')}</${x.b}>`;
  return arbreMisEnForme(analyserMiseEnForme(texte)).map(ecrire).join('');
}

/**
 * Le script d'une page : « mettreEnForme(element, valeur) ». Chaque élément est créé par le navigateur, son texte posé comme
 * texte. Seuls les blocs qui ont changé sont refaits : une réponse qui s'écrit ne fait bouger que la fin, et un passage
 * choisi à la souris ou un bloc de code défilé de côté restent où ils sont.
 */
export const MISE_EN_FORME_JS = `const mettreEnForme = (() => {
  const __name = (f) => f;
${[adresseDeLien, estMot, estBlanc, estSigne, lireDestination, finDAdresse, morceauxDuTexte, rogner, cellulesDe, coteDe, colonnesDuTableau, analyserMiseEnForme, lignesDuCode, arbreMisEnForme].map((f) => `  ${f.toString()}\n`).join('')}
  const creerNoeud = (x) => {
    if (typeof x === 'string') return document.createTextNode(x);
    const element = document.createElement(x.b);
    for (const nom of Object.keys(x.a)) element.setAttribute(nom, x.a[nom]);
    for (const enfant of x.e) element.append(creerNoeud(enfant));
    return element;
  };
  const deja = new WeakMap();
  return (element, valeur) => {
    const texte = valeur === null || valeur === undefined ? '' : String(valeur);
    const avant = deja.get(element);
    if (avant === undefined) element.replaceChildren();
    else if (avant.texte === texte) return element;
    const arbre = arbreMisEnForme(analyserMiseEnForme(texte));
    const cles = arbre.map((x) => JSON.stringify(x));
    for (let i = 0; i < arbre.length; i++) {
      if (avant !== undefined && avant.cles[i] === cles[i]) continue;
      const neuf = creerNoeud(arbre[i]);
      if (i < element.children.length) element.children[i].replaceWith(neuf);
      else element.append(neuf);
    }
    while (element.children.length > arbre.length) element.lastElementChild.remove();
    deja.set(element, { texte, cles });
    return element;
  };
})();
`;
