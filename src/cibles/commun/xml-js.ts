/** Un moteur XML commun au programme, au navigateur et au serveur produit. */
const MOTEUR_XML = String.raw`
  /*ts type ElementXmlHumalis = {
    nom: string;
    attributs: [string, string][];
    contenu: (string | ElementXmlHumalis)[];
  }; */
  const profondeurMaxXmlHumalis = 256;
  // Une copie superficielle d’état React garde la même liste de contenu et donc la même ascendance.
  const parentsXmlHumalis = new WeakMap/*ts <ElementXmlHumalis['contenu'], ElementXmlHumalis> */();
  // Les caractères de NameStartChar puis de NameChar, selon XML 1.0.
  const debutNomXmlHumalis = ':A-Z_a-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u02FF\u0370-\u037D\u037F-\u1FFF\u200C-\u200D\u2070-\u218F\u2C00-\u2FEF\u3001-\uD7FF\uF900-\uFDCF\uFDF0-\uFFFD\u{10000}-\u{EFFFF}';
  const nomLuXmlHumalis = new RegExp('[' + debutNomXmlHumalis + '][' + debutNomXmlHumalis + '.0-9\u00B7\u0300-\u036F\u203F-\u2040-]*', 'uy');
  const caractereInterditXmlHumalis = /[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/u;
  const entitesXmlHumalis = new Map([
    ['amp', '&'], ['lt', '<'], ['gt', '>'], ['quot', '"'], ['apos', "'"],
  ]);

  function erreurXmlHumalis(ligne/*ts : number */, raison/*ts : string */)/*ts : never */ {
    throw new Error('Ligne ' + ligne + ' : XML : ' + raison);
  }

  function exigerTexteXmlHumalis(valeur/*ts : unknown */, ligne/*ts : number */) {
    if (typeof valeur !== 'string') erreurXmlHumalis(ligne, 'Un texte est attendu.');
    return valeur;
  }

  function verifierNomXmlHumalis(nom/*ts : string */, ligne/*ts : number */) {
    nomLuXmlHumalis.lastIndex = 0;
    if (nomLuXmlHumalis.exec(nom)?.[0] !== nom) erreurXmlHumalis(ligne, '« ' + nom + ' » est un nom invalide.');
  }

  function verifierTexteXmlHumalis(texte/*ts : string */, ligne/*ts : number */) {
    if (caractereInterditXmlHumalis.test(texte)) erreurXmlHumalis(ligne, 'Le texte contient un caractère interdit.');
  }

  function verifierProfondeurXmlHumalis(profondeur/*ts : number */, nom/*ts : string */, ligne/*ts : number */) {
    if (profondeur > profondeurMaxXmlHumalis) {
      erreurXmlHumalis(ligne, 'L’élément « ' + nom + ' » dépasse la limite de 256 éléments imbriqués.');
    }
  }

  function decoderXmlHumalis(texte/*ts : string */, ligne/*ts : number */) {
    return texte.replace(/&([^&;]*;)?/g, (reference, corps) => {
      if (!corps) erreurXmlHumalis(ligne, 'Une référence de caractère est incomplète.');
      const nom = corps.slice(0, -1);
      const entite = entitesXmlHumalis.get(nom);
      if (entite !== undefined) return entite;
      const nombre = /^#[0-9]+$/.test(nom) ? Number(nom.slice(1))
        : /^#x[0-9a-fA-F]+$/.test(nom) ? Number.parseInt(nom.slice(2), 16) : NaN;
      if (!Number.isInteger(nombre) || nombre > 0x10FFFF) {
        erreurXmlHumalis(ligne, 'La référence « ' + reference + ' » est inconnue ou invalide.');
      }
      const caractere = String.fromCodePoint(nombre);
      verifierTexteXmlHumalis(caractere, ligne);
      return caractere;
    });
  }

  /*ts export */ function lireXmlHumalis(entree/*ts : unknown */, ligne/*ts : number */)/*ts : ElementXmlHumalis */ {
    // XML lit les fins de ligne de toutes les plateformes comme un seul saut de ligne.
    const source = exigerTexteXmlHumalis(entree, ligne).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
    verifierTexteXmlHumalis(source, ligne);
    const pile/*ts : ElementXmlHumalis[] */ = [];
    let racine/*ts : ElementXmlHumalis | undefined */;
    let place = 0;
    const blancs = /[ \t\n\r]*/y;
    const declaration = /<\?xml[ \t\n]+version[ \t\n]*=[ \t\n]*(["'])1\.0\1(?:[ \t\n]+encoding[ \t\n]*=[ \t\n]*(["'])[A-Za-z][A-Za-z0-9._-]*\2)?(?:[ \t\n]+standalone[ \t\n]*=[ \t\n]*(["'])(?:yes|no)\3)?[ \t\n]*\?>/y;

    function commence(marque/*ts : string */) {
      return source.startsWith(marque, place);
    }

    function sauterBlancs() {
      const debut = place;
      blancs.lastIndex = place;
      blancs.exec(source);
      place = blancs.lastIndex;
      return place > debut;
    }

    function lireNom() {
      nomLuXmlHumalis.lastIndex = place;
      const lu = nomLuXmlHumalis.exec(source);
      if (!lu) erreurXmlHumalis(ligne, 'Un nom d’élément ou d’attribut est attendu.');
      place = nomLuXmlHumalis.lastIndex;
      return lu[0];
    }

    function jusqua(fin/*ts : string */, raison/*ts : string */) {
      const cloture = source.indexOf(fin, place);
      if (cloture < 0) erreurXmlHumalis(ligne, raison);
      const morceau = source.slice(place, cloture);
      place = cloture + fin.length;
      return morceau;
    }

    function ouvrir(parent/*ts : ElementXmlHumalis | undefined */) {
      place++;
      const nom = lireNom();
      verifierProfondeurXmlHumalis(pile.length + 1, nom, ligne);
      const element/*ts : ElementXmlHumalis */ = { nom, attributs: [], contenu: [] };
      const noms = new Set/*ts <string> */();
      while (true) {
        const separe = sauterBlancs();
        if (commence('/>') || commence('>')) break;
        if (!separe) erreurXmlHumalis(ligne, 'La balise « ' + nom + ' » est incomplète ou ses attributs ne sont pas séparés.');
        const cle = lireNom();
        if (noms.has(cle)) erreurXmlHumalis(ligne, 'L’attribut « ' + cle + ' » est répété dans « ' + nom + ' ».');
        noms.add(cle);
        sauterBlancs();
        if (!commence('=')) erreurXmlHumalis(ligne, 'Le signe « = » est attendu après l’attribut « ' + cle + ' ».');
        place++;
        sauterBlancs();
        const guillemet = source[place++];
        if (guillemet !== '"' && guillemet !== "'") erreurXmlHumalis(ligne, 'La valeur de l’attribut « ' + cle + ' » doit être entre guillemets.');
        const brut = jusqua(guillemet, 'La valeur de l’attribut « ' + cle + ' » est incomplète.');
        if (brut.includes('<')) erreurXmlHumalis(ligne, 'Le signe « < » est interdit dans l’attribut « ' + cle + ' ».');
        element.attributs.push([cle, decoderXmlHumalis(brut.replace(/[\t\n\r]/g, ' '), ligne)]);
      }
      if (parent) {
        parentsXmlHumalis.set(element.contenu, parent);
        parent.contenu.push(element);
      } else {
        if (racine) erreurXmlHumalis(ligne, 'Il ne peut y avoir qu’un élément racine : « ' + nom + ' » arrive après « ' + racine.nom + ' ».');
        racine = element;
      }
      if (commence('/>')) {
        place += 2;
      } else {
        place++;
        pile.push(element);
      }
    }

    if (declaration.exec(source)) place = declaration.lastIndex;
    while (place < source.length) {
      const parent = pile.at(-1);
      if (commence('<!--')) {
        place += 4;
        const commentaire = jusqua('-->', 'Un commentaire n’est pas fermé.');
        if (commentaire.includes('--') || commentaire.endsWith('-')) erreurXmlHumalis(ligne, 'Le double tiret est interdit dans un commentaire.');
      } else if (commence('<?')) {
        place += 2;
        const nom = lireNom();
        if (nom.toLowerCase() === 'xml') erreurXmlHumalis(ligne, 'La déclaration XML est invalide ou n’est pas au début.');
        if (!sauterBlancs() && !commence('?>')) erreurXmlHumalis(ligne, 'Un espace est attendu après « ' + nom + ' ».');
        jusqua('?>', 'L’instruction « ' + nom + ' » n’est pas fermée.');
      } else if (commence('<!DOCTYPE')) {
        erreurXmlHumalis(ligne, 'Les déclarations DOCTYPE sont interdites.');
      } else if (commence('<![CDATA[')) {
        if (!parent) erreurXmlHumalis(ligne, 'Une section CDATA doit être à l’intérieur d’un élément.');
        place += 9;
        parent.contenu.push(jusqua(']]>', 'Une section CDATA n’est pas fermée.'));
      } else if (commence('</')) {
        place += 2;
        const nom = lireNom();
        sauterBlancs();
        if (!commence('>')) erreurXmlHumalis(ligne, 'Le signe « > » est attendu à la fin de la balise « ' + nom + ' ».');
        if (!parent || parent.nom !== nom) erreurXmlHumalis(ligne, 'La balise de fermeture « ' + nom + ' » ne correspond pas à un élément ouvert.');
        pile.pop();
        place++;
      } else if (commence('<')) {
        ouvrir(parent);
      } else {
        const fin = source.indexOf('<', place);
        const brut = source.slice(place, fin < 0 ? source.length : fin);
        place += brut.length;
        if (parent) {
          if (brut.includes(']]>')) erreurXmlHumalis(ligne, 'Le signe « ]]> » est réservé à la fin d’une section CDATA.');
          parent.contenu.push(decoderXmlHumalis(brut, ligne));
        } else if (/[^ \n\t\r]/.test(brut)) {
          erreurXmlHumalis(ligne, 'Il y a du texte en dehors de l’élément racine.');
        }
      }
    }
    const nonFerme = pile.at(-1);
    if (nonFerme) erreurXmlHumalis(ligne, 'L’élément « ' + nonFerme.nom + ' » n’est pas fermé.');
    if (!racine) erreurXmlHumalis(ligne, 'Il manque un élément racine.');
    return racine;
  }

  /*ts export */ function creerXmlHumalis(nomLu/*ts : unknown */, texte/*ts : unknown */, paires/*ts : unknown */, ligne/*ts : number */)/*ts : ElementXmlHumalis */ {
    const nom = exigerTexteXmlHumalis(nomLu, ligne);
    verifierNomXmlHumalis(nom, ligne);
    if (!Array.isArray(paires)) erreurXmlHumalis(ligne, 'Une liste d’attributs est attendue.');
    const element/*ts : ElementXmlHumalis */ = { nom, attributs: [], contenu: [] };
    const noms = new Set/*ts <string> */();
    for (const paire of paires) {
      if (!Array.isArray(paire) || paire.length !== 2) erreurXmlHumalis(ligne, 'Un attribut doit avoir un nom et une valeur.');
      const cle = exigerTexteXmlHumalis(paire[0], ligne);
      const valeur = exigerTexteXmlHumalis(paire[1], ligne);
      verifierNomXmlHumalis(cle, ligne);
      verifierTexteXmlHumalis(valeur, ligne);
      if (noms.has(cle)) erreurXmlHumalis(ligne, 'L’attribut « ' + cle + ' » est répété dans « ' + nom + ' ».');
      noms.add(cle);
      element.attributs.push([cle, valeur]);
    }
    if (texte != null && texte !== '') {
      const contenu = exigerTexteXmlHumalis(texte, ligne);
      verifierTexteXmlHumalis(contenu, ligne);
      element.contenu.push(contenu);
    }
    return element;
  }

  /*ts export */ function nomXmlHumalis(element/*ts : unknown */, ligne/*ts : number */) {
    return exigerElementXmlHumalis(element, ligne).nom;
  }

  function exigerElementXmlHumalis(valeur/*ts : unknown */, ligne/*ts : number */)/*ts : ElementXmlHumalis */ {
    const element = valeur/*ts  as Partial<ElementXmlHumalis> | undefined */;
    if (typeof element?.nom !== 'string' || !Array.isArray(element.attributs) || !Array.isArray(element.contenu)) {
      erreurXmlHumalis(ligne, 'Un élément est attendu.');
    }
    return element/*ts  as ElementXmlHumalis */;
  }

  /*ts export */ function enfantsXmlHumalis(element/*ts : unknown */, ligne/*ts : number */) {
    return exigerElementXmlHumalis(element, ligne).contenu.filter(membre => typeof membre !== 'string');
  }

  /*ts export */ function enfantsXmlNomHumalis(nom/*ts : unknown */, element/*ts : unknown */, ligne/*ts : number */) {
    return enfantsXmlHumalis(element, ligne).filter(enfant => enfant.nom === nom);
  }

  /*ts export */ function premierEnfantXmlHumalis(nom/*ts : unknown */, element/*ts : unknown */, ligne/*ts : number */) {
    return exigerElementXmlHumalis(element, ligne).contenu.find(membre => typeof membre !== 'string' && membre.nom === nom)/*ts  as ElementXmlHumalis | undefined */;
  }

  /*ts export */ function attributXmlHumalis(nom/*ts : unknown */, element/*ts : unknown */, ligne/*ts : number */) {
    return exigerElementXmlHumalis(element, ligne).attributs.find(([cle]) => cle === nom)?.[1];
  }

  /*ts export */ function aAttributXmlHumalis(element/*ts : unknown */, nom/*ts : unknown */, ligne/*ts : number */) {
    return attributXmlHumalis(nom, element, ligne) !== undefined;
  }

  /*ts export */ function texteXmlHumalis(element/*ts : unknown */, ligne/*ts : number */) {
    const morceaux/*ts : string[] */ = [];
    function ajouter(noeud/*ts : ElementXmlHumalis */) {
      for (const membre of noeud.contenu) {
        if (typeof membre === 'string') morceaux.push(membre);
        else ajouter(membre);
      }
    }
    ajouter(exigerElementXmlHumalis(element, ligne));
    return morceaux.join('');
  }

  /*ts export */ function ajouterXmlHumalis(enfant/*ts : unknown */, element/*ts : unknown */, ligne/*ts : number */) {
    const parent = exigerElementXmlHumalis(element, ligne);
    let profondeur = 1;
    let ancetre = parentsXmlHumalis.get(parent.contenu);
    while (ancetre) {
      profondeur++;
      ancetre = parentsXmlHumalis.get(ancetre.contenu);
    }
    // Une copie garde la structure d’arbre, y compris si l’enfant est aussi le parent.
    function copier(noeud/*ts : ElementXmlHumalis */, hote/*ts : ElementXmlHumalis */, niveau/*ts : number */)/*ts : ElementXmlHumalis */ {
      verifierProfondeurXmlHumalis(niveau, noeud.nom, ligne);
      const copie/*ts : ElementXmlHumalis */ = {
        nom: noeud.nom,
        attributs: noeud.attributs.map(([nom, valeur]) => [nom, valeur]),
        contenu: [],
      };
      copie.contenu = noeud.contenu.map(membre => typeof membre === 'string' ? membre : copier(membre, copie, niveau + 1));
      parentsXmlHumalis.set(copie.contenu, hote);
      return copie;
    }
    parent.contenu.push(copier(exigerElementXmlHumalis(enfant, ligne), parent, profondeur + 1));
    return parent;
  }

  const caracteresEchappesXmlHumalis = new Map([
    ['&', '&amp;'], ['<', '&lt;'], ['>', '&gt;'], ['"', '&quot;'], ["'", '&apos;'],
    ['\t', '&#9;'], ['\n', '&#10;'], ['\r', '&#13;'],
  ]);

  /*ts export */ function enXmlHumalis(element/*ts : unknown */, ligne/*ts : number */) {
    const morceaux = ['<?xml version="1.0" encoding="UTF-8"?>'];
    function echapper(texte/*ts : string */, attribut/*ts : boolean */) {
      return texte.replace(attribut ? /[&<>"'\t\n\r]/g : /[&<>\r]/g, signe => caracteresEchappesXmlHumalis.get(signe) ?? signe);
    }
    function ecrire(noeud/*ts : ElementXmlHumalis */, profondeur/*ts : number */) {
      verifierProfondeurXmlHumalis(profondeur, noeud.nom, ligne);
      morceaux.push('<', noeud.nom);
      for (const [nom, valeur] of noeud.attributs) morceaux.push(' ', nom, '="', echapper(valeur, true), '"');
      if (noeud.contenu.length === 0) {
        morceaux.push('/>');
        return;
      }
      morceaux.push('>');
      for (const membre of noeud.contenu) {
        if (typeof membre === 'string') morceaux.push(echapper(membre, false));
        else ecrire(membre, profondeur + 1);
      }
      morceaux.push('</', noeud.nom, '>');
    }
    ecrire(exigerElementXmlHumalis(element, ligne), 1);
    return morceaux.join('');
  }

`;

/** Les annotations servent uniquement aux fichiers TypeScript générés. */
export const XML_JS = MOTEUR_XML.replace(/\/\*ts [\s\S]*?\*\//g, '');
export const XML_TS = MOTEUR_XML.replace(/\/\*ts ([\s\S]*?) \*\//g, '$1').replace(/^ {2}/gm, '');
