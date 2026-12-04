import { valeurSalonJs } from '../commun/salons-js.js';
import { valeurJeuJs } from '../commun/jeux-web.js';
import { valeurGpuJs } from '../commun/gpu-web.js';
import { estCombine, type Valeur, type Test, type TestCombine, type TypeValeur, type PartieVariable, type PartiesTexte } from '../../ri/types.js';
import { camel, chaine, pascal } from './noms.js';
import { operationGeneraliste, appelDeValeurJs, listeAvecFonctionJs } from './generaliste.js';
import { positionSure } from '../../ri/positions.js';

/** Ce qu'il faut savoir pour traduire une valeur : les types et les champs visibles. */
export interface Contexte {
  types: Map<string, TypeValeur>;
  /** Pour chaque identifiant de champ : le nom de sa variable d'état. */
  champs: Map<string, string>;
  /** Les variables qui peuvent ne pas encore avoir de valeur (« = rien ») : on y lit un champ avec « ?. ». */
  facultatives?: Set<string>;
  /** Les champs nombre et les cases à cocher : leur valeur n'est pas un texte. */
  sortes?: Map<string, 'nombre' | 'case'>;
  /**
   * Dans un événement qui change plusieurs fois une variable d'état (ou dans
   * une boucle) : la copie locale à jour qu'il lit (« panier » → « panierMaj »).
   */
  renommes?: Map<string, string>;
  /** Les filtres d'adresse de la page (« ?recherche=… ») : absents de l'adresse, ils valent null. */
  filtresAdresse?: Set<string>;
}

/** Le nom à lire pour une variable : sa copie à jour dans l'événement, sinon son nom. */
const nomLu = (nom: string, contexte: Contexte) => contexte.renommes?.get(nom) ?? camel(nom);

/** Le type TypeScript d'un type Humalis. Un type inconnu vient du serveur : `any`. */
export function typeTS(type: TypeValeur): string {
  switch (type.genre) {
    case 'suite':
      return `Iterable<${typeTS(type.de)}>`;
    case 'texte':
      return 'string';
    case 'decimal':
      return 'any';
    case 'octets':
      return 'Uint8Array';
    case 'elementXml':
      return 'any';
    case 'nombre':
      return 'number';
    case 'booleen':
      return 'boolean';
    case 'liste':
      return `${typeTS(type.de)}[]`;
    case 'sorte':
      return 'any';
    case 'donnee':
      // L'interface produite dans src/humalis/donnees.ts.
      return pascal(type.nom);
    case 'fiche':
      // Un renvoi d'un type à lui-même (« enfants : liste de noeuds ») : TypeScript n'en connaît pas les champs ici.
      // Un type à plusieurs formes : les champs d'une forme n'existent pas sur une autre.
      if (type.recursif || type.formes) return 'any';
      return `{ ${type.champs.map((c) => `${camel(c.nom)}: ${typeTS(c.type)}`).join('; ')} }`;
    // Une fonction passée comme valeur : elle reçoit et rend des valeurs que TypeScript ne peut pas toujours connaître.
    case 'fonction':
      return '((...valeurs: any[]) => any)';
    // Les canaux et les tâches vivent dans un programme : l'analyse les refuse ailleurs.
    case 'canal':
    case 'tache':
    case 'inconnu':
      return 'any';
  }
}

export function typeDe(valeur: Valeur, contexte: Contexte): TypeValeur {
  switch (valeur.type) {
    case 'test':
      return { genre: 'booleen' };
    case 'champ': {
      const sorte = contexte.sortes?.get(valeur.id);
      return sorte === 'nombre' ? { genre: 'nombre' } : sorte === 'case' ? { genre: 'booleen' } : { genre: 'texte' };
    }
    case 'texte':
      return { genre: 'texte' };
    case 'nombre':
    case 'calcul':
    case 'compte':
      return { genre: 'nombre' };
    case 'booleen':
    case 'utilisateur':
    case 'etatRequete':
    case 'mouvementReduit':
    case 'themeSombre':
    case 'themeAutomatique':
      return { genre: 'booleen' };
    case 'erreurRequete':
      return { genre: 'texte' };
    case 'liste':
      return { genre: 'liste', de: valeur.elements[0] ? typeDe(valeur.elements[0], contexte) : { genre: 'inconnu' } };
    case 'intervalle':
      return { genre: 'liste', de: { genre: 'nombre' } };
    case 'variable':
      return contexte.types.get(valeur.nom) ?? { genre: 'inconnu' };
    case 'fiche':
      return { genre: 'fiche', champs: valeur.champs.map((c) => ({ nom: c.nom, type: typeDe(c.valeur, contexte) })) };
    case 'agregat':
    case 'arrondi':
    case 'hasard':
    case 'joursEntre':
      return { genre: 'nombre' };
    case 'dateDuJour':
    case 'dateDecalee':
      return { genre: 'texte' };
    case 'champs':
    case 'filtre':
    case 'tri':
    case 'premiers':
    case 'groupement':
      return { genre: 'liste', de: { genre: 'inconnu' } };
    case 'premier':
    case 'element':
      return { genre: 'inconnu' };
    case 'listeRepetee':
      return { genre: 'liste', de: typeDe(valeur.valeur, contexte) };
    case 'operationNombre':
      return { genre: 'nombre' };
    case 'fonctionNommee':
      return { genre: 'fonction', retour: { genre: 'inconnu' } };
    // L'embarqué (la cible carte se sert de ces types) : « tension de sonde » est un nombre, « bouton est appuye » un booléen.
    case 'lectureBroche':
      return valeur.lecture === 'tension' ? { genre: 'nombre' } : { genre: 'booleen' };
    // Le niveau 5 : « etat » est un texte, « aucune commande depuis … » un booléen.
    case 'valeurRos':
      return valeur.lecture === 'etat' ? { genre: 'texte' } : { genre: 'booleen' };
    case 'listeBornee':
      return { genre: 'liste', de: valeur.de === 'booleen' ? { genre: 'booleen' } : { genre: 'nombre' } };
    case 'lectureBus':
      return valeur.operation === 'lireLigne' ? { genre: 'texte' } : { genre: 'liste', de: { genre: 'nombre' } };
    case 'appelPilote':
      return { genre: 'inconnu' };
    case 'canalVide':
      return { genre: 'canal', de: { genre: 'inconnu' } };
    case 'reception':
      return { genre: 'inconnu' };
    case 'tacheLancee':
      return { genre: 'tache' };
    case 'gpu':
      // La carte graphique (src/ri/gpu.ts) : une somme, une matrice, une liste de nombres.
      return valeur.operation === 'somme' ? { genre: 'nombre' } : valeur.operation === 'produitMatrices' ? { genre: 'liste', de: { genre: 'liste', de: { genre: 'nombre' } } } : { genre: 'liste', de: { genre: 'nombre' } };
    case 'jeu':
      // Les valeurs d'une partie (src/ri/jeux.ts) : vrai ou faux, un nombre, un point, ou la liste filtrée.
      if (valeur.operation === 'axe') return { genre: 'nombre' };
      if (valeur.operation === 'point') return { genre: 'fiche', champs: [{ nom: 'x', type: { genre: 'nombre' } }, { nom: 'y', type: { genre: 'nombre' } }] };
      if (valeur.operation === 'collisions') return typeDe(valeur.gauche!, contexte);
      return { genre: 'booleen' };
    case 'systeme':
      return valeur.operation === 'fichiers' ? { genre: 'liste', de: { genre: 'texte' } } : valeur.operation === 'existe' ? { genre: 'booleen' } : { genre: 'texte' };
    case 'fonctionAnonyme':
      return { genre: 'fonction', parametres: valeur.parametres.map((p) => p.type), retour: valeur.retour };
    case 'listeAvecFonction':
      if (valeur.operation === 'transformer') return { genre: 'liste', de: valeur.rendu };
      if (valeur.operation === 'cumuler') return valeur.depart ? typeDe(valeur.depart, contexte) : valeur.rendu;
      return typeDe(valeur.liste, contexte);
    case 'localeChargee':
      return typeDe(valeur.depart, contexte);
    // Le multijoueur : la liste des autres joueurs (et ses champs), connecté, le code, l'événement reçu.
    case 'salon':
      return valeur.typeValeur ?? (valeur.operation === 'connecte' ? { genre: 'booleen' } : valeur.operation === 'evenement' ? { genre: 'inconnu' } : valeur.operation === 'joueurs' ? { genre: 'liste', de: { genre: 'inconnu' } } : { genre: 'texte' });
    case 'generaliste':
      switch (valeur.operation) {
        case 'trierDecimaux':
          return { genre: 'liste', de: { genre: 'decimal' } };
        case 'lireXml':
        case 'creerXml':
        case 'premierEnfantXml':
          return { genre: 'elementXml' };
        case 'enfantsXml':
        case 'enfantsXmlNom':
          return { genre: 'liste', de: { genre: 'elementXml' } };
        case 'nomXml':
        case 'attributXml':
        case 'texteXml':
        case 'enXml':
          return { genre: 'texte' };
        case 'aAttributXml':
          return { genre: 'booleen' };
        case 'agregatDecimal':
        case 'decimalDuServeur':
        case 'enDecimal':
        case 'additionDecimale':
        case 'soustractionDecimale':
        case 'produitDecimal':
        case 'divisionDecimale':
          return { genre: 'decimal' };
        case 'octetsDuServeur':
        case 'octetsDe':
          return { genre: 'octets' };
        case 'comparerDecimaux':
        case 'comparerOctets':
        case 'compterOctets':
        case 'elementOctets':
          return { genre: 'nombre' };
        case 'texteDesOctets':
        case 'formaterDecimal':
          return { genre: 'texte' };
        case 'decouper':
        case 'cles':
          return { genre: 'liste', de: { genre: 'texte' } };
        case 'joindre':
        case 'caracteres':
        case 'sansEspaces':
        case 'enJson':
          return { genre: 'texte' };
        case 'place':
        case 'enNombre':
          return { genre: 'nombre' };
        case 'aLaCle':
          return { genre: 'booleen' };
        default:
          return { genre: 'inconnu' };
      }
    case 'operationTexte':
      return valeur.operation === 'longueur' ? { genre: 'nombre' } : { genre: 'texte' };
    case 'remplacement':
      return { genre: 'texte' };
    case 'appel':
    case 'champDonnee':
    case 'rien':
      return { genre: 'inconnu' };
  }
}

/** « changer client.adresse.rue par v » : la fiche recopiée, le champ visé changé (`{ ...client, adresse: { ...client.adresse, rue: v } }`). */
export function ficheAvec(base: string, champs: string[], valeur: string): string {
  const [premier, ...reste] = champs;
  const nom = camel(premier);
  return `{ ...${base}, ${nom}: ${reste.length > 0 ? ficheAvec(`${base}.${nom}`, reste, valeur) : valeur} }`;
}

/** Une expression TypeScript. */
export function expression(valeur: Valeur, contexte: Contexte): string {
  switch (valeur.type) {
    case 'test':
      return `(${condition(valeur.test, contexte)})`;
    case 'texte': {
      // Un texte en plusieurs langues : t({ fr: '…', en: '…' }) choisit selon la langue de la personne.
      if (valeur.versions) {
        return `t({ ${valeur.versions.map((v) => `${v.code}: ${texteTS(v.parties, contexte, v.code)}`).join(', ')} })`;
      }
      return texteTS(valeur.parties, contexte);
    }
    case 'nombre':
      return String(valeur.valeur);
    case 'booleen':
      return String(valeur.valeur);
    case 'liste':
      return `[${valeur.elements.map((e) => expression(e, contexte)).join(', ')}]`;
    // « de 1 a 3 » : les entiers du début à la fin, 10 000 au plus.
    case 'intervalle':
      return `((debut, fin) => Array.from({ length: Math.max(0, Math.min(10000, Math.floor(Number(fin)) - Math.floor(Number(debut)) + 1)) }, (_, i) => Math.floor(Number(debut)) + i))(${expression(valeur.debut, contexte)}, ${expression(valeur.fin, contexte)})`;
    case 'variable':
      return nomLu(valeur.nom, contexte);
    case 'champ': {
      const variable = contexte.champs.get(valeur.id) ?? camel(valeur.id);
      // L'état d'un champ nombre est le texte écrit ; sa valeur, ce nombre (la virgule vaut un point).
      return contexte.sortes?.get(valeur.id) === 'nombre' ? `Number(${variable}.replace(',', '.'))` : variable;
    }
    case 'calcul': {
      // Un champ d'une donnée pas encore chargée (« produit?.prix ») compte pour 0 dans un calcul.
      const facultatif = (v: Valeur) => v.type === 'champDonnee' && v.objet.type === 'variable' && contexte.facultatives?.has(v.objet.nom);
      const membre = (v: Valeur) => (facultatif(v) ? `(${expression(v, contexte)} ?? 0)` : aParentheser(v) ? `(${expression(v, contexte)})` : expression(v, contexte));
      return `${membre(valeur.gauche)} ${valeur.operateur} ${membre(valeur.droite)}`;
    }
    case 'compte':
      return `${expression(valeur.liste, contexte)}.length`;
    case 'fiche':
      return `{ ${valeur.champs.map((c) => `${camel(c.nom)}: ${expression(c.valeur, contexte)}`).join(', ')} }`;
    case 'appel':
      if (valeur.valeur) return appelDeValeurJs(valeur.nom, nomLu(valeur.nom, contexte), valeur.arguments.map((a) => expression(a, contexte)));
      return `${valeur.attend ? '(await ' : ''}${camel(valeur.nom)}(${valeur.arguments.map((a) => expression(a, contexte)).join(', ')})${valeur.attend ? ')' : ''}`;
    case 'fonctionNommee':
      return camel(valeur.nom);
    // L'analyse les garde au programme en ligne de commande : une page React ne les écrit jamais.
    case 'systeme':
    case 'lectureBroche':
    case 'valeurRos':
    case 'listeBornee':
    case 'lectureBus':
    case 'appelPilote':
      throw new Error('les broches et les listes bornées s\'écrivent dans un micrologiciel (--cible carte)');
    case 'canalVide':
    case 'reception':
    case 'tacheLancee':
      return 'undefined';
    // « (n donne n * 2) » : chaque valeur reçue a son type TypeScript (le projet est en « strict »).
    case 'fonctionAnonyme': {
      const interieur: Contexte = { ...contexte, renommes: new Map([...(contexte.renommes ?? []), ...valeur.parametres.map((p): [string, string] => [p.nom, camel(p.nom)])]) };
      const corps = expression(valeur.corps, interieur);
      return `((${valeur.parametres.map((p) => `${camel(p.nom)}: ${typeTS(p.type)}`).join(', ')}) => ${corps.startsWith('{') ? `(${corps})` : corps})`;
    }
    case 'listeAvecFonction':
      return listeAvecFonctionJs(valeur, (v) => expression(v, contexte));
    case 'agregat':
    case 'arrondi':
    case 'hasard':
    case 'champs':
      return calculDeListe(valeur, (v) => expression(v, contexte));
    case 'dateDuJour':
    case 'dateDecalee':
    case 'joursEntre':
      return dateEnCode(valeur, (v) => expression(v, contexte));
    case 'operationTexte':
    case 'remplacement':
      // Un filtre absent de l'adresse (null) compte comme un texte vide : « minuscules de recherche ».
      return operationDeTexte(valeur, (v) =>
        v.type === 'variable' && contexte.filtresAdresse?.has(v.nom) ? `(${expression(v, contexte)} ?? '')` : expression(v, contexte),
      );
    case 'groupement':
      return `grouper(${expression(valeur.liste, contexte)}, (element) => element.${camel(valeur.champ)})`;
    case 'filtre':
    case 'tri':
    case 'premier':
    case 'premiers':
      return operationDeListe(valeur, (v) => expression(v, contexte), (test, champs) => {
        // Dans la condition, les noms des champs désignent ceux de chaque élément.
        const avant = contexte.renommes;
        const tous = new Map([...(avant ?? []), ...champs.map((c): [string, string] => [c, `element.${camel(c)}`])]);
        // Un champ qui porte le nom d'une variable de la page (« club ») : à droite d'une comparaison, c'est la variable.
        const ambigus = champs.filter((c) => contexte.types.has(c));
        const droite = ambigus.length ? new Map([...tous].filter(([nom]) => !ambigus.includes(nom))) : undefined;
        contexte.renommes = tous;
        const texte = condition(test, contexte, droite);
        contexte.renommes = avant;
        return texte;
      });
    case 'element':
    case 'listeRepetee':
    case 'operationNombre':
      return operationDeNombres(valeur, (v) => expression(v, contexte));
    case 'localeChargee':
      return `(${expression(valeur.cache, contexte)} ?? ${expression(valeur.depart, contexte)})`;
    // Les salons demandent le moteur Humalis : React les refuse avant d'écrire la page (cibles/salons.ts).
    case 'salon':
      return valeurSalonJs(valeur);
    case 'generaliste':
      return operationGeneraliste(valeur, (v) => expression(v, contexte));
    case 'champDonnee': {
      const facultatif = valeur.objet.type === 'variable' && contexte.facultatives?.has(valeur.objet.nom);
      return `${expression(valeur.objet, contexte)}${facultatif ? '?.' : '.'}${camel(valeur.champ)}`;
    }
    case 'rien':
      return 'null';
    case 'utilisateur':
      // Lu sur la session (src/humalis/session.tsx), jamais gardé par la page.
      return valeur.etat.startsWith('role:') ? `(utilisateur.personne?.role === '${valeur.etat.slice(5)}')` : `utilisateur.${valeur.etat}`;
    case 'mouvementReduit':
      // « réduire les animations » du système, suivi en direct (src/humalis/temps.ts).
      return 'mouvementReduit';
    case 'jeu':
      // Les jeux demandent le moteur Humalis : le projet React le refuse avant d'écrire cette page (projet.ts).
      return valeurJeuJs(valeur, (v) => expression(v, contexte));
    case 'gpu':
      // La carte graphique demande le moteur Humalis : le projet React le refuse (projet.ts).
      return valeurGpuJs(valeur, { x: (v) => expression(v, contexte), numero: () => 1, carte: true });
    case 'themeSombre':
      // Le thème affiché, suivi en direct (src/humalis/temps.ts).
      return 'themeSombre';
    case 'themeAutomatique':
      // Le thème suit celui du système, suivi en direct (src/humalis/temps.ts).
      return 'themeAutomatique';
    case 'etatRequete':
      // L'état de la requête de la variable (src/humalis/serveur.ts) : chargement, erreur ou introuvable.
      return `${camel(valeur.variable)}Req.statut === '${valeur.etat}'`;
    case 'erreurRequete':
      return `${camel(valeur.variable)}Req.message`;
  }
}

/**
 * Un texte et ses « {…} » en TypeScript : une chaîne, ou un gabarit. `langue`
 * est la langue d'une version (« en ») : les montants et les pluriels la suivent.
 */
function texteTS(parties: PartiesTexte, contexte: Contexte, langue?: string): string {
  if (parties.every((p) => 'texte' in p)) {
    return chaine(parties.map((p) => ('texte' in p ? p.texte : '')).join(''));
  }
  const morceaux = parties.map((p) => {
    if ('texte' in p) return p.texte.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${');
    // « {nombre de panier} » : le calcul lui-même, avec son habillage.
    if (p.expression) {
      const calcul = expression(p.expression, contexte);
      const habille = habillage(p, langue);
      return habille ? `\${${habille(calcul)}}` : `\${${calcul} ?? ''}`;
    }
    // « {p.prix} » : chaque morceau du chemin est un nom.
    const [premier, ...reste] = p.variable.split('.');
    // Le format français (décision F1) : « 28 000 », « 7 novembre 2026 ».
    const formater = 'variable' in p ? habillage(p, langue) : undefined;
    // Une variable « = rien » pas encore lue : rien ne s'affiche à la place du champ.
    if (reste.length > 0 && contexte.facultatives?.has(premier)) {
      const champ = `${nomLu(premier, contexte)}?.${reste.map(camel).join('.')}`;
      return formater ? `\${${formater(champ)}}` : `\${${champ} ?? ''}`;
    }
    const chemin = [nomLu(premier, contexte), ...reste.map(camel)].join('.');
    if (formater) return `\${${formater(chemin)}}`;
    const type = contexte.types.get(p.variable);
    if (type?.genre === 'liste') return `\${${chemin}.join(', ')}`;
    // Un vrai ou faux s'écrit en français, comme sur les autres cibles.
    if (type?.genre === 'booleen' || p.booleen) return `\${${chemin} ? 'vrai' : 'faux'}`;
    // Une valeur peut-être absente (« reglage?.boutique », une variable « = rien ») : rien, plutôt que « undefined ».
    return chemin.includes('?.') || contexte.facultatives?.has(premier) ? `\${${chemin} ?? ''}` : `\${${chemin}}`;
  });
  return `\`${morceaux.join('')}\``;
}

/**
 * Une adresse externe à trous (« https://wa.me/…?text={message} ») : après le « ? » ou le « # »,
 * chaque valeur est encodée (encodeURIComponent), pour qu'un « & », un « # » ou une espace ne
 * coupent pas l'adresse. Avant, la valeur reste telle quelle (une adresse entière donnée par l'API).
 */
export function adresseEncodee(valeur: Valeur, contexte: Contexte): string {
  if (valeur.type !== 'texte' || valeur.versions || valeur.parties.every((p) => 'texte' in p)) return expression(valeur, contexte);
  let requete = false;
  const morceaux = valeur.parties.map((p) => {
    if ('texte' in p) {
      if (/[?#]/.test(p.texte)) requete = true;
      // Un retour à la ligne s'écrit %0A dans une adresse.
      return p.texte.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${').replace(/\n/g, '%0A');
    }
    if (p.expression) {
      const calcul = expression(p.expression, contexte);
      return requete ? `\${encodeURIComponent(String(${calcul} ?? ''))}` : `\${${calcul} ?? ''}`;
    }
    const [premier, ...reste] = p.variable.split('.');
    const lu = [nomLu(premier, contexte), ...reste.map(camel)].join(contexte.facultatives?.has(premier) && reste.length > 0 ? '?.' : '.');
    // Une liste s'écrit comme dans un texte : ses éléments séparés par des virgules.
    const chemin = contexte.types.get(p.variable)?.genre === 'liste' ? `${lu}.join(', ')` : lu;
    return requete ? `\${encodeURIComponent(String(${chemin} ?? ''))}` : `\${${chemin} ?? ''}`;
  });
  return `\`${morceaux.join('')}\``;
}

/** Le contenu d'un élément dans du JSX : `Bienvenue`, `{nom}`, `{panier.join(', ')}`. */
export function contenuJSX(valeur: Valeur, contexte: Contexte): string {
  if (valeur.type === 'texte' && (valeur.parties.some((p) => 'texte' in p && (p.accent || p.code)) || valeur.versions?.some((v) => v.parties.some((p) => 'texte' in p && (p.accent || p.code))))) {
    const enfants = (parties: PartiesTexte) => parties.map((p) => {
      if ('texte' in p) return p.accent
        ? `<span className="humalis-accent">{${chaine(p.texte)}}</span>`
        : p.code ? `<code className="humalis-code-ligne">{${chaine(p.texte)}}</code>`
        : `{${chaine(p.texte)}}`;
      return contenuJSX({ type: 'texte', parties: [p] }, contexte);
    }).join('');
    if (valeur.versions) return valeur.versions.map((v) => `{langue === ${chaine(v.code)} && <>${enfants(v.parties)}</>}`).join('');
    return enfants(valeur.parties);
  }
  if (valeur.type === 'texte' && !valeur.versions && valeur.parties.every((p) => 'texte' in p)) {
    const texte = valeur.parties.map((p) => ('texte' in p ? p.texte : '')).join('');
    // Les caractères qui ont un sens en JSX passent par une chaîne.
    return /[{}<>\n]/.test(texte) || texte !== texte.trim() ? `{${chaine(texte)}}` : texte;
  }
  const type = typeDe(valeur, contexte);
  if (type.genre === 'liste' || type.genre === 'octets') return `{${expression(valeur, contexte)}.join(', ')}`;
  if (type.genre === 'booleen') return `{${expression(valeur, contexte)} ? 'vrai' : 'faux'}`;
  return `{${expression(valeur, contexte)}}`;
}

/**
 * « contient », « est dans », « commence par », « finit par » : un champ absent d'une fiche (plus ancienne que
 * le champ) ne correspond pas, sans planter. Un nom de variable, une liste ou un texte écrits tels quels sont
 * toujours là et se lisent sans protection.
 */
function methodeSure(cible: string, appel: string): string {
  const toujoursLa = /^[A-Za-z_$][\w$]*$/.test(cible) || /^\[[\s\S]*\]$/.test(cible) || /^(['"`])[\s\S]*\1$/.test(cible);
  return toujoursLa ? `${cible}.${appel}` : `(${cible}?.${appel} ?? false)`;
}

const OPERATEURS: Record<string, string> = {
  egal: '===',
  different: '!==',
  inferieur: '<',
  superieur: '>',
  inferieurOuEgal: '<=',
  superieurOuEgal: '>=',
};

/**
 * « a et b », « a ou b » en JavaScript : un « ou » est toujours entre parenthèses
 * (il se lit d'un bloc, même devant « && ( » dans le JSX), un « et » seulement dans un « ou ».
 */
export function combiner(test: TestCombine, ecrire: (t: Test) => string): string {
  const partie = (t: Test): string => {
    if (!estCombine(t)) return ecrire(t);
    const code = combiner(t, ecrire);
    // Un « ou » dans un « ou » se lit sans parenthèses de plus.
    return t.operateur === 'ou' && test.operateur === 'ou' ? code.slice(1, -1) : t.operateur === 'et' && test.operateur === 'ou' ? `(${code})` : code;
  };
  return test.operateur === 'et' ? `${partie(test.gauche)} && ${partie(test.droite)}` : `(${partie(test.gauche)} || ${partie(test.droite)})`;
}

/** Vrai si une valeur est sûrement un primitif (nombre, texte, booléen ou rien) : « === » suffit. */
export function estPrimitifEgal(v: Valeur, contexte: Contexte): boolean {
  if (v.type === 'nombre' || v.type === 'texte' || v.type === 'booleen' || v.type === 'rien') return true;
  const g = typeDe(v, contexte).genre;
  return g === 'nombre' || g === 'texte' || g === 'booleen';
}

/** Une condition TypeScript. */
export function condition(test: Test, contexte: Contexte, renommesDroite?: Map<string, string>): string {
  if (estCombine(test)) return combiner(test, (t) => condition(t, contexte, renommesDroite));
  if (test.negation) return `!(${condition({ ...test, negation: false }, contexte, renommesDroite)})`;
  const gauche = expression(test.gauche, contexte);
  const type = typeDe(test.gauche, contexte);
  // Dans « dont club est egal a club », la droite lit la variable de la page, pas le champ.
  const x = (v: Valeur) => {
    if (!renommesDroite) return expression(v, contexte);
    const avant = contexte.renommes;
    contexte.renommes = renommesDroite;
    const texte = expression(v, contexte);
    contexte.renommes = avant;
    return texte;
  };

  switch (test.operateur) {
    case 'dans':
      return methodeSure(x(test.droite!), `includes(${gauche})`);
    case 'vide':
      // Un champ absent d'une fiche reçue (« reglage.email ») compte comme vide, sans planter.
      return `(${gauche}?.length ?? 0) === 0`;
    case 'vrai':
      return type.genre === 'booleen' ? gauche : `${gauche} === true`;
    case 'faux':
      return type.genre === 'booleen' ? `!${gauche}` : `${gauche} === false`;
    case 'rien':
      // « rien » : null, ou un champ absent (undefined).
      return `${gauche} == null`;
    case 'contient':
      return methodeSure(gauche, `includes(${x(test.droite!)})`);
    case 'commencePar':
      return methodeSure(gauche, `startsWith(${x(test.droite!)})`);
    case 'finitPar':
      return methodeSure(gauche, `endsWith(${x(test.droite!)})`);
    case 'egal':
    case 'different': {
      const droite = x(test.droite!);
      if (estPrimitifEgal(test.gauche, contexte) || estPrimitifEgal(test.droite!, contexte)) {
        return `${gauche} ${OPERATEURS[test.operateur]} ${droite}`;
      }
      return test.operateur === 'egal' ? `egauxHumalis(${gauche}, ${droite})` : `!egauxHumalis(${gauche}, ${droite})`;
    }
    default:
      return `${gauche} ${OPERATEURS[test.operateur]} ${x(test.droite!)}`;
  }
}

/** Une valeur qui demande des parenthèses dans un calcul (« x / moyenne de notes »). */
export function aParentheser(v: Valeur): boolean {
  return v.type === 'calcul' || v.type === 'hasard' || (v.type === 'agregat' && v.operation === 'moyenne');
}

/**
 * Les calculs sur les nombres et les listes, en JavaScript lisible (le même
 * texte pour le web et le site statique).
 */
export function calculDeListe(
  valeur: Extract<Valeur, { type: 'agregat' | 'arrondi' | 'hasard' | 'champs' }>,
  x: (v: Valeur) => string,
): string {
  const membre = (v: Valeur) => (aParentheser(v) ? `(${x(v)})` : x(v));
  switch (valeur.type) {
    case 'champs':
      return `${membre(valeur.liste)}.map((element) => element.${camel(valeur.champ)})`;
    case 'agregat': {
      const liste = membre(valeur.liste);
      switch (valeur.operation) {
        case 'somme':
          return `${liste}.reduce((somme, n) => somme + n, 0)`;
        // Une liste vide vaut 0, comme sur Apple, Android et Windows (pas « NaN » ni « ∞ »).
        case 'moyenne':
          return `((l) => (l.length ? l.reduce((somme, n) => somme + n, 0) / l.length : 0))(${x(valeur.liste)})`;
        case 'minimum':
          return `((l) => (l.length ? Math.min(...l) : 0))(${x(valeur.liste)})`;
        case 'maximum':
          return `((l) => (l.length ? Math.max(...l) : 0))(${x(valeur.liste)})`;
      }
      break;
    }
    case 'arrondi': {
      // Comme Apple, Android et Windows : la moitié s'éloigne de zéro (2,5 → 3, -2,5 → -3), pas Math.round seul (-2,5 → -2).
      const facteur = 10 ** (valeur.chiffres ?? 0);
      return `((n) => Math.sign(n) * Math.round(Math.abs(n) * ${facteur}) / ${facteur})(${x(valeur.valeur)})`;
    }
    case 'hasard': {
      const min = membre(valeur.minimum);
      return `${min} + Math.floor(Math.random() * (${membre(valeur.maximum)} - ${min} + 1))`;
    }
  }
  return '';
}

/**
 * Les opérations sur les listes (tâche 2), en JavaScript lisible : la
 * liste d'origine n'est jamais changée (`[...liste].sort`).
 */
export function operationDeListe(
  valeur: Extract<Valeur, { type: 'filtre' | 'tri' | 'premier' | 'premiers' }>,
  x: (v: Valeur) => string,
  conditionDe: (test: Test, champs: string[]) => string,
): string {
  const membre = (v: Valeur) => (aParentheser(v) ? `(${x(v)})` : x(v));
  switch (valeur.type) {
    case 'filtre':
      return `${membre(valeur.liste)}.filter((element) => ${conditionDe(valeur.test, valeur.champs)})`;
    case 'premier':
      // « premier de … dont … » : le premier qui vérifie la condition.
      return valeur.liste.type === 'filtre'
        ? `${membre(valeur.liste.liste)}.find((element) => ${conditionDe(valeur.liste.test, valeur.liste.champs)}) ?? null`
        : `${membre(valeur.liste)}[0] ?? null`;
    case 'premiers':
      return `${membre(valeur.liste)}.slice(0, ${x(valeur.nombre)})`;
    case 'tri': {
      // Des nombres sans champ : triés en natif par un tableau typé quand c'est possible (le même résultat).
      if (valeur.genre === 'nombre' && valeur.champ === undefined) return `trierNombresHumalis(${x(valeur.liste)}${valeur.decroissant ? ', true' : ''})`;
      const lu = (nom: string) => (valeur.champ !== undefined ? `${nom}.${camel(valeur.champ)}` : nom);
      const [a, b] = valeur.decroissant ? ['y', 'x'] : ['x', 'y'];
      const comparer = valeur.genre === 'texte' ? `${lu(a)}.localeCompare(${lu(b)}, 'fr')` : `${lu(a)} - ${lu(b)}`;
      return `[...${membre(valeur.liste)}].sort((x, y) => ${comparer})`;
    }
  }
}

/**
 * « trier » une liste de nombres, comme trierNombresHumalis des sites (pour le HTML calculé à la compilation) :
 * un tableau typé trie en natif ; un élément qui n'est pas un nombre, NaN ou -0, et c'est le tri d'avant.
 */
export function trierNombres(liste: unknown[], decroissant: boolean): unknown[] {
  const copie = [...liste];
  const n = copie.length;
  let entiers = true;
  for (let i = 0; i < n; i++) {
    const x = copie[i];
    if (typeof x !== 'number' || x !== x || (x === 0 && 1 / x < 0)) return copie.sort(decroissant ? (x, y) => (y as number) - (x as number) : (x, y) => (x as number) - (y as number));
    if (entiers && (x | 0) !== x) entiers = false;
  }
  const triee = entiers ? new Int32Array(copie as number[]).sort() : new Float64Array(copie as number[]).sort();
  if (decroissant) triee.reverse();
  for (let i = 0; i < n; i++) copie[i] = triee[i];
  return copie;
}

/**
 * « element 3 de nombres », « liste de 10 fois 0 », « racine de x », « reste de a par b », « quotient de a par b »,
 * en JavaScript lisible : les outils elementHumalis, listeHumalis, racineHumalis… de humalis.js (ou humalis/outils).
 * Ils disent l'erreur (hors de la liste, division par zéro) au lieu de rendre « undefined » ou « NaN ».
 */
export function operationDeNombres(valeur: Extract<Valeur, { type: 'element' | 'listeRepetee' | 'operationNombre' }>, x: (v: Valeur) => string): string {
  switch (valeur.type) {
    case 'element':
      // Une position qu'on sait dans la liste (« pour chaque i de 1 a nombre de l », voir ri/positions.ts) : lue directement.
      return positionSure(valeur) ? `${x(valeur.liste)}[${x(valeur.position)} - 1]` : `elementHumalis(${x(valeur.position)}, ${x(valeur.liste)})`;
    case 'listeRepetee':
      return `listeHumalis(${x(valeur.nombre)}, ${x(valeur.valeur)})`;
    case 'operationNombre':
      return valeur.operation === 'racine' ? `racineHumalis(${x(valeur.valeur)})` : `${valeur.operation}Humalis(${x(valeur.valeur)}, ${x(valeur.diviseur!)})`;
  }
}

/**
 * Comment écrire un « {…} » en français (décisions F1 et L6) : la fonction
 * qui l'habille (`formaterNombre(x)`, `formaterArgent(x, 'FC')`, `accorder(x, 'article')`), ou rien.
 */
export function habillage(p: PartieVariable, langue?: string): ((x: string) => string) | undefined {
  const base = habillageSeul(p, langue);
  const en = langue !== undefined && langue !== 'fr' ? `, '${langue}'` : '';
  return base && p.majuscule ? (x) => `avecMajuscule(${base(x)}${en})` : base;
}

function habillageSeul(p: PartieVariable, langue?: string): ((x: string) => string) | undefined {
  // La langue d'une version (« en ») : le français reste la langue par défaut des fonctions.
  const en = langue !== undefined && langue !== 'fr' ? `, '${langue}'` : '';
  if (p.pluriel) return (x) => `accorder(${x}, ${chaine(p.pluriel!)}${en})`;
  if (p.format === 'date') return (x) => `formaterDate(${x}${en})`;
  if (p.format === 'nombre') return (x) => `formaterNombre(${x}${en})`;
  if (p.format === 'depuis') return (x) => `formaterDepuis(${x})`;
  if (p.format === 'dateLongue') return (x) => `formaterDateLongue(${x}${en})`;
  if (p.format === 'lettres') return (x) => `formaterEnLettres(${x}${en})`;
  if (p.format === 'Ko' || p.format === 'Mo') return (x) => `formaterTaille(${x}, '${p.format}'${en})`;
  if (p.format) return (x) => `formaterArgent(${x}, '${p.format}'${en})`;
  return undefined;
}

/** Les dates (tâche 2), en JavaScript lisible : les outils de humalis/outils.ts ou de humalis.js. */
export function dateEnCode(valeur: Extract<Valeur, { type: 'dateDuJour' | 'dateDecalee' | 'joursEntre' }>, X: (v: Valeur) => string): string {
  if (valeur.type === 'dateDuJour') return valeur.maintenant ? 'maintenant()' : 'dateDuJour()';
  if (valeur.type === 'joursEntre') return `joursEntre(${X(valeur.debut)}, ${X(valeur.fin)})`;
  return `decalerDate(${X(valeur.date)}, ${valeur.signe < 0 ? (/^[\w.]+$/.test(X(valeur.nombre)) ? `-${X(valeur.nombre)}` : `-(${X(valeur.nombre)})`) : X(valeur.nombre)}, '${valeur.unite}')`;
}

/** Le texte (tâche 2), en JavaScript lisible : majuscules, minuscules et longueur, remplacement. */
export function operationDeTexte(
  valeur: Extract<Valeur, { type: 'operationTexte' | 'remplacement' }>,
  x: (v: Valeur) => string,
): string {
  const membre = (v: Valeur) => (aParentheser(v) ? `(${x(v)})` : x(v));
  if (valeur.type === 'remplacement') return `${membre(valeur.dans)}.replaceAll(${x(valeur.cherche)}, ${x(valeur.remplace)})`;
  switch (valeur.operation) {
    case 'majuscules':
      return `${membre(valeur.valeur)}.toLocaleUpperCase('fr')`;
    case 'minuscules':
      return `${membre(valeur.valeur)}.toLocaleLowerCase('fr')`;
    // En caractères Unicode, comme les limites « texte de 2 a 80 caracteres » et toutes les cibles : « 😀 » vaut 1.
    case 'longueur':
      return `Array.from(${x(valeur.valeur)}).length`;
    case 'initiales':
      return `initialesDe(${x(valeur.valeur)})`;
  }
}
