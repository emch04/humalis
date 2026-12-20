/** Messages des expériences : « experience "…" », « l'experience "…" », « compter la reussite … » (20 décembre 2026). */
import type { EntreeErreur } from './erreurs';

const page = 'page "accueil" :\n    titre "Accueil"';
const bloc = (lignes: string, entete = 'experience "connexion" :') => `${entete}\n${lignes}${page}`;
const deux = '    variante "nuit" pour 50 %\n    variante "rouge" pour 50 %\n';
const avecPage = (experience: string, corps: string) => `${experience}\npage "accueil" :\n    titre "Accueil"\n${corps}`;
const courte = 'experience "connexion" entre "nuit" et "rouge"';
const serveur = (route: string) => `serveur "app" :\n    donnee note :\n        texte : texte\n    route "${route}" :\n        tout le monde peut lire note\n        seul admin peut modifier note\n`;
const source = (jeton: string, regle: string) =>
  `${serveur('notes')}source "comptes" :\n    adresse "https://api.exemple.fr"\n${jeton}    donnee profil :\n        nom : texte\n    route "profil" :\n        ${regle}lire un profil dans "profil"\n`;

const entree = (id: string, titre: string, fautif: string, corrige: string, motif: string, groupe: EntreeErreur['groupe'] = 'sens', gravite: EntreeErreur['gravite'] = 'erreur', sites = 1): EntreeErreur => ({
  id, groupe, titre, explication: titre, correction: 'Corrige la ligne indiquée selon la phrase complète du guide (« Deux versions d’une page : les expériences »).', fautif, corrige, motif, gravite, sites, atteignable: true,
});

export const ENTREES_ERREURS_EXPERIENCES: EntreeErreur[] = [
  // La lecture du bloc (src/parser/experiences.ts).
  entree('experience-poids-sans-pourcent', 'Le poids d’une variante sans « pour … % »', bloc('    variante "nuit" pour 50\n    variante "rouge" pour 50 %\n'), bloc(deux), 's\'écrit en pourcentage', 'grammaire', 'erreur', 2),
  entree('experience-de-trop', 'Un mot de trop après une expérience', `experience "connexion" entre "nuit" et "rouge" "bleu"\n${page}`, `experience "connexion" entre "nuit", "rouge" et "bleu"\n${page}`, 'est de trop après', 'grammaire'),
  entree('experience-depuis-sans-source', '« depuis » sans « la source »', bloc(deux, `${source('', '')}experience "connexion" depuis "comptes" :`), bloc(deux, `${source('', '')}experience "connexion" depuis la source "comptes" :`), 'après « depuis », on attend la source', 'grammaire'),
  entree('experience-gagnante-double', 'Deux gagnantes', bloc(`${deux}    gagnante "nuit"\n    gagnante "rouge"\n`), bloc(`${deux}    gagnante "nuit"\n`), 'a déjà sa gagnante', 'grammaire'),
  entree('experience-ligne-inconnue', 'Une ligne inconnue dans une expérience', bloc(`${deux}    poids "nuit" 50\n`), bloc(deux), 'chaque ligne est « variante', 'grammaire'),
  // Le sens (src/analyse/experiences.ts).
  entree('experience-double', 'Une expérience déclarée deux fois', `${courte}\n${courte}\n${page}`, `${courte}\n${page}`, 'est déjà déclarée ligne'),
  entree('experience-nom', 'Un nom d’expérience avec des espaces ou des accents', `experience "page de connexion" entre "nuit" et "rouge"\n${page}`, `experience "page-de-connexion" entre "nuit" et "rouge"\n${page}`, 'le nom d\'une expérience ne prend que'),
  entree('experience-nom-long', 'Un nom d’expérience trop long', `experience "${'a'.repeat(101)}" entre "nuit" et "rouge"\n${page}`, `experience "${'a'.repeat(100)}" entre "nuit" et "rouge"\n${page}`, 'est trop long : 100 caractères au plus'),
  entree('experience-source-inconnue', 'Une expérience reliée à une source inconnue', bloc(deux, 'experience "connexion" depuis la source "comptes" :'), bloc(deux, `${source('', '')}experience "connexion" depuis la source "comptes" :`), 'il n\'y a pas de source'),
  entree('experience-source-secrete', 'Une expérience reliée à une source à clé secrète', bloc(deux, `${source('    jeton secret depuis l\'environnement "COMPTES_CLE"\n', 'tout le monde peut ')}experience "connexion" depuis la source "comptes" :`), bloc(deux, `${source('', '')}experience "connexion" depuis la source "comptes" :`), 'dont la clé est secrète'),
  entree('experience-une-variante', 'Une expérience à une seule variante', bloc('    variante "nuit" pour 100 %\n'), bloc(deux), 'a une seule variante'),
  entree('experience-variante-double', 'Une variante écrite deux fois', bloc('    variante "nuit" pour 50 %\n    variante "nuit" pour 50 %\n'), bloc(deux), 'est déjà dans l\'expérience'),
  entree('experience-variante-vide', 'Une variante sans nom', bloc('    variante "" pour 50 %\n    variante "rouge" pour 50 %\n'), bloc(deux), 'a un nom vide'),
  entree('experience-poids-hors-bornes', 'Un poids hors de 0 à 100 %', bloc(`${deux}    variante "bleu" pour 150 %\n`), bloc(deux), 'va de 0 à 100 %'),
  entree('experience-total', 'Des poids qui ne font pas 100 %', bloc('    variante "nuit" pour 50 %\n    variante "rouge" pour 40 %\n'), bloc(deux), 'il faut 100 %'),
  entree('experience-gagnante-inconnue', 'Une gagnante qui n’est pas une variante', bloc(`${deux}    gagnante "bleu"\n`), bloc(`${deux}    gagnante "nuit"\n`), 'n\'est pas une variante de l\'expérience'),
  entree('experience-variante-zero', 'Une variante à 0 %', bloc('    variante "nuit" pour 100 %\n    variante "rouge" pour 0 %\n'), bloc(`${deux}    gagnante "nuit"\n`), 'personne ne la voit', 'sens', 'avertissement'),
  entree('experience-route-prise', 'Une route « experiences » dans le serveur', `${courte}\n${serveur('experiences')}${page}`, `${courte}\n${serveur('notes')}${page}`, 'est prise par les expériences du programme'),
  entree('experience-inconnue-proche', 'Une expérience inconnue, presque bien écrite', avecPage(courte, '    si l\'experience "conexion" est "nuit" :\n        texte "Bonsoir"\n'), avecPage(courte, '    si l\'experience "connexion" est "nuit" :\n        texte "Bonsoir"\n'), 'Voulais-tu dire'),
  entree('experience-inconnue', 'Une expérience jamais déclarée', avecPage('', '    si l\'experience "accueil" est "a" :\n        texte "A"\n'), avecPage('experience "accueil" entre "a" et "b"', '    si l\'experience "accueil" est "a" :\n        texte "A"\n'), 'Déclare-la en haut du fichier'),
  entree('experience-variante-inconnue', 'Une variante inconnue dans un cas', avecPage(courte, '    selon l\'experience "connexion" :\n        cas "nuit" :\n            texte "Bonsoir"\n        cas "bleu" :\n            texte "Bonjour"\n'), avecPage(courte, '    selon l\'experience "connexion" :\n        cas "nuit" :\n            texte "Bonsoir"\n        cas "rouge" :\n            texte "Bonjour"\n'), 'n\'est pas une variante de l\'expérience', 'sens', 'erreur', 1),
  // src/analyse/analyse.ts : « compter la reussite » hors d'un événement.
  entree('experience-reussite-hors-evenement', '« compter la reussite » hors d’un événement', avecPage(courte, '    compter la reussite de l\'experience "connexion"\n'), avecPage(courte, '    bouton "Entrer"\n    quand l\'utilisateur clique sur "Entrer" :\n        compter la reussite de l\'experience "connexion"\n'), '« compter la reussite » ne s\'utilise que dans un événement'),
];
