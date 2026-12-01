import { describe, it, expect } from 'vitest';
import { mkdtempSync, writeFileSync, rmSync, mkdirSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { programme, lancer, erreursDe } from './aide.js';
import { compilerProjet } from '../../src/fichiers.js';
import { compiler } from '../../src/compilateur.js';
import { genererProjetServeur } from '../../src/cibles/serveur/projet.js';

// Les rôles (plan du 1er décembre 2026, tâches 4 et 5) : « role affichable : », « type compte qui respecte affichable ».

const ROLES = [
  'role affichable :',
  '>fonction description rend texte',
  '',
  'role bancaire :',
  '>fonction deposer avec montant (nombre)',
  '',
  'type compte qui respecte affichable et bancaire :',
  '>titulaire : texte',
  '>solde : nombre',
  '',
  '>fonction description rend texte :',
  '>>rendre "{titulaire} : {solde}"',
  '',
  '>fonction deposer avec montant (nombre) :',
  '>>changer solde par solde + montant',
  '',
  'type client qui respecte affichable :',
  '>nom : texte',
  '>solde : texte',
  '',
  '>fonction description rend texte :',
  '>>rendre "client {nom} ({solde})"',
  '',
  'fonction montrer avec chose (affichable) rend texte :',
  '>rendre "→ {chose.description()}"',
  '',
  'fonction verser avec c (bancaire) et m (nombre) rend bancaire :',
  '>c.deposer(m)',
  '>rendre c',
  '',
];

const avec = (...lignes: string[]) => programme(...ROLES, 'programme :', '>variable mien = compte avec titulaire "Camille" et solde 10', '>variable rey = client avec nom "Rey" et solde "beaucoup"', ...lignes.map((l) => `>${l}`));

describe('rôles — le comportement', () => {
  it('une fonction qui reçoit un rôle appelle la bonne méthode', () => {
    expect(lancer(avec('afficher montrer(mien)', 'afficher montrer(rey)')).sortie).toBe('→ Camille : 10\n→ client Rey (beaucoup)\n');
  });

  it('une liste de rôles, écrite avec des types différents', () => {
    expect(lancer(avec('variable choses (liste de affichables) = [mien, rey]', 'pour chaque chose dans choses :', '>afficher chose.description()')).sortie).toBe('Camille : 10\nclient Rey (beaucoup)\n');
  });

  it('une méthode qui change, appelée par un rôle', () => {
    expect(lancer(avec('variable b = verser(mien, 5)', 'afficher b.forme')).sortie).toBe('compte\n');
  });

  it('une liste d’un type donnée là où l’on attend une liste de rôles', () => {
    const source = programme(...ROLES, 'fonction tout_montrer avec choses (liste de affichables) rend texte :', '>rendre joindre (transformer choses avec (c donne c.description())) avec " / "', '', 'programme :', '>variable comptes = [compte avec titulaire "A" et solde 1, compte avec titulaire "B" et solde 2]', '>afficher tout_montrer(comptes)');
    expect(lancer(source).sortie).toBe('A : 1 / B : 2\n');
  });

  it('un rôle dans un champ d’un autre type', () => {
    const source = programme(...ROLES, 'type vitrine :', '>vedette : affichable', '', 'programme :', '>variable v = vitrine avec vedette (client avec nom "Rey" et solde "peu")', '>afficher v.vedette.description()');
    expect(lancer(source).sortie).toBe('client Rey (peu)\n');
  });

  it('une liste de rôles fait l’aller-retour en JSON', () => {
    expect(lancer(avec('variable choses (liste de affichables) = [mien, rey]', 'variable texte = en json de choses', 'variable relue (liste de affichables) = lire json texte', 'afficher (element 2 de relue).description()')).sortie).toBe('client Rey (beaucoup)\n');
  });

  it('un rôle déclaré plus bas que le type qui le respecte', () => {
    const source = programme('type chat qui respecte bavard :', '>nom : texte', '', '>fonction parler rend texte :', '>>rendre "miaou"', '', 'role bavard :', '>fonction parler rend texte', '', 'fonction faire_parler avec b (bavard) rend texte :', '>rendre b.parler()', '', 'programme :', '>afficher faire_parler(chat avec nom "Tom")');
    expect(lancer(source).sortie).toBe('miaou\n');
  });
});

describe('rôles — les refus', () => {
  it('une fonction du rôle absente du type', () => {
    expect(erreursDe(programme('role bavard :', '>fonction parler rend texte', '', 'type chat qui respecte bavard :', '>nom : texte', '', 'programme :', '>afficher 1'))[0]).toContain('le type « chat » respecte « bavard » : il lui manque la fonction « parler »');
  });

  it('une signature différente', () => {
    expect(erreursDe(programme('role bavard :', '>fonction parler rend texte', '', 'type chat qui respecte bavard :', '>nom : texte', '', '>fonction parler rend nombre :', '>>rendre 1', '', 'programme :', '>afficher 1'))[0]).toContain('« parler » de « chat » rend nombre, mais le rôle « bavard » la veut avec rend texte');
  });

  it('un rôle inconnu', () => {
    expect(erreursDe(programme('type chat qui respecte bavrd :', '>nom : texte', '', 'programme :', '>afficher 1'))[0]).toContain('le rôle « bavrd » n\'existe pas');
  });

  it('un champ lu sur une valeur de rôle', () => {
    expect(erreursDe(avec('variable choses (liste de affichables) = [mien]', 'afficher (element 1 de choses).titulaire'))[0]).toContain('seules les fonctions du rôle « affichable » s\'appellent');
  });

  it('un type qui ne respecte pas le rôle', () => {
    expect(erreursDe(avec('afficher verser(rey, 2)'))[0]).toContain('« client » ne respecte pas le rôle « bancaire »');
  });

  it('un type qui a un champ « forme » et respecte un rôle', () => {
    expect(erreursDe(programme('role bavard :', '>fonction parler rend texte', '', 'type chat qui respecte bavard :', '>forme : texte', '', '>fonction parler rend texte :', '>>rendre "x"', '', 'programme :', '>afficher 1'))[0]).toContain('le champ « forme » est réservé');
  });

  it('deux types au même champ de types différents respectent un même rôle sans erreur', () => {
    expect(erreursDe(avec('afficher montrer(mien)'))).toEqual([]);
  });
});

describe('rôles — dans un projet de plusieurs fichiers', () => {
  it('un rôle et un type venus d’un autre fichier', () => {
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-roles-'));
    try {
      mkdirSync(dossier, { recursive: true });
      writeFileSync(join(dossier, 'animaux.humalis'), programme('role bavard :', '>fonction parler rend texte', '', 'type chat qui respecte bavard :', '>nom : texte', '', '>fonction parler rend texte :', '>>rendre "miaou"', ''));
      writeFileSync(join(dossier, 'principal.humalis'), programme('utiliser fichier "./animaux.humalis"', '', 'fonction faire_parler avec b (bavard) rend texte :', '>rendre b.parler()', '', 'programme :', '>afficher faire_parler(chat avec nom "Tom")'));
      const r = compilerProjet(join(dossier, 'principal.humalis'), (chemin) => (existsSync(chemin) ? readFileSync(chemin, 'utf8') : undefined));
      expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  });
});

describe('rôles — les noms produits', () => {
  it('une fonction écrite trop proche d’une fonction d’aiguillage', () => {
    expect(erreursDe(programme('role bavard :', '>fonction parler rend texte', '', 'fonction bavard_parler :', '>rendre "x"', '', 'programme :', '>afficher 1'))[0]).toContain('« bavard_parler » est trop proche');
  });
});

describe('rôles — dans un paquet, et à côté d’un serveur', () => {
  const fichiers: Record<string, string> = {
    'projet.humalis': programme('utiliser paquet "animaux" version "1.0"', '', 'programme :', '>afficher voix_du_chat("Tom")'),
    'paquets/animaux/paquet.humalis': programme('paquet "animaux" version "1.0.0"', '', 'interne role bavard :', '>fonction parler rend texte', '', 'type chat qui respecte bavard :', '>nom : texte', '', '>fonction parler rend texte :', '>>rendre "miaou"', '', 'interne fonction faire_parler avec b (bavard) rend texte :', '>rendre b.parler()', '', 'fonction voix_du_chat avec nom (texte) rend texte :', '>rendre faire_parler(chat avec nom nom)'),
  };

  it('un rôle interne s’emploie dans son paquet, pas ailleurs', () => {
    expect(compilerProjet('projet.humalis', (c) => fichiers[c]).diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
    const dehors = { ...fichiers, 'projet.humalis': programme('utiliser paquet "animaux" version "1.0"', '', 'fonction dire avec b (bavard) rend texte :', '>rendre b.parler()', '', 'programme :', '>afficher 1') };
    expect(compilerProjet('projet.humalis', (c) => dehors[c]).diagnostics.map((d) => d.message).join('\n')).toContain('« bavard » est interne au paquet « animaux »');
  });

  it('un projet avec des rôles et un serveur se produit pour le serveur', () => {
    const source = programme(...ROLES, 'serveur "notes" :', '>donnee note :', '>>texte : texte', '>route "notes" :', '>>tout le monde peut lire note', '>>seul admin peut modifier note', '', 'page "accueil" :', '>titre "{montrer(compte avec titulaire "Camille" et solde 1)}"');
    const r = compiler(source);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
    expect(genererProjetServeur(r.application!.serveurs[0]!, { nom: 'notes', source: 'notes.humalis' }).size).toBeGreaterThan(0);
  });
});
