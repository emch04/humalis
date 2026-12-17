/**
 * Les messages d'une API existante (« source "…" : ») : ses noms de champs, ses réponses et ses suppressions. Rangés à
 * part et ajoutés à la fin du catalogue (`erreurs.ts`). Aucun message n'est écrit ici : le site affiche celui que
 * produit le compilateur.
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

const avis = (...champs: string[]) => [
  'source "suivi" :',
  '    adresse "https://api.exemple.org"',
  '    donnee avis :',
  ...champs.map((c) => `        ${c} : texte`),
  '    route "avis" :',
  '        lire une liste de avis',
  '',
  'page "accueil" :',
  '    titre "Avis"',
].join('\n');

const visite = (requete: string) => [
  'source "suivi" :',
  '    adresse "https://api.exemple.org"',
  '    donnee visite :',
  '        lieu : texte',
  '    route "visites" :',
  '        lire une liste de visite',
  '        creer visite',
  '',
  'page "accueil" :',
  '    titre "Accueil"',
  '    quand la page se charge :',
  `        ${requete}`,
].join('\n');

export const ENTREES_ERREURS_SOURCES: EntreeErreur[] = [
  e('source-champs-majuscules', 'sens', 'Deux champs que seules les majuscules distinguent',
    'Une source garde les noms de son API, majuscules comprises. Mais dans tes pages, « creeLe » et « creele » sont le même nom : l’un des deux ne se lirait jamais.',
    'Déclare seulement le champ que tes pages lisent.',
    avis('creeLe', 'creele'),
    avis('creeLe'),
    'ne se distinguent que par leurs majuscules'),
  e('source-lecture-oubliee', 'avertissement', 'Une requête qui lit et oublie la réponse',
    'Sans champ, une requête vers une route qui sait lire est une lecture, même si la route sait aussi créer. Sans « dans », sa réponse n’est rangée nulle part : la requête ne fait rien.',
    'Écris les champs à envoyer avec « avec … », ou range la réponse avec « dans … ».',
    visite('envoyer requete vers "visites" de la source "suivi"'),
    visite('envoyer requete vers "visites" de la source "suivi" avec lieu = "accueil"'),
    "rien n'est envoyé"),
];
