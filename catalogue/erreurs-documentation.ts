/**
 * Les messages de « documentation de l'api » (sous « serveur … : »). Comme partout : aucun message n'est écrit ici,
 * le site affiche celui que produit le compilateur.
 */
import type { EntreeErreur } from './erreurs';

const e = (id: string, titre: string, explication: string, correction: string, fautif: string, corrige: string, motif: string): EntreeErreur => ({
  id, groupe: 'grammaire', titre, explication, correction, fautif, corrige, motif, gravite: 'erreur', sites: 1, atteignable: true,
});

/** Un serveur avec ces lignes juste sous « serveur … : ». */
const serveur = (...lignes: string[]) => [
  'serveur "boutique" :',
  ...lignes.map((l) => `    ${l}`),
  '    donnee article :',
  '        nom : texte',
  '    route "articles" :',
  '        tout le monde peut lire article',
  '        seul admin peut modifier article',
  '',
  'page "a" :',
  '    titre "A"',
].join('\n');

export const ENTREES_ERREURS_DOCUMENTATION: readonly EntreeErreur[] = [
  e('documentation-sans-api', 'La documentation de quoi ?',
    'La phrase sert la description de l’API du serveur : elle s’écrit « documentation de l’api ».',
    'Écris « documentation de l’api ».',
    serveur('documentation de la boutique'),
    serveur('documentation de l\'api'),
    'écris « documentation de l\'api »'),
  e('documentation-public-inconnu', 'Une documentation pour un autre public',
    'La description de l’API se lit par tout le monde, ou seulement par les admins. Un autre rôle n’est pas prévu.',
    'Écris « documentation de l’api » ou « documentation de l’api pour admin ».',
    serveur('documentation de l\'api pour client'),
    serveur('documentation de l\'api pour admin'),
    'la documentation de l\'api se lit par tout le monde, ou seulement par les admins'),
  e('documentation-deux-fois', 'La documentation écrite deux fois',
    'La description de l’API se sert une fois : la phrase n’a pas à être répétée.',
    'Garde une seule ligne « documentation de l’api ».',
    serveur('documentation de l\'api', 'documentation de l\'api pour admin'),
    serveur('documentation de l\'api pour admin'),
    '« documentation de l\'api » est déjà écrit ligne'),
];
