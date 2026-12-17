/**
 * « … peut creer message avec verification humaine » : un serveur Humalis vérifie le jeton du contrôle anti-robots,
 * par le pack de sécurité d'Astratra, auprès du fournisseur choisi dans le .env. Essayé sur un vrai serveur produit,
 * face à un faux fournisseur local.
 */
import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { analyser } from '../src/lexer/lexer.js';
import { analyserSyntaxe } from '../src/parser/parser.js';
import { genererProjetServeur } from '../src/cibles/serveur/projet.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetStatique } from '../src/cibles/statique/projet.js';
import { jouer, type Reponse } from './aide-serveur-produit.js';

const SERVEUR = [
  'serveur "accueil" :',
  '    donnee message :',
  '        texte : texte',
  '    route "messages" :',
  '        tout le monde peut creer message avec verification humaine',
  '        tout le monde peut lire message',
  '',
].join('\n');

const PAGE = [
  'page "contact" :',
  '    titre "Nous écrire"',
  '    formulaire "message" :',
  '        champ texte long "texte" avec obligatoire',
  '        verification humaine',
  '        bouton "Envoyer"',
  '    quand le formulaire "message" est soumis :',
  '        envoyer requete vers "messages" avec champ "texte"',
  '        afficher reussite "Message envoyé"',
  '',
].join('\n');

const diagnostics = (source: string) => compiler(source).diagnostics;
const erreurs = (source: string) => diagnostics(source).filter((d) => d.gravite === 'erreur').map((d) => d.message);

describe('avec verification humaine : la phrase et l\'analyse', () => {
  it('se lit sur une règle de création', () => {
    const regle = analyserSyntaxe(analyser(SERVEUR)).serveurs[0].routes[0].regles[0];
    expect(regle).toMatchObject({ actions: ['creer'], donnee: 'message', verificationHumaine: true });
    expect(erreurs(SERVEUR + '\n' + PAGE)).toEqual([]);
  });

  it('ne vaut que pour une création', () => {
    expect(erreurs(SERVEUR.replace('tout le monde peut lire message', 'tout le monde peut lire message avec verification humaine')).join('\n')).toMatch(/protège une création/);
  });

  it('une page qui envoie vers cette route sans contrôle est refusée', () => {
    const sansControle = PAGE.replace('        verification humaine\n', '');
    expect(erreurs(SERVEUR + '\n' + sansControle).join('\n')).toMatch(/cette route demande la vérification humaine : ajoutez « verification humaine » au formulaire/);
  });

  it('un jeton envoyé dans un champ vers une route qui ne le vérifie pas : un avertissement, avec la ligne', () => {
    const serveur = SERVEUR.replace(' avec verification humaine', '').replace('        texte : texte', '        texte : texte\n        jeton : texte');
    const page = PAGE.replace('avec champ "texte"', 'avec champ "texte" et jeton = verification humaine');
    const avertissement = diagnostics(serveur + '\n' + page).find((d) => /ne vérifie pas le jeton/.test(d.message))!;
    expect(avertissement.gravite).toBe('avertissement');
    expect(avertissement.message).toMatch(/ajoutez « avec verification humaine » à sa règle de création/);
    expect(avertissement.ligne).toBe(16);
  });

  it('vers une route qui le vérifie, le jeton part tout seul : l\'écrire est refusé', () => {
    const page = PAGE.replace('avec champ "texte"', 'avec champ "texte" et jeton = verification humaine');
    expect(erreurs(SERVEUR + '\n' + page).join('\n')).toMatch(/la page joint le jeton d’elle-même/);
  });
});

describe('avec verification humaine : le code produit', () => {
  const application = compiler(SERVEUR + '\n' + PAGE).application!;

  it('le serveur branche la vérification sur la création, avec le pack de sécurité 1.18.3 ou plus récent', () => {
    const fichiers = genererProjetServeur(application.serveurs[0]!, { nom: 'accueil', source: 'accueil.humalis' });
    const version = JSON.parse(fichiers.get('package.json')!).dependencies['@astratra/security'] as string;
    const [maj, min, cor] = version.split('.').map(Number);
    expect(maj! * 1e6 + min! * 1e3 + cor!).toBeGreaterThanOrEqual(1_018_003);
    const serveur = fichiers.get('src/serveur.ts')!;
    expect(serveur).toMatch(/\.post\('\/', [^\n]*verificationHumaine, async/);
    expect(serveur).not.toMatch(/\.get\('\/', [^\n]*verificationHumaine/);
    expect(fichiers.get('src/humalis/verification.ts')).toContain('createHumanVerification');
    expect(fichiers.get('.env.exemple')).toMatch(/HUMALIS_VERIFICATION_ADRESSE=\nHUMALIS_VERIFICATION_SECRET=\nHUMALIS_VERIFICATION_DOMAINES=/);
  });

  it('la page joint le jeton dans l\'en-tête x-human-token', () => {
    for (const fichiers of [genererProjetMoteur(application, { nom: 'accueil', source: 'accueil.humalis' }), genererProjetStatique(application, { nom: 'accueil', source: 'accueil.humalis' })]) {
      expect([...fichiers.values()].join('\n')).toContain("{ entetes: { 'x-human-token': jetonVerificationHumaine() }, temoin: ");
    }
  });
});

/** Le faux fournisseur : il répond selon le jeton, et garde ce qu'il reçoit. */
const FOURNISSEUR = `
import { createServer } from 'node:http';
import { creerServeur } from './dist/src/serveur.js';
import { creerStockageMemoire } from './dist/src/humalis/stockage.js';
import { createMemoryUsersStore } from '@astratra/saas-kit';

const recus = [];
const fournisseur = createServer((req, res) => {
  let corps = '';
  req.on('data', (morceau) => { corps += morceau; });
  req.on('end', () => {
    const lu = Object.fromEntries(new URLSearchParams(corps));
    recus.push(lu);
    const maintenant = new Date().toISOString();
    const reponses = {
      bon: { success: true, hostname: 'site.essai.test', challenge_ts: maintenant },
      bon2: { success: true, hostname: 'site.essai.test', challenge_ts: maintenant },
      'autre-site': { success: true, hostname: 'pirate.essai.test', challenge_ts: maintenant },
      vieux: { success: true, hostname: 'site.essai.test', challenge_ts: new Date(Date.now() - 3600000).toISOString() },
    };
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify(lu.secret === 'secret-essai' ? reponses[lu.response] ?? { success: false } : { success: false }));
  });
});
fournisseur.listen(0);
await new Promise((pret) => fournisseur.once('listening', pret));
`;

const DEMARRER = (stockages: string[]) => `
const stockages = { ${stockages.map((n) => `${n}: creerStockageMemoire()`).join(', ')} };
const app = creerServeur({ jwtSecret: 'secret-de-test-assez-long-pour-les-sessions', usersStore: createMemoryUsersStore(), stockages });
const ecoute = app.listen(0);
await new Promise((pret) => ecoute.once('listening', pret));
const base = 'http://127.0.0.1:' + ecoute.address().port;
const csrf = /astratra_csrf=([^;]+)/.exec((await fetch(base + '/auth/me')).headers.getSetCookie().join(';'))[1];
const visiteur = { 'content-type': 'application/json', cookie: 'astratra_csrf=' + csrf, 'x-csrf-token': csrf };
const envoyer = async (jeton, texte = 'Bonjour') => {
  const reponse = await fetch(base + '/api/messages', { method: 'POST', headers: { ...visiteur, ...(jeton === undefined ? {} : { 'x-human-token': jeton }) }, body: JSON.stringify({ texte }) });
  return { statut: reponse.status, corps: await reponse.json().catch(() => null) };
};
const r = {};
`;

describe('avec verification humaine : un vrai serveur et un faux fournisseur', () => {
  it('accepte un bon jeton une seule fois, refuse le reste, et ferme sans fournisseur', () => {
    const resultats: Record<string, Reponse> = jouer(SERVEUR, 'verification-humaine', (stockages) => `${FOURNISSEUR}
process.env.HUMALIS_VERIFICATION_ADRESSE = 'http://127.0.0.1:' + fournisseur.address().port + '/siteverify';
process.env.HUMALIS_VERIFICATION_SECRET = 'secret-essai';
process.env.HUMALIS_VERIFICATION_DOMAINES = 'site.essai.test';
${DEMARRER(stockages)}
r.sansJeton = await envoyer(undefined);
r.faux = await envoyer('faux');
r.bon = await envoyer('bon');
r.rejoue = await envoyer('bon');
r.autreSite = await envoyer('autre-site');
r.vieux = await envoyer('vieux');
r.trop = await envoyer('x'.repeat(3000));
r.liste = { statut: 0, corps: { nombre: (await (await fetch(base + '/api/messages')).json()).length } };
r.recu = { statut: 0, corps: recus.find((l) => l.response === 'bon') };
fournisseur.close();
r.injoignable = await envoyer('bon2');
console.log(JSON.stringify(r));
process.exit(0);
`, 'memoire');
    expect(resultats.sansJeton.statut).toBe(400);
    expect(resultats.sansJeton.corps.erreur).toMatch(/vérification anti-robots/);
    expect(resultats.faux.statut).toBe(403);
    expect(resultats.bon.statut).toBe(201);
    expect(resultats.rejoue.statut).toBe(403);
    expect(resultats.autreSite.statut).toBe(403);
    expect(resultats.vieux.statut).toBe(403);
    expect(resultats.trop.statut).toBe(400);
    expect(resultats.liste.corps.nombre).toBe(1);
    expect(resultats.recu.corps).toMatchObject({ secret: 'secret-essai', response: 'bon' });
    expect(resultats.injoignable.statut).toBe(503);
  }, 600_000);

  it('sans réglage complet dans le .env, chaque création est refusée (503)', () => {
    const resultats: Record<string, Reponse> = jouer(SERVEUR, 'verification-humaine', (stockages) => `${FOURNISSEUR}
process.env.HUMALIS_VERIFICATION_ADRESSE = 'http://127.0.0.1:' + fournisseur.address().port + '/siteverify';
process.env.HUMALIS_VERIFICATION_SECRET = 'secret-essai';
delete process.env.HUMALIS_VERIFICATION_DOMAINES;
${DEMARRER(stockages)}
r.sansDomaines = await envoyer('bon');
r.rien = { statut: 0, corps: { recus: recus.length } };
console.log(JSON.stringify(r));
process.exit(0);
`, 'memoire');
    expect(resultats.sansDomaines.statut).toBe(503);
    expect(resultats.sansDomaines.corps.erreur).toMatch(/n'est pas réglée/);
    expect(resultats.rien.corps.recus).toBe(0);
  }, 600_000);
});
