import { describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compiler } from '../src/compilateur.js';
import { readFileSync } from 'node:fs';
import { compilerProjet } from '../src/fichiers.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { erreurs, programme } from './analyse/aide.js';

const options = { nom: 'e', source: 'e.humalis', adresse: 'https://e.exemple.org' };
const tout = (f: Map<string, unknown>) => [...f.values()].filter((v): v is string => typeof v === 'string').join('\n');

const DEUX_BLOCS = programme(
  'source "centrale" :',
  '>adresse "https://api.exemple.org"',
  '>donnee Probleme :',
  '>>id : texte',
  '>route "problemes" :',
  '>>lire une liste de Probleme',
  'source "centrale" :',
  '>donnee Machine :',
  '>>id : texte',
  '>route "serveurs" :',
  '>>lire une liste de Machine',
  'page "accueil" :',
  '>variable problemes = []',
  '>variable serveurs = []',
  '>titre "Essai"',
  '>quand la page se charge :',
  '>>envoyer requete vers "problemes" de la source "centrale" dans problemes',
  '>>envoyer requete vers "serveurs" de la source "centrale" dans serveurs',
);

describe('défaut 9 : une source déclarée en plusieurs blocs', () => {
  it('fusionne les données et les routes sur toutes les cibles', () => {
    expect(erreurs(DEUX_BLOCS)).toEqual([]);
    const app = compiler(DEUX_BLOCS).application;
    expect(app.sources).toHaveLength(1);

    const pageWeb = String(genererProjetMoteur(app, options).get('src/couches/accueil.js'));
    expect(pageWeb).toContain('problemes');
    expect(pageWeb).toContain('serveurs');
    expect(tout(genererProjetApple(app, options).fichiers)).toContain('"serveurs"');
    expect(tout(genererProjetAndroid(app, options as never).fichiers)).toContain('"serveurs"');
    expect(tout(genererProjetWindows(app, options as never).fichiers)).toContain('"serveurs"');
  });

  it('accepte deux blocs qui répètent exactement la même adresse', () => {
    const code = programme(
      'source "centrale" :',
      '>adresse "https://api.exemple.org"',
      '>route "a" :',
      '>>lire une liste de Alpha',
      '>donnee Alpha :',
      '>>id : texte',
      'source "centrale" :',
      '>adresse "https://api.exemple.org"',
      '>route "b" :',
      '>>lire une liste de Beta',
      '>donnee Beta :',
      '>>id : texte',
    );
    expect(erreurs(code)).toEqual([]);
  });

  it('refuse deux adresses différentes en citant les deux lignes', () => {
    const code = programme(
      'source "centrale" :',
      '>adresse "https://api.exemple.org"',
      'source "centrale" :',
      '>adresse "https://autre.exemple.org"',
    );
    const msg = erreurs(code).join('\n');
    expect(msg).toMatch(/ligne 1/);
    expect(msg).toMatch(/ligne 3/);
    expect(msg).toContain('adresse');
  });

  it('refuse un conflit sur un autre réglage en citant les deux lignes', () => {
    const code = programme(
      'source "centrale" :',
      '>adresse "https://api.exemple.org"',
      '>delai 10 secondes',
      'source "centrale" :',
      '>delai 30 secondes',
    );
    const msg = erreurs(code).join('\n');
    expect(msg).toMatch(/ligne 1/);
    expect(msg).toMatch(/ligne 4/);
    expect(msg).toContain('delai');
  });

  it('refuse une donnée ou une route déclarée deux fois entre les deux blocs', () => {
    const code = programme(
      'source "centrale" :',
      '>adresse "https://api.exemple.org"',
      '>donnee Probleme :',
      '>>id : texte',
      '>route "problemes" :',
      '>>lire une liste de Probleme',
      'source "centrale" :',
      '>donnee Probleme :',
      '>>id : texte',
      '>route "problemes" :',
      '>>lire une liste de Probleme',
    );
    const msg = erreurs(code).join('\n');
    expect(msg).toContain('donnée « Probleme »');
    expect(msg).toContain('ligne 3');
    expect(msg).toContain('route « problemes »');
    expect(msg).toContain('ligne 5');
  });

  it('refuse une source sans adresse dans aucun de ses blocs', () => {
    const code = programme(
      'source "centrale" :',
      '>donnee Alpha :',
      '>>id : texte',
      'source "centrale" :',
      '>donnee Beta :',
      '>>id : texte',
    );
    expect(erreurs(code).join('\n')).toContain("n'a pas d'adresse");
  });

  it('fusionne une source répartie sur deux fichiers via utiliser fichier', () => {
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-source-blocs-'));
    try {
      writeFileSync(join(dossier, 'api-problemes.humalis'), [
        'source "centrale" :',
        '    adresse "https://api.exemple.org"',
        '    donnee Probleme :',
        '        id : texte',
        '    route "problemes" :',
        '        lire une liste de Probleme',
        '',
      ].join('\n'));
      writeFileSync(join(dossier, 'api-serveurs.humalis'), [
        'source "centrale" :',
        '    donnee Machine :',
        '        id : texte',
        '    route "serveurs" :',
        '        lire une liste de Machine',
        '',
      ].join('\n'));
      const principal = join(dossier, 'app.humalis');
      writeFileSync(principal, [
        'utiliser fichier "./api-problemes.humalis"',
        'utiliser fichier "./api-serveurs.humalis"',
        'page "accueil" :',
        '    variable problemes = []',
        '    variable serveurs = []',
        '    titre "Essai"',
        '    quand la page se charge :',
        '        envoyer requete vers "problemes" de la source "centrale" dans problemes',
        '        envoyer requete vers "serveurs" de la source "centrale" dans serveurs',
        '',
      ].join('\n'));
      const resultat = compilerProjet(principal, (chemin) => readFileSync(chemin, 'utf-8'));
      expect(resultat.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
      expect(resultat.application?.sources).toHaveLength(1);
      const pageWeb = String(genererProjetMoteur(resultat.application!, options).get('src/couches/accueil.js'));
      expect(pageWeb).toContain('problemes');
      expect(pageWeb).toContain('serveurs');
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  });
});
