import { describe, it, expect } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetWeb } from '../src/cibles/web/projet.js';
import { genererProjetStatique } from '../src/cibles/statique/projet.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';

/**
 * « envoyer requete vers "suivis" avec page_lue = 0 » : vers le serveur du programme, la clé suit le
 * nom du champ côté serveur (pageLue), comme la lecture et « modifier ». Défaut relevé dans une vraie application :
 * le site et « humalis lancer » envoyaient « page_lue », refusé par le serveur (400).
 * Une API externe (« de la source … ») garde la clé écrite.
 */
const options = { nom: 'essai', source: 'essai.humalis' };
const compile = (source: string) => {
  const { application, diagnostics } = compiler(source);
  expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return application!;
};
const tout = (fichiers: Map<string, string>) => [...fichiers.values()].join('\n');
const cibles = (source: string) => {
  const a = compile(source);
  return {
    web: tout(genererProjetWeb(a, { ...options, adresse: 'https://essai.test' })),
    statique: tout(genererProjetStatique(a, options)),
    moteur: tout(genererProjetMoteur(a, options)),
  };
};

const PROGRAMME = [
  'serveur "bibliotheque" :',
  '    donnee suivi :',
  '        page_lue : nombre',
  '        ouvert_le : texte',
  '    route "suivis" :',
  '        connecte peut lire suivi',
  '        connecte peut creer suivi',
  '',
  'page "lecture" :',
  '    variable numero = 3',
  '    bouton "Garder"',
  '    quand l\'utilisateur clique sur "Garder" :',
  '        envoyer requete vers "suivis" avec page_lue = numero et ouvert_le = "hier"',
  '    bouton "Plus tard"',
  '    quand l\'utilisateur clique sur "Plus tard" :',
  '        envoyer requete vers "suivis" avec page_lue = numero hors ligne',
  '',
].join('\n');

describe('envoyer un champ à tiret bas au serveur du programme', () => {
  for (const [cible, code] of Object.entries(cibles(PROGRAMME))) {
    it(`${cible} : la clé suit le nom du champ côté serveur`, () => {
      expect(code).toMatch(/pageLue: numero/);
      expect(code).toMatch(/ouvertLe: 'hier'|ouvertLe: "hier"/);
      expect(code).not.toMatch(/page_lue: /);
      expect(code).not.toMatch(/ouvert_le: /);
    });
  }
});

describe('une API externe garde la clé écrite', () => {
  const source = [
    'source "boutique" :',
    '    adresse "http://localhost:3000"',
    '    route "api/photos" :',
    '        creer photo',
    '    donnee photo :',
    '        fichier_id : texte',
    '',
    'page "accueil" :',
    '    variable choix = "a"',
    '    bouton "Envoyer"',
    '    quand l\'utilisateur clique sur "Envoyer" :',
    '        envoyer requete vers "api/photos" de la source "boutique" avec fichier_id = choix',
    '',
  ].join('\n');
  for (const [cible, code] of Object.entries(cibles(source))) {
    it(`${cible} : fichier_id reste fichier_id`, () => {
      expect(code).toMatch(/fichier_id: choix/);
      expect(code).not.toMatch(/fichierId: choix/);
    });
  }
});
