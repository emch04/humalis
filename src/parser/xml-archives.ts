import type { Expression, OperationArchive, OperationGeneraliste, OperationGeneralisteNom } from './ast.js';
import { ErreurSyntaxique } from './erreurs.js';
import type { FluxTokens } from './fluxTokens.js';
import { commenceUneValeur, estLeMot } from './parser.js';

type LireExpression = (flux: FluxTokens) => Expression;

export function operationXml(operation: OperationGeneralisteNom, args: Expression[], ligne: number): OperationGeneraliste {
  return { type: 'OperationGeneraliste', operation, arguments: args, ligne };
}

/** Les noms entre guillemets délimitent les phrases qui commencent comme un nom ordinaire. */
export function analyserExpressionXml(flux: FluxTokens, facteur: LireExpression): OperationGeneraliste | undefined {
  const mot = (m: string, i = 0) => estLeMot(flux.regarder(i), m);
  const chaine = (i: number) => flux.regarder(i).type === 'CHAINE';
  const de = (i: number) => flux.liaisonA(i)?.valeur === 'de';
  const ligne = flux.actuel().ligne;
  const avancer = (n: number) => { for (let i = 0; i < n; i++) flux.avancer(); };
  const unaire = (n: number, operation: OperationGeneralisteNom) => {
    avancer(n);
    return operationXml(operation, [facteur(flux)], ligne);
  };

  if (mot('lire') && mot('xml', 1)) return unaire(2, 'lireXml');
  if (mot('en') && mot('xml', 1) && de(2)) return unaire(2, 'enXml');
  if (mot('enfants') && de(1)) return unaire(1, 'enfantsXml');
  if ((mot('enfants') || mot('attribut')) && chaine(1) && de(2)) {
    const operation = mot('enfants') ? 'enfantsXmlNom' : 'attributXml';
    avancer(1);
    return operationXml(operation, [facteur(flux), facteur(flux)], ligne);
  }
  if (mot('premier') && mot('enfant', 1) && chaine(2) && de(3)) {
    avancer(2);
    return operationXml('premierEnfantXml', [facteur(flux), facteur(flux)], ligne);
  }
  if (mot('compresser') || mot('decompresser')) {
    const suivant = flux.regarder(1);
    const parenthese = suivant.type === 'PONCTUATION' && suivant.valeur === '(' &&
      suivant.colonne > flux.actuel().colonne + (flux.actuel().original ?? flux.actuel().valeur).length;
    if (parenthese || commenceUneValeur(suivant)) {
      return unaire(1, mot('compresser') ? 'compresserOctets' : 'decompresserOctets');
    }
  }
  if (!mot('xml') || !chaine(1)) return;
  avancer(1);
  const nom = facteur(flux);
  const attributs: Expression[] = [];
  let texte: Expression = { type: 'Rien', ligne };
  if (mot('avec') && mot('attribut', 1)) {
    avancer(2);
    for (;;) {
      if (!chaine(0)) throw new ErreurSyntaxique('écrivez le nom de l’attribut XML entre guillemets.', ligne);
      const cle = facteur(flux);
      if (!mot('vaut')) throw new ErreurSyntaxique('il manque « vaut » après le nom de l’attribut XML.', ligne);
      avancer(1);
      const valeur = facteur(flux);
      attributs.push({ type: 'Liste', elements: [cle, valeur], ligne });
      if (!(mot('et') && mot('attribut', 1))) break;
      avancer(2);
    }
  }
  if (mot('avec') && mot('texte', 1)) {
    avancer(2);
    texte = facteur(flux);
  }
  return operationXml('creerXml', [nom, texte, { type: 'Liste', elements: attributs, ligne }], ligne);
}

export function analyserArchive(flux: FluxTokens, expression: LireExpression): OperationArchive | undefined {
  const debut = flux.actuel();
  const mot = (m: string, i = 0) => estLeMot(flux.regarder(i), m);
  const binaire = mot('octets', 1) && mot('fichier', 2) && flux.liaisonA(2)?.valeur === 'du';
  if (mot('lire') && (binaire || mot('fichier', 1))) {
    const marque = flux.marque();
    flux.avancer();
    if (binaire) flux.avancer();
    flux.avancer();
    let membre: Expression;
    try {
      membre = expression(flux);
    } catch (erreur) {
      if (!(erreur instanceof ErreurSyntaxique)) throw erreur;
      flux.revenir(marque);
      return;
    }
    if (!mot('archive') || !["l'", 'de'].includes(flux.liaisonAvant()?.valeur ?? '')) {
      flux.revenir(marque);
      return;
    }
    flux.avancer();
    const archive = expression(flux);
    flux.attendre('MOT_CLE', 'dans', '« dans » suivi de la variable qui reçoit le contenu de l’archive');
    return { type: 'OperationArchive', operation: binaire ? 'lireOctets' : 'lire', membre, archive, variable: flux.attendreNom('la variable qui reçoit le contenu de l’archive').nom, ligne: debut.ligne };
  }
  if (!mot('archive', 1) || !(mot('lire') || mot('extraire') || mot('creer'))) return;
  flux.avancer();
  flux.avancer();
  const archive = expression(flux);
  const noeud = { type: 'OperationArchive' as const, archive, ligne: debut.ligne };
  if (estLeMot(debut, 'lire')) {
    flux.attendre('MOT_CLE', 'dans', '« dans » suivi de la variable qui reçoit les entrées de l’archive');
    return { ...noeud, operation: 'lister', variable: flux.attendreNom('la variable qui reçoit les entrées de l’archive').nom };
  }
  const extraction = estLeMot(debut, 'extraire');
  flux.attendre('MOT_CLE', extraction ? 'dans' : 'avec', extraction ? '« dans le dossier »' : '« avec le dossier » ou « avec les fichiers »');
  if (!extraction && mot('fichiers')) {
    flux.avancer();
    return { ...noeud, operation: 'creerFichiers', source: expression(flux) };
  }
  if (!mot('dossier')) throw new ErreurSyntaxique('il manque « dossier » puis son chemin entre guillemets.', debut.ligne);
  flux.avancer();
  return { ...noeud, operation: extraction ? 'extraire' : 'creerDossier', source: expression(flux) };
}
