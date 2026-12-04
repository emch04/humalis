import { describe, it, expect } from 'vitest';
import { stripTypeScriptTypes } from 'node:module';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetServeur } from '../src/cibles/serveur/projet.js';
import { verifierPourLeStatique } from '../src/cibles/statique/projet.js';
import { programme, erreurs } from './analyse/aide.js';

// « changer le mot de passe avec … et … » dans une page, « photo : image » dans une donnée (décisions du mainteneur).
const source = () =>
  programme(
    'serveur "boutique" :',
    '>donnee profil :',
    '>>nom : texte',
    '>>photo : image',
    '>route "profils" :',
    '>>seul admin peut lire profil',
    '>>seul admin peut creer profil',
    '',
    'page "profil" :',
    '>variable photo = rien',
    '>variable nom = "Rey"',
    '>fichier "Choisir une photo" dans photo accepte images avec maximum 5 Mo',
    '>bouton "Enregistrer la photo"',
    '>quand l\'utilisateur clique sur "Enregistrer la photo" :',
    '>>envoyer requete vers "profils" avec nom et photo',
    '>formulaire "secret" :',
    '>>champ mot de passe "Mot de passe actuel" avec obligatoire',
    '>>champ mot de passe "Nouveau mot de passe" avec obligatoire',
    '>>bouton "Changer le mot de passe"',
    '>quand le formulaire "secret" est soumis :',
    '>>essayer :',
    '>>>changer le mot de passe avec champ "Mot de passe actuel" et champ "Nouveau mot de passe"',
    '>>>afficher reussite "Mot de passe changé"',
    '>>si erreur :',
    '>>>afficher erreur "{raison}"',
  );

describe('page de profil : mot de passe et photo', () => {
  it('l’analyse accepte les deux constructions', () => {
    expect(erreurs(source())).toEqual([]);
  });

  it('un champ image refuse un choix qui accepte autre chose que des images', () => {
    expect(erreurs(source().replace('accepte images', 'accepte pdf')).join('\n')).toMatch(/est une image : le choix de « photo » doit accepter seulement des images/);
  });

  it('« changer le mot de passe » demande « avec » puis deux valeurs', () => {
    expect(() => erreurs(source().replace(' avec champ "Mot de passe actuel"', ' champ "Mot de passe actuel"'))).toThrow(/après « changer le mot de passe »/);
  });

  it('« changer le mot de passe » demande un serveur', () => {
    const sansServeur = programme('page "p" :', '>bouton "Changer"', '>quand l\'utilisateur clique sur "Changer" :', '>>changer le mot de passe avec "a" et "b"');
    expect(erreurs(sansServeur).join('\n')).toMatch(/« changer le mot de passe » demande un serveur/);
  });

  it('serveur : la route vérifie l’actuel et la force du nouveau ; le champ image a son schéma', () => {
    const fichiers = genererProjetServeur(compiler(source()).application!.serveurs[0], { nom: 'b', source: 'b.humalis' } as never);
    const serveur = fichiers.get('src/serveur.ts')!;
    expect(serveur).toContain("routeMotDePasse.post('/', createLoginLimiter() as unknown as RequestHandler, authMiddleware, csrfMiddleware");
    expect(serveur).toContain("app.use('/auth/mot-de-passe', routeMotDePasse);");
    expect(serveur).toContain('verifyPasswordHash(actuel, compte.passwordHash)');
    expect(serveur).toContain('if (!isStrongPassword(nouveau))');
    expect(serveur).toContain('passwordHash: await hashPassword(nouveau)');
    // La session dure 3 jours sans venir, 30 jours au plus (réglables) : pas de déconnexion chaque heure.
    expect(serveur).toContain('jwtExpiresIn: session.jeton,');
    expect(fichiers.get('src/humalis/sessions.ts')).toContain("lireDuree(env.HUMALIS_SESSION, '3d', 'HUMALIS_SESSION')");
    expect(fichiers.get('src/humalis/sessions.ts')).toContain("lireDuree(env.HUMALIS_SESSION_MAX, '30d', 'HUMALIS_SESSION_MAX')");
    expect(fichiers.get('.env.exemple')).toContain('HUMALIS_SESSION=');
    expect(fichiers.get('.env.exemple')).toContain('HUMALIS_SESSION_MAX=');
    expect(fichiers.get('src/donnees.ts')).toContain("photo: 'image',");
    expect(fichiers.get('src/humalis/verifier.ts')).toContain('const TAILLE_IMAGE = 95_000;');
  });

  it('serveur : le vérificateur produit accepte une image réduite et refuse le reste', async () => {
    const fichiers = genererProjetServeur(compiler(source()).application!.serveurs[0], { nom: 'b', source: 'b.humalis' } as never);
    const js = stripTypeScriptTypes(fichiers.get('src/humalis/verifier.ts')!);
    const { verifierEnvoi } = await import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`);
    const schema = { nom: 'texte', photo: 'image' };
    expect(verifierEnvoi(schema, { nom: 'Rey', photo: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==' }, true)).toHaveProperty('valeur');
    expect(verifierEnvoi(schema, { nom: 'Rey', photo: '' }, true)).toHaveProperty('valeur');
    expect(verifierEnvoi(schema, { nom: 'Rey', photo: null }, true)).toHaveProperty('valeur');
    expect(verifierEnvoi(schema, { nom: 'Rey', photo: 'https://exemple.fr/rey.jpg' }, true)).toHaveProperty('valeur');
    expect(verifierEnvoi(schema, { nom: 'Rey', photo: 'data:image/svg+xml;base64,PHN2Zz4=' }, true)).toHaveProperty('erreur');
    expect(verifierEnvoi(schema, { nom: 'Rey', photo: 'javascript:alert(1)' }, true)).toHaveProperty('erreur');
    expect(verifierEnvoi(schema, { nom: 'Rey', photo: 'data:image/png;base64,' + 'A'.repeat(100_000) }, true)).toHaveProperty('erreur');
  });

  it('site statique : « changer le mot de passe » refusé clairement', () => {
    expect(verifierPourLeStatique(compiler(source()).application!).map((d) => d.message).join('\n')).toMatch(/changer le mot de passe/);
  });
});

describe('les clés envoyées au serveur du programme', () => {
  it('« avec prix_avant = 0 » envoie prixAvant, le nom du champ côté serveur', () => {
    const prog = programme('serveur "b" :', '>donnee produit :', '>>nom : texte', '>>prix_avant : nombre', '>route "produits" :', '>>tout le monde peut lire produit', '>>tout le monde peut creer produit', '', 'page "p" :', '>titre "P"', '>bouton "Créer"', '>quand l\'utilisateur clique sur "Créer" :', '>>envoyer requete vers "produits" avec nom = "Rey" et prix_avant = 0');
    const page = genererProjetMoteur(compiler(prog).application!, { nom: 'b', adresse: 'https://b.cd', source: 'b.humalis' }).get('src/couches/p.js')!;
    expect(page).toContain("{ nom: 'Rey', prixAvant: 0 }");
  });
});

describe('le pied d’une page courte', () => {
  it('reste en bas de l’écran (pied collant), seulement quand le site a un pied', async () => {
    const { cssEcran } = await import('../src/cibles/web/css-ecran.js');
    expect(cssEcran(['<footer className="humalis-pied">'])).toContain('#racine:not(:has(> .humalis-fixe-oui)) > .humalis-pied { position: sticky; top: 100vh; }');
    // Avec un en-tête fixe, la racine défile elle-même : le pied suit le contenu, toujours atteignable.
    expect(cssEcran(['<footer className="humalis-pied">'])).toContain(':where(#racine:has(> .humalis-fixe-oui)) > .humalis-pied { margin-top: auto; }');
    expect(cssEcran(['<footer className="humalis-pied">'])).toContain('#racine { min-height: 100vh; min-height: 100dvh; }');
    expect(cssEcran(['<main className="humalis-page">'])).not.toContain('position: sticky; top: 100vh');
  });
});
