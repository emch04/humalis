import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';

/** Les écrans natifs des moyens, de l'appareil de confiance et du code avant de changer le mot de passe. */
const programme = (...lignes: string[]) => `serveur "carnet" :
    emails
${lignes.map((l) => `    ${l}\n`).join('')}    donnee note :
        titre : texte
    route "notes" :
        connecte peut lire note

page "accueil" :
    formulaire "entree" :
        champ email "Email"
        champ mot de passe "Mot de passe"
        champ mot de passe "Nouveau"
        bouton "Entrer"
    quand le formulaire "entree" est soumis :
        se connecter avec champ "Email" et champ "Mot de passe"
        changer le mot de passe avec champ "Mot de passe" et champ "Nouveau"
`;
const tout = (projet: { fichiers: Map<string, string | Uint8Array> }) => [...projet.fichiers].map(([n, t]) => `// ${n}\n${String(t)}`).join('\n');
const app = (...lignes: string[]) => compiler(programme(...lignes)).application!;
const OPTIONS = { nom: 'essai', source: 'essai.humalis', serveur: 'https://essai.exemple.cd' };
const CIBLES = {
  apple: (...l: string[]) => tout(genererProjetApple(app(...l), OPTIONS as never) as never),
  android: (...l: string[]) => tout(genererProjetAndroid(app(...l), OPTIONS as never) as never),
  windows: (...l: string[]) => tout(genererProjetWindows(app(...l), OPTIONS as never) as never),
};

describe.each(Object.entries(CIBLES))('les écrans de la double authentification : %s', (nom, produire) => {
  it('l’appareil de confiance demande la personne avant de rouvrir une session', () => {
    const avec = produire('double authentification par email', 'appareils de confiance pendant 30 jours');
    expect(avec).toContain('/auth/appareil/connexion');
    expect(avec).toMatch({ apple: /NSFaceIDUsageDescription/, android: /Session\.confirmerLaPersonne = \{ verifierIdentite\(/, windows: /Session\.ConfirmerLaPersonne = WindowsHello\.Confirmer;/ }[nom]!);
    const sans = produire('double authentification par email');
    expect(sans).not.toMatch({ apple: /<key>NSFaceIDUsageDescription/, android: /Session\.confirmerLaPersonne = \{/, windows: /ConfirmerLaPersonne = WindowsHello/ }[nom]!);
  });

  it('le code avant de changer le mot de passe a son écran, même sans double authentification', () => {
    const brancher = { apple: /Session\.commun\.quandCodeMotDePasse = /, android: /Session\.demanderCodeMotDePasse = \{/, windows: /Session\.DemanderCodeMotDePasse = CompteSecurise/ }[nom]!;
    expect(produire('code avant de changer le mot de passe')).toMatch(brancher);
    expect(produire()).not.toMatch(brancher);
  });
});
