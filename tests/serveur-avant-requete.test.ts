import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { jouer } from './aide-serveur-produit.js';

describe('serveur — avant chaque requete', () => {
  it('refuse un statut hors 400..599, une route inconnue, ou requete.* hors avant chaque requete', () => {
    const mauvaisStatut = `serveur "boutique" :
    donnee article :
        nom : texte
    route "articles" :
        tout le monde peut lire article
    avant chaque requete :
        refuser avec 200 "ok"
`;
    const diagStatut = compiler(mauvaisStatut).diagnostics.filter((d) => d.gravite === 'erreur');
    expect(diagStatut.some((d) => d.message.includes('400') && d.message.includes('599'))).toBe(true);

    const routeInconnue = `serveur "boutique" :
    donnee article :
        nom : texte
    route "articles" :
        tout le monde peut lire article
    avant chaque requete vers "inconnue" :
        refuser avec 503 "Maintenance"
`;
    const diagRoute = compiler(routeInconnue).diagnostics.filter((d) => d.gravite === 'erreur');
    expect(diagRoute.some((d) => d.message.includes('inconnue'))).toBe(true);

    const horsAvant = `serveur "boutique" :
    donnee article :
        nom : texte
    route "articles" :
        tout le monde peut lire article
        quand article est cree :
            si requete.adresse est "/articles" :
                refuser "non"
`;
    const diagHors = compiler(horsAvant).diagnostics.filter((d) => d.gravite === 'erreur');
    expect(diagHors.some((d) => d.message.includes('avant chaque requete'))).toBe(true);
  });

  it('passe apres la securite Astratra, lit entete/adresse/methode, et refuse avec le statut donne', () => {
    const source = `serveur "boutique" :
    donnee commande :
        produit : texte
    donnee annonce :
        titre : texte
    route "commandes" :
        tout le monde peut lire commande
        connecte peut creer commande
    route "public" :
        tout le monde peut lire annonce
    avant chaque requete :
        si requete.entete "x-version" est "1" :
            refuser avec 426 "Mettez l'application à jour"
    avant chaque requete vers "commandes" :
        si requete.methode est "GET" et requete.entete "x-bloque" est "oui" :
            refuser avec 503 "Commandes en maintenance"
    avant chaque requete :
        si requete.adresse est "/api/public" et requete.entete "x-adr" est "1" :
            refuser avec 410 "Retire"
`;
    const resultat = jouer(
      source,
      'avant-requete',
      () => `
import { creerServeur } from './dist/src/serveur.js';
import { creerStockageMemoire } from './dist/src/humalis/stockage.js';
import { createMemoryUsersStore } from '@astratra/saas-kit';
import { ouvrirCoffre } from './dist/src/humalis/coffre.js';
import { reglagesDeSession } from './dist/src/humalis/sessions.js';

const app = creerServeur({
  jwtSecret: 'a'.repeat(48),
  usersStore: createMemoryUsersStore(),
  stockages: { commande: creerStockageMemoire(), annonce: creerStockageMemoire() },
  session: reglagesDeSession(process.env),
  coffre: undefined,
});
const srv = app.listen(0);
const { port } = srv.address();
const base = 'http://127.0.0.1:' + port;

async function req(chemin, opts = {}) {
  const r = await fetch(base + chemin, opts);
  const corps = await r.json().catch(() => ({}));
  return { statut: r.status, corps, nosniff: r.headers.get('x-content-type-options') };
}

const r426 = await req('/api/public', { headers: { 'x-version': '1' } });
const r503 = await req('/api/commandes', { headers: { 'x-bloque': 'oui' } });
const rPublic = await req('/api/public', { headers: { 'x-bloque': 'oui' } });
const r410 = await req('/api/public', { headers: { 'x-adr': '1' } });
const rAuthBypass = await req('/api/commandes', {
  method: 'POST',
  headers: { 'content-type': 'application/json', 'x-version': '2' },
  body: JSON.stringify({ produit: 'Livre' }),
});
const rLogin = await req('/auth/login', {
  method: 'POST',
  headers: { 'content-type': 'application/json', 'x-version': '1' },
  body: JSON.stringify({ email: 'nobody@example.com', password: 'wrong' }),
});

srv.close();
console.log(JSON.stringify({ r426, r503, rPublic, r410, rAuthBypass, rLogin }));
`,
      'memoire',
    ) as unknown as Record<string, { statut: number; corps: Record<string, unknown>; nosniff?: string }>;

    expect(resultat.r426.statut).toBe(426);
    expect(resultat.r426.corps.erreur).toBe("Mettez l'application à jour");
    // Sécurité d'Astratra (en-têtes) déjà posée avant « avant chaque requete »
    expect(resultat.r426.nosniff).toBe('nosniff');

    expect(resultat.r503.statut).toBe(503);
    expect(resultat.r503.corps.erreur).toBe('Commandes en maintenance');

    // La règle ciblée sur "commandes" ne touche pas "public"
    expect(resultat.rPublic.statut).toBe(200);
    expect(resultat.r410.statut).toBe(410);
    expect(resultat.r410.corps.erreur).toBe('Retire');

    // Attaque : laisser passer « avant chaque requete » ne contourne pas la sécurité. Sans jeton CSRF, l'écriture est
    // refusée par le contrôle CSRF du pack, qui passe avant ce traitement (403) ; sans compte, elle le serait ensuite (401).
    expect(resultat.rAuthBypass.statut).toBe(403);

    // /auth/login passe par le pack Astratra avant extendRoutes, jamais bloqué par avant chaque requete
    expect(resultat.rLogin.statut).not.toBe(426);
  }, 60000);
});
