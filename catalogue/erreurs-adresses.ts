/**
 * Les messages des adresses qui contiennent des valeurs : « vers "organisations/{organisation}/problemes" » et la route
 * « organisations/:organisation/problemes ». Rangés à part et ajoutés à la fin du catalogue (`erreurs.ts`).
 * Comme partout : aucun message n'est écrit ici, le site affiche celui que produit le compilateur.
 */
import type { EntreeErreur, GroupeErreur } from './erreurs';

const e = (
  id: string,
  groupe: GroupeErreur,
  titre: string,
  explication: string,
  correction: string,
  fautif: string,
  corrige: string,
  motif: string,
  options: { gravite?: 'erreur' | 'avertissement'; sites?: number; atteignable?: boolean } = {},
): EntreeErreur => ({
  id, groupe, titre, explication, correction, fautif, corrige, motif,
  gravite: options.gravite ?? (groupe === 'avertissement' ? 'avertissement' : 'erreur'),
  sites: options.sites ?? 1,
  atteignable: options.atteignable ?? true,
});

/** Une source avec une route ; `route` est son adresse, `vers` celle de la requête, `lignes` la fin de la page. */
const programme = (o: { adresse?: string; route?: string; vers?: string; lignes?: string[] }) => [
  'source "suivi" :',
  `    adresse "${o.adresse ?? 'https://api.exemple.org'}"`,
  '    donnee probleme :',
  '        id : texte',
  '        titre : texte',
  `    route "${o.route ?? 'equipes/:equipe/problemes'}" :`,
  '        lire une liste de probleme',
  '        supprimer probleme',
  '',
  'page "accueil" :',
  '    variable equipe = "bleue"',
  '    variable noms = ["bleue", "verte"]',
  '    variable problemes = []',
  '    quand la page se charge :',
  `        envoyer requete vers "${o.vers ?? 'equipes/{equipe}/problemes'}" de la source "suivi" dans problemes`,
  '    titre "Problèmes"',
  '    texte "{nombre de noms} équipes"',
  '    pour chaque p dans problemes :',
  '        texte p.titre',
  ...(o.lignes ?? []),
].join('\n');
const supprimer = (route: string) => programme({ lignes: ['        bouton "Retirer"', '        quand l\'utilisateur clique sur "Retirer" :', `            supprimer p de "${route}" de la source "suivi"`] });
const BONNE = programme({});

export const ENTREES_ERREURS_ADRESSES: EntreeErreur[] = [
  e('adresse-valeur-impossible', 'sens', 'Une liste au milieu d’une adresse',
    'Entre accolades, une adresse reçoit un seul morceau : un texte ou un nombre (un identifiant, un numéro de page). Une liste ou une fiche n’en est pas un. Le message dit aussi quand une valeur ne peut pas partir à cet endroit : une route du serveur du même fichier, l’hôte, « en direct », « hors ligne ».',
    'Écris la valeur qui désigne l’élément : {equipe}, ou {p.id} pour le champ d’une fiche.',
    programme({ vers: 'equipes/{noms}/problemes' }),
    BONNE,
    'une valeur est un texte ou un nombre'),
  e('adresse-deux-points', 'sens', 'Un « :nom » dans l’adresse d’une requête',
    'Les deux-points nomment une valeur dans la route d’une source. Dans une requête, il faut la valeur elle-même : « :equipe » partirait tel quel.',
    'Écris la valeur entre accolades : {equipe}.',
    programme({ vers: 'equipes/:equipe/problemes' }),
    BONNE,
    'partirait tel quel'),
  e('route-accolades', 'sens', 'Des accolades dans la route d’une source',
    'Une route décrit toutes les adresses de la même forme : elle nomme la place de la valeur, avec deux-points. Les accolades, elles, donnent la valeur, dans la requête.',
    'Écris :equipe dans la route, et {equipe} dans la requête.',
    programme({ route: 'equipes/{equipe}/problemes' }).replace(/ {8}envoyer requete.*\n/, '        changer equipe par "verte"\n'),
    BONNE,
    'une valeur se nomme avec deux-points'),
  e('route-nom-de-valeur', 'sens', 'Un nom de valeur qui n’en est pas un',
    'Dans une route, ce qui suit les deux-points est un nom : une lettre, puis des lettres, des chiffres et _.',
    'Donne un nom à la valeur, comme :equipe.',
    programme({ route: 'equipes/:1/problemes' }),
    BONNE,
    "n'est pas un nom de valeur"),
  e('route-nom-en-double', 'sens', 'Deux valeurs du même nom dans une route',
    'Une route peut attendre plusieurs valeurs, mais chacune a son nom : deux fois le même ne dit plus laquelle est laquelle.',
    'Donne un autre nom à la seconde valeur : equipes/:equipe/problemes/:numero.',
    programme({ route: 'equipes/:equipe/problemes/:equipe', vers: 'equipes/{equipe}/problemes/{equipe}' }),
    programme({ route: 'equipes/:equipe/problemes/:numero', vers: 'equipes/{equipe}/problemes/{equipe}' }),
    'nomme deux fois'),
  e('source-adresse-accolades', 'sens', 'Une valeur dans l’adresse d’une source',
    'L’adresse d’une source est la même pour toutes les requêtes : aucune valeur ne peut la changer.',
    'Garde une adresse fixe, et mets la valeur dans l’adresse de la requête.',
    programme({ adresse: 'https://api.exemple.org/{equipe}' }),
    BONNE,
    'est fixe'),
  e('adresse-identifiant-deux-fois', 'sens', 'L’identifiant écrit deux fois',
    '« supprimer p de "…" » et « modifier p dans "…" » ajoutent eux-mêmes l’identifiant de la fiche à la fin de l’adresse. L’écrire aussi l’enverrait deux fois.',
    'Retire l’identifiant de l’adresse.',
    supprimer('equipes/{equipe}/problemes/{p.id}'),
    supprimer('equipes/{equipe}/problemes'),
    'est ajouté tout seul'),
];
